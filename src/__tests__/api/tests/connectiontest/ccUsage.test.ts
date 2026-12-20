/**
 * @jest-environment node
 *
 * IGDD-4086: every connection test logs a ConnectionTestRun event, flagged when
 * the URL tested differs from the stored one. Logging never changes the answer.
 */
export {}

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../../../pages/api/auth/[...nextauth]', () => ({
  authOptions: {},
}))

const mockLoggerInfo = jest.fn()
jest.mock('../../../../../logger', () => ({
  __esModule: true,
  default: {
    info: (...args: unknown[]) => mockLoggerInfo(...args),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  },
}))

const mockConnectionTest = jest.fn()
jest.mock('../../../../lib/connectiontests', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockConnectionTest(...args),
}))

const mockFetchChangeRequest = jest.fn()
const mockFetchStored = jest.fn()
jest.mock('../../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestinationChangeRequestByDestIdAndDestType: (...args: unknown[]) =>
        mockFetchChangeRequest(...args),
      fetchDestinationPassword: jest.fn().mockResolvedValue('stored-password'),
      fetchChangeRequestPassword: jest.fn().mockResolvedValue('new-password'),
      getRepository: () => ({
        fetchDestination: (...args: unknown[]) => mockFetchStored(...args),
      }),
    }),
  },
}))

import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'

const buildReqRes = (body: Record<string, unknown>) => {
  const req: any = {
    method: 'POST',
    url: '/api/tests/connectiontest/1/az',
    headers: {},
    query: { slug: ['1', 'az'] },
    body,
  }
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
    setHeader: jest.fn(),
    send: jest.fn(() => res),
  }
  return { req, res }
}

const loadHandler = () =>
  require('../../../../pages/api/tests/connectiontest/[...slug]').default

const testRun = () =>
  mockLoggerInfo.mock.calls
    .map(([, meta]) => meta)
    .filter((meta) => meta?.eventType === 'ConnectionTestRun')

const draftValues = (destUri: string) => ({
  destinationType: { type: 'PROD' },
  jurisdiction: { description: 'Arizona' },
  destUri,
  newPassword: 'x',
  confirmPassword: 'x',
})

describe('connection test usage event (IGDD-4086)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(getServerSession as jest.Mock).mockResolvedValue({
      user: {
        name: 'u',
        email: 'u@example.com',
        id: '1',
        roles: ['IZG Operations'],
        jurisdictions: [],
      },
    })
    ;(getToken as jest.Mock).mockResolvedValue({ sub: '00uABC' })
    mockConnectionTest.mockResolvedValue({
      connectionTestResult: {
        testResults: [
          { status: 'PASS' },
          { status: 'FAIL' },
          { status: 'SKIPPED' },
        ],
      },
      numberOfTests: 7,
    })
    mockFetchStored.mockResolvedValue({ destUri: 'https://old.example.org/ws' })
  })

  it('flags a draft test with a changed URL', async () => {
    const { req, res } = buildReqRes({
      values: draftValues('https://new.example.org/ws'),
    })
    await loadHandler()(req, res)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(testRun()).toEqual([
      {
        eventType: 'ConnectionTestRun',
        destId: 'az',
        destinationType: 'PROD',
        userId: 'u@example.com',
        testedUrl: 'https://new.example.org/ws',
        testedUrlHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        urlChanged: 'true',
        testsRun: 2,
      },
    ])
  })

  it('is false when the draft URL is the stored one', async () => {
    const { req, res } = buildReqRes({
      values: draftValues('https://old.example.org/ws'),
    })
    await loadHandler()(req, res)
    expect(testRun()[0].urlChanged).toBe('false')
  })

  it('flags a test of a pending change request with a changed URL', async () => {
    mockFetchChangeRequest.mockResolvedValue({
      id: 1,
      destType: { type: 'PROD' },
      jurisdiction: { description: 'Arizona' },
      destId: 'az',
      requested: { destUri: 'https://new.example.org/ws' },
    })
    const { req, res } = buildReqRes({ configuration: 'deploy' })
    await loadHandler()(req, res)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(testRun()[0]).toMatchObject({
      testedUrl: 'https://new.example.org/ws',
      testedUrlHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      urlChanged: 'true',
    })
  })

  it('logs <unknown> and still answers when the stored URL cannot be read', async () => {
    mockFetchStored.mockRejectedValue(new Error('dynamo down'))
    const { req, res } = buildReqRes({
      values: draftValues('https://new.example.org/ws'),
    })
    await loadHandler()(req, res)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(testRun()[0].urlChanged).toBe('<unknown>')
  })

  it('logs nothing when the test is refused', async () => {
    ;(getServerSession as jest.Mock).mockResolvedValue({
      user: { email: 'u@example.com', roles: [], jurisdictions: [] },
    })
    const { req, res } = buildReqRes({ configuration: 'deploy' })
    await loadHandler()(req, res)
    expect(res.status).toHaveBeenCalledWith(403)
    expect(testRun()).toEqual([])
  })
})
