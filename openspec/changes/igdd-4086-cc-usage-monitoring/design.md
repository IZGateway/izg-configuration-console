---
schema_version: '1.0'
created:
  date: '2026-12-20T16:00:27.705Z'
  user: boonek
  agent:
    name: claude-code
    version: '2'
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~14b44111-9b5e-4a7a-9aad-3acc07130fed
  summary: Design for IGDD-4086 usage monitoring
updated:
  - date: '2026-12-20T16:15:32.172Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~ac5ab919-0ccb-48c8-9d4b-4e18e4d50060
    summary: 'Production titles carry [PROD]'
  - date: '2026-12-20T16:14:22.998Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~02ff0d31-37d5-4e2d-870d-f46e0832ac2e
    summary: Match design to the implemented field names; add the environments decision
change_request: igdd-4086-cc-usage-monitoring
ticket: IGDD-4086
document_type:
  - openspec-design
---
# Design

## Context

The console already logs `InvalidSession` and `DeployRefused` events (IGDD-4081) and a `Connection Test Results` line, but nothing that says a URL changed. The new events and watches must work without touching what the routes store or return.

## Decisions

### 1. One audit module, two functions that never throw

A new `src/lib/security/ccUsageAudit.ts` exports `logChangeRequestActivity` and `logConnectionTestRun`. Each builds its fields inside a `try`, falls back to `<unknown>` for anything it cannot produce, and swallows its own errors (a failed log write is itself ignored). The routes call them after the work is done and never await anything that can reject. This is how the spec's "never fails the request" is met.

### 2. Event shape

`ChangeRequestActivity`: `eventType`, `stage` (`draft`, `submitted`, `deployed`), `destId`, `destinationType`, `userId`, `requestedUrl`, `urlChanged`, `changedFields` (names), `changes` (name to new value), `password`.
`ConnectionTestRun`: `eventType`, `destId`, `destinationType`, `userId`, `testedUrl`, `urlChanged`, `testsRun`.

The URL fields are named `requestedUrl` and `testedUrl`, never `url`. The Elastic index maps `url` as an object and drops any document whose `url` is a string (IGDD-3541). The reports title the column URL.

### 3. Strings for flags, `null` for the one number

`urlChanged` is always the string `true`, `false` or `<unknown>`, never a boolean. A boolean field cannot hold `<unknown>`, and an index that learned `boolean` from the first document would drop the first `<unknown>` one. For the same reason `testsRun` is a number, or an explicit `null` when it cannot be produced, because a string in a numeric field is dropped too. This is the one place `<unknown>` is not used; the report shows a blank cell for it. All other missing values are `<unknown>`.

### 4. What counts as changed

The stored destination is read once from the base repository (no password decrypt), the same way the route already reads `destUri`. A field is in `changes` when its requested value differs from the stored one, and `changes` holds the new values, each cut at 256 characters. `urlChanged` compares `destUri` only. If the stored read fails, `urlChanged` is `<unknown>`, `changedFields` is `["<unknown>"]` and `changes` is empty. `changes` is always an object, never a scalar, for the same mapping reason as decision 3.

The password is never read into the event: `password` is `<UPDATED>` when the request carries a new password (`newPassword` for a draft or submission, `isPasswordDifferent` for a deploy) and `<UNCHANGED>` otherwise.

### 5. Credentials in URLs

`withoutCredentials` (`src/lib/utils/ecsUrl.ts`) is the one place that removes a user name and password from a logged URL. Both URL fields use it. The query string is kept, because a changed query is a changed URL.

### 6. Where each event is logged

- `draft`: after `upsertChangeRequest` succeeds in the draft branch of the change request route.
- `submitted`: after the ticket is created and the record is stored.
- `deployed`: after the three database writes succeed in the deploy route, using the change request's requested values against the destination it just read.
- `ConnectionTestRun`: in the connection test route after `connectionTest` returns, with `numberOfTests` from its result. `urlChanged` is `true` for a draft test whose `destUri` differs from the stored one and for a deploy test whose requested URL differs from the stored one, and `false` for a test of the stored configuration. Tests refused with 403 or 404 log nothing, since no test ran.

### 7. Watches

All four watches run every 5 minutes with `now-5m` to `now`, send one plain-text e-mail whose table is built in a Painless `transform`, and send nothing when the hit count is 0. The table is capped at 100 rows and the e-mail states the total. The test report groups by user and tested URL with a terms aggregation and sums `testsRun`. The URL change report matches `urlChanged` `true` or `<unknown>` at the `draft` and `submitted` stages. An event that arrives more than a few seconds late can miss its window; that is accepted, as the report is defined as the last 5 minutes.

### 8. Environments and titles

The production cluster holds the `izgw-config-console-prod` and `izgw-config-console-preprod` data streams, and the watches are created for both with the stream as the only difference. A production report title starts with `[PROD]` and a preprod one with `[PREPROD]`. The dev and test streams live in the test Elasticsearch environment, which has its own endpoint and API key; the watches are created there with a `[DEV/TEST]` prefix. Watches use the cluster's default e-mail account, as the existing watches do.

## Risks

- A log field is added to an existing flow in four places. A bug in the audit module cannot fail a request (decision 1), and unit tests cover the throwing case.
- The watch definitions cannot be tested here. The monitoring team creates them and confirms delivery, as for IGDD-4081.
- The deployed stage is logged but not reported. Adding it later is a query change.
