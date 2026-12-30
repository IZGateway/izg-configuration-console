import ConnectionTest from '../ConnectionTest'
import { ConnectionTestResult } from '../types/ConnectionTestResult'
import { TestStatus } from '../TestStatus'
import { clientCertificateOptions } from '../clientCredentials'
import { describeResponseBody } from '../remoteContent'
import https from 'https'
import { createPinnedLookup } from '../../security/pinnedLookup'
import { TestResponseMessages } from '../TestResponseMessages'
import { v4 as uuidv4 } from 'uuid'
import { DOMParser, Document } from '@xmldom/xmldom'
import { lookupDestinationVersion } from '../../utils/lookupDestinationVersion'

const randomUUID = uuidv4()
const TEST_NAME = 'Send a Connectivity Test message'
const CONNECTION_TEST_TIMEOUT = process.env.CONNECTION_TEST_TIMEOUT
  ? parseInt(process.env.CONNECTION_TEST_TIMEOUT, 10)
  : 5000
export default class CONNECTIVITY extends ConnectionTest {
  skip = (msg: string): Promise<ConnectionTestResult[]> => {
    return Promise.resolve([
      {
        name: TEST_NAME,
        order: this.connectionTestRequest.order,
        status: TestStatus.SKIPPED,
        message: msg
          ? msg
          : 'Connectivity test skipped due to connectivity test failures',
        detail: null,
        type: 'connectivity',
      },
    ])
  }
  run = async (): Promise<ConnectionTestResult[]> => {
    const connectivityTestResult: ConnectionTestResult = {
      name: TEST_NAME,
      order: this.connectionTestRequest.order,
      message: '',
      detail: null,
      status: this.status,
      type: 'connectivity',
    }
    const destinationVersion = await lookupDestinationVersion(
      this.connectionTestRequest.destinationData.destId,
      this.connectionTestRequest.destinationData.destinationType.typeId
    )
    const setRequestBody = (version: string) => {
      if (version === '2011') {
        return `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:urn="urn:cdc:iisb:2011">
        <soap:Header>
        <Action xmlns="http://www.w3.org/2005/08/addressing">urn:cdc:iisb:2011:connectivityTest</Action>
        <MessageID xmlns="http://www.w3.org/2005/08/addressing">${randomUUID}</MessageID>
        <To xmlns="http://www.w3.org/2005/08/addressing">http://www.w3.org/2005/08/addressing/anonymous</To>
        </soap:Header>
        <soap:Body>
        <connectivityTest xmlns="urn:cdc:iisb:2011">
            <echoBack>Wishing ${this.connectionTestRequest.url.hostname} : ${
          this.connectionTestRequest.port
        } an Audacious Hello at ${new Date()} !</echoBack>
        </connectivityTest>
        </soap:Body>
        </soap:Envelope>`
      } else {
        return `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope">
        <soap:Header>
        <Action xmlns="http://www.w3.org/2005/08/addressing">urn:cdc:iisb:2014:IISPortType:ConnectivityTestRequest</Action>
        <MessageID xmlns="http://www.w3.org/2005/08/addressing">${randomUUID}</MessageID>
        <To xmlns="http://www.w3.org/2005/08/addressing">http://www.w3.org/2005/08/addressing/anonymous</To>
        </soap:Header>
        <soap:Body>
        <ConnectivityTestRequest xmlns="urn:cdc:iisb:2014">
            <EchoBack>Wishing ${this.connectionTestRequest.url.hostname} : ${
          this.connectionTestRequest.port
        } an Audacious Hello at ${new Date()} !</EchoBack>
        </ConnectivityTestRequest>
        </soap:Body>
        </soap:Envelope>`
      }
    }

    const setContentType = (version: string) => {
      if (version === '2011') {
        return `text/xml`
      } else {
        return `application/soap+xml;charset=UTF-8;action="urn:cdc:iisb:2014:IISPortType:ConnectivityTestRequest"`
      }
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
      path: this.connectionTestRequest.path,
      method: 'POST',
      agent: new https.Agent(httpsAgentOptions),
      // Pin to the address the guard validated (see createPinnedLookup).
      lookup: createPinnedLookup(this.connectionTestRequest.ip),
      headers: {
        Host: this.connectionTestRequest.url.hostname,
        'Content-Type': setContentType(destinationVersion),
      },
    }

    return new Promise((resolve) => {
      const requestBody = setRequestBody(destinationVersion)
      const req = https.request(options, (res) => {
        let data = ''

        res.on('data', (chunk) => {
          data = data + chunk.toString()
        })

        res.on('end', function () {
          let parser = new DOMParser()
          try {
            const resXmlDoc = parser.parseFromString(data, 'text/xml')
            const reqXmlDoc = parser.parseFromString(requestBody, 'text/xml')
            if (docHasBody(resXmlDoc)) {
              processBody(resXmlDoc, reqXmlDoc, resolve, connectivityTestResult)
            } else {
              resolve([
                {
                  ...connectivityTestResult,
                  detail: describeResponseBody(data),
                  message: TestResponseMessages.CONNECTIVITY_NO_BODY,
                  status: TestStatus.WARNING,
                },
              ])
            }
          } catch (err) {
            resolve([
              {
                ...connectivityTestResult,
                detail: describeResponseBody(data),
                message: 'The response could not be parsed.',
                status: TestStatus.WARNING,
              },
            ])
          } finally {
            data = ''
            parser = null
          }
        })
      })

      req.setTimeout(CONNECTION_TEST_TIMEOUT, () => {
        req.destroy()
        resolve([
          {
            ...connectivityTestResult,
            detail: `Request timed out after 5 seconds`,
            message: 'Connectivity test timed out after 5 seconds',
            status: TestStatus.FAIL,
          },
        ])
      })

      req.on('error', (error) => {
        resolve([
          this.unknownErrorResult(connectivityTestResult, error, options),
        ])
      })

      req.write(requestBody)
      req.end()
    })
  }

  private unknownErrorResult(
    connectivityTestResult: ConnectionTestResult,
    err: Error,
    options: {
      hostname: string
      port: number
      path: string
      method: string
      agent: https.Agent
      headers: { Host: string; 'Content-Type': string }
    }
  ): ConnectionTestResult {
    return {
      ...connectivityTestResult,
      detail: err.message,
      message: TestResponseMessages.UNKNOWN_ERROR(options.hostname),
      status: TestStatus.WARNING,
    }
  }
}

function docHasBody(resXmlDoc: Document) {
  try {
    return (
      resXmlDoc.documentElement.getElementsByTagNameNS('*', 'Body').length > 0
    )
  } catch (err) {
    return false
  }
}

function processBody(
  resXmlDoc: Document,
  reqXmlDoc: Document,
  resolve: (
    value: ConnectionTestResult[] | PromiseLike<ConnectionTestResult[]>
  ) => void,
  connectivityTestResult: ConnectionTestResult
) {
  try {
    const responseEchoback = (
      resXmlDoc.documentElement.getElementsByTagNameNS(
        '*',
        'Body'
      )[0] as unknown as Element
    ).textContent.trim()
    const requestEchoback = (
      reqXmlDoc.documentElement.getElementsByTagNameNS(
        '*',
        'Body'
      )[0] as unknown as Element
    ).textContent.trim()
    // The response echoback is remote text, so it is never shown: the result
    // says only whether it carried the expected phrase (IGDD-4087).
    const shownEchoback = responseEchoback
      ? `(${responseEchoback.length} characters, not shown)`
      : '(empty)'

    // If it includes "an Audacious Hello", it is good enough"
    if (responseEchoback?.includes('an Audacious Hello')) {
      resolve([
        {
          ...connectivityTestResult,
          detail: `Request Echoback: ${requestEchoback} | The response echoed the expected message.`,
          message: `Request Echoback: ${requestEchoback} | The response echoed the expected message.`,
          status: TestStatus.PASS,
        },
      ])
    } else if (responseEchoback != null) {
      // It has a value, but does not contain our message
      resolve([
        {
          ...connectivityTestResult,
          detail: `Request Echoback: ${requestEchoback} | Response Echoback ${shownEchoback}`,
          message: TestResponseMessages.CONNECTIVITY_WARNING(
            requestEchoback,
            shownEchoback
          ),
          status: TestStatus.WARNING,
        },
      ])
    } else {
      // It has no value
      resolve([
        {
          ...connectivityTestResult,
          detail: `Request Echoback: ${requestEchoback} | Response Echoback ${shownEchoback}`,
          message: `Request Echoback: ${requestEchoback} | Response Echoback ${shownEchoback}`,
          status: TestStatus.WARNING,
        },
      ])
    }
  } catch (err) {
    resolve([
      {
        ...connectivityTestResult,
        detail: null,
        message: TestResponseMessages.CONNECTIVITY_ECHOBACK_NOT_EXPECTED,
        status: TestStatus.WARNING,
      },
    ])
  }
}
