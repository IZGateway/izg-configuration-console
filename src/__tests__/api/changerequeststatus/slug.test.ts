/**
 * @jest-environment node
 *
 * IGDD-3853: the change request's Jira status is looked up by destination.
 * The caller never names a ticket: the route reads the one stored on the
 * destination's change request, after the gate has checked the caller's
 * role and reach for that destination, and returns only the status name.
 */
export {}

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../../pages/api/auth/[...nextauth]', () => ({ authOptions: {} }))

const mockFetchDestinationChangeRequestByDestIdAndDestType = jest.fn()
jest.mock('../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestinationChangeRequestByDestIdAndDestType: (
        ...args: unknown[]
      ) => mockFetchDestinationChangeRequestByDestIdAndDestType(...args),
    }),
  },
}))

const mockGetChangeRequestStatus = jest.fn()
jest.mock('../../../lib/getChangeRequestStatus', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockGetChangeRequestStatus(...args),
}))

import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'

const signIn = (roles: string[], jurisdictions: string[] = []) => {
  ;(getServerSession as jest.Mock).mockResolvedValue({
    user: { email: 'u@example.com', roles, jurisdictions },
  })
  ;(getToken as jest.Mock).mockResolvedValue({ sub: '00uABC' })
}

const buildReqRes = (slug: string[], method = 'GET') => {
  const req: any = {
    method,
    url: `/api/changerequeststatus/${slug.join('/')}`,
    headers: {},
    socket: { remoteAddress: '203.0.113.7' },
    query: { slug },
    body: {},
  }
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
    send: jest.fn(() => res),
    setHeader: jest.fn(),
  }
  return { req, res }
}

const loadHandler = () =>
  require('../../../pages/api/changerequeststatus/[...slug]').default

describe('GET /api/changerequeststatus/{destTypeId}/{destId}', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDestinationChangeRequestByDestIdAndDestType.mockResolvedValue({
      id: 1,
      destId: 'az',
      jiraId: 'FAKE-1',
      isDraft: false,
    })
    mockGetChangeRequestStatus.mockResolvedValue({
      key: 'FAKE-1',
      self: 'https://jira.example/rest/api/2/issue/1',
      fields: { status: { name: 'Approved' } },
    })
  })

  it("returns only the status of the destination's own ticket, to a role without canViewJiraTicket", async () => {
    signIn(['Jurisdiction Support'], ['az'])
    const { req, res } = buildReqRes(['1', 'az'])

    await loadHandler()(req, res)

    expect(mockFetchDestinationChangeRequestByDestIdAndDestType).toHaveBeenCalledWith('az', 1)
    expect(mockGetChangeRequestStatus).toHaveBeenCalledWith('FAKE-1')
    expect(res.json).toHaveBeenCalledWith({
      status: 'Approved',
      approvedStatus: 'Approved',
    })
  })

  it('refuses a jurisdiction role for another jurisdiction', async () => {
    signIn(['Jurisdiction Support'], ['az'])
    const { req, res } = buildReqRes(['1', 'ny'])

    await loadHandler()(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(mockGetChangeRequestStatus).not.toHaveBeenCalled()
  })

  it('refuses a role without changerequest.canViewDetails', async () => {
    signIn(['IZG Program'])
    const { req, res } = buildReqRes(['1', 'az'])

    await loadHandler()(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(mockGetChangeRequestStatus).not.toHaveBeenCalled()
  })

  it('refuses a signed-in caller with no role', async () => {
    signIn([])
    const { req, res } = buildReqRes(['1', 'az'])

    await loadHandler()(req, res)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(mockGetChangeRequestStatus).not.toHaveBeenCalled()
  })

  it('answers 404 for a draft, which has no ticket', async () => {
    signIn(['IZG Support'])
    mockFetchDestinationChangeRequestByDestIdAndDestType.mockResolvedValue({
      id: 1,
      destId: 'az',
      jiraId: null,
      isDraft: true,
    })
    const { req, res } = buildReqRes(['1', 'az'])

    await loadHandler()(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(mockGetChangeRequestStatus).not.toHaveBeenCalled()
  })
})
