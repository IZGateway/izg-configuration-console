import { Middleware } from 'next-api-middleware'
import logger from '../../../logger'
import { NextApiHandler, NextApiRequest, NextApiResponse } from 'next'
import { asyncRequestContext } from '../../lib/Context'
import { buildRequestContext } from '../../lib/requestContext'
import { logAccessDenied } from '../../lib/security/accessDeniedAudit'
import { subjectOf } from '../../lib/security/authzsubject'
import {
  logInvalidSession,
  logOktaUnreachable,
  requestFacts,
  VERIFICATION_FAILED_MESSAGE,
} from '../../lib/security/invalidSessionAudit'
import { toEcsUrl } from '../../lib/utils/ecsUrl'
import type { CcRole } from '../../lib/security/rolemapping'
import {
  CapabilityRef,
  decideCapability,
  grantingRoleForRoute,
  requiresDestinationScope,
} from '../../lib/security/accessregistry'
import {
  ROUTE_AUTHZ,
  type HttpMethod,
  type RouteAuthz,
  type RouteKey,
} from '../../lib/security/routeAuthz'

// Re-exported so existing imports from this module keep working. The type and
// the shared extractor live in `routeAuthz.ts` (IGDD-3553), which the table
// needs and which this module imports — keeping them here would make the two
// modules import each other.
export { destIdFromSlug } from '../../lib/security/routeAuthz'
export type { HttpMethod, RouteAuthz, RouteKey } from '../../lib/security/routeAuthz'

/**
 * This module lives under `src/lib/api/`, NOT `src/pages/api/` (IGDD-3472).
 *
 * The framework serves every file in the page tree as a route regardless of
 * intent. While this file sat there it was routable at
 * `/api/api-middleware-helper`, where a request would call
 * `withMiddleware(req, res)` — treating the request and response as middleware
 * names — get back the wrapper function, and never send a response, resolving
 * without a reply.
 *
 * Be precise about the severity: `src/middleware.ts` stood in front of it.
 * `withAuth` redirects an unauthenticated request to sign-in, and DPoP
 * enforcement redirects any `/api/*` request without an `x-dpop-proof` header
 * — which address-bar navigation never has, since the proof is attached by the
 * `window.fetch` interceptor in `_app.tsx`. So the handler was reachable only
 * by an in-app fetch, and nothing in the app fetched it. This was a latent
 * defect caught by defence in depth, not a live unauthenticated hang. It is
 * moved because a module in the route tree is one config change away from
 * being served for real, not because it was being exploited.
 */

const LOG_LEVEL = process.env.LOG_LEVEL || 'info'

// Catch any errors
const captureErrors: Middleware = async (req, res, next) => {
  try {
    await next()
  } catch (error) {
    logger.error('Unhandled error in request', {
      url: toEcsUrl(req.url),
      method: req.method,
      query: req.query,
      statusCode: 500,
      errorMessage: error.message,
      errorType: error.name,
      stack: error.stack,
    })
    res.status(500)
    res.json({ error: error })
  }
}

// log the api requests and response code
const logApiRequest: Middleware = async (req, res, next) => {
  const context = asyncRequestContext.getStore()
  const user = context?.user || null
  const sub = context?.sub || null
  if (LOG_LEVEL.toLocaleLowerCase() === 'debug') {
    logger.warn(
      'WARNING: LOG_LEVEL is set to DEBUG, this will log sensitive information for every API request'
    )
    logger.info('API Request ' + req.url, {
      req,
      res,
      user,
      sub,
      'x-forwarded-for': req.headers['x-forwarded-for'] || null,
      'user-agent': req.headers['user-agent'] || null,
    })
  } else {
    logger.info('API Request ' + req.url, {
      user,
      sub,
      'x-forwarded-for': req.headers['x-forwarded-for'] || null,
      'user-agent': req.headers['user-agent'] || null,
    })
  }
  await next()
}

/**
 * Enforcer 2 of 2: the generic route authorization middleware (IGDD-3472).
 *
 * The other is `withPageAccess`. Neither contains policy — both call the same
 * untouched `can()`. Built per route from its `RouteAuthz` declaration and
 * prepended **after** `logApiRequest`, so the request log still precedes any
 * denial.
 */
const enforceOktaOrigin = (authz: RouteAuthz): Middleware => {
  return async (req, res, next) => {
    // Only a `public` route has no caller to verify. `inHandler` routes are
    // checked like the rest: they are where an unchecked session would do the
    // most harm.
    if ('public' in authz) return next()
    const verification = asyncRequestContext.getStore()?.verification
    // No session at all is not an invalid one: the existing 401 branches (and
    // each `inHandler` route's own check) answer it exactly as before.
    if (!verification || verification.status === 'none' || verification.status === 'verified') {
      return next()
    }
    if (verification.status === 'invalid') {
      logInvalidSession(requestFacts(req, 'api'), verification)
      res.status(401).send('unauthorized')
      return
    }
    logOktaUnreachable(requestFacts(req, 'api'), verification)
    res.status(503).json({
      error: 'okta_unreachable',
      message: VERIFICATION_FAILED_MESSAGE,
    })
  }
}

const enforceRouteAuthz = (authz: RouteAuthz): Middleware => {
  return async (req, res, next) => {
    const context = asyncRequestContext.getStore()
    const user = context?.user || 'unknown'
    const session = context?.session
    const subject = subjectOf(session)

    const forbid = () => res.status(403).send('forbidden')

    // A throwing `scope` extractor is an infrastructure failure (e.g. a
    // DynamoDB outage inside `prefixOf`), not a permission decision —
    // swallowing it and falling through to "no destination" would make an
    // outage indistinguishable from a legitimate deny in the audit trail,
    // with nothing alerting (the exact failure mode `canActOnJurisdiction`'s
    // own doc comment in `apiKeyAuthz.ts` was written to avoid). Logged at
    // error level and answered with 500, not 403 — this is a 50x, not a 40x.
    const scopeResolutionFailed = (error: unknown) => {
      logger.error('Route scope extractor failed', {
        url: toEcsUrl(req.url),
        method: req.method,
        errorMessage: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })
      res.status(500).send('internal server error')
    }

    // The destination the request acts on, for REQUIRES_DESTINATION_SCOPE
    // capabilities. `hasScope` records whether a `scope` extractor was
    // declared at all — independent of whether it resolved anything — so
    // `decideRouteCapability` can tell "declared, but no destination named"
    // (global-reach fallback) from "declared destination did not resolve"
    // (deny all roles) and "not declared" (capability alone governs).
    //
    // Declared here (mutated further down, after the early-exit checks
    // below) so the `deny`/`decide` closures that default to it can be
    // defined once, ahead of every branch that calls them.
    let scope: string | null | undefined
    let hasScope = false

    const deny = (ref: CapabilityRef, s: string | null | undefined = scope) => {
      // A caller who holds the capability somewhere but not for this
      // destination is a reach denial; say so, and name the destination.
      const reachDenial =
        requiresDestinationScope(ref) && decideCapability(subject, ref)
      // `apikeys.*` is the one REQUIRES_DESTINATION_SCOPE page block whose
      // resolved value is a jurisdiction prefix, not a destination id —
      // logging it as `destId` would be misleading in a query by actual
      // destination. `jurisdictionId` already exists on `AccessDeniedEvent`
      // for exactly this (it was the old in-handler apikeys gate's field,
      // orphaned when that gate was replaced by this one — IGDD-3549 review
      // follow-up), so reuse it rather than adding a new field.
      const scopeField = ref.page === 'apikeys' ? 'jurisdictionId' : 'destId'
      logAccessDenied({
        reason: reachDenial
          ? s === null
            ? 'destination could not be resolved'
            : s
              ? 'Destination outside caller reach'
              : 'destination-scoped capability used without a destination'
          : 'insufficient role for route access',
        deniedAt: 'api',
        page: ref.page,
        permission: `${ref.page}.${String(ref.capability)}`,
        url: req.url,
        method: req.method,
        user,
        roles: subject.roles,
        ...(s ? { [scopeField]: s } : {}),
      })
      forbid()
    }

    // An any-of failure means the caller held NONE of the alternatives, so
    // there is no single missing capability to name. Logging `refs[0]` would
    // read as "grant them this one" when any of the others would serve equally
    // — and for /api/organizations the three alternatives sit on three
    // different page blocks, so `page` would be arbitrary as well.
    const denyAnyOf = (refs: ReadonlyArray<CapabilityRef>) => {
      logAccessDenied({
        reason: 'insufficient role for route access',
        deniedAt: 'api',
        permissionAnyOf: refs.map((r) => `${r.page}.${String(r.capability)}`),
        url: req.url,
        method: req.method,
        user,
        roles: subject.roles,
      })
      forbid()
    }

    // A single alternative: the capability AND, when its data path applies no
    // jurisdiction filter, global tenancy reach — both from the SAME role.
    //
    // `decideCapability` enforces that role-locally. Asking `can(...)` and
    // `hasGlobalTenancy(subject)` as two separate questions computes
    // `(∃r: holds) ∧ (∃r: reach)`, which would let a scoped role holding a
    // guarded capability borrow reach from an unrelated global role — the exact
    // leak the guard exists to prevent. Caught in review on PR #700.
    //
    // The tenancy predicate is the function's own default rather than a lambda
    // passed from here, so this enforcer, the page gate and the nav predicate
    // cannot be edited into three different decisions.
    //
    // `grantingRoleForRoute` adds the REQUIRES_DESTINATION_SCOPE rule on top
    // (PR #756): a destination-scoped capability is decided for `scope`, per
    // role; a missing destination falls back to global-reach roles only, while
    // an invalid destination denies all roles; a capability declared with no
    // `scope` at all (`hasScope` false) is decided by capability alone, any
    // jurisdiction (IGDD-3549). `decideRouteCapability` is the same question
    // asked as a boolean — not used here, since this enforcer needs *which*
    // role, not just whether one exists: call this once and reuse the answer
    // for both the allow/deny decision and the audit-trail `grantedBy` a
    // handler reads afterward, rather than deciding the same thing twice
    // (review follow-up on IGDD-3549: `grant()` used to re-derive the role
    // separately, right after this had already computed it).
    const decide = (
      ref: CapabilityRef,
      s: string | null | undefined = scope,
      hs: boolean = hasScope
    ): CcRole | undefined => grantingRoleForRoute(subject, ref, s, hs)

    // The first alternative (of possibly several, for an any-of declaration)
    // that some held role grants, if any.
    const firstGrantingRole = (refs: ReadonlyArray<CapabilityRef>): CcRole | undefined => {
      for (const ref of refs) {
        const role = decide(ref)
        if (role) return role
      }
      return undefined
    }

    // Stash which role the decision above actually used, so a handler that
    // records an audit trail's "which role authorized this?" (IGDD-3549)
    // reads it from the request context instead of re-deciding authorization.
    const grant = (role: CcRole) => {
      if (context) context.grantedBy = role
      return next()
    }

    if ('public' in authz) {
      if (authz.detail && context) {
        context.detailGranted = decideCapability(subject, authz.detail)
      }
      return next()
    }

    // The handler owns the decision. Declared, ticketed and counted, but not
    // enforced here.
    if ('inHandler' in authz) return next()

    // Unauthenticated is 401, never 403 — for every declaration kind that
    // requires a caller, not just `{ session: true }`.
    //
    // Without this, a request with no resolvable session reached the capability
    // branches with `subjectOf(undefined)` → zero roles → a 403 and an
    // `AccessDenied` event naming a permission nobody was denied. That is an
    // authentication failure wearing an authorization failure's clothes: wrong
    // status for the caller, and a false RBAC denial in the very
    // `eventType:AccessDenied` query this change adds `deniedAt`/`permission`
    // to support. A session expiring between the edge `withAuth` check and the
    // handler is enough to trigger it. The page gate and the `{ session: true }`
    // branch below already special-cased this; the others did not. Raised by
    // review on PR #700.
    if (!session?.user) {
      // No audit event, for the reason in the accessDeniedAudit header: an
      // expired session is not an RBAC denial, and logging it buries the real
      // ones.
      res.status(401).send('unauthorized')
      return
    }

    if ('session' in authz) return next()

    // A release/kill-switch flag, not an authorization decision — checked
    // here, ahead of any capability/scope work, so a disabled feature
    // answers directly and never reaches a (possibly DB-reading) `scope`
    // extractor or produces an `AccessDenied` audit event for an unrelated
    // role gap. Review follow-up, IGDD-3549 (Anusha, PR #778): this used to
    // be nine in-handler copies of the same check across apikeys' seven
    // routes, running after this enforcer, so every caller without an
    // apikeys role was audited as denied in any environment where the
    // feature is simply off.
    const featureFlag = 'featureFlag' in authz ? authz.featureFlag : undefined
    if (featureFlag && !featureFlag()) {
      res.status(403).json({ error: 'Forbidden - feature disabled' })
      return
    }

    if ('byMethod' in authz) {
      const method = (req.method || 'GET').toUpperCase() as HttpMethod
      const ref = authz.byMethod[method]
      if (!ref) {
        // A method the route does not declare is not authorized by omission —
        // it is not offered at all.
        res.setHeader('Allow', Object.keys(authz.byMethod).join(', '))
        res.status(405).send('method not allowed')
        return
      }
      // The handler owns this method's decision, same meaning as the
      // top-level escape hatch — declared, ticketed, counted, not enforced here.
      if ('inHandler' in ref) return next()
      // Skip the (possibly DB-reading) `scope` extractor entirely when no
      // held role could ever grant this method's capability — the same
      // prefilter the removed in-handler `requireApiKeyAccess` used ("skip
      // the DynamoDB read for a caller no held role could ever allow").
      // Review follow-up, IGDD-3549 (Anusha, PR #778).
      if (!decideCapability(subject, ref)) return deny(ref)
      let methodScope: string | null | undefined
      let methodHasScope = false
      if (ref.scope) {
        methodHasScope = true
        try {
          methodScope = await ref.scope(req)
        } catch (error) {
          return scopeResolutionFailed(error)
        }
      }
      const methodRole = decide(ref, methodScope, methodHasScope)
      if (!methodRole) return deny(ref, methodScope)
      return grant(methodRole)
    }

    // Same prefilter as the `byMethod` branch above, for the top-level
    // `capability` shape (a single ref, or an any-of array): skip `scope`
    // entirely — and the session-expensive DB read it may do — when no held
    // role could ever grant any declared alternative. Previously this
    // extractor ran unconditionally, and before the session check above even
    // existed in this function at all, so an expired session or a role with
    // no apikeys capability still triggered 1-3 DynamoDB reads per request.
    // Review follow-up, IGDD-3549 (Anusha, PR #778).
    if (authz.scope) {
      const refs = Array.isArray(authz.capability)
        ? authz.capability
        : [authz.capability]
      if (!refs.some((ref) => decideCapability(subject, ref))) {
        return Array.isArray(authz.capability)
          ? denyAnyOf(authz.capability)
          : deny(authz.capability)
      }
      hasScope = true
      try {
        scope = await authz.scope(req)
      } catch (error) {
        return scopeResolutionFailed(error)
      }
    }

    // A single declared capability keeps the precise `permission` field; an
    // any-of cannot, so the two denials are reported differently.
    if (!Array.isArray(authz.capability)) {
      const role = decide(authz.capability)
      if (!role) return deny(authz.capability)
      return grant(role)
    }

    // Any-of, and the tenancy guard is evaluated **per alternative**, not
    // across the array. /api/organizations accepts three capabilities, two of
    // which are guarded; a caller holding only the unguarded third must still
    // pass, or Jurisdiction Operations and Support lose the route silently.
    const anyOfRole = firstGrantingRole(authz.capability)
    if (anyOfRole) return grant(anyOfRole)
    return denyAnyOf(authz.capability)
  }
}

// Hoisted so `withMiddleware`'s parameter can be typed against its keys: a
// caller naming a middleware that is not here (one since removed, as
// `checkAdmin` was in IGDD-3498) is a compile error rather than an `undefined`
// in the stack that 500s every request. Raised by review on PR #767.
const middlewareMap = {
  logApiRequest,
  captureErrors,
} satisfies Record<string, Middleware>

type MiddlewareName = keyof typeof middlewareMap

/**
 * Wraps a handler with the middleware stack for an explicit `RouteAuthz`.
 *
 * **Not for route files.** A route names its row in `ROUTE_AUTHZ` through
 * `withMiddleware(key)` instead, so the table stays the one place that answers
 * who may call it; the route-coverage test fails any file under
 * `src/pages/api/` that mentions this function. It is exported for the
 * enforcer's own tests, which exercise synthetic declarations that are not
 * any route's policy.
 */
export const wrapWithAuthz = (
  authz: RouteAuthz,
  ...middlewareNames: MiddlewareName[]
) => {
  // `logApiRequest` is prepended for every route rather than named by callers,
  // so drop it from the caller list if someone passes it explicitly.
  const declaredNames = Array.from(new Set(middlewareNames)).filter(
    (name) => name !== 'logApiRequest'
  )
  // `captureErrors`, where a route declares it, keeps its original position
  // ahead of everything else it used to wrap — which now includes the
  // authorization decision. The first version of this stack put
  // `enforceRouteAuthz` at index 1, ahead of the declared list, so on the four
  // routes that declare `captureErrors` a throw inside the denial path (a
  // logger transport failure, say) escaped the trap that previously covered it:
  // no structured error log, no 500 body, just a dropped request. Raised by
  // review on PR #700.
  const errorTrap = declaredNames.filter((name) => name === 'captureErrors')
  const routeSpecific = declaredNames.filter((name) => name !== 'captureErrors')
  // The order is written out rather than reached by index arithmetic: the
  // request log must precede any denial (so a denied request still appears in
  // the access log), the error trap must wrap everything after it, and
  // authorization must precede every route-specific middleware. A
  // `splice(1, 0, ...)` here would silently put authorization in the wrong
  // place the first time anything else is prepended.
  const stack: Middleware[] = [
    logApiRequest,
    ...errorTrap.map((name) => middlewareMap[name]),
    // Before every authorization branch (IGDD-4081): verification precedes
    // authorization, so an unverifiable session gets the authentication failure.
    enforceOktaOrigin(authz),
    enforceRouteAuthz(authz),
    ...routeSpecific.map((name) => middlewareMap[name]),
  ]

  return (handler: NextApiHandler) => {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      // Setup the per-request audit context (shared with getServerSideProps reads).
      // API requests need a session bound to the browser's key (Decision 4).
      // A `public` route has no caller to bind, so it does not require one.
      const context = await buildRequestContext(req, res, {
        requireBoundKey: !('public' in authz),
      })
      await asyncRequestContext.run(context, async () => {
        const dispatch = async (i: number): Promise<void> => {
          if (i < stack.length) {
            await stack[i](req, res, () => dispatch(i + 1))
          } else {
            await handler(req, res)
          }
        }
        await dispatch(0)
      })
    }
  }
}

/**
 * The route wrapper. `key` is the route's own path under `src/pages/api/`
 * (extension and trailing `/index` stripped) and names its row in
 * `ROUTE_AUTHZ`. Required, and typed against the table's keys, so a route that
 * names no key or an unknown key fails `tsc`; the route-coverage test checks
 * the key is the route's own (IGDD-3553).
 *
 * The lookup happens once, when the route module loads — the key is a literal
 * written in the route file, never derived from or compared with the request
 * URL.
 */
const withMiddleware = (key: RouteKey, ...middlewareNames: MiddlewareName[]) =>
  wrapWithAuthz(ROUTE_AUTHZ[key], ...middlewareNames)

export default withMiddleware
