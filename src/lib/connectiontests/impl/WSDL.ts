import ConnectionTest from '../ConnectionTest'
import { ConnectionTestResult } from '../types/ConnectionTestResult'
import { TestStatus } from '../TestStatus'
import { clientCertificateOptions } from '../clientCredentials'
import { boundRemoteText } from '../remoteContent'
// Node's https, which never follows redirects. This step used follow-redirects,
// which went to each redirect target without the destination URL guard or the
// allowlist checking it, so an allowed host could send the console to internal
// or metadata addresses (December 2026 incident, IGDD-4087). Every other step
// already uses Node's https.
import https from 'https'
import { createPinnedLookup } from '../../security/pinnedLookup'
import { TestResponseMessages } from '../TestResponseMessages'
import { DOMParser } from '@xmldom/xmldom'

const CONNECTION_TEST_TIMEOUT = process.env.CONNECTION_TEST_TIMEOUT
  ? parseInt(process.env.CONNECTION_TEST_TIMEOUT, 10)
  : 5000
export default class WSDL extends ConnectionTest {
  private readonly TEST_NAME: string
  constructor(connectionTestRequest) {
    super(connectionTestRequest)
    this.TEST_NAME = `WSDL Test for ${this.connectionTestRequest.url}`
  }
  skip = (msg: string): Promise<ConnectionTestResult[]> => {
    return Promise.resolve([
      {
        name: this.TEST_NAME,
        order: this.connectionTestRequest.order,
        status: TestStatus.SKIPPED,
        message: msg
          ? msg
          : 'WSDL test skipped due to connectivity test failures',
        detail: null,
        type: 'wsdl',
      },
    ])
  }
  run = (): Promise<ConnectionTestResult[]> => {
    const wsdlConnectionTestResult: ConnectionTestResult = {
      name: this.TEST_NAME,
      order: this.connectionTestRequest.order,
      message: '',
      detail: null,
      status: this.status,
      type: 'wsdl',
    }

    const httpsAgentOptions = {
      // Only for a target the guard and the allowlist approved.
      ...clientCertificateOptions(this.connectionTestRequest),
      rejectUnauthorized: false,
      keepAlive: true,
    }

    const options = {
      hostname: this.connectionTestRequest.url.hostname,
      port: this.connectionTestRequest.port,
      path: this.connectionTestRequest.path + '?wsdl',
      method: 'GET',
      agent: new https.Agent(httpsAgentOptions),
      // Pin to the address the guard validated (see createPinnedLookup).
      lookup: createPinnedLookup(this.connectionTestRequest.ip),
    }

    return new Promise((resolve) => {
      const req = https.request(options, (res) => {
        let data = ''
        if (res.statusCode >= 300 && res.statusCode < 400) {
          // Not followed. The Location value is not echoed: it comes from the
          // remote host and may name an internal address. A WARNING, like any
          // other WSDL that cannot be read, so the later steps still run
          // against the approved URL.
          res.resume()
          resolve([
            {
              ...wsdlConnectionTestResult,
              detail: `HTTP ${res.statusCode}`,
              message: TestResponseMessages.WSDL_REDIRECT_NOT_FOLLOWED(
                options.hostname,
                res.statusCode
              ),
              status: TestStatus.WARNING,
            },
          ])
          return
        }
        if (res.statusCode === 200) {
          res.on('data', (chunk) => {
            data = data + chunk.toString()
          })

          res.on('end', function () {
            const parser = new DOMParser()
            try {
              const resXmlDoc = parser.parseFromString(data, 'text/xml')
              if (
                resXmlDoc.documentElement.localName == 'definitions' &&
                resXmlDoc.documentElement.namespaceURI ==
                  'http://schemas.xmlsoap.org/wsdl/'
              ) {
                resolve([
                  {
                    ...wsdlConnectionTestResult,
                    detail: resXmlDoc.documentElement.namespaceURI,
                    status: TestStatus.PASS,
                  },
                ])
              } else {
                // The namespace is remote text: bounded (IGDD-4087).
                const namespace = boundRemoteText(
                  resXmlDoc.documentElement.namespaceURI
                )
                resolve([
                  {
                    ...wsdlConnectionTestResult,
                    detail: namespace,
                    message: TestResponseMessages.WSDL_NOT_SUPPORTED(namespace),
                    status: TestStatus.FAIL,
                  },
                ])
              }
            } catch (e) {
              resolve([
                {
                  ...wsdlConnectionTestResult,
                  detail: null,
                  message: TestResponseMessages.UNKNOWN_ERROR(options.hostname),
                  status: TestStatus.FAIL,
                },
              ])
            }
          })
        } else {
          res.resume()
          resolve([
            {
              ...wsdlConnectionTestResult,
              message: TestResponseMessages.WSDL_NOT_ACCESSED(
                options.hostname + ':' + options.port + options.path
              ),
              status: TestStatus.WARNING,
            },
          ])
        }
      })
      req.setTimeout(CONNECTION_TEST_TIMEOUT, () => {
        req.destroy()
        resolve([
          {
            ...wsdlConnectionTestResult,
            detail: 'ETIMEDOUT',
            message: `WSDL test timed out after 5 seconds for ${options.hostname}`,
            status: TestStatus.FAIL,
          },
        ])
      })

      req.on('error', (error) => {
        resolve([
          {
            ...wsdlConnectionTestResult,
            detail: error?.message,
            message: TestResponseMessages.UNKNOWN_ERROR(options.hostname),
            status: TestStatus.FAIL,
          },
        ])
      })

      req.end()
    })
  }
}
