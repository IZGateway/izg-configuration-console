---
schema_version: '1.0'
created:
  date: '2026-12-20T15:49:25.795Z'
  user: boonek
  agent:
    name: claude-code
    version: '2'
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~d8ef7f52-6332-4719-8b84-d88a31ad6520
  summary: Draft cc-usage-monitoring spec for IGDD-4086
updated:
  - date: '2026-12-20T16:15:20.511Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~9790a77d-995c-4ee6-a2aa-3740d905c124
    summary: 'Production reports carry a [PROD] prefix'
  - date: '2026-12-20T16:14:17.932Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~02ff0d31-37d5-4e2d-870d-f46e0832ac2e
    summary: >-
      Reports name the environment; watches exist for prod, preprod and the
      dev/test streams
  - date: '2026-12-20T15:59:22.354Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~af776c56-0c31-4fc3-a34e-aec5b52500e9
    summary: >-
      One ChangeRequestActivity event for draft, submitted and deployed;
      password <UNCHANGED>
  - date: '2026-12-20T15:56:14.264Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~266d98d9-2779-4bfd-a4c9-6c4f747e7603
    summary: >-
      Drafts count: log saved drafts with changed content; password reported
      only as <UPDATED>
change_request: igdd-4086-cc-usage-monitoring
ticket: IGDD-4086
document_type:
  - openspec-spec
---
# Spec Delta

## Purpose

Tells the security team when the Configuration Console's change request and connection test features are used with a changed URL, and delivers every console security alert as a 5-minute e-mail report. Gives development the signal to look for suspicious activity.

## ADDED Requirements

### Requirement: A change request logs its changed content and whether its URL changed

When a change request is saved as a draft, submitted, or deployed, the console SHALL log a `ChangeRequestActivity` event carrying the stage (`draft`, `submitted`, or `deployed`), the destination, the user, the requested URL, a `urlChanged` flag, and the content that differs from the stored values. `urlChanged` is `true` when the requested URL differs from the destination's stored URL and `false` when it does not. A password-only change is `false`.

#### Scenario: URL changed

- **WHEN** a user submits a change request whose URL differs from the destination's stored URL
- **THEN** a `ChangeRequestActivity` event is logged with stage `submitted`, `urlChanged` `true`, the destination, the requested URL, the changed content, and the user's id

#### Scenario: Password-only change

- **WHEN** a user submits a change request that changes the password and leaves the URL as stored
- **THEN** the event is logged with `urlChanged` `false`

#### Scenario: Draft saved

- **WHEN** a user saves a draft that changes the URL and one other field
- **THEN** a `ChangeRequestActivity` event is logged with stage `draft`, `urlChanged` `true`, and both changed fields with their new values

#### Scenario: Deployed

- **WHEN** a change request whose URL differs from the live URL is deployed
- **THEN** an event is logged with stage `deployed`, `urlChanged` `true`, the new URL, the changed content, and the user who deployed it

### Requirement: Each use of the testing feature logs whether the tested URL changed

Each time a connection test runs, the console SHALL log a `ConnectionTestRun` event carrying the user, the destination, the URL tested, the number of tests run, and a `urlChanged` flag. `urlChanged` is `true` when the URL tested differs from the destination's stored URL, whether the URL comes from unsaved edits or from a pending change request, and `false` when the stored URL is tested.

#### Scenario: Draft test with an edited URL

- **WHEN** a user runs a draft connection test with a URL that differs from the stored one
- **THEN** a `ConnectionTestRun` event is logged with `urlChanged` `true`, that URL as the URL tested, and the number of tests run

#### Scenario: Test of a pending change request

- **WHEN** a user runs the test on a change request whose requested URL differs from the stored one
- **THEN** the event is logged with `urlChanged` `true` and the requested URL as the URL tested

#### Scenario: Test of the stored URL

- **WHEN** a user tests a destination with its stored URL
- **THEN** the event is logged with `urlChanged` `false`

### Requirement: Missing content is logged as unknown and never fails the request

When a value for a field of these events cannot be produced, the console SHALL log the literal `<unknown>` for it and SHALL still complete the request. Logging these events MUST NOT cause a request to fail, return an error, or change its result.

#### Scenario: Stored URL cannot be read

- **WHEN** the destination's stored URL cannot be read while a change request is submitted
- **THEN** the change request is processed as usual, and the event is logged with `urlChanged` `<unknown>`

#### Scenario: User not available

- **WHEN** a field such as the user's id is missing from the request context
- **THEN** the event is logged with `<unknown>` in that field and the request completes normally

### Requirement: Logged content never carries credentials or passwords

The URL in these events SHALL NOT include credentials embedded in the URL (a user name or password before the host). A password value SHALL NOT be logged in any field of these events. A change request event reports the password only as `<UPDATED>` when it changed, and `<UNCHANGED>` when it did not.

#### Scenario: URL with embedded credentials

- **WHEN** a requested or tested URL contains a user name and password before the host
- **THEN** the event's URL field omits them and still shows the scheme, host, port, and path

#### Scenario: Password changed

- **WHEN** a user saves a draft or submits a change request that sets a new password
- **THEN** the event has `password` `<UPDATED>` and the new password appears nowhere in it

#### Scenario: Password not changed

- **WHEN** a change request does not change the password
- **THEN** the event has `password` `<UNCHANGED>`

### Requirement: Every alert is a 5-minute report

Each console alert SHALL run every 5 minutes, report on the previous 5 minutes, and send one e-mail containing a table of the matching events. It SHALL send nothing when there are none. The e-mail body SHALL be plain text, and the table SHALL show only fields the console wrote, never a claimed session value.

#### Scenario: Events in the window

- **WHEN** a watch runs and finds matching events from the last 5 minutes
- **THEN** it sends one e-mail with a table of those events to the watch's address

#### Scenario: Empty window

- **WHEN** a watch runs and finds no matching events
- **THEN** it sends no e-mail

#### Scenario: Many events

- **WHEN** a window holds more events than the table limit
- **THEN** the e-mail states the total count, lists up to the limit, and every event remains in the logs

### Requirement: URL change report

A watch SHALL send a report titled "Change Requests With URL Changes Detected" to `security-cc-url-changed@izgateway.jsmalerts.atlassian.net`, with a table of destination, URL (the requested URL), and userId. It SHALL include `ChangeRequestActivity` events at the `draft` and `submitted` stages whose `urlChanged` is `true` or `<unknown>`. It SHALL NOT include events whose `urlChanged` is `false`.

#### Scenario: One URL change

- **WHEN** one change request with a changed URL was saved or submitted in the last 5 minutes
- **THEN** the report has one row with the destination, the requested URL, and the user's id

#### Scenario: Only password changes

- **WHEN** the only change requests in the window are password-only
- **THEN** no e-mail is sent

#### Scenario: Unknown cannot be ruled out

- **WHEN** a change request in the window has `urlChanged` `<unknown>`
- **THEN** the report includes it, so a possible URL change is not hidden

### Requirement: Endpoint test report

A watch SHALL send a report titled "Endpoint Test Used" to `security-cc-test-used@izgateway.jsmalerts.atlassian.net`, with a table of userId, number of tests run, and URL (the URL tested). It SHALL include `ConnectionTestRun` events whose `urlChanged` is `true` or `<unknown>`, with one row per user and URL, and the number of tests run summed across that row's events.

#### Scenario: Same user tests one URL twice

- **WHEN** one user runs two tests of 7 and 5 checks against the same changed URL in the window
- **THEN** the report has one row for that user and URL with 12 tests run

#### Scenario: Test of the stored URL only

- **WHEN** every test in the window used the stored URL
- **THEN** no e-mail is sent

### Requirement: Existing alerts use the report form and the new addresses

The invalid session alert SHALL send to `security-cc-invalid-session@izgateway.jsmalerts.atlassian.net` and the refused deploy alert SHALL send to `security-cc-deploy-refused@izgateway.jsmalerts.atlassian.net`, each in the report form above. The invalid session table SHALL show time, subtype, method, URL path, denied at, source IP, and forwarded for. The refused deploy table SHALL show time, reason, change request, Jira ticket, Jira status, destination, user, and source IP.

#### Scenario: Invalid sessions in the window

- **WHEN** three `InvalidSession` events occurred in the last 5 minutes
- **THEN** one e-mail goes to the invalid session address with a three-row table, and the claimed session values are not shown

#### Scenario: Refused deploy in the window

- **WHEN** a `DeployRefused` event occurred in the last 5 minutes
- **THEN** one e-mail goes to the refused deploy address with a row for it

### Requirement: Reports name the environment

Each of the four watches SHALL exist for the production and preprod streams, and for the dev and test streams in the test Elasticsearch environment. A report from the production stream SHALL start its title with `[PROD]`, one from the preprod stream with `[PREPROD]`, and one from a dev or test stream with `[DEV/TEST]`.

#### Scenario: Preprod event

- **WHEN** an event in the preprod stream matches a watch
- **THEN** the e-mail title begins with `[PREPROD]`

#### Scenario: Production event

- **WHEN** an event in the production stream matches a watch
- **THEN** the e-mail title begins with `[PROD]`
