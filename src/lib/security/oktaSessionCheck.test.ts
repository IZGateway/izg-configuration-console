/**
 * @jest-environment node
 */
jest.unmock('./oktaSessionCheck')
import {
  clearSignInRecordsForTest,
  createSignInRecord,
  deleteSignInRecord,
  idleExpiryMs,
  matchSignInRecord,
  newSignInNonce,
  refreshSignInRecord,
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
  signInNonce: 'nonce-test-value-1',
  ...extra,
})

const claims = (extra: object = {}) => ({
  sessionId: 'session-1',
  sub: '00uABC',
  oktaJti: 'ID.xyz',
  authTime: 1782408092,
  signInNonce: 'nonce-test-value-1',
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

  it.each([
    ['a different nonce', { signInNonce: 'nonce-other' }],
    ['no nonce', { signInNonce: undefined }],
    ['an empty nonce', { signInNonce: '' }],
  ])('reports a mismatch for a cookie with %s', (_name, change) => {
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(claims(change), T0)).toEqual({
      ok: false,
      reason: 'sign_in_record_mismatch',
    })
  })

  it('rejects a cookie built from every value the logs carry, without the nonce (PR #832 review)', () => {
    // sessionId, sub, jti and authTime all appear on routine log lines. Someone
    // with the signing secret and the logs can copy all four; only the nonce,
    // which is never logged, stops them.
    const { signInNonce: _nonce, ...loggedValues } = claims()
    createSignInRecord(input(), T0)
    expect(matchSignInRecord(loggedValues, T0).ok).toBe(false)
  })

  it('refuses to create a record without a nonce', () => {
    expect(() => createSignInRecord(input({ signInNonce: undefined }), T0)).toThrow(
      'needs a sign-in nonce'
    )
    expect(() => createSignInRecord(input({ signInNonce: '' }), T0)).toThrow()
    expect(signInRecordCount()).toBe(0)
  })

  it('never exposes the nonce or its hash through JSON or inspect', () => {
    const { createHash } = require('node:crypto')
    const nonce = 'nonce-test-value-1'
    const hashHex = createHash('sha256').update(nonce).digest('hex')
    const hashB64 = createHash('sha256').update(nonce).digest('base64')
    const record = createSignInRecord(input(), T0)
    const printed = [
      JSON.stringify(record),
      require('node:util').inspect(record, { depth: 5 }),
      JSON.stringify(Object.entries(record)),
    ].join('\n')
    for (const secret of [nonce, hashHex, hashB64]) {
      expect(printed).not.toContain(secret)
    }
  })

  it('creates a different nonce each time', () => {
    const seen = new Set(Array.from({ length: 50 }, () => newSignInNonce()))
    expect(seen.size).toBe(50)
    for (const nonce of seen) expect(nonce).toMatch(/^[A-Za-z0-9_-]{43}$/)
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

  describe('refreshSignInRecord (review of PR #832)', () => {
    it('slides the expiry for a cookie that fully matches', () => {
      createSignInRecord(input(), T0)
      expect(refreshSignInRecord(claims(), T0 + 20 * MINUTE)).toBe(true)
      expect(matchSignInRecord(claims(), T0 + 40 * MINUTE).ok).toBe(true)
    })

    it.each([
      ['a wrong nonce', { signInNonce: 'nonce-other' }],
      ['no nonce', { signInNonce: undefined }],
      ['a different subject', { sub: '00uOTHER' }],
      ['an unknown session', { sessionId: 'forged' }],
    ])('does not slide the expiry for a cookie with %s', (_name, change) => {
      createSignInRecord(input(), T0)
      expect(refreshSignInRecord(claims(change), T0 + 20 * MINUTE)).toBe(false)
      expect(matchSignInRecord(claims(), T0 + 40 * MINUTE).ok).toBe(false)
    })

    it('does not revive a record that has already expired', () => {
      createSignInRecord(input(), T0)
      expect(refreshSignInRecord(claims(), T0 + 31 * MINUTE)).toBe(false)
      expect(signInRecordCount()).toBe(0)
    })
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
    it('defaults the idle expiry to 30 minutes', () => {
      expect(idleExpiryMs()).toBe(30 * MINUTE)
    })

    it('reads the idle expiry from the environment', () => {
      process.env.SESSION_RECORD_IDLE_MINUTES = '5'
      expect(idleExpiryMs()).toBe(5 * MINUTE)
    })

    it.each(['0', '-3', 'abc', ''])('ignores the invalid value "%s"', (value) => {
      process.env.SESSION_RECORD_IDLE_MINUTES = value
      expect(idleExpiryMs()).toBe(30 * MINUTE)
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
