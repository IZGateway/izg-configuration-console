import IZGHubStatusHistoryEndpoint from '../IZGHubStatusHistoryEndpoint'
import {
  assertSafeDestinationUrl,
  assertSafeRawDestinationUri,
  DestinationGuardContext,
  DestinationGuardResult,
  UnsafeDestinationUriError,
} from './destinationUriGuard'

/**
 * Applies the full destination URL specification to a `destUri` that is about
 * to be persisted.
 *
 * The connection test validated its own outbound target, but a `destUri` that
 * is written to a change request is far more consequential: on deploy it
 * becomes the address the IZ Gateway hub uses for real production submissions.
 * Validating only at test time enforced the rule where being wrong was
 * cheapest and skipped it where being wrong was permanent, so the same guard is
 * applied here, before a change request can be created.
 *
 * `destTypeId` is required because a relative `destUri` (for example
 * `/dev/IISService`) is legitimate: it is resolved against the configured hub
 * host for that destination type, exactly as the connection test does, and the
 * resulting absolute URL is what gets judged.
 */
const resolveDestinationUrl = (
  rawDestUri: string,
  destTypeId: number | string
): { url: URL; relative: boolean } => {
  const raw = rawDestUri.trim()

  // Already absolute with an authority: judge it as-is.
  try {
    const parsed = new URL(raw)
    if (parsed.hostname) {
      return { url: parsed, relative: false }
    }
  } catch {
    // relative path - resolved against the hub host below
  }

  const IZG_STATUS_ENDPOINT_URL = process.env.IZG_STATUS_ENDPOINT_URL || ''
  const configuredHubURLs = new IZGHubStatusHistoryEndpoint(
    IZG_STATUS_ENDPOINT_URL
  )
  // Throws when the environment has no hub URL for this destination type. That
  // is a misconfiguration, not a rejection: let it surface as a 500 rather than
  // silently accepting a URI we cannot resolve and therefore cannot validate.
  const base = new URL(configuredHubURLs.getIZGHubURL(destTypeId))

  try {
    const host = new URL(raw, base).host
    // Only a path on the Hub host itself counts as relative: anything that
    // resolves elsewhere gets the full domain check.
    return {
      url: new URL(`https://${host}${raw}`),
      relative: host === base.host,
    }
  } catch {
    throw new UnsafeDestinationUriError(
      `Destination URL "${raw}" is malformed and cannot be validated.`
    )
  }
}

/**
 * `context` carries the destination ID (for its allowlist pin), the user and
 * the operation (for the violation log), and `skipAllowlist` for a draft save
 * (IGDD-4087). Returns the draft-save warning, if any.
 */
export const assertSafeDestinationUri = async (
  rawDestUri: string,
  destTypeId: number | string,
  context: Omit<DestinationGuardContext, 'relative' | 'rawUri'> = {}
): Promise<DestinationGuardResult> => {
  // Raw string first: parsing normalises away evidence such as the single
  // slash in `https:/evil.com` - see assertSafeRawDestinationUri.
  assertSafeRawDestinationUri(rawDestUri)
  const { url, relative } = resolveDestinationUrl(rawDestUri, destTypeId)
  return assertSafeDestinationUrl(url, {
    ...context,
    relative,
    rawUri: rawDestUri,
  })
}

export default assertSafeDestinationUri
