# Tasks

## 1. Central table and types

- [x] 1.1 Create `src/lib/security/routeAuthz.ts`. Move `RouteAuthz`, `HttpMethod` and
      `destIdFromSlug` there from `src/lib/api/api-middleware-helper.ts`, and re-export them from
      the helper
- [x] 1.2 Move `destIdFromBody` from `src/pages/api/changerequest/index.ts` into `routeAuthz.ts`
- [x] 1.3 Turn the inline `scope` lambdas (`allowedusers/index.ts` POST and PUT/DELETE,
      `console/metrics.ts`) into named extractors in `routeAuthz.ts`, with identical behaviour
- [x] 1.4 Add `ROUTE_AUTHZ` (`satisfies Record<string, RouteAuthz>`, rows sorted by key) and
      `RouteKey = keyof typeof ROUTE_AUTHZ`
- [x] 1.5 Rewrite the `RouteAuthz` doc comment's "no central table" rationale. The rule is no
      request-time path matching, and this table does none

## 2. Wrapper

- [x] 2.1 Rename today's `withMiddleware` body to an exported `wrapWithAuthz(authz, ...names)`
- [x] 2.2 Make the default export `withMiddleware(key: RouteKey, ...names)` call
      `wrapWithAuthz(ROUTE_AUTHZ[key], ...names)`
- [x] 2.3 Switch `src/lib/api/api-middleware-helper.test.ts` to `wrapWithAuthz` for its synthetic
      declarations, and add one test showing `withMiddleware(key)` applies that key's row

## 3. Migrate the 40 routes

- [x] 3.1 For each wrapped route under `src/pages/api/`, move its `RouteAuthz` literal and any
      explanatory comment into its row verbatim. Replace the export with
      `withMiddleware('<key>'[, 'captureErrors'])(handler)` and drop the imports it no longer uses
- [x] 3.2 Run the one-off equivalence check against `develop` (design, Migration Plan step 4)
      and save the result for the PR description

## 4. Coverage tests (`src/lib/security/accessregistry.test.ts`)

- [x] 4.1 Own-key test: each non-next-auth route's default export is
      `withMiddleware('<its derived key>'`, and the file does not mention `wrapWithAuthz`
- [x] 4.2 Every-row-used test: the table's keys equal the set of keys derived from route files
- [x] 4.3 Ratchet counts `inHandler` in the table (top level and `byMethod`) instead of in route
      sources
- [x] 4.4 Each `in-handler` debt row's file exists, and its table row actually contains an
      `inHandler`
- [x] 4.5 The unwired-flag check reads the table (`capability`, any-of, `byMethod`, `detail`)
      instead of a source regex
- [x] 4.6 Negative check, done by hand and not committed: temporarily give one route another
      route's key, an unknown key, and no key. Confirm the test fails for the first and `tsc`
      fails for the other two

- [x] 4.7 (Added during implementation) The IGDD-3549 `NO_SCOPE_ALLOWLIST` check parsed route
      sources with the TypeScript compiler API to find no-scope `REQUIRES_DESTINATION_SCOPE`
      declarations. Those sources no longer hold declarations, so it reads `ROUTE_AUTHZ` instead
      (same allowlist, same two assertions; the `typescript` import is dropped)

## 5. Docs and spec

- [x] 5.1 Update the `authzDebt.ts` header comment ("colocated at the route file")
- [ ] 5.2 Update the `page-authorization` main spec's Purpose paragraph during sync/archive

## 6. Verification

- [x] 6.1 `npm run code-quality-check` (lint and `tsc --noEmit`)
- [x] 6.2 `npm run test`, with every existing authorization suite passing unchanged apart from
      the `wrapWithAuthz` rename
- [x] 6.3 `npm run build`
