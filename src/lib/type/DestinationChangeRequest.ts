import { DbAudit } from './DbAudit'
import { DestinationConnectionSettings } from './DestinationConnectionSettings'
import { DestinationType } from './DestinationType'
import { Jurisdiction } from './Jurisdiction'

export interface DestinationChangeRequest extends DbAudit {
  id: number
  destId: string
  destType: DestinationType
  jurisdiction?: Jurisdiction
  jiraId: string
  requestedAt: Date
  requestedBy: string
  scheduledAt?: Date | null
  isAsap?: boolean
  isDraft: boolean
  isPasswordDifferent?: boolean
  /**
   * A random id the browser generates for one submission and the server
   * stores with the ticket it raises (IGDD-3853). After a slow response the
   * Edit page waits for its own id, which tells a new change request from one
   * that existed before. A reschedule or key rotation keeps it. It carries no
   * information, unlike the Jira ticket id, which not every role may see.
   */
  submissionId?: string | null
  current?: DestinationConnectionSettings
  requested: DestinationConnectionSettings
}
