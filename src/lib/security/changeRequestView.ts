import { AuthzSubject } from './authzsubject'
import { can } from './policy'

/**
 * Removes any password from the requested and current connection settings.
 * The repository puts the pending password on `requested.password` because
 * deploy and the connection test need it, and `EncryptedRepository` does not
 * decrypt it on this path. So it is ciphertext where field encryption is on
 * and plaintext where `DB_ENCRYPTION_KEYNAME` is unset. No browser code needs
 * it: the page reads `isPasswordDifferent` and shows a mask (IGDD-4128).
 */
function withoutPasswords<T>(changeRequest: T): T {
  const { requested, current } = changeRequest as {
    requested?: Record<string, unknown> | null
    current?: Record<string, unknown> | null
  }
  const strip = (settings?: Record<string, unknown> | null) => {
    if (!settings || typeof settings !== 'object') return settings
    const { password: _password, ...rest } = settings
    return rest
  }
  const result = { ...changeRequest } as Record<string, unknown>
  if ('requested' in result) result.requested = strip(requested)
  if ('current' in result) result.current = strip(current)
  return result as T
}

/**
 * A change request as `subject` may receive it. Its Jira ticket id is removed
 * unless the subject holds `changerequest.canViewJiraTicket` for the change
 * request's destination (IGDD-3853). Hiding the ticket link on the page is
 * not enough, because the record itself reaches the browser. The pending
 * password is removed for every subject (IGDD-4128); `isPasswordDifferent`
 * says whether there is one.
 *
 * `isDraft` stays: it is how the page tells a draft from a submitted change
 * request without the ticket id.
 */
export function changeRequestFor<T extends { destId?: string; jiraId?: unknown }>(
  subject: AuthzSubject,
  changeRequest: T | null | undefined
): T | Omit<T, 'jiraId'> | null | undefined {
  if (!changeRequest) return changeRequest
  const safe = withoutPasswords(changeRequest)
  if (can(subject, 'changerequest', 'canViewJiraTicket', changeRequest.destId).allowed) {
    return safe
  }
  const { jiraId: _ticket, ...withoutTicket } = safe
  return withoutTicket
}
