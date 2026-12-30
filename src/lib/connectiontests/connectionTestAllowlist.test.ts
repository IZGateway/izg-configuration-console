/**
 * @jest-environment node
 *
 * IGDD-4087: a draft may be saved with a URL the destination allowlist
 * refuses, but no connection test may reach it. Every test path (Run Draft
 * Connection Test, the change request health check, the live test) runs
 * connectionTest(), so this exercises the real guard there: an unlisted URL
 * is reported as a failed URL validation and no test step runs.
 */
const mockWarn = jest.fn()
jest.mock('../../../logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: (...args: unknown[]) => mockWarn(...args),
    error: jest.fn(),
    debug: jest.fn(),
  },
}))

const mockGetConnectionTest = jest.fn()
jest.mock('./ConnectionTestFactory', () => ({
  __esModule: true,
  default: {
    getConnectionTest: (...args: unknown[]) => mockGetConnectionTest(...args),
  },
}))

jest.mock('dns', () => {
  const resolve4 = jest.fn()
  const resolve6 = jest.fn()
  class Resolver {
    resolve4 = resolve4
    resolve6 = resolve6
  }
  return { promises: { Resolver }, __resolve4: resolve4, __resolve6: resolve6 }
})

import connectionTest, { URL_VALIDATION_TEST_NAME } from '.'
import { setRulesReaderForTests } from '../security/destinationAllowlist'
import { TestStatus } from './TestStatus'

const dnsMock = require('dns')
const PREFIX = '/example/console/test'

const destination = (destUri: string, destId = 'd1') =>
  ({
    destId,
    destUri,
    destVersion: '2011',
    destinationType: { typeId: 1, type: 'DEV' },
    jurisdiction: { description: 'Example' },
    username: 'user1',
    password: 'stored-password', // betterleaks:allow synthetic test value
  } as any)

const user = { email: 'editor@example.com', name: 'Editor' }

beforeEach(() => {
  jest.clearAllMocks()
  process.env.CONFIG_PARAMETER_PREFIX = PREFIX
  process.env.IZG_STATUS_ENDPOINT_URL = JSON.stringify([
    { typeId: 1, desc: 'dev', url: 'https://hub.example.gov/' },
  ])
  setRulesReaderForTests(async () => ({
    [`${PREFIX}/url-rule/global`]: '*.gov',
  }))
  dnsMock.__resolve4.mockResolvedValue(['93.184.216.34'])
  dnsMock.__resolve6.mockResolvedValue([])
  mockGetConnectionTest.mockImplementation((name: string) => ({
    run: async () => [
      { name, status: TestStatus.PASS, detail: '93.184.216.34', message: '' },
    ],
    skip: async () => [{ name, status: TestStatus.SKIPPED }],
  }))
})

afterAll(() => {
  setRulesReaderForTests()
  delete process.env.CONFIG_PARAMETER_PREFIX
})

describe('connection test and the destination allowlist', () => {
  it('refuses a draft URL on an unlisted host and runs no test step', async () => {
    const { connectionTestResult } = await connectionTest(
      destination('https://capture.example.com/dev/IISService'),
      user
    )

    expect(connectionTestResult.testResults).toEqual([
      expect.objectContaining({
        name: URL_VALIDATION_TEST_NAME,
        status: TestStatus.FAIL,
        message:
          'This URL (https://capture.example.com/dev/IISService) is not permitted. Contact IZ Gateway support for approval.',
      }),
    ])
    expect(mockGetConnectionTest).not.toHaveBeenCalled()
    expect(dnsMock.__resolve4).not.toHaveBeenCalled()
    expect(mockWarn).toHaveBeenCalledWith(
      'Rejected unsafe connection test target',
      expect.objectContaining({ operation: 'reject_connection_test_target' })
    )
    expect(mockWarn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        event: 'DestinationAllowlistViolation',
        operation: 'connection_test',
        destId: 'd1',
        hostname: 'capture.example.com',
        userId: 'editor@example.com',
      })
    )
  })

  it('runs the tests for a listed host, approving the client certificate', async () => {
    await connectionTest(destination('https://service.example.gov/x'), user)
    expect(mockGetConnectionTest).toHaveBeenCalled()
    const [, testRequest] = mockGetConnectionTest.mock.calls[0]
    expect(testRequest.clientCertificateApproved).toBe(true)
  })

  it('withholds the client certificate when the caller supplied the URL', async () => {
    await connectionTest(destination('https://service.example.gov/x'), user, {
      presentClientCertificate: false,
    })
    const [, testRequest] = mockGetConnectionTest.mock.calls[0]
    expect(testRequest.clientCertificateApproved).toBe(false)
  })

  it('refuses a relative Hub path off the path list', async () => {
    const { connectionTestResult } = await connectionTest(
      destination('/admin/service'),
      user
    )
    expect(connectionTestResult.testResults[0]).toMatchObject({
      name: URL_VALIDATION_TEST_NAME,
      status: TestStatus.FAIL,
    })
    expect(mockGetConnectionTest).not.toHaveBeenCalled()
  })

  it('lets a pinned loopback fixture through the resolved-address re-check', async () => {
    setRulesReaderForTests(async () => ({
      [`${PREFIX}/url-rule/pin/f1`]: 'exact:localhost',
    }))
    mockGetConnectionTest.mockImplementation((name: string) => ({
      run: async () => [
        { name, status: TestStatus.PASS, detail: '127.0.0.1', message: '' },
      ],
      skip: async () => [{ name, status: TestStatus.SKIPPED }],
    }))
    const { connectionTestResult } = await connectionTest(
      destination('https://localhost/dev/service', 'f1'),
      user
    )
    expect(connectionTestResult.testResults[0]).toMatchObject({
      status: TestStatus.PASS,
    })
    // Loopback is the console's own container: no client certificate.
    const [, testRequest] = mockGetConnectionTest.mock.calls[0]
    expect(testRequest.clientCertificateApproved).toBe(false)
  })
})
