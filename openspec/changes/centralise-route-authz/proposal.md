# Centralise API route permissions in one auditable table (IGDD-3553)

## Why

Each of the console's 40 wrapped API routes declares the permission it needs inside its own
file, as the first argument to `withMiddleware`. The policy is correct and enforced, but there is
no single place to read it: answering "who may call what?" means opening 40 files. Keith Boone
raised this in review of IGDD-3472 and deferred it.

The current arrangement has one property any replacement must keep: the declaration is
mandatory, so a route that declares nothing does not build. That property caught two routes
arriving from another branch during IGDD-3472, with no reviewer involved. A plain central table
loses it, because a route that declares nothing gives the build nothing to object to. Next.js
generates a route type for pages that could prove such a table complete, but not for API routes.

The goal chosen for this change is **one auditable place for the policy**, not less repetition
at each route. Every safe design still needs one line per route.

## What Changes

- New `src/lib/security/routeAuthz.ts` holding `ROUTE_AUTHZ`: one row per API route, keyed by
  the route's own path under `src/pages/api/` (`'accessgroups/[sortKey]'`, `'apikeys/renew'`).
  Each row is today's `RouteAuthz` value moved there unchanged, including its `scope`
  extractor and `featureFlag`.
- `withMiddleware`'s required first argument becomes a `RouteKey` (`keyof typeof ROUTE_AUTHZ`)
  instead of an inline `RouteAuthz`. Leaving it out fails `tsc`, as it does today. A key that is
  not in the table also fails `tsc`.
- The coverage tests in `accessregistry.test.ts` gain three checks: each route file passes its
  **own** path as its key, every table row is used by exactly one route file, and the table has
  no row for a file that does not exist.
- The `inHandler` ratchet and the unwired-flag check read the table instead of scanning route
  sources.
- The `RouteAuthz` type, `HttpMethod` and the shared scope extractors (`destIdFromSlug`, and
  `destIdFromBody` from `changerequest/index.ts`) move to `routeAuthz.ts`. This avoids an import
  cycle with `api-middleware-helper.ts`.
- **BREAKING (internal only):** routes can no longer pass an inline `RouteAuthz`. Tests that need
  an inline declaration use a separately exported `wrapWithAuthz`, which the coverage test
  forbids route files from calling.

## What Does Not Change

- **Nobody's access changes.** The decision logic (`enforceRouteAuthz`, `can()`, reach, tenancy
  guard, feature flags, audit events) is untouched. The same `RouteAuthz` value reaches the
  enforcer for every route.
- There is still no path pattern matched at request time. The key is a compile-time string
  literal that indexes a record. It is never compared against the request URL.
- Page gating (`withPageAccess`, `PAGE_ENTRY`) is out of scope.
- Generating the table from the role matrix is out of scope. The ticket suggests that as the
  strongest future version, once the matrix becomes authoritative.

## Rejected Alternative

**Named policy keys** (`'accessControl.manage'`, shared across routes) would make the table
shorter. But a route could point at the wrong row and nothing would catch it. Route-path keys
let the test require that each file uses its own key, so copying another route's key fails CI.

## Impact

- **Auth:** security-sensitive refactor with no intended behaviour change. The existing
  enforcement tests in `api-middleware-helper.test.ts` and `src/__tests__/api/**` are the
  regression net. In addition, a one-off check during migration compares each route's
  declaration on `develop` with its table row, text for text (design, Migration Plan).
- **Code:** `src/lib/api/api-middleware-helper.ts`, a new `src/lib/security/routeAuthz.ts`,
  all 40 wrapped routes under `src/pages/api/` (one-line export change each),
  `src/lib/security/accessregistry.test.ts`, `src/lib/security/authzDebt.ts` (doc comment), and
  `src/lib/api/api-middleware-helper.test.ts`.
- **Trade-off accepted:** reading a route file no longer shows what it requires. The reader
  follows the key to the table instead.
- **Specs:** `page-authorization`. "Declares at its own definition site" becomes "names its
  row in the central table".
