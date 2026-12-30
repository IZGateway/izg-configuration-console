import logger from '../../../logger'

/**
 * Events for the deploy route's approval check (IGDD-4081, Decision 12).
 *
 * `DeployRefused` (error) is what the help desk alert matches; it is logged when
 * the change request has no approved Jira ticket. `DeployUnconfirmed` (warn) is
 * logged when approval could not be read from Jira, so a Jira outage does not
 * page the team as a bypass attempt. A field that does not apply is an explicit
 * `null`, never omitted.
 */
export type DeployRefusalReason =
  | 'no_ticket'
  | 'not_approved'
  | 'ticket_not_found'
  | 'change_request_not_found'
  | 'destination_not_permitted'

export interface DeployFacts {
  changeRequestId: number | null
  jiraId: string | null
  jiraStatus: string | null
  destId: string | null
  destinationType: string | null
  user: string | null
  sourceIp: string | null
  forwardedFor: string | null
  userAgent: string | null
}

const header = (value: string | string[] | undefined): string | null =>
  Array.isArray(value) ? value.join(', ') : value ?? null

/** The request-derived fields every deploy event carries. */
export function deployRequestFacts(
  req: {
    headers: Record<string, string | string[] | undefined>
    socket?: { remoteAddress?: string }
  },
  user: string | null | undefined
): Pick<DeployFacts, 'user' | 'sourceIp' | 'forwardedFor' | 'userAgent'> {
  return {
    user: user ?? null,
    sourceIp: req.socket?.remoteAddress ?? null,
    forwardedFor: header(req.headers['x-forwarded-for']),
    userAgent: header(req.headers['user-agent']),
  }
}

export function logDeployRefused(
  reason: DeployRefusalReason,
  facts: DeployFacts
): void {
  logger.error(`Deploy refused: ${reason}`, {
    eventType: 'DeployRefused',
    reason,
    deniedAt: 'api',
    ...facts,
  })
}

export function logDeployUnconfirmed(
  reason: 'credential_refused' | 'unreachable',
  facts: DeployFacts
): void {
  logger.warn('Deploy not confirmed: Jira could not be reached', {
    eventType: 'DeployUnconfirmed',
    reason,
    deniedAt: 'api',
    ...facts,
  })
}
