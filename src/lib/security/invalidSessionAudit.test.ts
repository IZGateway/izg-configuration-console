/**
 * @jest-environment node
 */
jest.mock('../../../logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}))

import logger from '../../../logger'
import {
  describeClaimedSession,
  logInvalidSession,
  logOktaUnreachable,
} from './invalidSessionAudit'
import type { InvalidSubtype } from './oktaSessionCheck'

const facts = { url: '/api/x?a=1', method: 'POST', deniedAt: 'api' as const }
const claimed = { name: 'N', email: 'e@x', sub: '00uAAAAAAAAAAAA', sessionId: 's', jti: 'j', authTime: 5 }

beforeEach(() => jest.clearAllMocks())

describe('InvalidSession event', () => {
  const subtypes: InvalidSubtype[] = [
    'user_not_active',
    'session_ended',
    'missing_okta_markers',
    'no_bound_key',
    'no_sign_in_record',
    'sign_in_record_mismatch',
  ]
  it.each(subtypes)('carries subtype %s', (subtype) => {
    logInvalidSession(facts, { subtype, failedChecks: ['x'], boundKey: 'present', claimed })
    const [message, meta] = (logger.error as jest.Mock).mock.calls[0]
    expect(message).toBe('Invalid session: request rejected')
    expect(meta.eventType).toBe('InvalidSession')
    expect(meta.subtype).toBe(subtype)
  })

  it('always carries subtype, with null when undetermined, and explicit nulls', () => {
    logInvalidSession(
      { deniedAt: 'page' },
      { subtype: null, failedChecks: [], boundKey: 'absent', claimed: {} }
    )
    const meta = (logger.error as jest.Mock).mock.calls[0][1]
    expect(meta).toHaveProperty('subtype', null)
    expect(meta).toMatchObject({
      method: null,
      sourceIp: null,
      forwardedFor: null,
      userAgent: null,
      boundKey: 'absent',
      deniedAt: 'page',
    })
    expect(meta.claimedSession).toMatchObject({ name: null, authTime: null, truncated: [] })
    expect(meta.sessionUser).toBeUndefined()
  })

  it('sends the url as an ECS object, not a string', () => {
    logInvalidSession(facts, { subtype: null, failedChecks: [], boundKey: 'present', claimed })
    expect(typeof (logger.error as jest.Mock).mock.calls[0][1].url).toBe('object')
  })
})

describe('OktaUnreachable event', () => {
  it('is a warning with its own event name', () => {
    logOktaUnreachable(facts, { reason: 'timeout', boundKey: 'present', claimed })
    expect(logger.error).not.toHaveBeenCalled()
    const [message, meta] = (logger.warn as jest.Mock).mock.calls[0]
    expect(message).toBe('Okta unreachable: session not verified')
    expect(meta).toMatchObject({ eventType: 'OktaUnreachable', reason: 'timeout' })
  })
})

describe('describeClaimedSession', () => {
  it('escapes control characters and line breaks', () => {
    const out = describeClaimedSession({ name: 'a\nb\u0007c\u2028d' })
    expect(out.name).toBe('a\\nb\\u0007c\\u2028d')
  })
  it('truncates to 256 characters and lists the field', () => {
    const out = describeClaimedSession({ email: 'e'.repeat(300), name: 'ok' })
    expect((out.email as string).length).toBe(256)
    expect(out.truncated).toEqual(['email'])
  })
})
