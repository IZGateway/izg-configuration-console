import { DOMParser } from '@xmldom/xmldom'

/**
 * Connection test results are shown to the caller, so they must not carry what
 * the remote host sent back (IGDD-4087). Returning the response body turned
 * the test into a way to read whatever a target answers, including an internal
 * service reached through a redirect in the December 2026 incident. A result
 * names the HTTP status and the body size instead, and at most a short SOAP
 * fault reason for diagnosis.
 */

const MAX_REMOTE_TEXT = 200

/**
 * Reduces remote text to one line of printable ASCII, at most 200 characters.
 * Used only for short diagnostic values such as a SOAP fault reason.
 */
export const boundRemoteText = (text: unknown): string => {
  const flat = String(text ?? '')
    .replace(/[^\x20-\x7e]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return flat.length > MAX_REMOTE_TEXT
    ? `${flat.slice(0, MAX_REMOTE_TEXT)}... (truncated)`
    : flat
}

/** A description of a response body that does not include it. */
export const describeResponseBody = (body: string | undefined): string => {
  const bytes = Buffer.byteLength(body ?? '', 'utf-8')
  return bytes
    ? `The response body (${bytes} bytes) is not shown.`
    : 'The response had no body.'
}

const SOAP_11_NS = 'http://schemas.xmlsoap.org/soap/envelope/'
const SOAP_12_NS = 'http://www.w3.org/2003/05/soap-envelope'

/** The first child element of `parent` with this namespace and local name. */
const childElement = (
  parent: Element | null,
  namespace: string | null,
  localName: string
): Element | null => {
  if (!parent) {
    return null
  }
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    if (node.nodeType !== 1) {
      continue
    }
    const element = node as unknown as Element
    if (
      element.localName === localName &&
      (element.namespaceURI || null) === namespace
    ) {
      return element
    }
  }
  return null
}

/**
 * The SOAP fault reason in `body`, bounded, or null when there is none. Read
 * only from its place in a SOAP envelope (1.1 `Envelope/Body/Fault/faultstring`,
 * 1.2 `Envelope/Body/Fault/Reason/Text`), so no other element of the response
 * can be passed off as a fault reason.
 */
export const soapFaultReason = (body: string | undefined): string | null => {
  if (!body) {
    return null
  }
  try {
    const doc = new DOMParser({
      onError: () => undefined,
    }).parseFromString(body, 'text/xml')
    const envelope = doc?.documentElement as unknown as Element
    if (!envelope || envelope.localName !== 'Envelope') {
      return null
    }
    const ns = envelope.namespaceURI
    let reason: string | null = null
    if (ns === SOAP_11_NS) {
      const fault = childElement(
        childElement(envelope, ns, 'Body'),
        ns,
        'Fault'
      )
      reason = childElement(fault, null, 'faultstring')?.textContent ?? null
    } else if (ns === SOAP_12_NS) {
      const fault = childElement(
        childElement(envelope, ns, 'Body'),
        ns,
        'Fault'
      )
      const text = childElement(childElement(fault, ns, 'Reason'), ns, 'Text')
      reason = text?.textContent ?? null
    }
    const bounded = reason ? boundRemoteText(reason) : ''
    return bounded || null
  } catch {
    return null
  }
}

/** Status, body size and (if any) the fault reason, without the body. */
export const describeErrorResponse = (
  statusCode: number | undefined,
  body: string | undefined
): string => {
  const reason = soapFaultReason(body)
  const status = statusCode ? `HTTP ${statusCode}. ` : ''
  return reason
    ? `${status}SOAP fault: ${reason}`
    : `${status}${describeResponseBody(body)}`
}
