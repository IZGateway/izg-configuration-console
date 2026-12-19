import axios from 'axios'
import logger from '../../logger'

/**
 * Reads a change request ticket's status from Jira.
 *
 * The deploy route decides whether a change may go live from this answer
 * (IGDD-4081), so the call verifies Jira's TLS certificate (it used to accept
 * any certificate, which would let an on-path attacker answer "Approved"), has
 * a timeout, and tells the cases the caller must treat differently apart:
 *
 * - `ok`: Jira answered 200.
 * - `not_found`: Jira answered 404, there is no such ticket.
 * - `unconfirmable`: Jira could not tell us. Either our own credential was
 *   refused (401 or 403, not retried), or Jira could not be reached (network
 *   error, timeout, 5xx, 429), which is retried first.
 *
 * Never logged: the Authorization header or the response body.
 */
export type JiraStatusResult =
  | { kind: 'ok'; data: JiraIssueStatus; statusName: string | null }
  | { kind: 'not_found' }
  | {
      kind: 'unconfirmable'
      reason: 'credential_refused' | 'unreachable'
      httpStatus?: number
    }

export interface JiraIssueStatus {
  fields?: { status?: { name?: string } }
}

const numberFromEnv = (name: string, fallback: number): number => {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

const sleep = (ms: number) =>
  ms > 0
    ? new Promise<void>((resolve) => setTimeout(resolve, ms))
    : Promise.resolve()

async function attemptOnce(id: string): Promise<JiraStatusResult> {
  const timeout = numberFromEnv('JIRA_VERIFY_TIMEOUT_MS', 2000) || 2000
  try {
    const response = await axios({
      method: 'GET',
      url: `${process.env.JIRA_API_URL}/issue/${encodeURIComponent(
        id
      )}?fields=status`,
      headers: {
        Authorization: 'Basic ' + process.env.JIRA_API_AUTH_BASE64,
        'Content-Type': 'application/json',
      },
      timeout,
      // Judge the status here instead of letting axios throw on it.
      validateStatus: () => true,
    })
    if (response.status >= 200 && response.status < 300) {
      const data = response.data as JiraIssueStatus
      return {
        kind: 'ok',
        data,
        statusName: data?.fields?.status?.name ?? null,
      }
    }
    if (response.status === 404) return { kind: 'not_found' }
    if (response.status === 401 || response.status === 403) {
      return {
        kind: 'unconfirmable',
        reason: 'credential_refused',
        httpStatus: response.status,
      }
    }
    return {
      kind: 'unconfirmable',
      reason: 'unreachable',
      httpStatus: response.status,
    }
  } catch {
    return { kind: 'unconfirmable', reason: 'unreachable' }
  }
}

/** Read the status with the configured timeout, retries, and pause. */
export async function readChangeRequestStatus(
  id: string
): Promise<JiraStatusResult> {
  const attempts = 1 + Math.floor(numberFromEnv('JIRA_VERIFY_RETRIES', 2))
  const delay = numberFromEnv('JIRA_VERIFY_RETRY_DELAY_MS', 200)
  let result: JiraStatusResult = {
    kind: 'unconfirmable',
    reason: 'unreachable',
  }
  for (let attempt = 1; attempt <= attempts; attempt++) {
    result = await attemptOnce(id)
    // Only an unreachable Jira is worth asking again.
    if (!(result.kind === 'unconfirmable' && result.reason === 'unreachable'))
      break
    if (attempt < attempts) await sleep(delay)
  }
  if (result.kind !== 'ok') {
    logger.warn('Jira ticket status could not be read', {
      ticketId: id,
      outcome: result.kind,
      reason: result.kind === 'unconfirmable' ? result.reason : null,
      httpStatus:
        result.kind === 'unconfirmable' ? result.httpStatus ?? null : 404,
    })
  }
  return result
}

/** The Jira response body, or an error. Kept for the status route the UI reads. */
const getChangeRequestStatus = async (id) => {
  const result = await readChangeRequestStatus(String(id))
  if (result.kind === 'ok') return result.data
  throw new Error(
    result.kind === 'not_found'
      ? 'Jira ticket not found'
      : 'Jira ticket status could not be read'
  )
}

export default getChangeRequestStatus
