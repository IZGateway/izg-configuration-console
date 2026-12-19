/**
 * Sign-in records (IGDD-4081).
 *
 * The session cookie is signed with a secret, so anyone holding the secret can
 * write a cookie that looks real. The server therefore remembers every sign-in
 * it performed: when Okta has authenticated a user and `userinfo` has confirmed
 * them, the `jwt` callback creates a record here, keyed by the console session
 * identifier. A request is admitted only if its cookie's claims match a record.
 * Only the server can create a record, so a forged cookie has none.
 *
 * Records live in server memory only. They are never written to the cookie, the
 * database, a file, or a log. A restart discards them all and every user signs
 * in again, which is accepted (see design.md, Decision 1).
 */

import { callOktaUserinfo } from './oktaUserinfo'

const STORE_KEY =Symbol.for('izg.configuration-console.signInRecords')

/**
 * The store hangs off `globalThis` so every route bundle in the process shares
 * one Map. A module-level `Map` is correct only when the bundler loads this
 * module once; `globalThis` does not depend on that, and it also survives hot
 * reload in development. One Node process per container is assumed.
 */
const globals = globalThis as unknown as Record<symbol, Map<string, SignInRecord> | undefined>
const store = (): Map<string, SignInRecord> => {
  if (!globals[STORE_KEY]) globals[STORE_KEY] = new Map()
  return globals[STORE_KEY] as Map<string, SignInRecord>
}

const minutesFromEnv = (name: string, fallback: number): number => {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? value : fallback
}

/** A record unused for this long is dropped (the session slides the same way). */
export const idleExpiryMs = (): number =>
  minutesFromEnv('SESSION_RECORD_IDLE_MINUTES', 30) * 60 * 1000

/** Time since the last Okta verification after which the next request rechecks. */
export const recheckIntervalMs = (): number =>
  minutesFromEnv('OKTA_RECHECK_INTERVAL_MINUTES', 30) * 60 * 1000

export interface SignInRecordInput {
  sessionId: string
  /** The Okta user identifier (`sub`). */
  sub: string
  /** The Okta ID token `jti`, stored in the cookie as `oktaJti`. */
  oktaJti?: string
  /** The Okta `auth_time` claim, Unix seconds. */
  authTime?: number
  /** The Okta access token. Held in memory only; never logged. */
  accessToken: string
  /** When the access token expires, Unix seconds (`account.expires_at`). */
  accessTokenExpiresAt?: number
}

export class SignInRecord {
  readonly sessionId: string
  readonly sub: string
  readonly oktaJti: string | undefined
  readonly authTime: number | undefined
  readonly accessTokenExpiresAt: number | undefined
  readonly createdAt: number
  /** Last successful check with Okta (sign-in, then each recheck), epoch ms. */
  lastVerifiedAt: number
  /** Last admitted request, epoch ms. Drives the idle expiry. */
  lastSeenAt: number
  // A private field, so JSON.stringify, spread, and a logger that serializes the
  // record cannot reach the token.
  readonly #accessToken: string

  constructor(input: SignInRecordInput, now: number) {
    this.sessionId = input.sessionId
    this.sub = input.sub
    this.oktaJti = input.oktaJti
    this.authTime = input.authTime
    this.accessTokenExpiresAt = input.accessTokenExpiresAt
    this.#accessToken = input.accessToken
    this.createdAt = now
    this.lastVerifiedAt = now
    this.lastSeenAt = now
  }

  /** Only the Okta recheck should call this. */
  accessToken(): string {
    return this.#accessToken
  }

  /** Everything except the token, so an accidental `JSON.stringify` is safe. */
  toJSON() {
    return {
      sessionId: this.sessionId,
      sub: this.sub,
      oktaJti: this.oktaJti,
      authTime: this.authTime,
      accessTokenExpiresAt: this.accessTokenExpiresAt,
      createdAt: this.createdAt,
      lastVerifiedAt: this.lastVerifiedAt,
      lastSeenAt: this.lastSeenAt,
    }
  }

  // Keeps `console.log(record)` and util.inspect from showing the token.
  [Symbol.for('nodejs.util.inspect.custom')]() {
    return this.toJSON()
  }
}

const isExpired = (record: SignInRecord, now: number): boolean =>
  now - record.lastSeenAt >= idleExpiryMs()

const sweep = (now: number): void => {
  for (const [id, record] of store()) {
    if (isExpired(record, now)) store().delete(id)
  }
}

/** Create the record for a sign-in Okta authenticated and `userinfo` confirmed. */
export function createSignInRecord(
  input: SignInRecordInput,
  now: number = Date.now()
): SignInRecord {
  sweep(now)
  const record = new SignInRecord(input, now)
  store().set(record.sessionId, record)
  return record
}

/** What a cookie claims about itself. Every field is unverified until matched. */
export interface SessionClaims {
  sessionId?: string
  sub?: string
  oktaJti?: string
  authTime?: number
}

export type MatchFailure = 'no_sign_in_record' | 'sign_in_record_mismatch'

export type MatchResult =
  | { ok: true; record: SignInRecord }
  | { ok: false; reason: MatchFailure }

/**
 * Look the cookie's session up and compare its claims with the record. An idle
 * record is deleted and reported as missing. This does not slide the expiry:
 * call `touchSignInRecord` once the request has been admitted.
 */
export function matchSignInRecord(
  claims: SessionClaims,
  now: number = Date.now()
): MatchResult {
  const record = claims.sessionId ? store().get(claims.sessionId) : undefined
  if (!record) return { ok: false, reason: 'no_sign_in_record' }
  if (isExpired(record, now)) {
    store().delete(record.sessionId)
    return { ok: false, reason: 'no_sign_in_record' }
  }
  if (
    record.sub !== claims.sub ||
    record.oktaJti !== claims.oktaJti ||
    record.authTime !== claims.authTime
  ) {
    return { ok: false, reason: 'sign_in_record_mismatch' }
  }
  return { ok: true, record }
}

/** Slide the idle expiry: the request was admitted. */
export function touchSignInRecord(sessionId: string, now: number = Date.now()): void {
  const record = store().get(sessionId)
  if (record && !isExpired(record, now)) record.lastSeenAt = now
}

/** Delete a record (sign-out, a failed recheck). Returns whether one existed. */
export function deleteSignInRecord(sessionId?: string): boolean {
  return sessionId ? store().delete(sessionId) : false
}

export function signInRecordCount(): number {
  return store().size
}

/** Test support only. */
export function clearSignInRecordsForTest(): void {
  store().clear()
  inFlight().clear()
}

export type RecheckResult =
  | { status: 'verified'; calledOkta: boolean }
  | { status: 'invalid'; httpStatus?: number }
  | { status: 'unreachable'; reason: string }

const FLIGHT_KEY = Symbol.for('izg.configuration-console.recheckInFlight')
const flightGlobals = globalThis as unknown as Record<
  symbol,
  Map<string, Promise<RecheckResult>> | undefined
>
const inFlight = (): Map<string, Promise<RecheckResult>> => {
  if (!flightGlobals[FLIGHT_KEY]) flightGlobals[FLIGHT_KEY] = new Map()
  return flightGlobals[FLIGHT_KEY] as Map<string, Promise<RecheckResult>>
}

/** Whether Okta has not confirmed this record for the recheck interval. */
export function recheckDue(record: SignInRecord, now: number = Date.now()): boolean {
  return now - record.lastVerifiedAt >= recheckIntervalMs()
}

async function recheckWithOkta(record: SignInRecord): Promise<RecheckResult> {
  const result = await callOktaUserinfo(record.accessToken())
  if (result.kind === 'ok') {
    // The access token must still belong to the same Okta user.
    const sub = (result.data as { sub?: string } | null)?.sub
    if (sub !== undefined && sub !== record.sub) {
      store().delete(record.sessionId)
      return { status: 'invalid' }
    }
    record.lastVerifiedAt = Date.now()
    return { status: 'verified', calledOkta: true }
  }
  if (result.kind === 'invalid') {
    // Revoked token or deactivated user: the record is gone for good.
    store().delete(record.sessionId)
    return { status: 'invalid', httpStatus: result.status }
  }
  // Unreachable: keep the record, so the next request tries again.
  return { status: 'unreachable', reason: result.reason }
}

/**
 * Recheck a matched record with Okta if the interval has passed. Concurrent
 * requests for the same session share one call (and one set of retries).
 */
export function recheckSignInRecord(
  record: SignInRecord,
  now: number = Date.now()
): Promise<RecheckResult> {
  if (!recheckDue(record, now)) {
    return Promise.resolve({ status: 'verified', calledOkta: false })
  }
  const existing = inFlight().get(record.sessionId)
  if (existing) return existing
  const flight = recheckWithOkta(record).finally(() => {
    inFlight().delete(record.sessionId)
  })
  inFlight().set(record.sessionId, flight)
  return flight
}

// ---------------------------------------------------------------------------
// The per-request check (IGDD-4081, Decisions 3 to 7)
// ---------------------------------------------------------------------------

export type InvalidSubtype =
  | 'user_not_active'
  | 'session_ended'
  | 'missing_okta_markers'
  | 'no_bound_key'
  | 'no_sign_in_record'
  | 'sign_in_record_mismatch'

/** What the cookie says about itself. Claimed, never verified, for the log only. */
export interface ClaimedSession {
  name?: string | null
  email?: string | null
  sub?: string | null
  sessionId?: string | null
  jti?: string | null
  authTime?: number | null
}

export type Verification =
  /** No session at all: an anonymous request, not an invalid one. */
  | { status: 'none' }
  | { status: 'verified'; boundKey: 'present' | 'absent' }
  | {
      status: 'invalid'
      /** `null` when the reason cannot be determined (an Okta 401/403). */
      subtype: InvalidSubtype | null
      failedChecks: string[]
      boundKey: 'present' | 'absent'
      claimed: ClaimedSession
    }
  | {
      status: 'unreachable'
      reason: string
      boundKey: 'present' | 'absent'
      claimed: ClaimedSession
    }

/** Okta user identifiers look like `00u` followed by letters and digits. */
const OKTA_SUBJECT = /^00u[A-Za-z0-9]{10,}$/

export interface VerifyInput {
  /** The decoded session cookie (next-auth JWT), or null. */
  token: Record<string, unknown> | null | undefined
  /** The session next-auth built from it, or null. */
  session: { user?: { name?: string | null; email?: string | null } } | null | undefined
  /** API requests need a bound browser key; page renders happen before binding. */
  requireBoundKey: boolean
}

const str = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null

/**
 * Decide whether the session on this request came from a real Okta sign-in.
 * Order: bound key and markers (cheap, no lookup), then the sign-in record,
 * then the recheck with Okta when it is due.
 */
export async function verifySession(
  input: VerifyInput,
  now: number = Date.now()
): Promise<Verification> {
  const { token, session, requireBoundKey } = input
  if (!session?.user) return { status: 'none' }

  const boundKey: 'present' | 'absent' = token?.boundPublicKey ? 'present' : 'absent'
  const claimed: ClaimedSession = {
    name: session.user.name ?? null,
    email: session.user.email ?? null,
    sub: str(token?.sub),
    sessionId: str(token?.sessionId),
    jti: str(token?.oktaJti),
    authTime: typeof token?.authTime === 'number' ? token.authTime : null,
  }

  const failedChecks: string[] = []
  if (requireBoundKey && boundKey === 'absent') failedChecks.push('bound_key')
  const hasMarkers =
    claimed.sessionId !== null &&
    claimed.jti !== null &&
    claimed.authTime !== null &&
    claimed.sub !== null &&
    OKTA_SUBJECT.test(claimed.sub)
  if (!hasMarkers) failedChecks.push('okta_markers')
  if (failedChecks.length > 0) {
    return {
      status: 'invalid',
      subtype: failedChecks[0] === 'bound_key' ? 'no_bound_key' : 'missing_okta_markers',
      failedChecks,
      boundKey,
      claimed,
    }
  }

  const match = matchSignInRecord(
    {
      sessionId: claimed.sessionId as string,
      sub: claimed.sub as string,
      oktaJti: claimed.jti as string,
      authTime: claimed.authTime as number,
    },
    now
  )
  if (match.ok === false) {
    return {
      status: 'invalid',
      subtype: match.reason,
      failedChecks: ['sign_in_record'],
      boundKey,
      claimed,
    }
  }

  const recheck = await recheckSignInRecord(match.record, now)
  if (recheck.status === 'invalid') {
    return {
      status: 'invalid',
      subtype: null,
      failedChecks: ['okta_recheck'],
      boundKey,
      claimed,
    }
  }
  if (recheck.status === 'unreachable') {
    return { status: 'unreachable', reason: recheck.reason, boundKey, claimed }
  }

  touchSignInRecord(match.record.sessionId, now)
  return { status: 'verified', boundKey }
}
