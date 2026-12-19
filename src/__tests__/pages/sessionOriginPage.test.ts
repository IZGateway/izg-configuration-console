/**
 * @jest-environment node
 *
 * The Okta origin check on gated page renders (IGDD-4081, Decision 5). Lives
 * under src/__tests__/ because a file under src/pages/ becomes a route.
 */
jest.unmock('../../lib/security/oktaSessionCheck')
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
import { withPageAccess } from '../../lib/security/pageAccessGate'
import {
  clearSignInRecordsForTest,
  createSignInRecord,
  recheckIntervalMs,
} from '../../lib/security/oktaSessionCheck'

const SUB = '00uAbCdEfGhIjKlMnOpQ'
// No boundPublicKey: a page render happens before the browser binds its key,
// so binding is required of API calls only.
const token = { sub: SUB, sessionId: 'sess-1', oktaJti: 'ID.abc', authTime: 1782408092 }
const session = { user: { name: 'Pat', email: 'p@example.com', roles: ['IZG Operations'] } }

const gssp = withPageAccess('changerequest', async () => ({ props: { data: 1 } as never }))
const ctx: any = {
  req: {
    method: 'GET',
    url: '/changerequest/1',
    headers: { 'user-agent': 'jest' },
    socket: { remoteAddress: '10.0.0.5' },
  },
  res: {},
  resolvedUrl: '/changerequest',
}

const fetchMock = jest.fn()
const realFetch = global.fetch
beforeEach(() => {
  jest.clearAllMocks()
  clearSignInRecordsForTest()
  global.fetch = fetchMock as unknown as typeof fetch
  process.env.OKTA_VERIFY_RETRY_DELAY_MS = '1'
  ;(getServerSession as jest.Mock).mockResolvedValue(session)
  ;(getToken as jest.Mock).mockResolvedValue(token)
})
afterAll(() => {
  global.fetch = realFetch
})

const signIn = (at?: number) =>
  createSignInRecord(
    { sessionId: 'sess-1', sub: SUB, oktaJti: 'ID.abc', authTime: 1782408092, accessToken: 't' },
    at
  )

describe('gated page render', () => {
  it('redirects a signed session with no sign-in record, and logs the event for a page', async () => {
    const result: any = await gssp(ctx)
    expect(result.redirect.destination).toBe('/api/auth/signin')
    const event = (logger.error as jest.Mock).mock.calls[0][1]
    expect(event).toMatchObject({
      eventType: 'InvalidSession',
      subtype: 'no_sign_in_record',
      deniedAt: 'page',
    })
  })

  it('renders for a real session, with a record and no bound key yet', async () => {
    signIn()
    const result: any = await gssp(ctx)
    expect(result.props).toMatchObject({ data: 1 })
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('renders the verification-failed state when Okta cannot be reached', async () => {
    process.env.SESSION_RECORD_IDLE_MINUTES = '600'
    signIn(Date.now() - recheckIntervalMs() - 1000)
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) })
    const result: any = await gssp(ctx)
    expect(result.props).toEqual({ verificationFailed: true })
    expect(logger.error).not.toHaveBeenCalled()
    expect((logger.warn as jest.Mock).mock.calls[0][1].eventType).toBe('OktaUnreachable')
    delete process.env.SESSION_RECORD_IDLE_MINUTES
  })
})
