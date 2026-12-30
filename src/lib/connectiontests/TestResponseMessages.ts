export class TestResponseMessages {
  public static readonly TCP_TIMEOUT = (ipAddress: string) =>
    `The connection timed out.  Your endpoint must whitelist connections from ${ipAddress}.`

  public static readonly TCP_REJECT = (ipAddress: string) =>
    `The connection was rejected. Your endpoint must whitelist connections from ${ipAddress}.`

  public static readonly DNS_LOOKUP_FAIL = (url: string) =>
    `There is no available DNS entry for ${url}`

  public static readonly CIPHER_NOT_APPROPRIATE = (url: string) =>
    `${url} is not configured to support cipher suites that must be used to connect to IZ Gateway`

  public static readonly TLS_VERSION_FAIL = (
    url: string,
    protocolVersion: string
  ) =>
    `IZ Gateway requires TLS 1.2 or 1.3. The endpoint at ${url} connected using ${protocolVersion} which is insecure.`

  public static readonly UNKNOWN_ERROR = (url: string) =>
    `Unknown error trying to connect to ${url}`

  public static readonly WSDL_NOT_SUPPORTED = (location: string) =>
    `The WSDL for this endpoint ${location} is not one of those supported by IZ Gateway.`

  public static readonly WSDL_NOT_ACCESSED = (location: string) =>
    `The WSDL for ${location} endpoint could not be accessed.`

  public static readonly WSDL_REDIRECT_NOT_FOLLOWED = (
    hostname: string,
    statusCode: number
  ) =>
    `The WSDL request to ${hostname} was redirected (HTTP ${statusCode}). Redirects are not followed; the destination URL must point at the WSDL itself.`

  public static readonly CONNECTIVITY_ECHOBACK_NOT_EXPECTED =
    'The echoback response did not contain the expected content.'

  public static readonly CONNECTIVITY_NOT_CONNECT =
    'We cannot connect to the url right now. Please try again later'
  public static readonly CONNECTIVITY_NO_BODY =
    'Response does not contain soap Body'

  public static readonly CONNECTIVITY_WARNING = (
    testEchoback: string,
    responseEchoback: string
  ) => `IZ Gateway expected ${testEchoback} but got back ${responseEchoback}.`

  public static readonly STATUS_NOT_OK = `Response from the server was not OK`
  public static readonly SERVER_ERROR = `We cannot connect right now. Please try again later`
  public static readonly HL7MESSAGE_NOT_PRESENT = `Response message did not contain any HL7 message`
  public static readonly HL7MESSAGE_CANNOT_PARSE = `There is an error parsing HL7 message from response message`
  public static readonly ERROR_IN_HL7MESSAGE = `HL7 message is reported back as an error`
  public static readonly MESSAGE_VALIDATION_FAIL = `The response indicated a failure in HL7 Message validations`
  public static readonly FAULT_IN_RESPONSE = `Soap fault has been reported in response`
}
