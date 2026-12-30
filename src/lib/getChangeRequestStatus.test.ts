/**
 * @jest-environment node
 */
jest.mock('axios', () => ({ __esModule: true, default: jest.fn() }))
jest.mock('../../logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}))

import axios from 'axios'
import logger from '../../logger'
import getChangeRequestStatus, { readChangeRequestStatus } from './getChangeRequestStatus'

const axiosMock = axios as unknown as jest.Mock
const reply = (status: number, data: unknown = {}) => ({ status, data })

beforeEach(() => {
  jest.clearAllMocks()
  process.env.JIRA_API_URL = 'https://jira.example.test/rest/api/2'
  process.env.JIRA_API_AUTH_BASE64 = 'not-a-real-credential'
  process.env.JIRA_VERIFY_RETRY_DELAY_MS = '1'
  delete process.env.JIRA_VERIFY_RETRIES
  delete process.env.JIRA_VERIFY_TIMEOUT_MS
})

describe('readChangeRequestStatus', () => {
  it('returns the status name on 200 and verifies the certificate with a timeout', async () => {
    axiosMock.mockResolvedValue(reply(200, { fields: { status: { name: 'Approved' } } }))
    const result = await readChangeRequestStatus('CCT-1')
    expect(result).toMatchObject({ kind: 'ok', statusName: 'Approved' })
    const config = axiosMock.mock.calls[0][0]
    expect(config.url).toBe('https://jira.example.test/rest/api/2/issue/CCT-1?fields=status')
    expect(config.timeout).toBe(2000)
    // No custom https agent: Jira's certificate is checked.
    expect(config.httpsAgent).toBeUndefined()
  })

  it('maps 404 to not_found without retrying', async () => {
    axiosMock.mockResolvedValue(reply(404))
    expect(await readChangeRequestStatus('CCT-1')).toEqual({ kind: 'not_found' })
    expect(axiosMock).toHaveBeenCalledTimes(1)
  })

  it.each([401, 403])('maps %i to credential_refused without retrying', async (status) => {
    axiosMock.mockResolvedValue(reply(status))
    expect(await readChangeRequestStatus('CCT-1')).toEqual({
      kind: 'unconfirmable',
      reason: 'credential_refused',
      httpStatus: status,
    })
    expect(axiosMock).toHaveBeenCalledTimes(1)
  })

  it.each([500, 502, 503, 429])('retries twice on %i then is unconfirmable', async (status) => {
    axiosMock.mockResolvedValue(reply(status))
    expect(await readChangeRequestStatus('CCT-1')).toMatchObject({
      kind: 'unconfirmable',
      reason: 'unreachable',
    })
    expect(axiosMock).toHaveBeenCalledTimes(3)
  })

  it('retries a network error or timeout, and succeeds if a retry works', async () => {
    axiosMock
      .mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }))
      .mockResolvedValueOnce(reply(200, { fields: { status: { name: 'Approved' } } }))
    expect((await readChangeRequestStatus('CCT-1')).kind).toBe('ok')
    expect(axiosMock).toHaveBeenCalledTimes(2)
  })

  it('honours JIRA_VERIFY_RETRIES and JIRA_VERIFY_TIMEOUT_MS', async () => {
    process.env.JIRA_VERIFY_RETRIES = '0'
    process.env.JIRA_VERIFY_TIMEOUT_MS = '750'
    axiosMock.mockRejectedValue(new Error('down'))
    await readChangeRequestStatus('CCT-1')
    expect(axiosMock).toHaveBeenCalledTimes(1)
    expect(axiosMock.mock.calls[0][0].timeout).toBe(750)
  })

  it('never logs the credential or the response body', async () => {
    axiosMock.mockResolvedValue(reply(503, { secretBody: 'do-not-log' }))
    await readChangeRequestStatus('CCT-1')
    const logged = JSON.stringify((logger.warn as jest.Mock).mock.calls)
    expect(logged).toContain('CCT-1')
    expect(logged).not.toContain('not-a-real-credential')
    expect(logged).not.toContain('do-not-log')
  })
})

describe('getChangeRequestStatus (status route helper)', () => {
  it('returns the Jira body on success and throws otherwise', async () => {
    axiosMock.mockResolvedValueOnce(reply(200, { fields: { status: { name: 'Approved' } } }))
    expect(await getChangeRequestStatus('CCT-1')).toEqual({
      fields: { status: { name: 'Approved' } },
    })
    axiosMock.mockResolvedValueOnce(reply(404))
    await expect(getChangeRequestStatus('CCT-1')).rejects.toThrow('not found')
  })
})
