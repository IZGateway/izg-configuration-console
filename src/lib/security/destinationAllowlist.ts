import logger from '../../../logger'

/**
 * Destination domain allowlist (IGDD-4087).
 *
 * A connection test sends a destination's stored credentials to whatever host
 * its URL names, and the TLD rule in destinationUriGuard.ts accepts any public
 * host on `com`, `org` or `net`. This module narrows that to approved domains:
 *
 *  - global patterns (for example `*.gov`), for any unpinned destination
 *  - per-destination pins, which replace the global list for that destination
 *  - test fixtures, pinned by destination ID (`exact:localhost`,
 *    `exact:192.0.2.0`, `hub`)
 *
 * The rules are keys in a parameter store under the prefix named by
 * `CONFIG_PARAMETER_PREFIX`. They are read on every guarded operation, with no
 * cache, so a rule change applies to the next operation without a restart. The
 * console only reads the store. There are no list defaults in code, and the
 * check cannot be turned off: unreadable or malformed rules refuse the URL.
 *
 * Matching compares DNS labels. No regular expression is ever built from rule
 * text.
 */

export const PREFIX_ENV_VAR = 'CONFIG_PARAMETER_PREFIX'

export const KEY_GLOBAL = 'url-rule/global'
export const KEY_HUB = 'url-rule/hub'
export const KEY_PATHS = 'url-rule/paths'
export const KEY_PIN_PREFIX = 'url-rule/pin/'

/** Used only when the `url-rule/paths` key is missing. Names no external host. */
export const DEFAULT_PATHS = '/dev*,/rest/*'

/** A destination ID is used in a key name only if it matches this. */
const DEST_ID_KEY_SEGMENT = /^[A-Za-z0-9_.-]{1,64}$/

/** The two literals that skip the approved-TLD and public-address rules. */
export const LOOPBACK_FIXTURE_HOST = 'localhost'
export const UNREACHABLE_FIXTURE_HOST = '192.0.2.0'

/** The one pattern allowed to have a single literal label. */
const ONE_LABEL_EXCEPTION = '*.gov'

export type AllowlistOperation =
  | 'connection_test'
  | 'validate'
  | 'change_request'
  | 'deploy'

export type AllowlistReason =
  | 'not_allowed'
  | 'rules_unavailable'
  | 'rules_malformed'

/** Reads parameter values by full name. Missing names are absent from the result. */
export type RulesReader = (names: string[]) => Promise<Record<string, string>>

export type AllowlistDecision =
  | {
      allowed: true
      /**
       * True only for a pinned `exact:localhost` or `exact:192.0.2.0` fixture:
       * the guard then skips its approved-TLD and public-address rules.
       */
      fixtureLiteral?: boolean
    }
  | {
      allowed: false
      reason: AllowlistReason
      /** For the server log only. Never shown to the caller. */
      detail: string
    }

export interface AllowlistInput {
  /** The absolute URL that will be connected to (after Hub resolution). */
  url: URL
  /** True when the stored URI was a relative Hub path. */
  relative?: boolean
  /** The URI as entered, used for the traversal check. */
  rawUri?: string
  destId?: string
}

class MalformedRuleError extends Error {
  constructor(readonly key: string, readonly entry: string) {
    super(`Malformed allowlist entry "${entry}" in ${key}`)
    this.name = 'MalformedRuleError'
  }
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

const LITERAL_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const TWO_LETTERS = /^[a-z]{2}$/

/**
 * Lowercases, strips one trailing dot and brackets, and rejects anything that
 * is not plain ASCII. Returns null for a host that can never match.
 */
export const normalizeHost = (host: string): string | null => {
  if (!host) {
    return null
  }
  let value = host
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  if (value.endsWith('.')) {
    value = value.slice(0, -1)
  }
  if (!value || /[^\x21-\x7e]/.test(value)) {
    return null
  }
  return value
}

type Pattern = { wildcard: boolean; labels: string[] }

/**
 * Parses one domain pattern. `*` may only be the first label, and means one or
 * more labels. `??` means exactly two letters. A pattern with no `*` is a bare
 * domain, which matches itself and any subdomain.
 */
const parsePattern = (key: string, entry: string): Pattern => {
  const labels = entry.toLowerCase().split('.')
  const wildcard = labels[0] === '*'
  const rest = wildcard ? labels.slice(1) : labels
  const valid =
    rest.length > 0 &&
    rest.every((label) => label === '??' || LITERAL_LABEL.test(label))
  const literalCount = rest.filter((label) => label !== '??').length
  const longEnough =
    rest.length >= 2 || entry.toLowerCase() === ONE_LABEL_EXCEPTION
  if (!valid || !longEnough || literalCount === 0) {
    throw new MalformedRuleError(key, entry)
  }
  return { wildcard, labels: rest }
}

const labelMatches = (patternLabel: string, hostLabel: string) =>
  patternLabel === '??'
    ? TWO_LETTERS.test(hostLabel)
    : patternLabel === hostLabel

const patternMatches = (pattern: Pattern, host: string): boolean => {
  const hostLabels = host.split('.')
  const { labels } = pattern
  if (hostLabels.length < labels.length) {
    return false
  }
  // A leading `*` needs at least one label in front of the pattern.
  if (pattern.wildcard && hostLabels.length === labels.length) {
    return false
  }
  const tail = hostLabels.slice(hostLabels.length - labels.length)
  return labels.every((label, i) => labelMatches(label, tail[i]))
}

/** Matches a hostname against one pattern. Exported for tests. */
export const hostMatchesPattern = (host: string, entry: string): boolean => {
  const normalized = normalizeHost(host)
  if (!normalized) {
    return false
  }
  return patternMatches(parsePattern('pattern', entry.trim()), normalized)
}

const splitList = (key: string, value: string | undefined): string[] => {
  if (value === undefined) {
    return []
  }
  const entries = value.split(',').map((entry) => entry.trim())
  if (entries.some((entry) => !entry)) {
    throw new MalformedRuleError(key, value)
  }
  return entries
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

/** Rejects `..` or `.` segments and encoded dots or slashes in a path. */
const hasTraversal = (path: string): boolean => {
  if (/%2e|%2f|%5c/i.test(path)) {
    return true
  }
  return path
    .split(/[/\\]/)
    .some((segment) => segment === '..' || segment === '.')
}

const parsePaths = (value: string | undefined): string[] => {
  const entries = splitList(KEY_PATHS, value ?? DEFAULT_PATHS)
  entries.forEach((entry) => {
    if (!entry.startsWith('/') || entry.slice(0, -1).includes('*')) {
      throw new MalformedRuleError(KEY_PATHS, entry)
    }
  })
  return entries
}

const pathAllowed = (
  paths: string[],
  pathname: string,
  rawUri?: string
): boolean => {
  if (hasTraversal(pathname) || (rawUri && hasTraversal(rawPathOf(rawUri)))) {
    return false
  }
  return paths.some((entry) =>
    entry.endsWith('*')
      ? pathname.startsWith(entry.slice(0, -1))
      : pathname === entry
  )
}

/** The path part of a URI as entered, before URL normalization removes `..`. */
const rawPathOf = (rawUri: string): string => {
  const raw = rawUri.trim()
  const authority = raw.match(/^[a-z][a-z0-9+.-]*:\/\/[^/\\]*/i)
  const rest = authority ? raw.slice(authority[0].length) : raw
  return rest.split('#')[0]
}

// ---------------------------------------------------------------------------
// Rules reader
// ---------------------------------------------------------------------------

/** Production reader: one GetParameters call, read-only. */
const ssmRulesReader: RulesReader = async (names) => {
  // Loaded on first use so that importing this module (and every route that
  // uses the guard) does not construct an AWS client.
  const { SSMClient, GetParametersCommand } = await import(
    '@aws-sdk/client-ssm'
  )
  const client = new SSMClient({})
  const response = await client.send(new GetParametersCommand({ Names: names }))
  const values: Record<string, string> = {}
  for (const parameter of response.Parameters ?? []) {
    if (parameter.Name && typeof parameter.Value === 'string') {
      values[parameter.Name] = parameter.Value
    }
  }
  return values
}

let rulesReader: RulesReader = ssmRulesReader

/** Replaces the store reader. For tests only. */
export const setRulesReaderForTests = (reader?: RulesReader): void => {
  rulesReader = reader ?? ssmRulesReader
}

const configuredPrefix = (): string | undefined => {
  const prefix = process.env[PREFIX_ENV_VAR]?.trim()
  return prefix ? prefix.replace(/\/+$/, '') : undefined
}

/** True when the prefix variable is set. Used for the startup warning. */
export const isAllowlistConfigured = (): boolean => !!configuredPrefix()

/** Logs a warning when the prefix is not set, because every external URL is then refused. */
export const warnIfAllowlistUnconfigured = (): void => {
  if (!isAllowlistConfigured()) {
    logger.warn(
      `${PREFIX_ENV_VAR} is not set: every external destination URL will be refused by the destination allowlist.`,
      { event: 'DestinationAllowlistUnconfigured' }
    )
  }
}

/** Whether a destination ID can be used as a key segment. */
export const isValidDestIdKey = (destId?: string): boolean =>
  !!destId && DEST_ID_KEY_SEGMENT.test(destId)

// ---------------------------------------------------------------------------
// Decision
// ---------------------------------------------------------------------------

const deny = (reason: AllowlistReason, detail: string): AllowlistDecision => ({
  allowed: false,
  reason,
  detail,
})

/** Hosts under the reserved `.invalid` name can never resolve. */
export const isInvalidTldHost = (host: string): boolean => {
  const normalized = normalizeHost(host)
  return !!normalized && /(^|\.)invalid$/.test(normalized)
}

/**
 * Decides whether a URL is allowed for a destination. Never throws: every
 * failure, including an unreadable store, is a refusal with a reason.
 */
export const checkDestinationAllowlist = async ({
  url,
  relative,
  rawUri,
  destId,
}: AllowlistInput): Promise<AllowlistDecision> => {
  const host = normalizeHost(url.hostname)
  if (!host) {
    return deny('not_allowed', 'hostname is empty or not ASCII')
  }

  // Needs no rules, so it is decided before the store is read.
  if (isInvalidTldHost(host)) {
    return { allowed: true }
  }

  const prefix = configuredPrefix()
  if (!prefix) {
    return deny('rules_unavailable', `${PREFIX_ENV_VAR} is not set`)
  }

  const pinKey = isValidDestIdKey(destId) ? `${KEY_PIN_PREFIX}${destId}` : null
  const keys = [KEY_GLOBAL, KEY_HUB, KEY_PATHS, ...(pinKey ? [pinKey] : [])]
  const name = (key: string) => `${prefix}/${key}`

  let values: Record<string, string>
  try {
    values = await rulesReader(keys.map(name))
  } catch (error) {
    return deny(
      'rules_unavailable',
      `parameter store could not be read: ${(error as Error)?.name || 'error'}`
    )
  }
  const value = (key: string): string | undefined => values[name(key)]

  try {
    const paths = parsePaths(value(KEY_PATHS))

    // A relative Hub path resolves to our own Hub host: the domain check is
    // skipped, but the path must be on the list.
    if (relative) {
      return pathAllowed(paths, url.pathname, rawUri)
        ? { allowed: true }
        : deny('not_allowed', 'relative path is not on the path list')
    }

    const pinValue = pinKey ? value(pinKey) : undefined
    if (pinValue !== undefined) {
      return checkPin(
        pinKey,
        pinValue,
        host,
        url,
        rawUri,
        paths,
        value(KEY_HUB)
      )
    }

    const globalEntries = splitList(KEY_GLOBAL, value(KEY_GLOBAL))
    if (!globalEntries.length) {
      return deny('not_allowed', 'no global rules and no pin')
    }
    const patterns = globalEntries.map((entry) =>
      parsePattern(KEY_GLOBAL, entry)
    )
    return patterns.some((pattern) => patternMatches(pattern, host))
      ? { allowed: true }
      : deny('not_allowed', 'host matches no global pattern')
  } catch (error) {
    if (error instanceof MalformedRuleError) {
      return deny('rules_malformed', `key ${error.key}, entry "${error.entry}"`)
    }
    throw error
  }
}

const DEFAULT_HTTPS_PORT = '443'

/** The URL's port, with the https default made explicit. */
const urlPort = (url: URL): string => url.port || DEFAULT_HTTPS_PORT

const checkPin = (
  pinKey: string,
  pinValue: string,
  host: string,
  url: URL,
  rawUri: string | undefined,
  paths: string[],
  hubValue: string | undefined
): AllowlistDecision => {
  const entries = splitList(pinKey, pinValue)
  if (!entries.length) {
    throw new MalformedRuleError(pinKey, pinValue)
  }

  // Validate every entry before matching, so a malformed pin always refuses.
  type PinEntry =
    | { kind: 'hub' }
    | { kind: 'exact'; host: string; port?: string }
    | { kind: 'domain'; pattern: Pattern }
  const parsed: PinEntry[] = entries.map((entry) => {
    if (entry.toLowerCase() === 'hub') {
      return { kind: 'hub' }
    }
    if (entry.toLowerCase().startsWith('exact:')) {
      // Only the loopback fixture may name a port: `exact:localhost:8443`.
      const loopbackPort = /^localhost:(\d{1,5})$/i.exec(
        entry.slice('exact:'.length).trim()
      )
      if (loopbackPort) {
        const port = Number(loopbackPort[1])
        if (port < 1 || port > 65535) {
          throw new MalformedRuleError(pinKey, entry)
        }
        return {
          kind: 'exact',
          host: LOOPBACK_FIXTURE_HOST,
          port: String(port),
        }
      }
      const exactHost = normalizeHost(entry.slice('exact:'.length))
      if (!exactHost || exactHost.includes('*') || exactHost.includes('/')) {
        throw new MalformedRuleError(pinKey, entry)
      }
      return { kind: 'exact', host: exactHost }
    }
    if (entry.startsWith('*')) {
      // A pin is a domain or an exact host, never a wildcard pattern.
      throw new MalformedRuleError(pinKey, entry)
    }
    return { kind: 'domain', pattern: parsePattern(pinKey, entry) }
  })

  for (const entry of parsed) {
    if (entry.kind === 'hub') {
      const hub = hubValue === undefined ? null : normalizeHost(hubValue)
      if (hub && host === hub && pathAllowed(paths, url.pathname, rawUri)) {
        return { allowed: true }
      }
    } else if (entry.kind === 'exact') {
      if (host !== entry.host) {
        continue
      }
      if (host === LOOPBACK_FIXTURE_HOST) {
        // Loopback is the console's own container, so only one port is
        // reachable through the fixture: 443 unless the pin names another.
        if (
          urlPort(url) === (entry.port ?? DEFAULT_HTTPS_PORT) &&
          pathAllowed(paths, url.pathname, rawUri)
        ) {
          return { allowed: true, fixtureLiteral: true }
        }
        continue
      }
      if (host === UNREACHABLE_FIXTURE_HOST) {
        return { allowed: true, fixtureLiteral: true }
      }
      return { allowed: true }
    } else if (patternMatches(entry.pattern, host)) {
      return { allowed: true }
    }
  }
  return deny('not_allowed', 'host matches no entry in the pin')
}

// ---------------------------------------------------------------------------
// Messages and logging
// ---------------------------------------------------------------------------

/**
 * The text a refused URL is reported with, everywhere (test, validation,
 * submission, deploy, draft warning). Names the URL (scheme, host, port, path)
 * and no rule.
 */
export const notPermittedMessage = (url: URL): string => {
  const port = url.port ? `:${url.port}` : ''
  return `This URL (${url.protocol}//${url.hostname}${port}${url.pathname}) is not permitted. Contact IZ Gateway support for approval.`
}

/** The text for a refusal caused by unreadable or malformed rules. */
export const RULES_UNAVAILABLE_MESSAGE =
  'The destination URL could not be validated. Try again later, or contact IZ Gateway support.'

export interface ViolationFacts {
  destId?: string
  hostname: string
  userId?: string
  operation?: AllowlistOperation
  reason: AllowlistReason
  detail: string
  /** True when the URL was stored anyway (a draft save) and only a warning was returned. */
  warnedOnly?: boolean
}

/** Logs the `DestinationAllowlistViolation` event. Hostname only, never the full URL. */
export const logAllowlistViolation = (facts: ViolationFacts): void => {
  logger.warn('Destination URL refused by the destination allowlist', {
    event: 'DestinationAllowlistViolation',
    eventType: 'DestinationAllowlistViolation',
    destId: facts.destId ?? null,
    hostname: facts.hostname,
    userId: facts.userId ?? null,
    operation: facts.operation ?? null,
    reason: facts.reason,
    detail: facts.detail,
    warnedOnly: facts.warnedOnly === true,
  })
}
