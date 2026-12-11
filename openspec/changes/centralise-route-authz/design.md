# Design

## Context

`withMiddleware(authz: RouteAuthz, ...middlewareNames)` in `src/lib/api/api-middleware-helper.ts`
builds the per-route stack (`logApiRequest` → `captureErrors`? → `enforceRouteAuthz(authz)` →
route-specific). Each of the 40 wrapped route files passes an inline `RouteAuthz` literal. The
two next-auth routes are allowlisted and never wrap.

Guarantees today:

1. **Compiler:** `authz` is a required parameter, so `withMiddleware()` fails `tsc`.
2. **Coverage test** (`accessregistry.test.ts`): it walks `src/pages/api/**/*.{ts,tsx}` and
   requires `export default withMiddleware(` in every non-next-auth file. It also requires at
   least 42 files, so a broken glob cannot empty the test.
3. **Ratchet:** the count of `inHandler:` in route sources must equal the number of
   `AUTHZ_DEBT` rows of kind `in-handler`.
4. **Unwired-flag check:** no `unwired-flag` debt row may name a `page: 'x', capability: 'y'`
   that some route declares, found by regex over route sources.

The `scope` extractors used today come from three places: `destIdFromSlug` (exported by the
middleware helper), the `scopeFrom*` factories in `apiKeyAuthz.ts`, and three inline lambdas
(`allowedusers` ×2, `console/metrics`). `changerequest/index.ts` also defines a local
`destIdFromBody`.

## Goals / Non-Goals

**Goals**
- One file answers "who may call what" for every wrapped API route.
- Keep the fail-at-build property: no key fails `tsc`, and an unknown key fails `tsc`.
- Add the check a table needs: each route uses its own key, and each row has a route.
- No change to any access decision.

**Non-Goals**
- Less repetition at each route. Each file still has one line.
- Generating the table from the role matrix.
- Pages (`withPageAccess` / `PAGE_ENTRY`).

## Decisions

### 1. Key = route path under `src/pages/api/`, URL-shaped

`src/pages/api/accessgroups/index.ts` → `'accessgroups'`;
`src/pages/api/accessgroups/[sortKey].ts` → `'accessgroups/[sortKey]'`;
`src/pages/api/apikeys/renew/index.ts` → `'apikeys/renew'`. The extension and trailing `/index`
are stripped, the same normalisation `pageKeyOf` already uses for pages. The key reads as the URL
an auditor would recognise, and the test can derive it from the file path without any
configuration.

Rejected: **named policy keys**. Shared rows are shorter, but a route could name the wrong one
and nothing would catch it (see proposal).

Rejected: **file path with extension** (`'accessgroups/[sortKey].ts'`). This matches the existing
`AUTHZ_DEBT` subjects, but `.ts` vs `.tsx` is an implementation detail that would leak into the
policy. The debt-row check converts the subject's file path to a key instead (Decision 5).

### 2. The table is a `satisfies` record, and the key type is derived from it

```ts
export const ROUTE_AUTHZ = {
  'accessgroups': { byMethod: { GET: {...}, POST: {...} } },
  ...
} as const satisfies Record<string, RouteAuthz>

export type RouteKey = keyof typeof ROUTE_AUTHZ
```

`satisfies` type-checks every row against `RouteAuthz` and keeps the literal key set, so
`RouteKey` is a union of exactly the keys present. `withMiddleware(key: RouteKey, ...)` then
rejects both a missing argument and an unknown key at compile time. If `as const` fights
the mutable array types in `RouteAuthz` (`CapabilityRef[]`), drop it. `satisfies` alone already
keeps the key literals.

Rows are sorted alphabetically by key, so the file reads like the route tree, and each row keeps
its existing explanatory comment (moved from the route file). The rationale comment on
`RouteAuthz` about "no central pattern → capability table" is rewritten. The objection was to
**path matching at request time**. This table is indexed by a compile-time literal and never
compared with `req.url`, so that objection does not apply.

### 3. Module layout: `routeAuthz.ts` owns the type and the shared extractors

`routeAuthz.ts` needs `RouteAuthz`, and `api-middleware-helper.ts` needs `ROUTE_AUTHZ`. If the
type stayed in the helper, the two modules would import each other. So these move to
`routeAuthz.ts`:

- `RouteAuthz`, `HttpMethod`. The helper re-exports them so existing type imports keep working.
- `destIdFromSlug`. The helper re-exports it too.
- `destIdFromBody`, from `changerequest/index.ts`.
- The three inline lambdas, which become small named extractors in the same file (behaviour
  identical). `console/metrics` keeps calling `parseConsoleMetricsRequest` from
  `src/lib/console/consoleMetrics.ts`, which has no DB or middleware imports.

`routeAuthz.ts` imports `apiKeyAuthz.ts`, which imports `DbClientFactory`. Every route already
pulled that in through its own imports or the helper, so the runtime graph does not grow in
practice. Jest suites that `jest.mock` the helper never load the real module, so they are not
affected.

### 4. `withMiddleware(key)` for routes, `wrapWithAuthz(authz)` for tests

```ts
export const wrapWithAuthz = (authz: RouteAuthz, ...names: MiddlewareName[]) => { /* today's body */ }
const withMiddleware = (key: RouteKey, ...names: MiddlewareName[]) =>
  wrapWithAuthz(ROUTE_AUTHZ[key], ...names)
export default withMiddleware
```

`api-middleware-helper.test.ts` exercises the enforcer with many synthetic declarations
(`{ session: true }`, `ROTATEKEY`, any-of, byMethod). Those tests switch to `wrapWithAuthz`.
That is the only change to them, so the enforcer's tests still pin its behaviour exactly.

A route could in principle call `wrapWithAuthz` and skip the table. The coverage test closes that
gap (Decision 5): a route file's default export must match
`export default withMiddleware('<its own key>'`, and the file must not mention `wrapWithAuthz`.

`middlewareNames` (`'captureErrors'`) stays at the call site. It is error handling, not
policy, and moving it would make the table carry non-authz concerns.

### 5. Coverage tests

All of these are static, like today: source regex plus a plain import of `routeAuthz.ts`. The
import is new but safe, because the module only defines data and extractors. If importing
`apiKeyAuthz` → `DbClientFactory` causes trouble under `@jest-environment node`, mock
`DbClientFactory` in the test.

- **Own key.** For each non-next-auth route file, derive `expectedKey` from its path and assert
  the source contains `export default withMiddleware(` followed by `'<expectedKey>'` as the first
  argument (whitespace and newlines allowed), and does not contain `wrapWithAuthz`.
- **Every row used.** The set of `Object.keys(ROUTE_AUTHZ)` equals the set of derived keys of
  the non-next-auth route files. This catches stale rows and missing rows. A missing row also
  fails `tsc`.
- **Ratchet.** The count of rows (and `byMethod` entries) with `'inHandler' in row` must equal
  the number of `in-handler` debt rows. This replaces the source-regex count. It is equivalent
  today: two `inHandler` entries, two debt rows.
- **Debt row → table.** Each `in-handler` debt subject (a file path) must exist on disk, and its
  derived key's row must actually contain an `inHandler`. This is stronger than today's
  existence check: closing the gap without deleting the row now fails.
- **Unwired-flag.** "Declared at a route" means some row, or some `byMethod` entry, or a
  `detail`, has `{ page, capability }` equal to the debt subject. It reads the table, not a
  regex over sources.
- The lower bound of at least 42 files, the `.tsx` coverage, and "only routes in the route tree"
  stay as they are.

### 6. Debt table subjects stay file paths

`AUTHZ_DEBT.subject` for `in-handler` rows stays `'changerequest/[...slug].ts'`, so the
in-progress tickets that reference those rows don't need to change. Only the header comment
in `authzDebt.ts` changes: it currently describes route declarations as "colocated at the route
file", which this change makes false.

## Risks / Trade-offs

- **Mistake while moving 40 declarations.** Mitigated by the migration check below and the
  unchanged enforcement suites.
- **Readability at the route.** A reader of `denylist/[id].ts` no longer sees `canManageDenyList`.
  This trade-off was accepted. The key is the URL, so the row is easy to find.
- **Table merge conflicts.** Two branches adding routes both edit one file. The rows are sorted
  and one key per line, so conflicts are small, and a mis-merge fails the coverage test.
- **Import weight.** Covered in Decision 3.

## Migration Plan

1. Add `routeAuthz.ts` with the moved type and extractors. Re-export from the helper.
2. Split the helper into `wrapWithAuthz` and `withMiddleware(key)`.
3. Move each route's literal into its row verbatim, and replace the export with
   `withMiddleware('<key>'[, 'captureErrors'])(handler)`.
4. **One-off equivalence check (not committed):** for every route, extract the first argument of
   `withMiddleware(` from `git show develop:<file>`, and the row text from `routeAuthz.ts`.
   Normalise whitespace and the identifier renames from Decision 3, and diff them. Expect zero
   differences other than the documented renames. Record the result in the PR description.
5. Update tests (Decision 5) and the spec. Run `npm run code-quality-check`, `npm run test`
   and `npm run build`.

Rollback: revert the commit. There is no data or configuration change.
