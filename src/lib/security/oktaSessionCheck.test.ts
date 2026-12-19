/**
 * @jest-environment node
 */
jest.unmock('./oktaSessionCheck')
import { inspect } from 'util'
import {
  clearSignInRecordsForTest,
  createSignInRecord,
  deleteSignInRecord,
  idleExpiryMs,
  matchSignInRecord,
  recheckIntervalMs,
  signInRecordCount,
  touchSignInRecord,
} from './oktaSessionCheck'

const MINUTE = 60 * 1000
const T0 = 1_800_000_000_000

const input = (extra: object = {}) => ({
  sessionId: 'session-1',
  sub: '00uABC',
  oktaJti: 'ID.xyz',
  authTime: 1782408092,
  accessToken: 'secret-access-token',
  ...extra,
})

const claims = (extra: object = {}) => ({
  sessionId: 'session-1',
  sub: '00uABC',
  oktaJti: 'ID.xyz',
  authTime: 1782408092,
  ...extra,
})

describe('sign-in records (IGDD-4081)', () => {
  beforeEach(() => {
    clearSignInRecordsForTest()
    delete process.env.SESSION_RECORD_IDLE_MINUTES
    delete process.env.OKTA_RECHECK_INTERVAL_MINUTES
  })

  it('matches a cookie whose claims equal the record', () => {
    createSignInRecord(input(), T0)
    const result = matchSignInRecord(claims(), T0 + MINUTE)
    expect(result.ok).toBe(true)
  })

  it('reports no record for a session identifier the server never issued', () => {
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(claims({ sessionId: 'forged' }), T0)).toEqual({
      ok: false,
      reason: 'no_sign_in_record',
    })
  })

  it('reports no record when the cookie has no session identifier', () => {
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(claims({ sessionId: undefined }), T0)).toEqual({
      ok: false,
      reason: 'no_sign_in_record',
    })
  })

  it.each([
    ['subject', { sub: '00uOTHER' }],
    ['token reference', { oktaJti: 'ID.other' }],
    ['authentication time', { authTime: 1 }],
  ])('reports a mismatch when the %s differs', (_name, change) => {
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(claims(change), T0)).toEqual({
      ok: false,
      reason: 'sign_in_record_mismatch',
    })
  })

  it('drops an idle record and reports it missing', () => {
    createSignInRecord(input(), T0)
    const result = matchSignInRecord(claims(), T0 + idleExpiryMs())
    expect(result).toEqual({ ok: false, reason: 'no_sign_in_record' })
    expect(signInRecordCount()).toBe(0)
  })

  it('keeps a record that is just inside the idle expiry', () => {
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(claims(), T0 + idleExpiryMs() - 1).ok).toBe(true)
  })

  it('slides the idle expiry when a request is admitted', () => {
    createSignInRecord(input(), T0)
    touchSignInRecord('session-1', T0 + 20 * MINUTE)
    expect(matchSignInRecord(claims(), T0 + 40 * MINUTE).ok).toBe(true)
  })

  it('without a touch the same record has expired', () => {
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(claims(), T0 + 40 * MINUTE).ok).toBe(false)
  })

  it('does not slide a record that has already expired', () => {
    createSignInRecord(input(), T0)
    touchSignInRecord('session-1', T0 + 31 * MINUTE)
    expect(matchSignInRecord(claims(), T0 + 31 * MINUTE + 1).ok).toBe(false)
  })

  it('matching does not slide the expiry by itself', () => {
    createSignInRecord(input(), T0)
    matchSignInRecord(claims(), T0 + 20 * MINUTE)
    expect(matchSignInRecord(claims(), T0 + 40 * MINUTE).ok).toBe(false)
  })

  it('deletes a record, and reports whether one existed', () => {
    createSignInRecord(input(), T0)
    expect(deleteSignInRecord('session-1')).toBe(true)
    expect(deleteSignInRecord('session-1')).toBe(false)
    expect(deleteSignInRecord(undefined)).toBe(false)
    expect(matchSignInRecord(claims(), T0).ok).toBe(false)
  })

  it('sweeps other expired records when a new one is created', () => {
    createSignInRecord(input({ sessionId: 'old' }), T0)
    createSignInRecord(input({ sessionId: 'new' }), T0 + 31 * MINUTE)
    expect(signInRecordCount()).toBe(1)
  })

  it('keeps one session from affecting another', () => {
    createSignInRecord(input({ sessionId: 'a', sub: '00uA' }), T0)
    createSignInRecord(input({ sessionId: 'b', sub: '00uB' }), T0)
    expect(matchSignInRecord(claims({ sessionId: 'a', sub: '00uB' }), T0)).toEqual({
      ok: false,
      reason: 'sign_in_record_mismatch',
    })
    expect(matchSignInRecord(claims({ sessionId: 'b', sub: '00uB' }), T0).ok).toBe(true)
  })

  describe('configuration', () => {
    it('defaults both intervals to 30 minutes', () => {
      expect(idleExpiryMs()).toBe(30 * MINUTE)
      expect(recheckIntervalMs()).toBe(30 * MINUTE)
    })

    it('reads the intervals from the environment', () => {
      process.env.SESSION_RECORD_IDLE_MINUTES = '5'
      process.env.OKTA_RECHECK_INTERVAL_MINUTES = '10'
      expect(idleExpiryMs()).toBe(5 * MINUTE)
      expect(recheckIntervalMs()).toBe(10 * MINUTE)
    })

    it.each(['0', '-3', 'abc', ''])('ignores the invalid value "%s"', (value) => {
      process.env.SESSION_RECORD_IDLE_MINUTES = value
      expect(idleExpiryMs()).toBe(30 * MINUTE)
    })
  })

  describe('the access token stays in memory', () => {
    it('is available to the recheck through the accessor', () => {
      const record = createSignInRecord(input(), T0)
      expect(record.accessToken()).toBe('secret-access-token')
    })

    it('is absent from JSON, inspect, and string output of the record', () => {
      const record = createSignInRecord(input(), T0)
      expect(JSON.stringify(record)).not.toContain('secret-access-token')
      expect(inspect(record)).not.toContain('secret-access-token')
      expect(inspect({ nested: record }, { depth: 5 })).not.toContain('secret-access-token')
      expect(JSON.stringify({ ...record })).not.toContain('secret-access-token')
    })
  })

  describe('sharing across module copies', () => {
    it('is visible to a second copy of the module, because the store is on globalThis', () => {
      let created: typeof import('./oktaSessionCheck') | undefined
      let other: typeof import('./oktaSessionCheck') | undefined
      jest.isolateModules(() => {
        created = require('./oktaSessionCheck')
      })
      jest.isolateModules(() => {
        other = require('./oktaSessionCheck')
      })
      expect(created).not.toBe(other)

      created!.createSignInRecord(input(), T0)
      expect(other!.matchSignInRecord(claims(), T0).ok).toBe(true)
    })
  })
})
