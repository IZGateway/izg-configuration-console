/**
 * @jest-environment node
 *
 * IGDD-3853: the change request record reaches the browser, so the Jira
 * ticket id is removed for roles without changerequest.canViewJiraTicket.
 */
import { changeRequestFor } from './changeRequestView'
import type { AuthzSubject } from './authzsubject'
import type { CcRole } from './rolemapping'

const subject = (roles: CcRole[], jurisdictions: string[] = []): AuthzSubject => ({
  roles,
  jurisdictions,
})

const record = { id: 1, destId: 'az', jiraId: 'CCT-1', isDraft: false }

describe('changeRequestFor', () => {
  it.each<CcRole>(['IZG Security', 'IZG Operations', 'IZG Support'])(
    'keeps the ticket id for %s',
    (role) => {
      expect(changeRequestFor(subject([role]), record)).toEqual(record)
    }
  )

  it.each<CcRole>([
    'Jurisdiction Security',
    'Jurisdiction Operations',
    'Jurisdiction Support',
    'IZG Program',
  ])('removes the ticket id for %s and keeps the rest', (role) => {
    expect(changeRequestFor(subject([role], ['az']), record)).toEqual({
      id: 1,
      destId: 'az',
      isDraft: false,
    })
  })

  it('removes it for a role with no roles at all', () => {
    expect(changeRequestFor(subject([]), record)).not.toHaveProperty('jiraId')
  })

  it('passes a missing record through', () => {
    expect(changeRequestFor(subject(['IZG Security']), null)).toBeNull()
    expect(changeRequestFor(subject([]), undefined)).toBeUndefined()
  })
})
