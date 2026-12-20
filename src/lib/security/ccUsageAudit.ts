import { createHash } from 'crypto'
import logger from '../../../logger'
import { withoutCredentials } from '../utils/ecsUrl'
import type { DestinationConnectionSettings } from '../type/DestinationConnectionSettings'

/**
 * Events for the change request and connection test usage alerts (IGDD-4086).
 *
 * `ChangeRequestActivity` is logged when a change request is saved as a draft,
 * submitted, or deployed. `ConnectionTestRun` is logged each time a connection
 * test runs. The Elasticsearch watches in `docs/elastic-security-alerts.md`
 * match these two events.
 *
 * Rules that keep these events safe to alert on:
 * - Logging never fails or changes a request. Every function here catches its
 *   own errors, including a failing logger.
 * - A value that cannot be produced is `<unknown>`. The flags are strings
 *   (`'true'`, `'false'`, `'<unknown>'`), never booleans, and the one number
 *   (`testsRun`) is a number or an explicit `null`: the Elastic index drops a
 *   document whose field type disagrees with the type it already learned
 *   (IGDD-3541).
 * - The URL fields are `requestedUrl` and `testedUrl`, never `url`, because the
 *   index maps `url` as an object.
 * - A password value is never logged, only `<UPDATED>` or `<UNCHANGED>`. A URL
 *   never carries the credentials embedded in it.
 */

export const UNKNOWN = '<unknown>'
export const PASSWORD_UPDATED = '<UPDATED>'
export const PASSWORD_UNCHANGED = '<UNCHANGED>'

const MAX_VALUE_LENGTH = 256

/** The settings compared with the stored destination. The password is not one. */
const COMPARED_FIELDS = [
  'destUri',
  'username',
  'MSH3',
  'MSH4',
  'MSH5',
  'MSH6',
  'MSH11',
  'MSH22',
  'RXA11',
  'facilityId',
] as const

export type ChangeRequestStage = 'draft' | 'submitted' | 'deployed'
type Flag = 'true' | 'false' | typeof UNKNOWN

const text = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value)

const cut = (value: string): string =>
  value.length > MAX_VALUE_LENGTH ? value.slice(0, MAX_VALUE_LENGTH) : value

/** The URL with credentials removed, uncut; `<unknown>` when missing or unsafe. */
const sanitizedUrl = (value: unknown): string => {
  const raw = text(value).trim()
  if (!raw) return UNKNOWN
  // Parsers accept extra slashes after the scheme (`https:////user:pw@host`),
  // which the credential pattern does not see; read them as `//` first.
  const normalized = raw.replace(/^((?:[a-z][a-z\d+.-]*:)?)[/\\]{2,}/i, '$1//')
  const redacted = withoutCredentials(normalized)
  // Fail closed: an @ still in the authority means redaction is uncertain.
  if (/^(?:[a-z][a-z\d+.-]*:)?\/*[^/\\?#]*@/i.test(redacted)) return UNKNOWN
  return redacted
}

/** A URL safe to log: no embedded credentials, bounded length, or `<unknown>`. */
export const loggableUrl = (value: unknown): string => cut(sanitizedUrl(value))

const flag = (value: boolean | undefined): Flag =>
  value === undefined ? UNKNOWN : value ? 'true' : 'false'

const userOf = (userId: unknown): string => text(userId) || UNKNOWN

/**
 * Whether the URL differs from the stored one. `<unknown>` when either side is
 * missing, so a change that cannot be ruled out is not reported as `false`.
 */
export const urlChangedFlag = (
  storedUrl: unknown,
  requestedUrl: unknown
): Flag => {
  const stored = text(storedUrl)
  const requested = text(requestedUrl)
  if (!stored || !requested) return UNKNOWN
  return flag(stored !== requested)
}

export interface ChangeRequestActivityInput {
  stage: ChangeRequestStage
  destId?: string | null
  destinationType?: string | null
  userId?: string | null
  /** The stored destination's settings; absent when the read failed. */
  stored?: Partial<DestinationConnectionSettings> | null
  requested?: Partial<DestinationConnectionSettings> | null
  /** True when the request carries a new password. */
  passwordUpdated?: boolean
}

export function logChangeRequestActivity(
  input: ChangeRequestActivityInput
): void {
  try {
    const { stored, requested } = input
    const changes: Record<string, string> = {}
    const changedFields: string[] = []
    if (stored && requested) {
      for (const field of COMPARED_FIELDS) {
        if (requested[field] === undefined) continue
        if (text(requested[field]) === text(stored[field])) continue
        changedFields.push(field)
        changes[field] =
          field === 'destUri'
            ? loggableUrl(requested[field])
            : cut(text(requested[field]))
      }
    } else {
      changedFields.push(UNKNOWN)
    }
    logger.info(`Change request activity: ${input.stage}`, {
      eventType: 'ChangeRequestActivity',
      stage: input.stage,
      destId: text(input.destId) || UNKNOWN,
      destinationType: text(input.destinationType) || UNKNOWN,
      userId: userOf(input.userId),
      requestedUrl: loggableUrl(requested?.destUri),
      urlChanged: urlChangedFlag(stored?.destUri, requested?.destUri),
      changedFields,
      changes,
      password:
        input.passwordUpdated === undefined
          ? UNKNOWN
          : input.passwordUpdated
          ? PASSWORD_UPDATED
          : PASSWORD_UNCHANGED,
    })
  } catch {
    // Logging must never fail or change the request.
  }
}

export interface ConnectionTestRunInput {
  destId?: string | null
  destinationType?: string | null
  userId?: string | null
  testedUrl?: string | null
  /** True when the URL tested differs from the stored one; undefined when unknown. */
  urlChanged?: boolean
  testsRun?: number | null
}

export function logConnectionTestRun(input: ConnectionTestRunInput): void {
  try {
    logger.info('Connection test run', {
      eventType: 'ConnectionTestRun',
      destId: text(input.destId) || UNKNOWN,
      destinationType: text(input.destinationType) || UNKNOWN,
      userId: userOf(input.userId),
      testedUrl: loggableUrl(input.testedUrl),
      // The shown URL is cut; the hash of the whole one keeps the report from
      // merging two URLs that share their first characters.
      testedUrlHash: createHash('sha256')
        .update(sanitizedUrl(input.testedUrl))
        .digest('hex'),
      urlChanged: flag(input.urlChanged),
      testsRun: typeof input.testsRun === 'number' ? input.testsRun : null,
    })
  } catch {
    // Logging must never fail or change the request.
  }
}
