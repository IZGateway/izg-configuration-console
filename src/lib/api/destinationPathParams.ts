import type { NextApiRequest, NextApiResponse } from 'next'
import logger from '../../../logger'
import DbClientFactory from '../db/DbClientFactory'
import { DEST_TYPES } from '../desttypehelper'
import { Destination } from '../type/Destination'

/**
 * Validation of the `{destTypeId}/{destId}` path parameters of routes that use
 * them to build a Hub address or a DynamoDB key (IGDD-4120).
 *
 * The December 2026 incident sent `..%2F..%2Frest%2Fheaders` as a destination
 * ID. Next.js decodes each slug segment, so the handler received
 * `../../rest/headers`, put it into the Hub URL, and the URL parser resolved
 * the dot segments. The Hub then received `/rest/headers` from the console's
 * admin client certificate. The same shape reached `/rest/maint/{id}` through
 * the circuit breaker reset route, and a `?` in the ID injected query
 * parameters.
 *
 * The ID rule is an allowlist, not a list of bad sequences, so encoded forms
 * (`%2e%2e`, `..%3b`) and characters not yet thought of are refused too.
 */

/** Letters, digits, `_` and `-`, 1 to 64 characters. No `.`, `/`, `%`, `?`. */
export const DEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/** A destination type ID is a plain decimal integer naming a known type. */
const DEST_TYPE_ID_PATTERN = /^[0-9]{1,2}$/

/** Longest rejected value written to the log. */
const LOG_VALUE_LIMIT = 100

/** Stable event name for log searches and alerts. */
export const PATH_PARAM_REJECTED_EVENT = 'DestinationPathParamRejected'

export type DestinationPathParams = {
  destTypeId: number
  destId: string
}

export type PathParamCheck =
  | { ok: true; params: DestinationPathParams }
  | { ok: false; reason: string }

const truncate = (value: unknown): string => {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  if (text === undefined) return String(value)
  return text.length > LOG_VALUE_LIMIT
    ? `${text.slice(0, LOG_VALUE_LIMIT)}...(${text.length} chars)`
    : text
}

const isKnownDestTypeId = (id: number): boolean =>
  Number.isInteger(id) && id > 0 && id < DEST_TYPES.length && !!DEST_TYPES[id]

/**
 * Pure check of a catch-all slug. Exactly two segments are accepted: a known
 * destination type ID and a destination ID matching {@link DEST_ID_PATTERN}.
 */
export const checkDestinationSlug = (slug: unknown): PathParamCheck => {
  if (!Array.isArray(slug) || slug.length !== 2) {
    return { ok: false, reason: 'expected exactly {destTypeId}/{destId}' }
  }
  const [rawType, rawId] = slug
  if (
    typeof rawType !== 'string' ||
    !DEST_TYPE_ID_PATTERN.test(rawType) ||
    !isKnownDestTypeId(Number(rawType))
  ) {
    return { ok: false, reason: 'invalid destTypeId' }
  }
  if (typeof rawId !== 'string' || !DEST_ID_PATTERN.test(rawId)) {
    return { ok: false, reason: 'invalid destId' }
  }
  return { ok: true, params: { destTypeId: Number(rawType), destId: rawId } }
}

/**
 * Validates `req.query.slug` and answers 400 when it is not acceptable. The
 * rejection is logged at WARN with the route and a length-limited copy of the
 * value; the logger adds the caller's identity from the request context.
 *
 * @returns the validated parameters, or `null` after the response was sent.
 */
export const validateDestinationPathParams = (
  req: NextApiRequest,
  res: NextApiResponse,
  route: string
): DestinationPathParams | null => {
  const check = checkDestinationSlug(req.query.slug)
  if (check.ok === true) return check.params
  logger.warn(PATH_PARAM_REJECTED_EVENT, {
    event: PATH_PARAM_REJECTED_EVENT,
    route,
    reason: check.reason,
    rejectedValue: truncate(req.query.slug),
  })
  res.status(400).json({ error: 'Invalid destination identifier.' })
  return null
}

/**
 * {@link validateDestinationPathParams}, then confirms the destination exists.
 * Answers 404 when it does not, so no Hub call or write is made for an ID
 * that names no destination.
 *
 * Access to the destination is decided before the handler runs, by the
 * route's `scope` declaration in `routeAuthz.ts`.
 *
 * @returns the parameters and the stored destination, or `null` after the
 * response was sent.
 */
export const resolveDestinationFromPath = async (
  req: NextApiRequest,
  res: NextApiResponse,
  route: string
): Promise<(DestinationPathParams & { destination: Destination }) | null> => {
  const params = validateDestinationPathParams(req, res, route)
  if (!params) return null
  const dbClient = await DbClientFactory.getDbClient()
  const destination = await dbClient.fetchDestination(
    params.destId,
    params.destTypeId
  )
  if (!destination) {
    res.status(404).json({ error: 'Destination not found.' })
    return null
  }
  return { ...params, destination }
}
