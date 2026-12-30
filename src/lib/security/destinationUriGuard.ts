import { isIP } from 'net'
import { promises as dnsPromises } from 'dns'
import {
  AllowlistOperation,
  checkDestinationAllowlist,
  isInvalidTldHost,
  LOOPBACK_FIXTURE_HOST,
  logAllowlistViolation,
  notPermittedMessage,
  RULES_UNAVAILABLE_MESSAGE,
  UNREACHABLE_FIXTURE_HOST,
} from './destinationAllowlist'

/**
 * SSRF guard for outbound connection-test targets.
 *
 * The connection-test endpoint accepts a destination (including its `destUri`)
 * from the request body, so the URI is attacker-controlled even for an
 * authorized user. Every outbound target must therefore be validated here
 * before any socket is opened.
 *
 * Rules, in order of application:
 *
 *  1. https only - never http, and never any other scheme
 *  2. no query string (no '?' anywhere in the raw URI)
 *  3. hostname must be an FQDN under an approved TLD
 *  4. no embedded credentials
 *  5. the host must be on the destination allowlist (destinationAllowlist.ts,
 *     IGDD-4087), checked before any DNS lookup
 *  6. every resolved address must be publicly routable (blocks pivoting into
 *     the VPC and the 169.254.169.254 instance metadata service)
 *
 * Any port is accepted: because rule 5 refuses every non-public address,
 * internal services cannot be reached whatever port is requested.
 *
 * Rules 1-3 come from the agreed destination URL specification. Rules 4-5 are
 * retained on top of it: a syntactically perfect URL such as
 * `https://evil.com/` satisfies rules 1-3 while still resolving to 10.0.0.5,
 * so rule 5 in particular is what actually closes the SSRF finding.
 */

const REQUIRED_SCHEME = 'https:'

/** The raw URI must literally start with this - see assertSafeRawDestinationUri. */
const REQUIRED_PREFIX = 'https://'

/**
 * Approved destination hostname pattern: one or more DNS labels followed by an
 * approved TLD (US government/health domains and US territories).
 *
 * This allowlist also does the work of an internal-hostname denylist: bare IP
 * literals, `localhost`, `db.internal`, `nas.lan` and single-label hosts such
 * as `izgateway` all fail it, because none end in an approved TLD.
 */
const APPROVED_HOSTNAME_PATTERN =
  /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:gov|net|us|com|health|org|nyc|as|gu|pr|mp|fm)$/

const CONNECTION_TEST_TIMEOUT = process.env.CONNECTION_TEST_TIMEOUT
  ? parseInt(process.env.CONNECTION_TEST_TIMEOUT, 10)
  : 5000

// Uses the task's default resolver (the VPC's Route 53 Resolver). Public DNS
// servers are unreachable from the ECS task: queries to them hang through every
// retry (~2 minutes) before the lookup fails open. Any private address the VPC
// resolver returns is still refused by the publicly-routable rule below.
// Two tries (Node's default is 4, each with a doubled timeout): one retry
// absorbs a single dropped reply, which would otherwise fail open below, while
// bounding an unanswered lookup to about 3x CONNECTION_TEST_TIMEOUT per
// configured server (~15s at the 5s default) rather than ~2 minutes.
const resolver = new dnsPromises.Resolver({
  timeout: CONNECTION_TEST_TIMEOUT,
  tries: 2,
})

export class UnsafeDestinationUriError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsafeDestinationUriError'
  }
}

/**
 * The URL is well formed but its host is not on the destination allowlist. Its
 * message is the support text (notPermittedMessage), the same at every call
 * site. A subclass, so existing `instanceof UnsafeDestinationUriError` checks
 * still catch it.
 */
export class DestinationNotPermittedError extends UnsafeDestinationUriError {
  constructor(message: string) {
    super(message)
    this.name = 'DestinationNotPermittedError'
  }
}

/** What the caller knows about the destination being checked (IGDD-4087). */
export interface DestinationGuardContext {
  /** Selects the destination's pin. Without it only the global list applies. */
  destId?: string
  /** For the violation log. */
  userId?: string
  operation?: AllowlistOperation
  /**
   * A draft save only: an allowlist refusal is returned as `warning` instead of
   * thrown. Every other rule still throws.
   */
  skipAllowlist?: boolean
  /** The stored URI was a relative Hub path (domain check skipped, path list applies). */
  relative?: boolean
  /** The URI as entered, for the path traversal check. */
  rawUri?: string
}

export interface DestinationGuardResult {
  /** Set only when `skipAllowlist` turned a refusal into a warning. */
  warning?: string
  /**
   * The host is a pinned loopback or unreachable-address fixture. The public
   * address rule was not applied, so callers must not re-apply it to the
   * resolved address.
   */
  fixtureLiteral?: boolean
}

const ipv4ToLong = (ip: string): number =>
  ip
    .split('.')
    .reduce((acc, octet) => (acc << 8) + (parseInt(octet, 10) & 0xff), 0) >>> 0

const cidrContains = (ip: string, cidr: string): boolean => {
  const [network, bitsAsString] = cidr.split('/')
  const bits = parseInt(bitsAsString, 10)
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  return (ipv4ToLong(ip) & mask) === (ipv4ToLong(network) & mask)
}

// RFC1918 + loopback + link-local + CGNAT + documentation/benchmark + multicast + reserved
const BLOCKED_IPV4_CIDRS = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4',
  '240.0.0.0/4',
]

const isBlockedIpv4 = (ip: string): boolean =>
  BLOCKED_IPV4_CIDRS.some((cidr) => cidrContains(ip, cidr))

const isBlockedIpv6 = (ip: string): boolean => {
  const address = ip.toLowerCase().split('%')[0] // strip zone id

  // IPv4-mapped / IPv4-compatible (::ffff:10.0.0.1) - judge on the IPv4 part
  const embedded = address.match(/(\d{1,3}(?:\.\d{1,3}){3})$/)
  if (embedded && isIP(embedded[1]) === 4) {
    return isBlockedIpv4(embedded[1])
  }

  if (address === '::' || address === '::1') {
    return true
  }

  const firstHextet = parseInt(address.split(':')[0] || '0', 16)
  if (Number.isNaN(firstHextet)) {
    return true
  }
  // fc00::/7 unique-local, fe80::/10 link-local, ff00::/8 multicast
  return (
    (firstHextet & 0xfe00) === 0xfc00 ||
    (firstHextet & 0xffc0) === 0xfe80 ||
    (firstHextet & 0xff00) === 0xff00
  )
}

export const isBlockedAddress = (ip: string): boolean => {
  const version = isIP(ip)
  if (version === 4) {
    return isBlockedIpv4(ip)
  }
  if (version === 6) {
    return isBlockedIpv6(ip)
  }
  return true // not an IP literal at all - fail closed
}

/**
 * Validates the destination URI as a raw string, before it is parsed or
 * resolved. Both checks here are deliberately textual, because parsing
 * destroys the evidence:
 *
 *  - `new URL('https:/xyz.com')` silently normalises the single slash away and
 *    reports protocol `https:` with hostname `xyz.com`, so a parsed check
 *    cannot tell it apart from a well-formed URL. The spec requires it to fail.
 *  - `new URL('https://host/x#?a=1')` reports an empty `search`, because the
 *    '?' sits inside the fragment. The spec forbids '?' anywhere.
 *
 * A URI that does not parse as absolute is a relative path (for example
 * `/dev/IISService`). Those are legitimate: the caller resolves them against
 * the configured hub host, and the resulting absolute URL is validated by
 * {@link assertSafeDestinationUrl}.
 */
export const assertSafeRawDestinationUri = (rawDestUri?: string): void => {
  if (!rawDestUri) {
    return
  }

  const raw = rawDestUri.trim()

  let isAbsolute = true
  try {
    new URL(raw)
  } catch {
    isAbsolute = false
  }

  if (!isAbsolute) {
    // `//host/path` (or `\\host`) is not a Hub path: resolved against the Hub
    // URL it names another host, while the connection test would append it
    // to the Hub host. Refused so both read it the same way (IGDD-4087).
    if (/^[\\/]{2}/.test(raw) || raw.includes('\\')) {
      throw new UnsafeDestinationUriError(
        'Destination URLs must be absolute (https://...) or a path that starts with a single "/".'
      )
    }
    if (raw.includes('?')) {
      throw new UnsafeDestinationUriError(
        'Destination URLs must not contain a query string.'
      )
    }
    return // relative path - validated after the hub host is attached
  }

  if (!raw.toLowerCase().startsWith(REQUIRED_PREFIX)) {
    throw new UnsafeDestinationUriError(
      `Destination URLs must begin with "${REQUIRED_PREFIX}".`
    )
  }

  if (raw.includes('?')) {
    throw new UnsafeDestinationUriError(
      'Destination URLs must not contain a query string.'
    )
  }
}

/**
 * Throws {@link UnsafeDestinationUriError} if `url` is not a safe outbound
 * connection-test target. Resolves silently when the target is acceptable.
 *
 * A hostname that does not resolve is allowed through: nothing can be
 * connected to, and the DNS test reports the failure to the user as usual.
 */
export const assertSafeDestinationUrl = async (
  url: URL,
  context: DestinationGuardContext = {}
): Promise<DestinationGuardResult> => {
  if (url.protocol !== REQUIRED_SCHEME) {
    throw new UnsafeDestinationUriError(
      `Protocol "${url.protocol}" is not permitted. Destinations must use https.`
    )
  }

  if (url.search || url.href.includes('?')) {
    throw new UnsafeDestinationUriError(
      'Destination URLs must not contain a query string.'
    )
  }

  if (url.username || url.password) {
    throw new UnsafeDestinationUriError(
      'Destination URLs must not contain embedded credentials.'
    )
  }

  const hostname = url.hostname
  if (!hostname) {
    throw new UnsafeDestinationUriError('Destination URL has no hostname.')
  }

  // Bracketed IPv6 literals arrive from URL as "[::1]"
  const bareHost = hostname.replace(/^\[|\]$/g, '')

  const unapprovedHost = () =>
    new UnsafeDestinationUriError(
      `Destination host "${bareHost}" is not an approved destination hostname. It must be a fully qualified domain name ending in an approved top-level domain.`
    )

  // A `.invalid` host can never resolve, so it is allowed for any destination
  // without the TLD rule or the store (IGDD-4087).
  const invalidHost = isInvalidTldHost(bareHost)
  // The two fixture literals may pass only through a pin for this destination.
  const lowerHost = bareHost.toLowerCase().replace(/\.$/, '')
  const fixtureCandidate =
    lowerHost === LOOPBACK_FIXTURE_HOST ||
    lowerHost === UNREACHABLE_FIXTURE_HOST

  if (
    !invalidHost &&
    !fixtureCandidate &&
    !APPROVED_HOSTNAME_PATTERN.test(bareHost)
  ) {
    throw unapprovedHost()
  }

  const result: DestinationGuardResult = {}
  if (!invalidHost) {
    const decision = await checkDestinationAllowlist({
      url,
      relative: context.relative,
      rawUri: context.rawUri,
      destId: context.destId,
    })
    if (decision.allowed === false) {
      const warnOnly = context.skipAllowlist === true
      logAllowlistViolation({
        destId: context.destId,
        hostname: bareHost,
        userId: context.userId,
        operation: context.operation,
        reason: decision.reason,
        detail: decision.detail,
        warnedOnly: warnOnly,
      })
      if (fixtureCandidate) {
        throw unapprovedHost() // never stored without its pin, draft or not
      }
      const message =
        decision.reason === 'not_allowed'
          ? notPermittedMessage(url)
          : RULES_UNAVAILABLE_MESSAGE
      if (!warnOnly) {
        throw decision.reason === 'not_allowed'
          ? new DestinationNotPermittedError(message)
          : new UnsafeDestinationUriError(message)
      }
      result.warning = message
    } else if (decision.fixtureLiteral) {
      // Pinned loopback or documentation-address fixture: the public-address
      // rule would refuse it by design, so it stops here.
      return { ...result, fixtureLiteral: true }
    } else if (fixtureCandidate) {
      throw unapprovedHost()
    }
  }

  // The hostname pattern rejects IP literals outright, so anything reaching
  // here is a name that has to be resolved before it can be trusted.
  let addresses: string[]
  try {
    const [v4, v6] = await Promise.all([
      resolver.resolve4(bareHost).catch(() => [] as string[]),
      resolver.resolve6(bareHost).catch(() => [] as string[]),
    ])
    addresses = [...v4, ...v6]
  } catch {
    addresses = []
  }

  if (!addresses.length) {
    return result // unresolvable: nothing to connect to, let the DNS test report it
  }

  const blocked = addresses.filter((address) => isBlockedAddress(address))
  if (blocked.length) {
    throw new UnsafeDestinationUriError(
      `Destination ${bareHost} resolves to a reserved or private address (${blocked[0]}) and cannot be tested.`
    )
  }
  return result
}
