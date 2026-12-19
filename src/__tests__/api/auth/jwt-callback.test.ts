/**
 * @jest-environment node
 */
import { authOptions } from '../../../pages/api/auth/[...nextauth]'
import logger from '../../../../logger'
import {
  clearSignInRecordsForTest,
  matchSignInRecord,
  signInRecordCount,
} from '../../../lib/security/oktaSessionCheck'

const makeIdToken = (payload: object) =>
  'header.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.sig'

const jwt = (args: any) => (authOptions.callbacks as any).jwt(args)

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

describe('next-auth jwt callback — audit session identity (IGDD-2223)', () => {
  const realFetch = global.fetch

  beforeEach(() => {
    // The callback fetches Okta /userinfo on sign-in; stub it so no real
    // network call happens. Sign-in now requires userinfo to succeed (IGDD-4081),
    // so the default stub confirms the user.
    clearSignInRecordsForTest()
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ sub: '00uABC' }),
    }) as any
  })

  afterEach(() => {
    global.fetch = realFetch
    jest.restoreAllMocks()
  })

  it('generates sessionId, captures authTime + jti, and logs one Session established record', async () => {
    const logSpy = jest.spyOn(logger, 'info')
    const account = {
      providerAccountId: '00uABC',
      id_token: makeIdToken({ auth_time: 1782408092, jti: 'ID.xyz' }),
      provider: 'okta',
      access_token: 'tok',
    }
    const token = await jwt({
      token: {},
      account,
      profile: {
        id: 'pid',
        name: 'Austin Moody',
        email: 'amoody@example.com',
        groups: ['izg-ops'],
      },
    })

    expect(token.sessionId).toMatch(UUID_RE)
    expect(token.authTime).toBe(1782408092)
    expect(token.oktaJti).toBe('ID.xyz')

    const calls = logSpy.mock.calls as unknown as Array<[string, any]>
    const established = calls.filter((c) => c[0] === 'Session established')
    expect(established).toHaveLength(1)
    const meta = established[0]?.[1]
    expect(meta.sessionUser.sessionId).toBe(token.sessionId)
    expect(meta.sessionUser.jti).toBe('ID.xyz')
    expect(meta.sessionUser.userId).toBe('00uABC')
    expect(meta.groups).toEqual(['izg-ops'])
    // The snapshot records the FULL role set, not a single role: permissions are
    // a union across held roles, so logging one would make "which role
    // authorized this?" unanswerable after the fact. `izg-ops` is not a mapped
    // group name, so it resolves to no roles — the point here is that the field
    // is present and is an array.
    expect('roles' in meta).toBe(true)
    expect(Array.isArray(meta.roles)).toBe(true)
    expect('role' in meta).toBe(false)
  })

  it('merges groups from profile, id_token, access_token and userinfo', async () => {
    const encode = (payload: unknown) =>
      Buffer.from(JSON.stringify(payload)).toString('base64url')

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sub: '00uABC',
        jurisdictions: ['AZ'],
        groups: ['Jurisdiction Support'],
      }),
    }) as unknown as typeof fetch

    const token = await jwt({
      token: {},
      account: {
        providerAccountId: '00uABC',
        id_token: `h.${encode({ auth_time: 1, jti: 'ID.x', groups: ['IZG Support'] })}.s`,
        provider: 'okta',
        access_token: `h.${encode({ groups: ['Jurisdiction Operations'] })}.s`,
      },
      profile: { id: 'pid', groups: ['IZG Operations'] },
    })

    // One group from each of the four sources must survive the union.
    expect([...token.groups].sort()).toEqual([
      'IZG Operations',
      'IZG Support',
      'Jurisdiction Operations',
      'Jurisdiction Support',
    ])
    // Jurisdictions still resolve, and are lowercased.
    expect(token.jurisdictions).toEqual(['az'])
  })

  it('preserves an existing sessionId on subsequent calls without account', async () => {
    const token = await jwt({
      token: { sessionId: 'existing-id', authTime: 123, oktaJti: 'ID.k' },
    })
    expect(token.sessionId).toBe('existing-id')
    expect(token.authTime).toBe(123)
    expect(token.oktaJti).toBe('ID.k')
  })

  it('still sets sessionId and does not throw when id_token is malformed', async () => {
    const account = {
      providerAccountId: '00uABC',
      id_token: 'not-a-jwt',
      provider: 'okta',
      access_token: 'tok',
    }
    const token = await jwt({
      token: {},
      account,
      profile: { id: 'pid', groups: [] },
    })
    expect(token.sessionId).toMatch(UUID_RE)
    expect(token.authTime).toBeUndefined()
    expect(token.oktaJti).toBeUndefined()
  })
})

describe('next-auth sign-in record (IGDD-4081)', () => {
  const realFetch = global.fetch
  const nowSec = () => Math.floor(Date.now() / 1000)

  const account = (extra: object = {}) => ({
    providerAccountId: '00uABC',
    id_token: makeIdToken({ auth_time: 1782408092, jti: 'ID.xyz' }),
    provider: 'okta',
    access_token: 'secret-access-token',
    expires_at: nowSec() + 3600,
    ...extra,
  })
  const profile = { id: 'pid', name: 'Test User', email: 'u@example.com', groups: [] }

  beforeEach(() => {
    clearSignInRecordsForTest()
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ sub: '00uABC' }),
    }) as any
  })

  afterEach(() => {
    global.fetch = realFetch
    jest.restoreAllMocks()
  })

  it('creates a record at sign-in that matches the cookie it just minted', async () => {
    const token = await jwt({ token: {}, account: account(), profile })

    const match = matchSignInRecord({
      sessionId: token.sessionId,
      sub: token.sub,
      oktaJti: token.oktaJti,
      authTime: token.authTime,
      signInNonce: token.signInNonce,
    })
    expect(match.ok).toBe(true)
    expect(signInRecordCount()).toBe(1)
  })

  it('puts a fresh sign-in nonce in the cookie, and never in the Session established log', async () => {
    const logSpy = jest.spyOn(logger, 'info')
    const first = await jwt({ token: {}, account: account(), profile })
    const second = await jwt({ token: {}, account: account(), profile })
    expect(first.signInNonce).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(second.signInNonce).not.toBe(first.signInNonce)
    const logged = JSON.stringify(logSpy.mock.calls)
    expect(logged).not.toContain(first.signInNonce)
    expect(logged).not.toContain(second.signInNonce)
  })

  it('does not match the record for a cookie that lacks the nonce', async () => {
    const token = await jwt({ token: {}, account: account(), profile })
    expect(
      matchSignInRecord({
        sessionId: token.sessionId,
        sub: token.sub,
        oktaJti: token.oktaJti,
        authTime: token.authTime,
      })
    ).toEqual({ ok: false, reason: 'sign_in_record_mismatch' })
  })

  it('keeps the nonce on later calls without an account', async () => {
    const token = await jwt({ token: { sessionId: 'existing-id', signInNonce: 'n-1' } })
    expect(token.signInNonce).toBe('n-1')
  })

  it('does not put the Okta access token in the cookie', async () => {
    const token = await jwt({ token: {}, account: account(), profile })
    expect(JSON.stringify(token)).not.toContain('secret-access-token')
  })

  it('refuses sign-in when userinfo is about a different user', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ sub: '00uSOMEONEELSE', groups: ['IZG Operations'] }),
    }) as any

    const token: any = {}
    await expect(
      (authOptions as any).callbacks.jwt({
        token,
        account: { provider: 'okta', providerAccountId: '00uABC', access_token: 'at' },
        profile: { id: 'p1' },
      })
    ).rejects.toThrow('Sign-in refused')
    expect(signInRecordCount()).toBe(0)
  })

  it('refuses sign-in, with no session identifier and no record, when userinfo answers an error', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({}),
    }) as any

    await expect(
      jwt({ token: {}, account: account(), profile })
    ).rejects.toThrow('Sign-in refused')
    expect(signInRecordCount()).toBe(0)
  })

  it('refuses sign-in, with no record, when the userinfo call throws', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down')) as any

    await expect(
      jwt({ token: {}, account: account(), profile })
    ).rejects.toThrow('Sign-in refused')
    expect(signInRecordCount()).toBe(0)
  })

  it('does not create a record on a later call without an account', async () => {
    await jwt({ token: { sessionId: 'existing-id', sub: '00uABC' } })
    expect(signInRecordCount()).toBe(0)
  })

  it('deletes the record when the user signs out', async () => {
    const token = await jwt({ token: {}, account: account(), profile })
    expect(signInRecordCount()).toBe(1)

    await (authOptions as any).events.signOut({ token })

    expect(signInRecordCount()).toBe(0)
    expect(
      matchSignInRecord({ sessionId: token.sessionId, sub: token.sub })
    ).toEqual({ ok: false, reason: 'no_sign_in_record' })
  })

  it('slides the record when next-auth re-issues the cookie, so the cookie cannot outlive it (review of PR #832)', async () => {
    // Sign in at t=0; at t=20m the tab regains focus and /api/auth/session
    // re-issues the cookie (jwt callback, no account); at t=35m an API call
    // arrives. Before the fix the record had idled since t=0 and was gone.
    const MINUTE = 60 * 1000
    const t0 = 1_800_000_000_000
    const now = jest.spyOn(Date, 'now').mockReturnValue(t0)
    const token = await jwt({ token: {}, account: account(), profile })

    now.mockReturnValue(t0 + 20 * MINUTE)
    await jwt({ token: { ...token } })

    const claims = {
      sessionId: token.sessionId,
      sub: token.sub,
      oktaJti: token.oktaJti,
      authTime: token.authTime,
      signInNonce: token.signInNonce,
    }
    expect(matchSignInRecord(claims, t0 + 35 * MINUTE).ok).toBe(true)
    // Without further activity it still ends 30 minutes after the last re-issue.
    expect(matchSignInRecord(claims, t0 + 50 * MINUTE).ok).toBe(false)
  })

  it('does not slide the record for a re-issued cookie with the wrong nonce', async () => {
    const MINUTE = 60 * 1000
    const t0 = 1_800_000_000_000
    const now = jest.spyOn(Date, 'now').mockReturnValue(t0)
    const token = await jwt({ token: {}, account: account(), profile })

    now.mockReturnValue(t0 + 20 * MINUTE)
    await jwt({ token: { ...token, signInNonce: 'forged' } })

    expect(
      matchSignInRecord(
        {
          sessionId: token.sessionId,
          sub: token.sub,
          oktaJti: token.oktaJti,
          authTime: token.authTime,
          signInNonce: token.signInNonce,
        },
        t0 + 35 * MINUTE
      ).ok
    ).toBe(false)
  })

  it('tolerates a sign-out with no token', async () => {
    await expect((authOptions as any).events.signOut({})).resolves.toBeUndefined()
  })
})
