/**
 * @jest-environment node
 *
 * IGDD-4087, from the December 2026 incident analysis:
 *
 *  1. No connection-test step follows a redirect. An allowed host that
 *     redirects to the instance metadata address or an internal address fails
 *     the step, and no second request is made.
 *  2. A step result does not carry the target's response body.
 *  3. The console's client certificate is presented only to a target the
 *     guard and the allowlist approved.
 */
import { EventEmitter } from 'events'

const mockRequest = jest.fn()
jest.mock('https', () => {
  const actual = jest.requireActual('https')
  class Agent {
    constructor(readonly options: Record<string, unknown>) {}
  }
  return {
    __esModule: true,
    ...actual,
    Agent,
    request: (...args: unknown[]) => mockRequest(...args),
    default: {
      ...actual,
      Agent,
      request: (...args: unknown[]) => mockRequest(...args),
    },
  }
})

jest.mock('fs', () => {
  const actual = jest.requireActual('fs')
  return {
    ...actual,
    readFileSync: (file: string, ...rest: unknown[]) =>
      String(file).includes('fake-client')
        ? `contents of ${String(file).split(/[\\/]/).pop()}`
        : actual.readFileSync(file, ...rest),
  }
})

jest.mock('../../utils/lookupDestinationVersion', () => ({
  lookupDestinationVersion: jest.fn().mockResolvedValue('2014'),
}))
jest.mock('../../db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestinationPassword: jest.fn().mockResolvedValue('stored-password'),
    }),
  },
}))

import WSDL from './WSDL'
import CONNECTIVITY from './CONNECTIVITY'
import QBP from './QBP'
import TLS from './TLS'
import { TestStatus } from '../TestStatus'
import { ConnectionTestRequest } from '../types/ConnectionTestRequest'
import { clientCertificateOptions } from '../clientCredentials'
import {
  boundRemoteText,
  describeErrorResponse,
  soapFaultReason,
} from '../remoteContent'

/** A canary that must never reach a result. */
const SECRET = 'INTERNAL-SECRET-CANARY'

type FakeResponse = {
  statusCode: number
  headers?: Record<string, string>
  body?: string
}

/** Each call to https.request answers with the next response in the list. */
const respondWith = (...responses: FakeResponse[]) => {
  const queue = [...responses]
  mockRequest.mockImplementation((_options, callback) => {
    const req = new EventEmitter() as EventEmitter & Record<string, unknown>
    req.setTimeout = jest.fn()
    req.write = jest.fn()
    req.destroy = jest.fn()
    req.end = () => {
      const next = queue.shift() ?? { statusCode: 599 }
      const res = new EventEmitter() as EventEmitter & Record<string, unknown>
      res.statusCode = next.statusCode
      res.headers = next.headers ?? {}
      res.resume = jest.fn()
      res.socket = { getProtocol: () => 'TLSv1.3' }
      setImmediate(() => {
        callback(res)
        setImmediate(() => {
          if (next.body) res.emit('data', Buffer.from(next.body))
          res.emit('end')
        })
      })
    }
    return req
  })
}

const request = (
  overrides: Partial<ConnectionTestRequest> = {}
): ConnectionTestRequest => ({
  url: new URL('https://service.example.gov/dev/IISService'),
  path: '/dev/IISService',
  ip: '93.184.216.34',
  port: 443,
  order: 1,
  certPath: '/certs/fake-client.crt',
  keyPath: '/certs/fake-client.key',
  passphrase: 'fake-passphrase',
  clientCertificateApproved: true,
  destinationData: {
    destId: 'd1',
    destUri: 'https://service.example.gov/dev/IISService',
    destVersion: '2014',
    destinationType: { typeId: 1, type: 'DEV' },
    username: 'user1',
    password: 'stored-password', // betterleaks:allow synthetic test value
    facilityId: 'F1',
  } as any,
  ...overrides,
})

beforeEach(() => {
  jest.clearAllMocks()
})

describe('redirects are not followed', () => {
  it.each([
    ['https://169.254.169.254/latest/meta-data/'],
    ['https://169.254.170.2/v2/credentials'],
    ['https://127.0.0.1:8080/'],
    ['https://10.0.12.34/rest/admin'],
  ])(
    'the WSDL step warns on a redirect to %s and makes no second request',
    async (location) => {
      respondWith(
        { statusCode: 302, headers: { location } },
        { statusCode: 200, body: SECRET }
      )
      const [result] = await new WSDL(request()).run()

      expect(mockRequest).toHaveBeenCalledTimes(1)
      // A WARNING (not FAIL), so the later steps run against the approved URL.
      expect(result.status).toBe(TestStatus.WARNING)
      expect(result.message).toContain('was redirected (HTTP 302)')
      // The Location value is never echoed.
      expect(JSON.stringify(result)).not.toContain(new URL(location).hostname)
      expect(JSON.stringify(result)).not.toContain(SECRET)
    }
  )

  it.each([301, 303, 307, 308])(
    'the WSDL step does not follow HTTP %s',
    async (statusCode) => {
      respondWith({
        statusCode,
        headers: { location: 'https://169.254.169.254/' },
      })
      const [result] = await new WSDL(request()).run()
      expect(result.status).toBe(TestStatus.WARNING)
      expect(mockRequest).toHaveBeenCalledTimes(1)
    }
  )

  it.each([
    ['CONNECTIVITY', CONNECTIVITY],
    ['QBP', QBP],
  ])(
    'the %s step makes one request and reports a redirect as a failure or warning',
    async (_name, Step) => {
      respondWith(
        {
          statusCode: 302,
          headers: { location: 'https://169.254.169.254/' },
        },
        { statusCode: 200, body: SECRET }
      )
      const [result] = await new Step(request()).run()
      expect(mockRequest).toHaveBeenCalledTimes(1)
      expect(result.status).not.toBe(TestStatus.PASS)
      expect(JSON.stringify(result)).not.toContain(SECRET)
    }
  )
})

describe('response bodies are not returned', () => {
  it('CONNECTIVITY: a response with no SOAP body is described, not echoed', async () => {
    respondWith({ statusCode: 200, body: `<html>${SECRET}</html>` })
    const [result] = await new CONNECTIVITY(request()).run()
    expect(JSON.stringify(result)).not.toContain(SECRET)
    expect(result.detail).toMatch(/response body \(\d+ bytes\) is not shown/)
  })

  it('CONNECTIVITY: an unparseable response is described, not echoed', async () => {
    respondWith({ statusCode: 200, body: `not xml ${SECRET} <<<` })
    const [result] = await new CONNECTIVITY(request()).run()
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })

  it('CONNECTIVITY: a matching response echoback is reported, not shown', async () => {
    respondWith({
      statusCode: 200,
      body: `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><EchoBack>Wishing an Audacious Hello ${SECRET}</EchoBack></soap:Body></soap:Envelope>`,
    })
    const [result] = await new CONNECTIVITY(request()).run()
    expect(result.status).toBe(TestStatus.PASS)
    expect(result.message).toContain(
      'The response echoed the expected message.'
    )
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })

  it('CONNECTIVITY: a non-matching response echoback is not shown', async () => {
    respondWith({
      statusCode: 200,
      body: `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><EchoBack>${SECRET}</EchoBack></soap:Body></soap:Envelope>`,
    })
    const [result] = await new CONNECTIVITY(request()).run()
    expect(result.status).toBe(TestStatus.WARNING)
    expect(result.message).toContain('characters, not shown')
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })

  it('QBP: a 200 with no HL7 message is described, not echoed', async () => {
    respondWith({
      statusCode: 200,
      body: `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>${SECRET}</soap:Body></soap:Envelope>`,
    })
    const [result] = await new QBP(request()).run()
    expect(result.status).toBe(TestStatus.FAIL)
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })

  it('QBP: an error response shows the status and the fault reason only', async () => {
    respondWith({
      statusCode: 500,
      body: `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><soap:Fault><soap:Reason><soap:Text>Security fault</soap:Text></soap:Reason><soap:Detail>${SECRET}</soap:Detail></soap:Fault></soap:Body></soap:Envelope>`,
    })
    const [result] = await new QBP(request()).run()
    expect(result.status).toBe(TestStatus.FAIL)
    expect(result.detail).toBe('HTTP 500. SOAP fault: Security fault')
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })

  it('QBP: a non-XML error response shows the status and size only', async () => {
    respondWith({ statusCode: 404, body: SECRET })
    const [result] = await new QBP(request()).run()
    expect(result.detail).toMatch(/^HTTP 404\. The response body \(\d+ bytes\)/)
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })
})

describe('client certificate', () => {
  it('is given to an approved target', () => {
    expect(clientCertificateOptions(request())).toEqual({
      cert: 'contents of fake-client.crt',
      key: 'contents of fake-client.key',
      passphrase: 'fake-passphrase',
    })
  })

  it.each([undefined, false])('is withheld when approval is %s', (approved) => {
    expect(
      clientCertificateOptions(request({ clientCertificateApproved: approved }))
    ).toEqual({})
  })

  it('is not presented by a step for an unapproved target', async () => {
    respondWith({ statusCode: 200 })
    await new TLS(request({ clientCertificateApproved: false })).run()
    const [options] = mockRequest.mock.calls[0]
    expect(options.agent.options.cert).toBeUndefined()
    expect(options.agent.options.key).toBeUndefined()
  })

  it('is presented by a step for an approved target', async () => {
    respondWith({ statusCode: 200 })
    await new TLS(request()).run()
    const [options] = mockRequest.mock.calls[0]
    expect(options.agent.options.cert).toBe('contents of fake-client.crt')
  })
})

describe('remote content helpers', () => {
  it('bounds remote text to one printable line', () => {
    expect(boundRemoteText('a\n\tb\u0000c')).toBe('a b c')
    expect(boundRemoteText('x'.repeat(300))).toHaveLength(
      200 + '... (truncated)'.length
    )
  })

  it('reads a SOAP 1.1 faultstring', () => {
    expect(
      soapFaultReason(
        '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>Bad credentials</faultstring></s:Fault></s:Body></s:Envelope>'
      )
    ).toBe('Bad credentials')
  })

  it.each([
    [
      'a Text element outside a fault',
      `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><Data><Text>${SECRET}</Text></Data></soap:Body></soap:Envelope>`,
    ],
    [
      'a Text element in a non-SOAP document',
      `<Doc><Text>${SECRET}</Text></Doc>`,
    ],
    [
      'a faultstring outside the envelope Body',
      `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Header><faultstring>${SECRET}</faultstring></s:Header><s:Body/></s:Envelope>`,
    ],
  ])('reads no fault reason from %s', (_label, body) => {
    expect(soapFaultReason(body)).toBeNull()
  })

  it('describes a body without a fault by size', () => {
    expect(describeErrorResponse(502, 'abc')).toBe(
      'HTTP 502. The response body (3 bytes) is not shown.'
    )
    expect(describeErrorResponse(502, '')).toBe(
      'HTTP 502. The response had no body.'
    )
  })
})
