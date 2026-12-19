/**
 * The Okta `userinfo` call used to confirm a user (IGDD-4081).
 *
 * It is used twice: at sign-in (the user is refused if Okta cannot confirm
 * them) and when a sign-in record is rechecked. Both use the same rules, so the
 * outcome is one of three, never an exception:
 *
 * - `ok`: Okta answered 200 with a JSON body.
 * - `invalid`: Okta answered 401 or 403 (token revoked, user deactivated). Not
 *   retried: the answer will not change.
 * - `unreachable`: network error, timeout, 5xx, 429, or any answer this code
 *   does not understand. Retried. A caller that still gets `unreachable` fails
 *   closed but does not conclude the user is invalid.
 *
 * The access token is only ever placed in the Authorization header. It is never
 * logged, and neither is the response body.
 */

export type UserinfoResult =
  | { kind: 'ok'; data: unknown }
  | { kind: 'invalid'; status: number }
  | { kind: 'unreachable'; reason: string; status?: number }

const numberFromEnv = (name: string, fallback: number): number => {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

export const verifyTimeoutMs = (): number =>
  numberFromEnv('OKTA_VERIFY_TIMEOUT_MS', 2000) || 2000
export const verifyRetries = (): number =>
  Math.floor(numberFromEnv('OKTA_VERIFY_RETRIES', 2))
export const verifyRetryDelayMs = (): number =>
  numberFromEnv('OKTA_VERIFY_RETRY_DELAY_MS', 200)

export const userinfoEndpoint = (): string =>
  `${process.env.NEXT_PUBLIC_OKTA_ISSUER}/oauth2/v1/userinfo`

const sleep = (ms: number) =>
  ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve()

async function attemptOnce(accessToken: string): Promise<UserinfoResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), verifyTimeoutMs())
  try {
    const response = await fetch(userinfoEndpoint(), {
      headers: { Authorization: 'Bearer ' + accessToken },
      signal: controller.signal,
    })
    if (response.ok) {
      try {
        const data = await response.json()
        // A 200 only counts as confirmation if it names a user. `{}` or `null`
        // confirms nothing, and would otherwise let a recheck pass.
        const sub = (data as { sub?: unknown } | null)?.sub
        if (typeof sub !== 'string' || sub === '') {
          return { kind: 'unreachable', reason: 'no_subject', status: response.status }
        }
        return { kind: 'ok', data }
      } catch {
        return { kind: 'unreachable', reason: 'unreadable_response', status: response.status }
      }
    }
    if (response.status === 401 || response.status === 403) {
      return { kind: 'invalid', status: response.status }
    }
    return { kind: 'unreachable', reason: 'http_' + response.status, status: response.status }
  } catch (error) {
    const aborted = (error as Error)?.name === 'AbortError'
    return { kind: 'unreachable', reason: aborted ? 'timeout' : 'network_error' }
  } finally {
    clearTimeout(timer)
  }
}

/** Call `userinfo` with the configured timeout, retries, and pause. */
export async function callOktaUserinfo(accessToken: string): Promise<UserinfoResult> {
  const attempts = 1 + verifyRetries()
  let result: UserinfoResult = { kind: 'unreachable', reason: 'not_attempted' }
  for (let attempt = 1; attempt <= attempts; attempt++) {
    result = await attemptOnce(accessToken)
    if (result.kind !== 'unreachable') return result
    if (attempt < attempts) await sleep(verifyRetryDelayMs())
  }
  return result
}
