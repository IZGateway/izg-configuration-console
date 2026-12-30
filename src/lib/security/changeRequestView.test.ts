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

  // IGDD-4128: the pending password is removed for every role.
  describe('pending password', () => {
    const withPassword = {
      ...record,
      isPasswordDifferent: true,
      requested: { username: 'new-user', password: 'synthetic-secret' },
      current: { username: 'old-user', password: 'synthetic-current' },
    }

    it.each<CcRole>([
      'IZG Security',
      'IZG Operations',
      'IZG Support',
      'Jurisdiction Security',
      'Jurisdiction Operations',
      'Jurisdiction Support',
      'IZG Program',
    ])('removes it for %s and keeps isPasswordDifferent', (role) => {
      const view = changeRequestFor(subject([role], ['az']), withPassword) as any
      expect(view.requested).toEqual({ username: 'new-user' })
      expect(view.current).toEqual({ username: 'old-user' })
      expect(view.isPasswordDifferent).toBe(true)
    })

    it('does not change the record it was given', () => {
      changeRequestFor(subject(['IZG Security']), withPassword)
      expect(withPassword.requested.password).toBe('synthetic-secret')
      expect(withPassword.current.password).toBe('synthetic-current')
    })

    it('leaves a record without settings as it was', () => {
      expect(changeRequestFor(subject(['IZG Security']), record)).toEqual(record)
    })
  })

  it('passes a missing record through', () => {
    expect(changeRequestFor(subject(['IZG Security']), null)).toBeNull()
    expect(changeRequestFor(subject([]), undefined)).toBeUndefined()
  })
})
