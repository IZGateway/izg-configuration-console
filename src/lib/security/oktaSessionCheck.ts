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
 *
 * The match rests on the sign-in nonce, not on the identity claims. `sessionId`,
 * `sub`, the Okta `jti` and `auth_time` all appear in ordinary log lines, so
 * anyone who holds the signing secret and can read the logs could copy them
 * into a forged cookie. The nonce is a random value created at sign-in and
 * carried only inside the encrypted cookie; the record keeps just its SHA-256
 * hash, and neither the nonce nor the hash is ever logged (design.md,
 * Decision 15).
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

const STORE_KEY = Symbol.for('izg.configuration-console.signInRecords')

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

export interface SignInRecordInput {
  sessionId: string
  /** The Okta user identifier (`sub`). */
  sub: string
  /** The Okta ID token `jti`, stored in the cookie as `oktaJti`. */
  oktaJti?: string
  /** The Okta `auth_time` claim, Unix seconds. */
  authTime?: number
  /** The random value placed in the cookie at sign-in. Only its hash is kept. */
  signInNonce: string
}

/** 32 random bytes: a new sign-in nonce, for the cookie only. */
export const newSignInNonce = (): string => randomBytes(32).toString('base64url')

const hashNonce = (nonce: string): Buffer => createHash('sha256').update(nonce, 'utf8').digest()

export class SignInRecord {
  readonly sessionId: string
  readonly sub: string
  readonly oktaJti: string | undefined
  readonly authTime: number | undefined
  /** SHA-256 of the sign-in nonce. Private, and left out of toJSON and inspect. */
  readonly #nonceHash: Buffer
  readonly createdAt: number
  /** Last admitted request, epoch ms. Drives the idle expiry. */
  lastSeenAt: number

  constructor(input: SignInRecordInput, now: number) {
    this.sessionId = input.sessionId
    this.sub = input.sub
    this.oktaJti = input.oktaJti
    this.authTime = input.authTime
    this.#nonceHash = hashNonce(input.signInNonce)
    this.createdAt = now
    this.lastSeenAt = now
  }

  toJSON() {
    return {
      sessionId: this.sessionId,
      sub: this.sub,
      oktaJti: this.oktaJti,
      authTime: this.authTime,
      createdAt: this.createdAt,
      lastSeenAt: this.lastSeenAt,
    }
  }

  /** Constant-time comparison of a presented nonce with the stored hash. */
  nonceMatches(nonce: string | undefined): boolean {
    if (typeof nonce !== 'string' || nonce === '') return false
    return timingSafeEqual(hashNonce(nonce), this.#nonceHash)
  }

  // Keeps util.inspect output the same as the JSON form.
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
  if (typeof input.signInNonce !== 'string' || input.signInNonce === '') {
    throw new Error('A sign-in record needs a sign-in nonce')
  }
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
  signInNonce?: string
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
    record.authTime !== claims.authTime ||
    !record.nonceMatches(claims.signInNonce)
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

/**
 * Slide the record's idle expiry when next-auth re-issues the session cookie
 * (review of PR #832). next-auth gives the cookie a fresh expiry on every
 * `/api/auth/session` call (the client refetches it when the tab regains focus)
 * and every `getServerSession`, and runs the `jwt` callback each time. Without
 * this, a cookie extended only that way outlived its record, and the next API
 * call failed as `no_sign_in_record` with an alert. The record slides only for
 * a cookie that fully matches it, nonce included, so a forged cookie cannot keep
 * a record alive. Returns whether the record was refreshed.
 */
export function refreshSignInRecord(claims: SessionClaims, now: number = Date.now()): boolean {
  const match = matchSignInRecord(claims, now)
  if (match.ok === false) return false
  touchSignInRecord(match.record.sessionId, now)
  return true
}

/** Delete a record (sign-out). Returns whether one existed. */
export function deleteSignInRecord(sessionId?: string): boolean {
  return sessionId ? store().delete(sessionId) : false
}

export function signInRecordCount(): number {
  return store().size
}

/** Test support only. */
export function clearSignInRecordsForTest(): void {
  store().clear()
}

// ---------------------------------------------------------------------------
// The per-request check (IGDD-4081, Decisions 3 to 7)
// ---------------------------------------------------------------------------

export type InvalidSubtype =
  | 'missing_okta_markers'
  | 'no_bound_key'
  | 'no_sign_in_record'
  | 'sign_in_record_mismatch'

/**
 * What the cookie says about itself. Claimed, never verified, for the log only.
 * The sign-in nonce is deliberately absent: it must never reach a log.
 */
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
      subtype: InvalidSubtype
      failedChecks: string[]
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
 * Order: bound key and markers (cheap, no lookup), then the sign-in record.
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
      signInNonce: str(token?.signInNonce) ?? undefined,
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

  touchSignInRecord(match.record.sessionId, now)
  return { status: 'verified', boundKey }
}
