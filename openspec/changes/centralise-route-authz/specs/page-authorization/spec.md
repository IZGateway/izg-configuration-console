# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Every page and every API route declares its authorization at its own definition site`
- TO: `### Requirement: Every page and every API route declares its authorization`

## MODIFIED Requirements

### Requirement: Every page and every API route declares its authorization

Each file under `src/pages/` SHALL either declare how it is authorized or appear in an explicit
allowlist carrying the reason it is exempt. A page declares by calling `withPageAccess(pageKey)`
at the file itself. An API route declares by passing its route key as the first argument to
`withMiddleware`, and that key names the route's row in the central route-authorization table.
No authorization decision SHALL be expressed as a path pattern matched at request time.

#### Scenario: A route declares a capability

- **WHEN** an API route's row in the route-authorization table is
  `{ capability: { page, capability } }`
- **THEN** a request to that route SHALL be authorized by `can()` against that page and
  capability before the handler runs

#### Scenario: A route that cannot yet declare a capability names its gap

- **WHEN** an API route's authorization is decided inside its own handler rather than by the
  wrapper
- **THEN** its table row SHALL be `{ inHandler: <string> }`
- **AND** that string SHALL name a follow-up ticket, so an acknowledged gap is distinguishable
  from a settled decision

#### Scenario: Acknowledged gaps are declared once, with a ticket

- **WHEN** an authorization gap is knowingly left open: an ungated page, an unwrapped route, a
  handler-decided route, or a declared capability nothing reads
- **THEN** it SHALL be recorded as a row in a single typed debt table
- **AND** that row SHALL carry a ticket reference, required by the type rather than by
  convention
- **AND** exemptions that are permanently correct SHALL NOT be recorded there, so that a debt
  row never reads as a clearance

#### Scenario: Acknowledged gaps may shrink but never grow

- **WHEN** a change adds a new handler-decided declaration to the route-authorization table
  without adding a corresponding debt row
- **THEN** the test suite SHALL fail, because the count found in the table no longer equals the
  count declared in the debt table
- **AND** closing a gap SHALL mean replacing the declaration with a capability and deleting its
  row, with no separate ceiling to adjust

#### Scenario: A wrapper call with no declaration does not compile

- **WHEN** an API route file calls `withMiddleware()` with no route key
- **THEN** the build SHALL fail

## ADDED Requirements

### Requirement: API route policy lives in one table keyed by route path

Every API route's authorization SHALL be declared as one row in a single table,
`src/lib/security/routeAuthz.ts`, keyed by the route's path under `src/pages/api/` without its
extension or trailing `/index`. A route SHALL name its own key, and only its own key. The table
SHALL be the one file that answers who may call each API route.

#### Scenario: An unknown key does not compile

- **WHEN** an API route file calls `withMiddleware` with a key that has no row in the table
- **THEN** the build SHALL fail

#### Scenario: A route naming another route's key fails CI

- **GIVEN** the route file `src/pages/api/denylist/[id].ts`
- **WHEN** it calls `withMiddleware` with any key other than `'denylist/[id]'`
- **THEN** the route-coverage test SHALL fail

#### Scenario: A table row with no route fails CI

- **WHEN** the table holds a row whose key does not correspond to a route file on disk
- **THEN** the route-coverage test SHALL fail, so a deleted or renamed route cannot leave a
  stale row that reads as policy

#### Scenario: A route cannot bypass the table

- **WHEN** an API route file wraps its handler with an inline authorization value instead of a
  table key
- **THEN** the route-coverage test SHALL fail

#### Scenario: Auditing who may call what

- **GIVEN** someone auditing API route permissions
- **WHEN** they open `src/lib/security/routeAuthz.ts`
- **THEN** it SHALL list every wrapped API route with its capability, per-method capabilities,
  reach requirement, feature flag, session-only, public, or in-handler declaration

#### Scenario: Centralising the declarations changes no one's access

- **GIVEN** the route declarations as they stood before this requirement
- **WHEN** they are moved into the table
- **THEN** every route SHALL receive a declaration identical to its previous one, and every
  existing authorization test SHALL pass unchanged apart from how the wrapper is invoked
