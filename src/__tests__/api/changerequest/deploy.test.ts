/**
 * @jest-environment node
 *
 * IGDD-3742: deploying a password change required both the change request's
 * new password and the destination's current one, and failed with a 500 and
 * no log line when either was missing.
 *
 * IGDD-4081: deploy is POST only and happens only for a change request whose
 * Jira ticket Jira reports as approved.
 */
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../../pages/api/auth/[...nextauth]', () => ({ authOptions: {} }))
jest.mock('../../../lib/accesshelper', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('dns', () => {
  class Resolver {
    resolve4 = jest.fn().mockResolvedValue(['93.184.216.34'])
    resolve6 = jest.fn().mockResolvedValue([])
  }
  return { promises: { Resolver } }
})
jest.mock('../../../lib/utils/izghubdbrefresh', () => ({
  refreshHubForEnvironment: jest.fn().mockResolvedValue({}),
}))

const mockReadStatus = jest.fn()
jest.mock('../../../lib/getChangeRequestStatus', () => ({
  __esModule: true,
  default: jest.fn(),
  readChangeRequestStatus: (...args: unknown[]) => mockReadStatus(...args),
}))

const mockLoggerError = jest.fn()
const mockLoggerWarn = jest.fn()
const mockLoggerInfo = jest.fn()
jest.mock('../../../../logger', () => ({
  __esModule: true,
  default: {
    info: (...args: unknown[]) => mockLoggerInfo(...args),
    warn: (...args: unknown[]) => mockLoggerWarn(...args),
    debug: jest.fn(),
    error: (...args: unknown[]) => mockLoggerError(...args),
  },
}))

const mockFetchDestinationChangeRequestById = jest.fn()
const mockFetchChangeRequestPassword = jest.fn()
const mockFetchDestinationPassword = jest.fn()
const mockUpdateDestination = jest.fn()
const mockCreateAudit = jest.fn()
const mockDeleteChangeRequest = jest.fn()
let mockCurrentDestination: { destUri?: string } | null = {
  destUri: 'https://iis.example/soap',
}
jest.mock('../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestinationChangeRequestById: (...args: unknown[]) =>
        mockFetchDestinationChangeRequestById(...args),
      fetchChangeRequestPassword: (...args: unknown[]) =>
        mockFetchChangeRequestPassword(...args),
      fetchDestinationPassword: (...args: unknown[]) =>
        mockFetchDestinationPassword(...args),
      // The live destination. Its destUri decides whether deploy re-checks
      // the change request's URL against the allowlist (IGDD-4087).
      fetchDestination: async () => mockCurrentDestination,
      updateDestination: (...args: unknown[]) => mockUpdateDestination(...args),
      createDestinationChangeRequestDeploymentAudit: (...args: unknown[]) =>
        mockCreateAudit(...args),
      deleteDestinationChangeRequest: (...args: unknown[]) =>
        mockDeleteChangeRequest(...args),
    }),
  },
}))

import { getServerSession } from 'next-auth'
import { refreshHubForEnvironment } from '../../../lib/utils/izghubdbrefresh'
import { getToken } from 'next-auth/jwt'
import hasAccessToDestId from '../../../lib/accesshelper'
import handler from '../../../pages/api/changerequest/deploy/[...slug]'
import { setRulesReaderForTests } from '../../../lib/security/destinationAllowlist'

const buildReqRes = (method = 'POST') => {
  const req: any = {
    method,
    url: '/api/changerequest/deploy/999',
    headers: { 'user-agent': 'jest', 'x-forwarded-for': '203.0.113.9' },
    socket: { remoteAddress: '10.0.0.5' },
    query: { slug: ['999'] },
  }
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
    setHeader: jest.fn(),
    send: jest.fn(),
  }
  return { req, res }
}

// The success reply is sent from a .then the handler does not await.
const flush = () => new Promise((resolve) => setImmediate(resolve))

const passwordChange = () => ({
  id: 999,
  jiraId: 'CCT-1',
  destId: 'dest1',
  destType: { typeId: 5, type: 'DEV' },
  jurisdiction: { jurisdictionId: 1 },
  isPasswordDifferent: true,
  requested: { destUri: 'https://iis.example/soap', username: 'user1' },
  current: { destUri: 'https://iis.example/soap', username: 'user1' },
})

describe('POST /api/changerequest/deploy password handling (IGDD-3742)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(getServerSession as jest.Mock).mockResolvedValue({
      user: {
        name: 'Ops User',
        email: 'ops@example.com',
        roles: ['IZG Operations'],
      },
    })
    ;(getToken as jest.Mock).mockResolvedValue({ sub: 'user-sub' })
    ;(hasAccessToDestId as jest.Mock).mockReturnValue(true)
    mockFetchDestinationChangeRequestById.mockResolvedValue(passwordChange())
    mockReadStatus.mockResolvedValue({
      kind: 'ok',
      data: {},
      statusName: 'Approved',
    })
    mockUpdateDestination.mockResolvedValue(true)
    mockCreateAudit.mockResolvedValue(true)
    mockDeleteChangeRequest.mockResolvedValue(true)
  })

  it('deploys the new password', async () => {
    mockFetchChangeRequestPassword.mockResolvedValue('new-secret')
    mockFetchDestinationPassword.mockResolvedValue('old-secret')
    const { req, res } = buildReqRes()

    await handler(req, res)
    await flush()

    expect(mockUpdateDestination).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'new-secret' })
    )
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('deploys a first password to a destination that has none', async () => {
    mockFetchChangeRequestPassword.mockResolvedValue('new-secret')
    mockFetchDestinationPassword.mockResolvedValue(null)
    const { req, res } = buildReqRes()

    await handler(req, res)
    await flush()

    expect(mockUpdateDestination).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'new-secret' })
    )
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it.each([
    ['empty', ''],
    ['missing', null],
  ])(
    'refuses, logs, and changes nothing when the new password is %s',
    async (_label, stored) => {
      mockFetchChangeRequestPassword.mockResolvedValue(stored)
      mockFetchDestinationPassword.mockResolvedValue('old-secret')
      const { req, res } = buildReqRes()

      await handler(req, res)
      await flush()

      expect(res.status).toHaveBeenCalledWith(500)
      expect(mockLoggerError).toHaveBeenCalledWith(
        'Change request is a password change but has no stored password',
        expect.objectContaining({ changeRequestId: 999, jiraId: 'CCT-1' })
      )
      expect(mockUpdateDestination).not.toHaveBeenCalled()
      expect(mockCreateAudit).not.toHaveBeenCalled()
      expect(mockDeleteChangeRequest).not.toHaveBeenCalled()
    }
  )
})

describe('POST /api/changerequest/deploy approval check (IGDD-4081)', () => {
  const refusedEvent = () =>
    mockLoggerError.mock.calls.find((c) => c[1]?.eventType === 'DeployRefused')
  const nothingChanged = () => {
    expect(mockUpdateDestination).not.toHaveBeenCalled()
    expect(mockCreateAudit).not.toHaveBeenCalled()
    expect(mockDeleteChangeRequest).not.toHaveBeenCalled()
    expect(refreshHubForEnvironment).not.toHaveBeenCalled()
  }

  beforeEach(() => {
    jest.clearAllMocks()
    delete process.env.JIRA_API_ISSUE_DEPLOY_STATE
    ;(getServerSession as jest.Mock).mockResolvedValue({
      user: {
        name: 'Ops User',
        email: 'ops@example.com',
        roles: ['IZG Operations'],
      },
    })
    ;(getToken as jest.Mock).mockResolvedValue({ sub: 'user-sub' })
    ;(hasAccessToDestId as jest.Mock).mockReturnValue(true)
    mockFetchDestinationChangeRequestById.mockResolvedValue({
      ...passwordChange(),
      isPasswordDifferent: false,
    })
    mockReadStatus.mockResolvedValue({
      kind: 'ok',
      data: {},
      statusName: 'Approved',
    })
    mockUpdateDestination.mockResolvedValue(true)
    mockCreateAudit.mockResolvedValue(true)
    mockDeleteChangeRequest.mockResolvedValue(true)
  })

  it('deploys an approved change request and the success log names the ticket and status', async () => {
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(200)
    expect(mockReadStatus).toHaveBeenCalledWith('CCT-1')
    expect(mockUpdateDestination).toHaveBeenCalled()
    expect(mockLoggerInfo).toHaveBeenCalledWith(
      'Jira change request CCT-1 deployed successfully',
      { jiraId: 'CCT-1', jiraStatus: 'Approved' }
    )
  })

  it('refuses a draft with no ticket, logs it, and changes nothing', async () => {
    mockFetchDestinationChangeRequestById.mockResolvedValue({
      ...passwordChange(),
      jiraId: null,
      isDraft: true,
    })
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'no_ticket' })
    )
    expect(mockReadStatus).not.toHaveBeenCalled()
    nothingChanged()
    expect(refusedEvent()[1]).toMatchObject({
      reason: 'no_ticket',
      changeRequestId: 999,
      jiraId: null,
      jiraStatus: null,
      destId: 'dest1',
      destinationType: 'DEV',
      user: 'Ops User',
      sourceIp: '10.0.0.5',
      forwardedFor: '203.0.113.9',
      userAgent: 'jest',
      deniedAt: 'api',
    })
  })

  it('refuses a ticket that is not approved, naming the status', async () => {
    mockReadStatus.mockResolvedValue({
      kind: 'ok',
      data: {},
      statusName: 'In Review',
    })
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(403)
    expect(refusedEvent()[1]).toMatchObject({
      reason: 'not_approved',
      jiraId: 'CCT-1',
      jiraStatus: 'In Review',
    })
    nothingChanged()
  })

  it('refuses a ticket Jira does not have', async () => {
    mockReadStatus.mockResolvedValue({ kind: 'not_found' })
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(403)
    expect(refusedEvent()[1]).toMatchObject({
      reason: 'ticket_not_found',
      jiraStatus: null,
    })
    nothingChanged()
  })

  it('answers 404 and logs when the change request does not exist', async () => {
    mockFetchDestinationChangeRequestById.mockResolvedValue(null)
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(404)
    expect(refusedEvent()[1]).toMatchObject({
      reason: 'change_request_not_found',
      changeRequestId: 999,
      jiraId: null,
      destId: null,
    })
    nothingChanged()
  })

  it('answers 503 with a lower-severity event, and changes nothing, when Jira cannot be read', async () => {
    mockReadStatus.mockResolvedValue({
      kind: 'unconfirmable',
      reason: 'unreachable',
    })
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(503)
    expect(refusedEvent()).toBeUndefined()
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        eventType: 'DeployUnconfirmed',
        reason: 'unreachable',
      })
    )
    nothingChanged()
  })

  it('reads the approved status from JIRA_API_ISSUE_DEPLOY_STATE', async () => {
    process.env.JIRA_API_ISSUE_DEPLOY_STATE = 'Ready To Ship'
    mockReadStatus.mockResolvedValue({
      kind: 'ok',
      data: {},
      statusName: 'Approved',
    })
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()
    expect(res.status).toHaveBeenCalledWith(403)
    expect(refusedEvent()[1]).toMatchObject({ reason: 'not_approved' })
    delete process.env.JIRA_API_ISSUE_DEPLOY_STATE
  })

  it.each(['GET', 'PUT', 'PATCH', 'DELETE'])(
    'answers %s with 405 and changes nothing',
    async (method) => {
      const { req, res } = buildReqRes(method)
      await handler(req, res)
      await flush()
      expect(res.status).toHaveBeenCalledWith(405)
      expect(mockFetchDestinationChangeRequestById).not.toHaveBeenCalled()
      expect(mockReadStatus).not.toHaveBeenCalled()
      nothingChanged()
    }
  )
})

describe('POST /api/changerequest/deploy destination allowlist (IGDD-4087)', () => {
  const PREFIX = '/example/console/test'
  let readCalls = 0

  beforeEach(() => {
    jest.clearAllMocks()
    readCalls = 0
    process.env.CONFIG_PARAMETER_PREFIX = PREFIX
    setRulesReaderForTests(async () => {
      readCalls += 1
      return { [`${PREFIX}/url-rule/global`]: '*.gov,listed.example.org' }
    })
    ;(getServerSession as jest.Mock).mockResolvedValue({
      user: {
        name: 'Deployer',
        email: 'deployer@example.com',
        roles: ['IZG Operations'],
      },
    })
    ;(getToken as jest.Mock).mockResolvedValue({ sub: 'user-sub' })
    ;(hasAccessToDestId as jest.Mock).mockReturnValue(true)
    mockReadStatus.mockResolvedValue({ kind: 'ok', statusName: 'Approved' })
    mockFetchDestinationPassword.mockResolvedValue('current-password')
    mockUpdateDestination.mockResolvedValue({})
    mockCreateAudit.mockResolvedValue({})
    mockDeleteChangeRequest.mockResolvedValue({})
    mockCurrentDestination = { destUri: 'https://live.example.gov/soap' }
  })

  afterAll(() => {
    setRulesReaderForTests()
    delete process.env.CONFIG_PARAMETER_PREFIX
    mockCurrentDestination = { destUri: 'https://iis.example/soap' }
  })

  const changeTo = (destUri: string) => ({
    ...passwordChange(),
    isPasswordDifferent: false,
    requested: { destUri, username: 'user1' },
  })

  it('refuses a changed URL on an unlisted host with the support text and writes nothing', async () => {
    mockFetchDestinationChangeRequestById.mockResolvedValue(
      changeTo('https://capture.example.com/soap')
    )
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      error: 'destination_not_permitted',
      message:
        'This URL (https://capture.example.com/soap) is not permitted. Contact IZ Gateway support for approval.',
    })
    expect(mockUpdateDestination).not.toHaveBeenCalled()
    expect(mockCreateAudit).not.toHaveBeenCalled()
    expect(mockDeleteChangeRequest).not.toHaveBeenCalled()
    expect(mockLoggerError).toHaveBeenCalledWith(
      'Deploy refused: destination_not_permitted',
      expect.objectContaining({ eventType: 'DeployRefused' })
    )
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        event: 'DestinationAllowlistViolation',
        operation: 'deploy',
        hostname: 'capture.example.com',
      })
    )
  })

  it('deploys a changed URL on a listed host', async () => {
    mockFetchDestinationChangeRequestById.mockResolvedValue(
      changeTo('https://www.listed.example.org/soap')
    )
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()

    expect(mockUpdateDestination).toHaveBeenCalledWith(
      expect.objectContaining({
        destUri: 'https://www.listed.example.org/soap',
      })
    )
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('does not re-check a URL equal to the live one', async () => {
    mockCurrentDestination = { destUri: 'https://capture.example.com/soap' }
    mockFetchDestinationChangeRequestById.mockResolvedValue(
      changeTo('https://capture.example.com/soap')
    )
    const { req, res } = buildReqRes()
    await handler(req, res)
    await flush()

    expect(readCalls).toBe(0)
    expect(mockUpdateDestination).toHaveBeenCalled()
  })
})
