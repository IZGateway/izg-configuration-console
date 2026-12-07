import { AuthzSubject } from './authzsubject'
import { can } from './policy'

/**
 * A change request as `subject` may receive it: without its Jira ticket id
 * unless the subject holds `changerequest.canViewJiraTicket` for the change
 * request's destination (IGDD-3853). Hiding the ticket link on the page is
 * not enough, because the record itself reaches the browser.
 *
 * `isDraft` stays: it is how the page tells a draft from a submitted change
 * request without the ticket id.
 */
export function changeRequestFor<T extends { destId?: string; jiraId?: unknown }>(
  subject: AuthzSubject,
  changeRequest: T | null | undefined
): T | Omit<T, 'jiraId'> | null | undefined {
  if (!changeRequest) return changeRequest
  if (can(subject, 'changerequest', 'canViewJiraTicket', changeRequest.destId).allowed) {
    return changeRequest
  }
  const { jiraId: _ticket, ...withoutTicket } = changeRequest
  return withoutTicket
}
