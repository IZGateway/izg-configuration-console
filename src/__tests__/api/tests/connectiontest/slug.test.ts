/**
 * @jest-environment node
 *
 * PR #771 review (Anusha): this route serves two different tests for two
 * different audiences. Testing a destination's configured/live settings (no
 * `values` in the body) stays open to the view-or-edit audience already
 * checked by test.canRunConnectionTest. Testing UNSAVED DRAFT content
 * (`values` present, the Edit Connection "Run Draft Connection Test" button)
 * is edit-only and runs a live test against caller-supplied data — gated on
 * edit.canRunDraftConnectionTest instead, not in addition.
 *
 * Before this fix, the whole route declared only test.canRunConnectionTest,
 * which IZG Support and Jurisdiction Support hold despite having NO edit.*
 * capability at all (and being unable to even load /edit) — a live gap, not
 * a dormant one, since both roles can call this route directly today.
 *
 * IGDD-3853: testing a pending change request's settings
 * (`configuration: 'deploy'`, the Change Request page's health check) is
 * gated on changerequest.canRunHealthCheck, which IZG Program does not hold
 * although it holds test.canRunConnectionTest.
 */
export {}

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../../../pages/api/auth/[...nextauth]', () => ({
  authOptions: {},
}))

const mockConnectionTest = jest.fn()
jest.mock('../../../../lib/connectiontests', () => ({
  __esModule: true,
  default: (...args: unknown[]) => mockConnectionTest(...args),
}))

const mockFetchDestinationChangeRequestByDestIdAndDestType = jest.fn()
const mockFetchDestinationPassword = jest.fn()
const mockFetchChangeRequestPassword = jest.fn()
const mockFetchDestination = jest.fn()
jest.mock('../../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestinationChangeRequestByDestIdAndDestType: (...args: unknown[]) =>
        mockFetchDestinationChangeRequestByDestIdAndDestType(...args),
      fetchDestinationPassword: (...args: unknown[]) =>
        mockFetchDestinationPassword(...args),
      fetchChangeRequestPassword: (...args: unknown[]) =>
        mockFetchChangeRequestPassword(...args),
      fetchDestination: (...args: unknown[]) => mockFetchDestination(...args),
    }),
  },
}))

import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'

const signIn = (roles: string[], jurisdictions: string[] = []) => {
  ;(getServerSession as jest.Mock).mockResolvedValue({
    user: { name: 'u', email: 'u@example.com', id: '1', roles, jurisdictions },
  })
  ;(getToken as jest.Mock).mockResolvedValue({ sub: '00uABC' })
}

const buildReqRes = (
  destTypeId: string,
  destId: string,
  body: Record<string, unknown>
) => {
  const req: any = {
    method: 'POST',
    url: `/api/tests/connectiontest/${destTypeId}/${destId}`,
    headers: {},
    query: { slug: [destTypeId, destId] },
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

describe('POST /api/tests/connectiontest/{destTypeId}/{destId}', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockConnectionTest.mockResolvedValue({
      connectionTestResult: { testResults: [] },
    })
    mockFetchDestinationPassword.mockResolvedValue('stored-password')
    mockFetchDestination.mockResolvedValue({ destUri: 'https://example.org' })
  })

  it('tests configured/live settings for a view-tier role (no values in the body)', async () => {
    signIn(['IZG Support'])
    mockFetchDestinationChangeRequestByDestIdAndDestType.mockResolvedValue({
      id: 1,
      destType: { type: 'PROD' },
      jurisdiction: { description: 'Arizona' },
      destId: 'az',
      requested: { destUri: 'https://example.org' },
    })
    const { req, res } = buildReqRes('1', 'az', { configuration: 'deploy' })

    await loadHandler()(req, res)

    expect(mockConnectionTest).toHaveBeenCalled()
    expect(res.status).not.toHaveBeenCalledWith(403)
  })

  it('refuses the change request test for IZG Program, which may test a connection but not a change request', async () => {
    signIn(['IZG Program'])
    const { req, res } = buildReqRes('1', 'az', { configuration: 'deploy' })

    await loadHandler()(req, res)

    expect(
      mockFetchDestinationChangeRequestByDestIdAndDestType
    ).not.toHaveBeenCalled()
    expect(mockConnectionTest).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('answers 404 and tests nothing when the destination has no change request', async () => {
    signIn(['IZG Support'])
    mockFetchDestinationChangeRequestByDestIdAndDestType.mockResolvedValue(null)
    const { req, res } = buildReqRes('1', 'rbac-probe-nonexistent', {
      configuration: 'deploy',
    })

    await loadHandler()(req, res)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(mockConnectionTest).not.toHaveBeenCalled()
  })

  it('refuses the configured/live test for a role without test.canRunConnectionTest', async () => {
    signIn([])
    const { req, res } = buildReqRes('1', 'az', { configuration: 'deploy' })

    await loadHandler()(req, res)

    expect(mockConnectionTest).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('tests draft content for an edit-tier role (values present in the body)', async () => {
    signIn(['IZG Operations'])
    const { req, res } = buildReqRes('1', 'az', {
      values: {
        destinationType: { type: 'PROD' },
        jurisdiction: { description: 'Arizona' },
        destUri: 'https://example.org',
        newPassword: 'x',
        confirmPassword: 'x',
      },
    })

    await loadHandler()(req, res)

    expect(mockConnectionTest).toHaveBeenCalled()
    expect(res.status).not.toHaveBeenCalledWith(403)
  })

  it('refuses the draft test for a role holding test.canRunConnectionTest but no edit.* capability (the live gap this closes)', async () => {
    signIn(['IZG Support'])
    const { req, res } = buildReqRes('1', 'az', {
      values: {
        destinationType: { type: 'PROD' },
        jurisdiction: { description: 'Arizona' },
        destUri: 'https://attacker.example/',
        newPassword: 'x',
        confirmPassword: 'x',
      },
    })

    await loadHandler()(req, res)

    expect(mockConnectionTest).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('refuses the draft test for Jurisdiction Support too, even with reach to the destination', async () => {
    signIn(['Jurisdiction Support'], ['az'])
    const { req, res } = buildReqRes('1', 'az', {
      values: {
        destinationType: { type: 'PROD' },
        jurisdiction: { description: 'Arizona' },
        destUri: 'https://attacker.example/',
        newPassword: 'x',
        confirmPassword: 'x',
      },
    })

    await loadHandler()(req, res)

    expect(mockConnectionTest).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })

  describe('IGDD-4087: draft test target', () => {
    const draft = (overrides: Record<string, unknown> = {}) => ({
      values: {
        destinationType: { type: 'PROD' },
        jurisdiction: { description: 'Arizona' },
        destUri: 'https://example.org',
        newPassword: 'x',
        confirmPassword: 'x',
        ...overrides,
      },
    })

    it("tests as the slug's destination, not a destId from the body", async () => {
      signIn(['IZG Operations'])
      const { req, res } = buildReqRes('1', 'az', draft({ destId: 'reject' }))

      await loadHandler()(req, res)

      const [tested] = mockConnectionTest.mock.calls[0]
      expect(tested.destId).toBe('az')
    })

    it('presents the client certificate when the draft URL is the stored URL', async () => {
      signIn(['IZG Operations'])
      const { req, res } = buildReqRes('1', 'az', draft())

      await loadHandler()(req, res)

      expect(mockFetchDestination).toHaveBeenCalledWith('az', 1)
      expect(mockConnectionTest.mock.calls[0][2]).toEqual({
        presentClientCertificate: true,
      })
    })

    it('withholds the client certificate when the draft URL was changed', async () => {
      signIn(['IZG Operations'])
      const { req, res } = buildReqRes(
        '1',
        'az',
        draft({ destUri: 'https://typed.example.gov/dev' })
      )

      await loadHandler()(req, res)

      expect(mockConnectionTest.mock.calls[0][2]).toEqual({
        presentClientCertificate: false,
      })
    })

    it('withholds the client certificate when the stored destination cannot be read', async () => {
      signIn(['IZG Operations'])
      mockFetchDestination.mockRejectedValue(new Error('not found'))
      const { req, res } = buildReqRes('1', 'az', draft())

      await loadHandler()(req, res)

      expect(mockConnectionTest.mock.calls[0][2]).toEqual({
        presentClientCertificate: false,
      })
    })
  })
})
