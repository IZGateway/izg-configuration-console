/**
 * Decides whether NextAuth `debug` mode is on (IGDD-4142).
 *
 * Debug mode makes NextAuth log authentication internals: state and PKCE
 * cookie values and OAuth callback details. Those lines go to Elastic. So
 * outside local development, `NEXTAUTH_DEBUG=true` by itself is ignored. Debug
 * turns on there only if `NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION=true` is also set,
 * so one stray variable in a task definition can't turn it back on.
 *
 * The check fails closed: only NODE_ENV `development` (`next dev`) and `test`
 * (Jest) count as local. Every other value, including unset, unknown or
 * differently cased values, is treated as production. `next start` sets
 * NODE_ENV=production only when it is unset and keeps any value already in the
 * environment, so a stray NODE_ENV=staging must not re-enable debug.
 */

/** NODE_ENV values set by `next dev` and Jest. Everything else is production. */
const LOCAL_NODE_ENVS = new Set(['development', 'test'])

export type NextAuthDebugDecision = {
  /** Value to pass as NextAuth's `debug` option. */
  debug: boolean
  /** True when NEXTAUTH_DEBUG=true was requested but ignored because this is not local development. */
  suppressed: boolean
}

export function resolveNextAuthDebug(
  env: NodeJS.ProcessEnv = process.env
): NextAuthDebugDecision {
  const requested = env.NEXTAUTH_DEBUG === 'true'
  if (!requested) return { debug: false, suppressed: false }

  const isProduction = !LOCAL_NODE_ENVS.has(env.NODE_ENV ?? '')
  if (!isProduction) return { debug: true, suppressed: false }

  const overridden = env.NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION === 'true'
  return { debug: overridden, suppressed: !overridden }
}
