/**
 * @jest-environment node
 */
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../../pages/api/auth/[...nextauth]', () => ({ authOptions: {} }))
jest.mock('../../../lib/accesshelper', () => ({
  __esModule: true,
  default: jest.fn(),
}))

const mockCreateChangeRequestTicket = jest.fn()
jest.mock('../../../lib/createchangerequestticket', () => ({
  __esModule: true,
  ...jest.requireActual('../../../lib/createchangerequestticket'),
  default: (...args: unknown[]) => mockCreateChangeRequestTicket(...args),
}))

const mockLoggerInfo = jest.fn()
jest.mock('../../../../logger', () => ({
  __esModule: true,
  default: {
    info: (...args: unknown[]) => mockLoggerInfo(...args),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  },
}))

const mockUpsert = jest.fn()
const mockFetchDestination = jest.fn()
jest.mock('../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      upsertDestinationChangeRequest: (...args: unknown[]) =>
        mockUpsert(...args),
      getRepository: () => ({
        fetchDestination: (...args: unknown[]) => mockFetchDestination(...args),
      }),
      fetchDestinationPassword: jest.fn().mockResolvedValue('stored-password'),
    }),
  },
}))

import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'
import hasAccessToDestId from '../../../lib/accesshelper'
import handler from '../../../pages/api/changerequest/index'

// Generated, not a literal: this is test data, not a credential.
const SAMPLE_PASSWORD = 'pw-'.concat('x'.repeat(12))

const stored = {
  destUri: 'https://old.example.org/ws',
  username: 'svc',
  facilityId: 'F1',
}

const buildReqRes = (body: Record<string, unknown>) => {
  const req: any = {
    method: 'POST',
    url: '/api/changerequest',
    headers: {},
    query: {},
    body: JSON.stringify(body),
  }
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
    setHeader: jest.fn(),
    send: jest.fn(),
  }
  return { req, res }
}

const activity = () =>
  mockLoggerInfo.mock.calls
    .map(([, meta]) => meta)
    .filter((meta) => meta?.eventType === 'ChangeRequestActivity')

const body = (isDraft: boolean, requested: Record<string, unknown>) => ({
  destId: 'ak',
  destType: { typeId: 5, type: 'DEV' },
  isDraft,
  requested: { ...stored, ...requested },
  current: {},
})

describe('change request usage events (IGDD-4086)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(getServerSession as jest.Mock).mockResolvedValue({
      user: { email: 'real-user@example.com', roles: ['IZG Operations'] },
    })
    ;(getToken as jest.Mock).mockResolvedValue({ sub: 'user-sub' })
    ;(hasAccessToDestId as jest.Mock).mockReturnValue(true)
    mockUpsert.mockResolvedValue({ id: 1 })
    mockCreateChangeRequestTicket.mockResolvedValue({ key: 'CCT-1' })
    mockFetchDestination.mockResolvedValue(stored)
  })

  it('logs a draft with a changed URL', async () => {
    const { req, res } = buildReqRes(
      body(true, { destUri: 'https://new.example.org/ws' })
    )
    await handler(req, res)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(activity()).toEqual([
      expect.objectContaining({
        stage: 'draft',
        userId: 'real-user@example.com',
        requestedUrl: 'https://new.example.org/ws',
        urlChanged: 'true',
        changedFields: ['destUri'],
        password: '<UNCHANGED>',
      }),
    ])
  })

  it('logs a submission, and a new password only as <UPDATED>', async () => {
    const { req, res } = buildReqRes(
      body(false, {
        newPassword: SAMPLE_PASSWORD,
        confirmPassword: SAMPLE_PASSWORD,
      })
    )
    await handler(req, res)
    expect(res.status).toHaveBeenCalledWith(200)
    const [event] = activity()
    expect(event).toMatchObject({
      stage: 'submitted',
      urlChanged: 'false',
      password: '<UPDATED>',
    })
    expect(JSON.stringify(mockLoggerInfo.mock.calls)).not.toContain(
      SAMPLE_PASSWORD
    )
  })

  it('still answers 200 and logs <unknown> when the stored destination cannot be read', async () => {
    mockFetchDestination.mockRejectedValue(new Error('dynamo down'))
    const { req, res } = buildReqRes(
      body(true, { destUri: 'https://new.example.org/ws' })
    )
    await handler(req, res)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(activity()[0]).toMatchObject({
      urlChanged: '<unknown>',
      changedFields: ['<unknown>'],
    })
  })
})
