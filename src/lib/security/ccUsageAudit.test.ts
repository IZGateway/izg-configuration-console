/**
 * @jest-environment node
 */
jest.mock('../../../logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}))

import logger from '../../../logger'
import {
  logChangeRequestActivity,
  logConnectionTestRun,
  loggableUrl,
  urlChangedFlag,
} from './ccUsageAudit'

const stored = {
  destUri: 'https://old.example.org/ws',
  username: 'svc',
  MSH3: 'A',
  facilityId: 'F1',
}
const lastEvent = () => (logger.info as jest.Mock).mock.calls.at(-1)[1]

beforeEach(() => jest.clearAllMocks())

describe('ChangeRequestActivity', () => {
  it('flags a changed URL and lists the changed content', () => {
    logChangeRequestActivity({
      stage: 'submitted',
      destId: 'al',
      destinationType: 'prod',
      userId: 'u@example.org',
      stored,
      requested: {
        ...stored,
        destUri: 'https://new.example.org/ws',
        MSH3: 'B',
      },
      passwordUpdated: false,
    })
    expect(lastEvent()).toMatchObject({
      eventType: 'ChangeRequestActivity',
      stage: 'submitted',
      destId: 'al',
      userId: 'u@example.org',
      requestedUrl: 'https://new.example.org/ws',
      urlChanged: 'true',
      changedFields: ['destUri', 'MSH3'],
      changes: { destUri: 'https://new.example.org/ws', MSH3: 'B' },
      password: '<UNCHANGED>',
    })
  })

  it('is false for a password-only change and reports the password as <UPDATED>', () => {
    logChangeRequestActivity({
      stage: 'draft',
      destId: 'al',
      stored,
      requested: { ...stored },
      passwordUpdated: true,
    })
    const event = lastEvent()
    expect(event.urlChanged).toBe('false')
    expect(event.changedFields).toEqual([])
    expect(event.password).toBe('<UPDATED>')
    expect(JSON.stringify(event)).not.toMatch(/secret/i)
  })

  it('logs <unknown> when the stored destination cannot be read', () => {
    logChangeRequestActivity({
      stage: 'draft',
      destId: 'al',
      stored: null,
      requested: { ...stored },
    })
    expect(lastEvent()).toMatchObject({
      urlChanged: '<unknown>',
      changedFields: ['<unknown>'],
      changes: {},
      password: '<unknown>',
    })
  })

  it('logs <unknown> for a missing user, destination and type', () => {
    logChangeRequestActivity({ stage: 'deployed' })
    expect(lastEvent()).toMatchObject({
      userId: '<unknown>',
      destId: '<unknown>',
      destinationType: '<unknown>',
      requestedUrl: '<unknown>',
    })
  })

  it('removes credentials embedded in the URL', () => {
    logChangeRequestActivity({
      stage: 'submitted',
      stored,
      requested: {
        ...stored,
        destUri: 'https://bob:hunter2@new.example.org/ws',
      },
    })
    const event = lastEvent()
    expect(event.requestedUrl).toBe('https://new.example.org/ws')
    expect(event.changes.destUri).toBe('https://new.example.org/ws')
    expect(JSON.stringify(event)).not.toContain('hunter2')
  })

  it('removes or withholds credentials in parser-normalized URLs', () => {
    const secret = 'pw-'.concat('y'.repeat(10))
    for (const url of [
      ` https://audit-user:${secret}@example.org/ws`,
      `https:////audit-user:${secret}@example.org/ws`,
      `https:\\\\audit-user:${secret}@example.org/ws`,
    ]) {
      expect(loggableUrl(url)).not.toContain(secret)
    }
  })

  it('never throws, even when the logger does', () => {
    ;(logger.info as jest.Mock).mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    expect(() =>
      logChangeRequestActivity({ stage: 'draft', stored })
    ).not.toThrow()
  })
})

describe('ConnectionTestRun', () => {
  it('logs the tested URL, the flag and the count', () => {
    logConnectionTestRun({
      destId: 'al',
      destinationType: 'prod',
      userId: 'u@example.org',
      testedUrl: 'https://new.example.org/ws',
      urlChanged: true,
      testsRun: 7,
    })
    expect(lastEvent()).toEqual({
      eventType: 'ConnectionTestRun',
      destId: 'al',
      destinationType: 'prod',
      userId: 'u@example.org',
      testedUrl: 'https://new.example.org/ws',
      testedUrlHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      urlChanged: 'true',
      testsRun: 7,
    })
  })

  it.each([
    [' ', 'https://', 'audit-user', ':', 'synthetic-secret', '@', 'example.org/ws']
      .join(''),
    [
      'https:////',
      'audit-user',
      ':',
      'synthetic-secret',
      '@',
      'example.org/ws',
    ].join(''),
  ])('redacts normalized credentials from the logged URL', (testedUrl) => {
    logConnectionTestRun({ testedUrl })
    expect(lastEvent().testedUrl).toBe('https://example.org/ws')
    expect(JSON.stringify(lastEvent())).not.toContain('synthetic-secret')
  })

  it('uses <unknown> for the flag and null for the count when they cannot be produced', () => {
    logConnectionTestRun({ destId: 'al' })
    expect(lastEvent()).toMatchObject({
      urlChanged: '<unknown>',
      testedUrl: '<unknown>',
      userId: '<unknown>',
      testsRun: null,
    })
  })

  it('never throws, even when the logger does', () => {
    ;(logger.info as jest.Mock).mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    expect(() => logConnectionTestRun({ destId: 'al' })).not.toThrow()
  })
})

describe('helpers', () => {
  it('urlChangedFlag is <unknown> when either side is missing', () => {
    expect(urlChangedFlag('', 'https://a')).toBe('<unknown>')
    expect(urlChangedFlag('https://a', undefined)).toBe('<unknown>')
    expect(urlChangedFlag('https://a', 'https://a')).toBe('false')
    expect(urlChangedFlag('https://a', 'https://b')).toBe('true')
  })

  it('loggableUrl bounds the length', () => {
    expect(loggableUrl('https://a.example.org/' + 'x'.repeat(400)).length).toBe(
      256
    )
  })
})
