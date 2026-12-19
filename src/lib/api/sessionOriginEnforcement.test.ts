/**
 * @jest-environment node
 *
 * The Okta origin check as `withMiddleware` enforces it (IGDD-4081): a session
 * the server did not create at an Okta sign-in is refused before any
 * authorization decision, on every route that is not `public`.
 */
jest.unmock('../security/oktaSessionCheck')
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../pages/api/auth/[...nextauth]', () => ({ authOptions: {} }))
jest.mock('../../../logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}))

import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'
import logger from '../../../logger'
import { wrapWithAuthz as withMiddleware } from './api-middleware-helper'
import {
  clearSignInRecordsForTest,
  createSignInRecord,
  recheckIntervalMs,
} from '../security/oktaSessionCheck'
import { buildRequestContext } from '../requestContext'

const SUB = '00uAbCdEfGhIjKlMnOpQ'
const goodToken = {
  sub: SUB,
  sessionId: 'sess-1',
  oktaJti: 'ID.abc',
  authTime: 1782408092,
  boundPublicKey: { kty: 'EC' },
}
const goodSession = {
  user: { name: 'Pat Real', email: 'pat@example.com', roles: ['IZG Operations'] },
}

const reqRes = (url = '/api/thing') => {
  const req: any = {
    method: 'GET',
    url,
    headers: { 'x-forwarded-for': '203.0.113.9', 'user-agent': 'jest' },
    query: {},
    socket: { remoteAddress: '10.0.0.5' },
  }
  const res: any = {
    statusCode: 0,
    body: undefined,
    status: jest.fn((c: number) => {
      res.statusCode = c
      return res
    }),
    json: jest.fn((b: unknown) => {
      res.body = b
      return res
    }),
    send: jest.fn((b: unknown) => {
      res.body = b
      return res
    }),
    setHeader: jest.fn(),
  }
  return { req, res }
}

const signIn = (over: Partial<Parameters<typeof createSignInRecord>[0]> = {}, at?: number) =>
  createSignInRecord(
    {
      sessionId: goodToken.sessionId,
      sub: goodToken.sub,
      oktaJti: goodToken.oktaJti,
      authTime: goodToken.authTime,
      accessToken: 'access-token-value',
      ...over,
    },
    at
  )

const fetchMock = jest.fn()
const realFetch = global.fetch
let handlerCalls: number
const handler = jest.fn(async (_req, res) => {
  handlerCalls++
  res.status(200).json({ ok: true })
})
const routeCapability = withMiddleware({
  capability: { page: 'changerequest', capability: 'canDeployChange' },
})(handler)
const routeInHandler = withMiddleware({ inHandler: 'IGDD-0000' })(handler)
const routeSession = withMiddleware({ session: true })(handler)
const routePublic = withMiddleware({ public: 'health' })(handler)

const mockSession = (session: unknown, token: unknown) => {
  ;(getServerSession as jest.Mock).mockResolvedValue(session)
  ;(getToken as jest.Mock).mockResolvedValue(token)
}

const loggedEvent = (fn: jest.Mock) =>
  fn.mock.calls.map((c) => c[1]).find((m) => m && m.eventType)

beforeEach(() => {
  jest.clearAllMocks()
  handlerCalls = 0
  clearSignInRecordsForTest()
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
  process.env.OKTA_VERIFY_RETRY_DELAY_MS = '1'
  process.env.NEXT_PUBLIC_OKTA_ISSUER = 'https://okta.example.test'
  delete process.env.SESSION_RECORD_IDLE_MINUTES
})
afterAll(() => {
  global.fetch = realFetch
})

describe('a session from a real sign-in', () => {
  it('reaches the handler and is not rechecked inside the interval', async () => {
    signIn()
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    await routeSession(req, res)
    expect(handlerCalls).toBe(1)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('carries identity into the request context, including the bound-key flag', async () => {
    signIn()
    mockSession(goodSession, goodToken)
    const ctx = await buildRequestContext(reqRes().req, {} as any, { requireBoundKey: true })
    expect(ctx.userId).toBe(SUB)
    expect(ctx.boundKey).toBe('present')
    expect(ctx.verification?.status).toBe('verified')
  })
})

describe('a session the server did not create', () => {
  it('is refused with 401 when no sign-in record exists, and logs the event', async () => {
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    await routeCapability(req, res)
    expect(res.statusCode).toBe(401)
    expect(res.body).toBe('unauthorized')
    expect(handlerCalls).toBe(0)
    const event = loggedEvent(logger.error as jest.Mock)
    expect(event).toMatchObject({
      eventType: 'InvalidSession',
      subtype: 'no_sign_in_record',
      deniedAt: 'api',
      boundKey: 'present',
      method: 'GET',
      sourceIp: '10.0.0.5',
      forwardedFor: '203.0.113.9',
      userAgent: 'jest',
    })
    expect(event.claimedSession).toMatchObject({ sub: SUB, sessionId: 'sess-1', truncated: [] })
    expect(event.serverStartedAt).toEqual(expect.any(String))
    expect(JSON.stringify(event)).not.toContain('access-token-value')
    expect(event.sessionUser).toBeUndefined()
  })

  it('has no identity in the request context', async () => {
    mockSession(goodSession, goodToken)
    const ctx = await buildRequestContext(reqRes().req, {} as any, { requireBoundKey: true })
    expect(ctx.session).toBeUndefined()
    expect(ctx.userId).toBeUndefined()
    expect(ctx.email).toBeUndefined()
    expect(ctx.sessionId).toBeUndefined()
    expect(ctx.sub).toBeUndefined()
    expect(ctx.user).toBe('unknown')
  })

  it('is refused when its claims differ from the record', async () => {
    signIn({ oktaJti: 'ID.different' })
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    await routeSession(req, res)
    expect(res.statusCode).toBe(401)
    expect(loggedEvent(logger.error as jest.Mock).subtype).toBe('sign_in_record_mismatch')
  })

  it('is refused when it has no bound browser key', async () => {
    signIn()
    mockSession(goodSession, { ...goodToken, boundPublicKey: undefined })
    const { req, res } = reqRes()
    await routeSession(req, res)
    expect(res.statusCode).toBe(401)
    const event = loggedEvent(logger.error as jest.Mock)
    expect(event).toMatchObject({ subtype: 'no_bound_key', boundKey: 'absent' })
    expect(event.failedChecks).toContain('bound_key')
  })

  it('is refused when it lacks the Okta sign-in markers', async () => {
    mockSession(goodSession, { sub: 'not-an-okta-id', boundPublicKey: { kty: 'EC' } })
    const { req, res } = reqRes()
    await routeSession(req, res)
    expect(res.statusCode).toBe(401)
    expect(loggedEvent(logger.error as jest.Mock).subtype).toBe('missing_okta_markers')
  })

  it('gets the authentication failure, not an authorization one', async () => {
    mockSession({ user: { name: 'No Roles' } }, goodToken)
    const { req, res } = reqRes()
    await routeCapability(req, res)
    expect(res.statusCode).toBe(401)
  })

  it('is refused on an inHandler route too', async () => {
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    await routeInHandler(req, res)
    expect(res.statusCode).toBe(401)
    expect(handlerCalls).toBe(0)
  })

  it('does not stop a public route', async () => {
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes('/api/healthcheck')
    await routePublic(req, res)
    expect(handlerCalls).toBe(1)
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('escapes and truncates hostile claimed values', async () => {
    mockSession(
      { user: { name: 'A'.repeat(300) + '\nforged: line', email: 'x@y' } },
      { ...goodToken, sessionId: 'a\r\nb' }
    )
    const { req, res } = reqRes()
    await routeSession(req, res)
    const event = loggedEvent(logger.error as jest.Mock)
    expect(event.claimedSession.name).toHaveLength(256)
    expect(event.claimedSession.truncated).toEqual(['name'])
    expect(event.claimedSession.sessionId).toBe('a\\r\\nb')
  })
})

describe('the recheck with Okta', () => {
  const dueRecord = () => {
    process.env.SESSION_RECORD_IDLE_MINUTES = '600'
    signIn({}, Date.now() - recheckIntervalMs() - 1000)
  }

  it('refuses the request and drops the record when Okta says the user is not valid', async () => {
    dueRecord()
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) })
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    await routeSession(req, res)
    expect(res.statusCode).toBe(401)
    const event = loggedEvent(logger.error as jest.Mock)
    expect(event).toMatchObject({ eventType: 'InvalidSession', subtype: null })
    expect(event.failedChecks).toEqual(['okta_recheck'])
    // The record is gone for good: the next request fails on the lookup.
    const second = reqRes()
    await routeSession(second.req, second.res)
    expect(second.res.statusCode).toBe(401)
    expect((logger.error as jest.Mock).mock.calls[1][1].subtype).toBe('no_sign_in_record')
  })

  it('answers 503 and logs OktaUnreachable (not InvalidSession) when Okta cannot be reached', async () => {
    dueRecord()
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) })
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    await routeSession(req, res)
    expect(res.statusCode).toBe(503)
    expect(res.body).toMatchObject({ error: 'okta_unreachable' })
    expect(handlerCalls).toBe(0)
    expect(logger.error).not.toHaveBeenCalled()
    expect(loggedEvent(logger.warn as jest.Mock)).toMatchObject({
      eventType: 'OktaUnreachable',
    })
  })

  it('admits the request and restarts the interval when Okta confirms', async () => {
    dueRecord()
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ sub: SUB }) })
    mockSession(goodSession, goodToken)
    const first = reqRes()
    await routeSession(first.req, first.res)
    const again = reqRes()
    await routeSession(again.req, again.res)
    expect(handlerCalls).toBe(2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('every declaration kind is covered', () => {
  const routeByMethod = withMiddleware({
    byMethod: { GET: { page: 'changerequest', capability: 'canDeployChange' } },
  })(handler)

  it('refuses a forged session on a byMethod route before the method check', async () => {
    mockSession(goodSession, goodToken)
    const { req, res } = reqRes()
    req.method = 'DELETE' // an unlisted method would be 405 if authorization ran first
    await routeByMethod(req, res)
    expect(res.statusCode).toBe(401)
    expect(handlerCalls).toBe(0)
  })
})
