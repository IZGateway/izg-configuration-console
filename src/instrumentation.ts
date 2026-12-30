/**
 * Next.js calls register() once when the server starts.
 *
 * Warns when the destination allowlist has no parameter store prefix
 * (IGDD-4087): the check is always on, so every external destination URL is
 * then refused. Node runtime only, because the logger is not Edge-compatible.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { warnIfAllowlistUnconfigured } = await import(
      './lib/security/destinationAllowlist'
    )
    warnIfAllowlistUnconfigured()
  }
}
