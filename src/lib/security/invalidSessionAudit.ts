import logger from '../../../logger'
import { toEcsUrl } from '../utils/ecsUrl'
import type { ClaimedSession, InvalidSubtype } from './oktaSessionCheck'

/**
 * Forensic events for the Okta origin check (IGDD-4081, Decision 7).
 *
 * `InvalidSession` is the event the Elasticsearch watch matches, so every field
 * is stable and always present (`null` when unknown). `OktaUnreachable` has its
 * own name and a lower severity so the alert never fires on an Okta outage.
 *
 * Never logged: the raw session cookie or token. The claimed identity goes only
 * under `claimedSession`, never ECS `user.*` or `sessionUser`, so a claimed
 * value cannot be mistaken for an authenticated user.
 */

/** When this server process started, so a restart burst can be correlated. */
const SERVER_STARTED_AT = new Date().toISOString()

const MAX_CLAIM_LENGTH = 256

/** Escape control characters and line breaks so a hostile value cannot forge log lines. */
const escapeControl = (value: string): string =>
  // eslint-disable-next-line no-control-regex
  value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, (ch) => {
    switch (ch) {
      case '\n':
        return '\\n'
      case '\r':
        return '\\r'
      case '\t':
        return '\\t'
      default:
        return '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')
    }
  })

export interface RequestFacts {
  url?: string
  method?: string
  deniedAt: 'api' | 'page'
  sourceIp?: string | null
  forwardedFor?: string | null
  userAgent?: string | null
}

/** Escape and truncate every claimed value; name the ones that were cut. */
export function describeClaimedSession(claimed: ClaimedSession) {
  const truncated: string[] = []
  const out: Record<string, string | number | null | string[]> = {}
  for (const key of ['name', 'email', 'sub', 'sessionId', 'jti'] as const) {
    const raw = claimed[key]
    if (raw === null || raw === undefined) {
      out[key] = null
      continue
    }
    let text = escapeControl(String(raw))
    if (text.length > MAX_CLAIM_LENGTH) {
      text = text.slice(0, MAX_CLAIM_LENGTH)
      truncated.push(key)
    }
    out[key] = text
  }
  out.authTime = typeof claimed.authTime === 'number' ? claimed.authTime : null
  out.truncated = truncated
  return out
}

const common = (facts: RequestFacts, boundKey: 'present' | 'absent', claimed: ClaimedSession) => ({
  url: toEcsUrl(facts.url),
  method: facts.method ?? null,
  deniedAt: facts.deniedAt,
  sourceIp: facts.sourceIp ?? null,
  forwardedFor: facts.forwardedFor ?? null,
  userAgent: facts.userAgent ?? null,
  boundKey,
  serverStartedAt: SERVER_STARTED_AT,
  claimedSession: describeClaimedSession(claimed),
})

export function logInvalidSession(
  facts: RequestFacts,
  detail: {
    subtype: InvalidSubtype | null
    failedChecks: string[]
    boundKey: 'present' | 'absent'
    claimed: ClaimedSession
  }
): void {
  logger.error('Invalid session: request rejected', {
    eventType: 'InvalidSession',
    subtype: detail.subtype,
    failedChecks: detail.failedChecks,
    ...common(facts, detail.boundKey, detail.claimed),
  })
}

export function logOktaUnreachable(
  facts: RequestFacts,
  detail: { reason: string; boundKey: 'present' | 'absent'; claimed: ClaimedSession }
): void {
  logger.warn('Okta unreachable: session not verified', {
    eventType: 'OktaUnreachable',
    reason: detail.reason,
    ...common(facts, detail.boundKey, detail.claimed),
  })
}

/** Pull the request facts the events need from a Node request. */
export function requestFacts(
  req: {
    url?: string
    method?: string
    headers: Record<string, string | string[] | undefined>
    socket?: { remoteAddress?: string }
  },
  deniedAt: 'api' | 'page',
  urlOverride?: string
): RequestFacts {
  const header = (name: string): string | null => {
    const value = req.headers[name]
    return Array.isArray(value) ? value.join(', ') : value ?? null
  }
  return {
    url: urlOverride ?? req.url,
    method: req.method,
    deniedAt,
    sourceIp: req.socket?.remoteAddress ?? null,
    forwardedFor: header('x-forwarded-for'),
    userAgent: header('user-agent'),
  }
}

/** The one sentence shown to the user and returned by the API (Decision 8). */
export const VERIFICATION_FAILED_MESSAGE =
  "I'm sorry, we could not verify your login credentials to perform this request. If you feel you have reached this message in error, please submit a Help Desk ticket or email support@izgateway.org."
