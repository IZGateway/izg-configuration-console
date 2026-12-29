/**
 * Decides whether NextAuth `debug` mode is on (IGDD-4142).
 *
 * Debug mode makes NextAuth log authentication internals: state and PKCE
 * cookie values and OAuth callback details. Those lines go to Elastic. So in a
 * production build, `NEXTAUTH_DEBUG=true` by itself is ignored. Debug turns on
 * there only if `NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION=true` is also set, so one
 * stray variable in a task definition can't turn it back on.
 *
 * `next start` (what the container runs) always sets NODE_ENV=production, so
 * every deployed environment counts as production here. `next dev` and Jest do
 * not.
 */

export type NextAuthDebugDecision = {
  /** Value to pass as NextAuth's `debug` option. */
  debug: boolean
  /** True when NEXTAUTH_DEBUG=true was requested but ignored because this is production. */
  suppressed: boolean
}

export function resolveNextAuthDebug(
  env: NodeJS.ProcessEnv = process.env
): NextAuthDebugDecision {
  const requested = env.NEXTAUTH_DEBUG === 'true'
  if (!requested) return { debug: false, suppressed: false }

  const isProduction = env.NODE_ENV === 'production'
  if (!isProduction) return { debug: true, suppressed: false }

  const overridden = env.NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION === 'true'
  return { debug: overridden, suppressed: !overridden }
}
