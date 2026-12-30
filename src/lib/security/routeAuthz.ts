import type { NextApiRequest } from 'next'
import type { CapabilityRef } from './accessregistry'
import {
  isApiKeyManagementEnabled,
  scopeFromCredentialSortKeyInBody,
  scopeFromCredentialSortKeyInQuery,
  scopeFromJurisdictionIdInBody,
  scopeFromJurisdictionIdInQuery,
} from './apiKeyAuthz'
import { parseConsoleMetricsRequest } from '../console/consoleMetrics'

/**
 * Who may call which API route: one row per wrapped route under
 * `src/pages/api/` (IGDD-3553).
 *
 * Each route file names its own row as the required first argument of
 * `withMiddleware`: `withMiddleware('denylist/[id]')(handler)`. The key is the
 * route's path under `src/pages/api/` with its extension and any trailing
 * `/index` stripped, so it reads as the URL an auditor would recognise.
 *
 * What holds this table to the route tree:
 *
 *  - **The compiler.** `RouteKey` is derived from this table's keys, so a
 *    route that names no key, or a key with no row, fails `tsc`.
 *  - **The route-coverage tests** in `accessregistry.test.ts`. Each route
 *    must name its *own* key (copying another route's key fails CI), must not
 *    bypass the table through `wrapWithAuthz`, and every row here must
 *    correspond to a route file on disk, so a deleted or renamed route cannot
 *    leave a stale row that reads as policy.
 *
 * This module only defines data and the `scope` extractors the rows use.
 * Rows are sorted by key, so the file reads like the route tree.
 */

/**
 * Shared `scope` extractor for the `/{destTypeId}/{destId}` slug shape used
 * by seven route declarations. Security-relevant and previously copied
 * inline into each: a fix to one copy (e.g. rejecting a non-string or array
 * slug) would not have reached the others. PR #771 review (Anusha).
 */
export const destIdFromSlug = (req: NextApiRequest): string | undefined =>
  (req.query.slug as string[] | undefined)?.[1]

/**
 * `scope` extractor for `changerequest` POST and PUT (moved from
 * `changerequest/index.ts`, IGDD-3553).
 *
 * `req.body` arrives as a raw string here, not a parsed object: the frontend
 * sends no `Content-Type: application/json` header, so Next's default body
 * parser leaves it untouched — the handler itself calls `JSON.parse(req.body)`
 * for the same reason. A thrown extractor is treated by
 * api-middleware-helper as an infrastructure failure: it logs the error and
 * returns 500 rather than treating malformed JSON as naming no destination.
 */
export const destIdFromBody = (req: { body?: string }): string | undefined =>
  JSON.parse(req.body || '{}').destId

/**
 * `scope` extractor for `allowedusers` POST and DELETE: the destination named
 * by the parsed body's `destinationId` (formerly an inline lambda, IGDD-3553).
 */
export const destinationIdFromBody = (req: NextApiRequest): string | undefined =>
  req.body?.destinationId

/**
 * `scope` extractor for `console/metrics`: the `destId` of a body that parses
 * as a valid metrics request, else none (formerly an inline lambda,
 * IGDD-3553).
 */
export const consoleMetricsDestId = (req: NextApiRequest): string | undefined =>
  parseConsoleMetricsRequest(req.body).value?.destId

export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS'

/**
 * How a route is authorized: the value of the route's row in `ROUTE_AUTHZ`.
 * A route names that row as the **required first argument** of
 * `withMiddleware`, so once a file calls the wrapper, forgetting to declare is
 * a build failure rather than a silently-unprotected route.
 *
 * There is deliberately no **path matching at request time**: adding a
 * path-matching layer to an authorization decision makes trailing slashes,
 * URL-encoded separators, case handling and rule ordering into bypass vectors,
 * which is a well-known authorization-bypass class. `ROUTE_AUTHZ` does none of
 * that. Its key is a compile-time string literal written in the route file,
 * used to index a record once when the module loads, and never compared with
 * `req.url`. A required argument is fail-closed *earlier* — build time rather
 * than request time — with no matching layer at all.
 *
 * This is a second layer, **not the guarantee**. It says nothing about a file
 * that bypasses the wrapper entirely; the route-coverage test in
 * `accessregistry.test.ts` is what holds that line.
 */
export type RouteAuthz =
  /**
   * Authorized by capability. An array means **any-of** — the caller needs one
   * of them, which is right for a lookup route shared by several surfaces.
   *
   * `scope` names the destination the request acts on, and may resolve it
   * asynchronously (e.g. a database lookup keyed by a value on the request),
   * not only read one already present on `req`. It is read only for
   * capabilities in `REQUIRES_DESTINATION_SCOPE`, which are then decided for
   * that destination, per role.
   *
   * Omitting `scope` entirely is a deliberate declaration, not an oversight:
   * it authorizes the capability alone, any role, any jurisdiction — correct
   * for a route whose data path narrows to the caller's own reach afterward
   * rather than naming one destination up front. A declared `scope` that
   * resolves to `undefined` falls back to roles with global reach only; `null`
   * means the named destination is invalid and denies all roles. A thrown
   * extractor is an infrastructure failure. Run before the handler, so it
   * must not trust or mutate the request beyond reading the identifier.
   */
  | {
      capability: CapabilityRef | CapabilityRef[]
      scope?: (
        req: NextApiRequest
      ) => string | null | undefined | Promise<string | null | undefined>
      /**
       * A release/kill-switch flag, checked right after authentication and
       * ahead of any capability/scope decision. `false` answers 403 directly
       * and never reaches `scope`, the capability check, or the
       * `AccessDenied` audit log — a disabled feature is not an RBAC
       * decision, so it must not produce one (review follow-up, IGDD-3549:
       * nine in-handler copies of this check across apikeys' seven routes
       * were producing `AccessDenied` events for callers who simply lacked
       * an apikeys role, in any environment where the feature is off).
       */
      featureFlag?: () => boolean
    }
  /**
   * Per-method capability. Required, not a nicety: several route files handle
   * a read and a write in one handler, and one capability per file would
   * conflate view with mutate. A method absent from the map is `405`.
   *
   * A method entry carries its own `scope` extractor, same meaning as the
   * top-level `capability` variant's - read only for capabilities in
   * `REQUIRES_DESTINATION_SCOPE`, optional with the same deliberate-omission
   * meaning, and may resolve asynchronously. A method entry may instead be
   * `{ inHandler: string }` for the rare case where the destination can't be
   * named without a database lookup the declaration site can't do; the string
   * must name a follow-up ticket, same as the top-level escape hatch, and is
   * counted by the same `inHandler` ratchet.
   */
  | {
      byMethod: Partial<
        Record<
          HttpMethod,
          | (CapabilityRef & {
              scope?: (
                req: NextApiRequest
              ) => string | null | undefined | Promise<string | null | undefined>
            })
          | { inHandler: string }
        >
      >
      /** Same meaning as the top-level `capability` shape's `featureFlag`, shared across every method. */
      featureFlag?: () => boolean
    }
  /** Authenticated session required; the handler does its own row filtering. */
  | { session: true }
  /**
   * The handler decides. **The string must name a follow-up ticket.**
   *
   * This is a comment with a type and must be treated as one: nothing verifies
   * the string describes what the handler actually does, and nothing stops a
   * later change deleting the inline check while the reassuring declaration
   * stays behind. Every one of these carries a matching `AUTHZ_DEBT` row, and
   * a test asserts the two counts are equal — so an acknowledged gap may be
   * closed, never added.
   */
  | { inHandler: string }
  /**
   * Deliberately unauthenticated. The string is the reason.
   *
   * `detail` is for a public route that returns more to some callers: the
   * capability that unlocks the fuller response. It is decided here, like
   * every other declared capability, and the answer is left on the request
   * context for the handler to read through `currentDetailGranted()`. It never
   * refuses a request. The handler must not decide it again itself, so the
   * decision stays visible at the declaration, and removing `detail` fails
   * closed: every caller gets the public response (IGDD-3552, PR #786 review).
   */
  | { public: string; detail?: CapabilityRef }

const ROUTE_AUTHZ_ROWS = {
  // Read and write in one handler, so one capability per file would conflate
  // viewing the access groups with changing them.
  'accessgroups': {
    byMethod: {
      GET: { page: 'accesscontrol', capability: 'canViewAccessControl' },
      POST: { page: 'accesscontrol', capability: 'canManageAccessGroups' },
    },
  },

  'accessgroups/[sortKey]': {
    byMethod: {
      PUT: { page: 'accesscontrol', capability: 'canManageAccessGroups' },
      DELETE: { page: 'accesscontrol', capability: 'canManageAccessGroups' },
    },
  },

  'adsfiletypes': {
    byMethod: {
      GET: { page: 'accesscontrol', capability: 'canViewAccessControl' },
      POST: { page: 'accesscontrol', capability: 'canManageAdsFileTypes' },
    },
  },

  'adsfiletypes/[id]': {
    byMethod: {
      DELETE: { page: 'accesscontrol', capability: 'canManageAdsFileTypes' },
    },
  },

  // Before IGDD-3472 this route carried 'captureErrors' and NO authorization, so
  // any authenticated session could reach it. IGDD-3472 closed that with one
  // capability across every method. IGDD-3546 narrows further: GET (view) and
  // POST/DELETE (mutate) now require separate capabilities, so a view-only role
  // can see the list without being able to change it. GET is also row-scoped by
  // jurisdiction (fetchAllowedUsersByDestination).
  //
  // protect-connection-pages-and-endpoints (IGDD-3545/3548): POST/DELETE's
  // `scope` reads `body.destinationId`, so capability and reach are now
  // evaluated combined, role-local, by `decideRouteCapability`
  // (REQUIRES_DESTINATION_SCOPE) — closing the `split-decision` debt row that
  // used to track this route's independent capability+reach checks. GET needs
  // no `scope`: it has no single destination, only jurisdiction-filtered rows.
  'allowedusers': {
    byMethod: {
      GET: { page: 'onboarding', capability: 'canViewOnboarding' },
      POST: {
        page: 'onboarding',
        capability: 'canManageSenders',
        scope: destinationIdFromBody,
      },
      DELETE: {
        page: 'onboarding',
        capability: 'canManageSenders',
        scope: destinationIdFromBody,
      },
    },
  },

  // Before IGDD-3472 this route carried 'captureErrors' and NO authorization, so
  // any authenticated session could reach it. This route only ever serves GET,
  // so — unlike allowedusers/index.ts (IGDD-3546) — there is no mutate method to
  // separate out; canViewOnboarding alone is the correct and complete gate.
  'allowedusers/bydestination': {
    capability: { page: 'onboarding', capability: 'canViewOnboarding' },
  },

  // Before IGDD-3472 this route carried 'captureErrors' and NO authorization, so
  // any authenticated session could reach it. This route only ever serves GET,
  // so — unlike allowedusers/index.ts (IGDD-3546) — there is no mutate method to
  // separate out. The declaration is the coarse gate; the handler adds the
  // per-destination reach check (IGDD-3474).
  'allowedusersaudit/[...slug]': {
    capability: { page: 'onboarding', capability: 'canViewOnboarding' },
  },

  // IGDD-3549: declarative capability + reach for all four methods, closing
  // this route's `in-handler` debt row. GET declares no `scope` — the
  // capability-only shape `canListApiKeys` shares with `apikeysaudit/index.ts`
  // GET — because it lists every jurisdiction the caller reaches and
  // `scopeToOwnedJurisdictions` row-filters the result afterward, rather than
  // naming one destination up front.
  'apikeys': {
    featureFlag: isApiKeyManagementEnabled,
    byMethod: {
      GET: { page: 'apikeys', capability: 'canListApiKeys' },
      POST: {
        page: 'apikeys',
        capability: 'canCreateApiKey',
        scope: scopeFromJurisdictionIdInBody(),
      },
      PATCH: {
        page: 'apikeys',
        capability: 'canRevokeApiKey',
        scope: scopeFromCredentialSortKeyInBody(),
      },
      DELETE: {
        page: 'apikeys',
        capability: 'canCancelApiKey',
        scope: scopeFromCredentialSortKeyInBody(),
      },
    },
  },

  // IGDD-3549: declarative capability + reach, closing this route's
  // `in-handler` debt row. `canListApiKeys` is destination-scoped here (one
  // jurisdiction named in the query) — the other shape of the same capability
  // used capability-only on apikeys/index.ts GET and apikeysaudit/index.ts GET.
  'apikeys/domains': {
    featureFlag: isApiKeyManagementEnabled,
    capability: { page: 'apikeys', capability: 'canListApiKeys' },
    scope: scopeFromJurisdictionIdInQuery(),
  },

  // IGDD-3549: declarative capability + reach, closing this route's
  // `in-handler` debt row. Reads the OLD credential's stored `jurisdictionId`
  // (never one the caller could supply directly) — the same IDOR protection
  // as before, now expressed as the route's declared reach requirement.
  'apikeys/renew': {
    featureFlag: isApiKeyManagementEnabled,
    capability: { page: 'apikeys', capability: 'canRenewApiKey' },
    scope: scopeFromCredentialSortKeyInBody('oldSortKey'),
  },

  // IGDD-3549: declarative capability + reach, closing this route's
  // `in-handler` debt row. Reads the credential's *stored* jurisdictionId
  // (never one the caller could supply directly) — the same IDOR protection
  // as before, now expressed as the route's declared reach requirement.
  'apikeys/token': {
    featureFlag: isApiKeyManagementEnabled,
    capability: { page: 'apikeys', capability: 'canCreateApiKey' },
    scope: scopeFromCredentialSortKeyInBody(),
  },

  // IGDD-3549: declarative capability + reach for both methods, closing this
  // route's `in-handler` debt row. GET reads the credential's stored
  // jurisdictionId (never one the caller could supply directly — the IDOR
  // protection already in place, matching token.ts). POST keeps trusting the
  // body's `jurisdictionId` directly, matching today's code — it separately
  // validates the named domain belongs to that jurisdiction before acting.
  'apikeys/verify-domain': {
    featureFlag: isApiKeyManagementEnabled,
    byMethod: {
      GET: {
        page: 'apikeys',
        capability: 'canCreateApiKey',
        scope: scopeFromCredentialSortKeyInQuery(),
      },
      POST: {
        page: 'apikeys',
        capability: 'canCreateApiKey',
        scope: scopeFromJurisdictionIdInBody(),
      },
    },
  },

  // IGDD-3549: declarative capability, no `scope` — this list narrows to the
  // caller's owned jurisdictions afterward (scopeToOwnedJurisdictions), the
  // same capability-only shape as apikeys/index.ts GET. `canListApiKeys` is
  // destination-scoped on domains.ts (one jurisdiction named in the request);
  // declaring no `scope` here is the deliberate other half of that capability
  // (see the `hasScope` doc on `decideRouteCapability`), not an omission.
  'apikeysaudit': {
    featureFlag: isApiKeyManagementEnabled,
    capability: { page: 'apikeys', capability: 'canListApiKeys' },
  },

  // IGDD-3549: declarative capability + reach, closing this route's
  // `in-handler` debt row. `canListApiKeys` is destination-scoped here (one
  // credential's jurisdiction) — the same capability is capability-only on
  // apikeysaudit/index.ts GET (a list, row-filtered after) — the regression
  // case for the shared-capability design decision (see the `hasScope` doc on
  // `decideRouteCapability`).
  'apikeysaudit/[sortKey]': {
    featureFlag: isApiKeyManagementEnabled,
    capability: { page: 'apikeys', capability: 'canListApiKeys' },
    scope: scopeFromCredentialSortKeyInQuery(),
  },

  // A privilege fix, not cleanup. This route was wrapped in withMiddleware()
  // with no authorization middleware at all and checked only hasAccessToDestId
  // in the handler - reach without capability. IZG Support holds
  // globalTenancy: true with canCancelRequest: false, so it could cancel or
  // reschedule a change request on ANY destination in the system. The flags
  // already said no; nothing read them.
  //
  // protect-connection-pages-and-endpoints (IGDD-3545/3548): each method's
  // `scope` reads `requestBody.destId`, so capability and reach are now
  // evaluated combined, role-local, by `decideRouteCapability`
  // (REQUIRES_DESTINATION_SCOPE) — closing this route's `split-decision` row.
  // See `destIdFromBody` above for why the body is parsed here.
  'changerequest': {
    byMethod: {
      POST: {
        page: 'edit',
        capability: 'canCreateChangeRequest',
        scope: destIdFromBody,
      },
      PUT: {
        page: 'changerequest',
        capability: 'canRescheduleRequest',
        scope: destIdFromBody,
      },
      // No DELETE here: no UI caller ever sends DELETE to this bare route (both
      // real delete flows — Reset Draft, Cancel Request — use the path-param
      // route `[...slug].ts`, which fetches the record by id and checks `can()`
      // against its *stored* destId). This route's own DELETE branch used to
      // trust a client-supplied `id` with no check that it belonged to the
      // caller's validated `destId`, which let a caller authorized for one
      // destination delete another jurisdiction's change request — removed
      // rather than fixed, since `[...slug].ts` already does this correctly and
      // nothing needs a second implementation.
    },
  },

  // Same shape as changerequest/index.ts before IGDD-3472: error capture plus an
  // in-handler reach check only, so reach was checked and capability never was.
  // See the note there.
  //
  // protect-connection-pages-and-endpoints (IGDD-3545/3548): GET's `scope`
  // reads `slug[1]`, closing its `split-decision` row via the same combined,
  // role-local check `decideRouteCapability` runs declaratively elsewhere.
  // DELETE stays `inHandler` — its destination id only exists after the
  // in-handler database lookup in the route's handler, which no declarative
  // `scope` extractor can express — so this one row converts to `in-handler`
  // rather than disappearing; see authzDebt.ts.
  'changerequest/[...slug]': {
    byMethod: {
      GET: {
        page: 'changerequest',
        capability: 'canViewDetails',
        scope: destIdFromSlug,
      },
      DELETE: {
        inHandler:
          'IGDD-3545/3548: destination id only known after fetching the change request by id',
      },
    },
  },

  // Replaced the inline Okta-group check this handler used to carry:
  // canDeployChange already existed and was already IZG-Operations-only.
  // Moving it into the declaration also fixes a defect - the inline check had
  // no else branch, so a non-admin GET fell through, sent nothing, and the
  // request resolved without any response at all.
  'changerequest/deploy/[...slug]': {
    byMethod: { POST: { page: 'changerequest', capability: 'canDeployChange' } },
  },

  // Anyone who may view the destination's change request may see its status.
  // Capability and reach are decided together for the destination in the path.
  'changerequeststatus/[...slug]': {
    capability: { page: 'changerequest', capability: 'canViewDetails' },
    scope: destIdFromSlug,
  },

  // canViewConsole is in REQUIRES_DESTINATION_SCOPE, so the middleware decides it
  // for the destination `scope` names: ONE held role must grant canViewConsole
  // AND reach that destId, and a denial is audited with the destId. A body that
  // names no valid destId gives no scope, which passes only for roles reaching
  // every jurisdiction; the handler then answers those with 400.
  'console/metrics': {
    capability: { page: 'console', capability: 'canViewConsole' },
    scope: consoleMetricsDestId,
  },

  'deephealthcheck': {
    public:
      'Readiness probe for the load balancer; reports dependency reachability, not data. ' +
      'Callers get component/status/statusAt only; holders of `detail` get the full ' +
      'result. It never narrows access.',
    detail: { page: 'adminoperations', capability: 'canViewDeepHealthCheckDetail' },
  },

  'denylist': {
    byMethod: {
      GET: { page: 'accesscontrol', capability: 'canViewAccessControl' },
      POST: { page: 'accesscontrol', capability: 'canManageDenyList' },
    },
  },

  'denylist/[id]': {
    byMethod: {
      DELETE: { page: 'accesscontrol', capability: 'canManageDenyList' },
    },
  },

  'destinationaudit/[...slug]': {
    capability: { page: 'history', capability: 'canViewChangeHistory' },
    scope: destIdFromSlug,
  },

  // Handler row-filters the destination list by the caller's reach.
  'destinations': { session: true },

  'destinations/[...slug]': {
    capability: { page: 'history', capability: 'canViewConnectionInfo' },
    scope: destIdFromSlug,
  },

  // Stateless URI validation; reads and writes nothing.
  'destinationuri/validate': { session: true },

  // Every signed-in role may read the status report (target matrix: "Console —
  // status report" is granted to all roles). It returns hub-wide host metrics
  // only, no tenant data, so there is no capability or reach to decide.
  'elasticsearch/query': { session: true },

  // Reachable by ANY authenticated session before IGDD-3472.
  'encrypt': {
    capability: { page: 'adminoperations', capability: 'canManagePasswordEncryption' },
  },

  // Reachable by ANY authenticated session before IGDD-3472.
  'encryptionStatus': {
    capability: { page: 'adminoperations', capability: 'canManagePasswordEncryption' },
  },

  'healthcheck': {
    public: 'Liveness probe for the load balancer; returns no data.',
  },

  // Reference lookup: the jurisdiction list is not tenant data.
  'jurisdictions': { session: true },

  // The only route whose effective access NARROWS in IGDD-3472: it had no
  // session, capability or tenancy check at all. Both halves are required -
  // the capability, and reach over the target destination.
  //
  // protect-connection-pages-and-endpoints (IGDD-3545/3548): `scope` replaces
  // the separately-attached `checkAccessToDestIdSlug` middleware, so capability
  // and reach are now evaluated combined, role-local, via `decideRouteCapability`
  // (REQUIRES_DESTINATION_SCOPE) instead of as two independently-satisfiable
  // checks — closing this route's `split-decision` debt row. This also changes
  // a reach-only denial's status from 401 (the old middleware) to 403 (the
  // enforcer's `forbid()`); no client code branches on that distinction for
  // this route.
  'maintenance/update/[...slug]': {
    capability: { page: 'manageconnections', capability: 'canScheduleMaintainance' },
    scope: destIdFromSlug,
  },

  // Any-of: a shared lookup called from Access Control (AddDenyList,
  // AccessControl/index), the Console, and Onboarding's certificate selector.
  // Requiring a single capability would break two of the three callers.
  // The guards are evaluated per alternative. canViewAccessControl requires
  // global tenancy; canViewConsole is destination-scoped and this route names no
  // destination, so it too passes only for global-reach roles. Jurisdiction
  // Operations and Support reach this through canViewOnboarding. The
  // organization list is a sender directory, not per-jurisdiction data, and both
  // roles already reached it before IGDD-3474.
  'organizations': {
    capability: [
      { page: 'accesscontrol', capability: 'canViewAccessControl' },
      { page: 'console', capability: 'canViewConsole' },
      { page: 'onboarding', capability: 'canViewOnboarding' },
    ],
  },

  // Reachable by ANY authenticated session before IGDD-3472.
  'rotatekey': {
    capability: { page: 'adminoperations', capability: 'canManagePasswordEncryption' },
  },

  // Authorized by the matrix capability alone. IGDD-3547 dropped a second,
  // Okta-group check that the matrix could not see, which refused roles granted
  // canRefreshHubDatabase.
  'status/refresh': {
    capability: { page: 'adminoperations', capability: 'canRefreshHubDatabase' },
  },

  // Authorized by the matrix capability alone. IGDD-3547 dropped a second,
  // Okta-group check that the matrix could not see, which refused roles granted
  // canResetHubCircuitBreakers.
  'status/reset': {
    capability: { page: 'adminoperations', capability: 'canResetHubCircuitBreakers' },
  },

  // No `checkAccessToDestIdSlug` here, and no separate reach check — `scope`
  // below is resolved combined with the capability, role-local, by
  // `decideRouteCapability` (REQUIRES_DESTINATION_SCOPE), which is what used to
  // make this route's own in-handler `can()` call the only correct gate.
  'status/reset/[...slug]': {
    capability: { page: 'manageconnections', capability: 'canResetCircuitBreaker' },
    scope: destIdFromSlug,
  },

  'statushistory/[...slug]': {
    capability: { page: 'history', capability: 'canViewHubStatusHistory' },
    scope: destIdFromSlug,
  },

  // Bypassed withMiddleware entirely before IGDD-3472 — the compiler could not
  // flag it, since a file that never calls the wrapper has nothing to type-check.
  // The route-coverage test is what holds that line.
  //
  // The /api-doc page fetches the spec from here, so this check and the page's
  // server-side gate cover both the page and its content (IGDD-3550).
  'swaggerjson': {
    capability: { page: 'api-doc', capability: 'canViewApiDoc' },
  },

  'tests/connectiontest/[...slug]': {
    inHandler:
      'IGDD-3545/3548: which capability applies (test.canRunConnectionTest, edit.canRunDraftConnectionTest or changerequest.canRunHealthCheck) depends on the request body',
  },
} satisfies Record<string, RouteAuthz>

/** A key of `ROUTE_AUTHZ`: the only values `withMiddleware` accepts. */
export type RouteKey = keyof typeof ROUTE_AUTHZ_ROWS

/**
 * Every wrapped API route's authorization, keyed by its path under
 * `src/pages/api/`. Typed as `RouteAuthz` per row (the `satisfies` above
 * checks each one and fixes the key set) so readers, the wrapper and the
 * coverage tests all see the same union rather than each row's literal shape.
 */
export const ROUTE_AUTHZ: Readonly<Record<RouteKey, RouteAuthz>> = ROUTE_AUTHZ_ROWS
