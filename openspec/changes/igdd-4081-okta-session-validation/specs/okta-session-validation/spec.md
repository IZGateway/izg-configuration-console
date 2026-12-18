---
schema_version: '1.0'
created:
  date: '2026-12-18T19:05:07.262Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~081aa4e7-f4b6-4b8b-b634-ac15a20edcff
  summary: Draft okta-session-validation spec for IGDD-4081
updated:
  - date: '2026-12-18T22:35:57.332Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~dc57d669-57b0-4506-b98d-904c4322f4eb
    summary: >-
      Add scenarios: sign-in refused when Okta cannot confirm the user; sign-out
      deletes the sign-in record
  - date: '2026-12-18T22:30:36.611Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6f3f2caf-a042-448c-a80d-f91f4d2b6434
    summary: Extend origin verification to gated page renders (Decision 5)
  - date: '2026-12-18T21:46:08.609Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~d6639915-5035-4a65-8be6-b4318252910d
    summary: >-
      Alert sends one message per event; deduplication is left to Elasticsearch
      or the help desk system
  - date: '2026-12-18T21:45:51.815Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~513fe59c-c7c8-42f6-8521-369e7aa1a051
    summary: >-
      Apply Decision 1: server-held sign-in record proves Okta origin; recheck
      interval replaces cache; new subtypes; memory-only requirement; alert
      fires on every invalid-session event
  - date: '2026-12-18T19:27:33.739Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~80eb02bd-d168-4b41-85a1-1939df59bd14
    summary: 'Subtype is always present, null when undetermined'
  - date: '2026-12-18T19:23:40.966Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~07e5907a-c103-4b38-86c2-e8a4d7280fbe
    summary: >-
      Add invalid-session subtype where determinable; split Okta-invalid
      scenario
  - date: '2026-12-18T19:21:50.002Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~514bf6b0-3078-4053-945e-91658142209d
    summary: >-
      Require claimed and unverifiable details to be logged, labelled, and
      safely encoded; Scenarios for claimed identity logging and hostile claim
      values
  - date: '2026-12-18T19:20:11.102Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~840117a3-52e1-4f8f-9cf2-0f9d8e198625
    summary: Add bound-key requirement and log bound-key presence in forensic events
  - date: '2026-12-18T19:16:25.833Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~d83709e6-4c63-4469-9a09-14940cdd3ba0
    summary: Remove test-session requirement from okta-session-validation spec
  - date: '2026-12-18T19:07:27.865Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~a0866e8a-89d9-4e34-b589-b30349794abe
    summary: >-
      Tie verification cache lifetime to session expiry, refresh and inactivity
      logout
change_request: igdd-4081-okta-session-validation
ticket: IGDD-4081
---
## ADDED Requirements

### Requirement: API requests are admitted only for sessions verified as originating from Okta

Before acting on any `/api/*` request, or rendering any page that requires a signed-in user, the Configuration Console SHALL verify, on the server, that the session presented by the request originated from a real Okta sign-in and that the Okta user and Okta session recorded in it are still valid. A session whose signature is valid but whose origin cannot be verified SHALL NOT be treated as authenticated. This verification SHALL run before any authorization (role, capability, or jurisdiction) decision.

A session carries the markers of a real Okta sign-in only if it has all of: a console-issued session identifier, an Okta token reference, an Okta authentication time, and a subject in Okta's user-identifier format.

The server SHALL prove a real Okta sign-in with a sign-in record that it creates itself at the moment of sign-in, after Okta has authenticated the user. The record is held in server memory, keyed by the session identifier, and holds the subject, Okta token reference, authentication time, and expiry. A request is admitted only if its session's claims match the record. A session with no matching record SHALL NOT be treated as authenticated, however valid its signature, because only the server can create a record.

#### Scenario: Signed session with no sign-in record cannot render a gated page

- **WHEN** a page request carries a correctly signed session for which the server holds no sign-in record
- **THEN** the user is sent to sign in, and the rejection is logged as an invalid-session event

#### Scenario: Session from a real Okta sign-in is admitted

- **WHEN** an API request carries a session with all Okta sign-in markers, and Okta confirms the recorded user and session are valid
- **THEN** the request proceeds to the existing authorization checks

#### Scenario: Signed session without Okta sign-in markers is rejected

- **WHEN** an API request carries a correctly signed session whose subject is not in Okta's user-identifier format and which has no console-issued session identifier, Okta token reference, or Okta authentication time
- **THEN** the request is rejected as unauthenticated, no handler logic runs, and the rejection is logged as an invalid-session event

#### Scenario: Signed session with no sign-in record is rejected

- **WHEN** an API request carries a correctly signed session with all Okta sign-in markers, and the server holds no sign-in record for its session identifier (a forgery, a server restart, or a request handled by another server)
- **THEN** the request is rejected as unauthenticated, the user is told to sign in again, and the rejection is logged as an invalid-session event with the subtype "no sign-in record on this server"

#### Scenario: Session claims that differ from the sign-in record are rejected

- **WHEN** an API request carries a session whose subject, Okta token reference, or authentication time differs from the sign-in record for its session identifier
- **THEN** the request is rejected as unauthenticated and logged as an invalid-session event with the subtype "sign-in record mismatch"

#### Scenario: Okta reports the user is deactivated

- **WHEN** an API request carries a session with all Okta sign-in markers, and Okta reports that the recorded user is deactivated or otherwise not active
- **THEN** the request is rejected as unauthenticated and logged as an invalid-session event with the subtype "user not active"

#### Scenario: Okta reports the session has ended

- **WHEN** an API request carries a session with all Okta sign-in markers, and Okta reports that the recorded session has ended or is not found
- **THEN** the request is rejected as unauthenticated and logged as an invalid-session event with the subtype "session ended"

#### Scenario: Okta reports invalid without saying why

- **WHEN** Okta reports the session is not valid and the reason cannot be determined
- **THEN** the request is rejected as unauthenticated and logged as an invalid-session event whose subtype is present and null

#### Scenario: Verification precedes authorization

- **WHEN** an API request carries an unverifiable session and would also fail a role or jurisdiction check
- **THEN** the response is the authentication failure, not an authorization failure

### Requirement: Sign-in records are rechecked with Okta at bounded intervals

The sign-in record created at sign-in counts as the first verification of the session. The system SHALL recheck the session with Okta, using the Okta token held in the record, once a bounded recheck interval has elapsed, so that Okta is not called on every request. A record within its recheck interval SHALL be accepted without calling Okta. The bounded time SHALL be consistent with the session's own expiry period, or with any other configured refresh or logout time (for example an inactivity logout time), and a record SHALL NOT outlive the session it verifies.

#### Scenario: Repeat request within the recheck interval does not call Okta

- **WHEN** a session was verified successfully and a further API request with the same session arrives before its recheck interval has elapsed
- **THEN** the request is admitted without a new call to Okta

#### Scenario: Expired verification is re-checked

- **WHEN** an API request arrives with a session whose recheck interval has elapsed
- **THEN** the system verifies the session with Okta again, using the token held in its sign-in record, before admitting the request

#### Scenario: Sign-in record does not outlive the session

- **WHEN** a session reaches its expiry, or is ended by a configured refresh, logout, or inactivity-logout time
- **THEN** its sign-in record is deleted and no longer accepted, even if its recheck interval has not elapsed

#### Scenario: Failed recheck deletes the sign-in record

- **WHEN** a recheck with Okta reports the session is not valid
- **THEN** its sign-in record is deleted, and a later request with the same session is rejected as having no sign-in record

### Requirement: Okta being unreachable fails closed, with a distinct error

If a session's sign-in record is due for recheck and Okta cannot be reached, the system SHALL retry a bounded number of times and then SHALL NOT authorize the request. An unreachable Okta is a different condition from an invalid session and SHALL produce a different user-facing result.

#### Scenario: Session within its recheck interval is accepted while Okta is unreachable

- **WHEN** Okta cannot be reached and the request's session has a sign-in record still within its recheck interval
- **THEN** the request is admitted

#### Scenario: Session due for recheck is refused while Okta is unreachable

- **WHEN** Okta cannot be reached after the allowed retries and the request's session has a sign-in record that is due for recheck
- **THEN** the request is not authorized

#### Scenario: User sees the verification-failure page, not the authorization-denied page

- **WHEN** a page request is refused because Okta could not be reached
- **THEN** the user is shown a page that says: "I'm sorry, we could not verify your login credentials to perform this request. If you feel you have reached this message in error, please submit a Help Desk ticket or email support@izgateway.org." where "Help Desk ticket" links to the Help Desk request page already used elsewhere in the console, and this page is different from the page shown when authorization is denied

#### Scenario: API caller gets a distinct failure

- **WHEN** an API request is refused because Okta could not be reached
- **THEN** the response status and body distinguish this from both an invalid session and an authorization denial

#### Scenario: An unreachable Okta is not reported as an attack

- **WHEN** a request is refused because Okta could not be reached
- **THEN** the event is logged at a lower severity under a different event name from the invalid-session event, so it does not raise the security alert

### Requirement: API requests require a session bound to the browser's key

An `/api/*` request SHALL be rejected as unauthenticated if its session has no browser key bound to it, because the proof-of-possession check can only apply to a bound session. The paths that are already exempt from session and proof checks (the sign-in and session-binding endpoints, framework assets, and the health checks) SHALL remain exempt, so a session can still be bound after sign-in.

#### Scenario: Unbound session is rejected

- **WHEN** an API request carries a session that has no bound browser key
- **THEN** the request is rejected as unauthenticated and logged as an invalid-session event that records the key as absent

#### Scenario: Bound session proceeds to the proof check

- **WHEN** an API request carries a session with a bound browser key and a valid proof
- **THEN** the request continues to Okta origin verification and the existing authorization checks

#### Scenario: Session can still be bound after sign-in

- **WHEN** a freshly signed-in session calls the session-binding endpoint before it has a bound key
- **THEN** the call is allowed, so the session can become bound

### Requirement: Requests with an invalid session are logged with full forensic detail

When a request is rejected because its session is invalid or its origin cannot be verified, the system SHALL log one event containing all details that can be gathered about the request, so the event can be investigated. The event SHALL include: the source IP address and any forwarding headers, the requested route and HTTP method, the user agent, the decoded claims of the session (including the claimed user name, email, subject, session identifier, token reference, and authentication time), whether the session has a bound browser key (recorded as present or absent, never the key itself), which verification checks failed and why, the time of the request, and the time the server process started (so a burst of events after a restart can be told from an attack). The system SHALL NOT log the raw session token, or any cookie or credential value, in whole or in part.

Everything the session claims about itself, including the claimed user name, email, subject, session identifier, token reference, authentication time, and any other claim it carries, SHALL be logged precisely because it could not be verified. Unverifiability is never a reason to leave a detail out. These values SHALL be recorded under one field that labels them as claimed and unverified, and SHALL NOT be recorded as the request's authenticated identity. Because these values are supplied by the requester, they SHALL be length-limited and encoded so they cannot forge or break log entries or the alert email built from them, and any value that was truncated SHALL be marked as truncated.

The event is one type, invalid session, so that all of them can be found with one query. Where the reason for the rejection can be determined, the event SHALL also carry a subtype that names it, so that log analysis can separate different security situations. The subtypes are: user not active, session ended, missing Okta sign-in markers, no bound browser key, no sign-in record on this server, and sign-in record mismatch. The subtype field SHALL always be present on the event. Where the reason cannot be determined, its value SHALL be null; it SHALL NOT be omitted, and SHALL NOT be an empty string or a placeholder value.

The event SHALL use a stable, documented event name and an error-level severity, so monitoring can match it reliably.

#### Scenario: Invalid-session rejection is logged with details

- **WHEN** a request is rejected because its session lacks Okta sign-in markers
- **THEN** exactly one invalid-session event is logged containing the source IP, route, method, claimed identity, decoded claims, and the failed checks

#### Scenario: Claimed identity is logged and labelled

- **WHEN** a request is rejected whose session claims a user name, email, and subject
- **THEN** the event contains those claimed values under the field that marks them claimed and unverified, and does not present them as the authenticated user

#### Scenario: Hostile claim values cannot corrupt the log or the alert

- **WHEN** a rejected session carries a very long claim value, or one containing line breaks or markup
- **THEN** the event stores it truncated and encoded, marks it as truncated, and the alert email built from the event shows it as plain text

#### Scenario: Raw token is never logged

- **WHEN** an invalid-session event is logged
- **THEN** no part of the raw token, cookie value, or credential appears in the event

#### Scenario: Missing details do not prevent logging

- **WHEN** some details (for example the forwarding header or a claim) are absent
- **THEN** the event is still logged with the details that are available

### Requirement: Sign-in records are held in server memory only

Sign-in records SHALL be held in the memory of the server process and nowhere else. They SHALL NOT be written to the session cookie, to the database, to disk, or to any log. The Okta token held in a record SHALL never leave server memory. A server restart discards all records, and every user then signs in again. Records SHALL be shared by every request handler in the server process, so that a record created at sign-in is visible to every API route.

#### Scenario: Sign-in is refused when Okta cannot confirm the user

- **WHEN** a user completes Okta authentication but the Okta user-information call at sign-in fails
- **THEN** no session identifier is issued, no sign-in record is created, and sign-in fails

#### Scenario: Sign-out deletes the sign-in record

- **WHEN** a user signs out of the console
- **THEN** their sign-in record is deleted, and any copy of their session cookie is rejected as having no sign-in record

#### Scenario: Restart discards records

- **WHEN** the server process restarts
- **THEN** all sign-in records are gone, and each user's next API request is rejected with a prompt to sign in again

#### Scenario: Record created at sign-in is visible to every route

- **WHEN** a user signs in and then calls any API route
- **THEN** that route finds the sign-in record created at sign-in

#### Scenario: Token never leaves memory

- **WHEN** a sign-in record is created, rechecked, or deleted
- **THEN** the Okta token it holds does not appear in the session cookie, a response, a log entry, or any stored data

### Requirement: An Elasticsearch alert reports invalid-session events to the help desk

An Elasticsearch alert (watcher) SHALL exist for the invalid-session event. When a matching event is logged, the alert SHALL build an email from the event's content and send it to support@izgateway.org, or through another approved connection mechanism, so that the details reach the help desk and a ticket can be created. The alert SHALL NOT fire for the Okta-unreachable event. It SHALL fire for every invalid-session event, including the subtype "no sign-in record on this server", even though a deployment or restart produces such an event for each active user; operators correlate those bursts with deployments using the logged server start time. The alert SHALL send one message per event and SHALL NOT aggregate, throttle, or digest events; deduplication is the responsibility of Elasticsearch or the help desk system that receives the message.

The repository SHALL contain a Markdown document under `docs/` that documents how the alert is created in Elasticsearch, showing the request used to create it in a code block, so it can be applied to each logging environment.

#### Scenario: Invalid-session event produces a help desk email

- **WHEN** an invalid-session event is logged to Elasticsearch
- **THEN** the alert sends an email to the help desk address containing the event's details, and no raw token

#### Scenario: Okta-unreachable event does not alert

- **WHEN** an Okta-unreachable event is logged
- **THEN** the alert does not fire

#### Scenario: Alert creation is documented

- **WHEN** an operator needs to create the alert in a logging environment
- **THEN** a Markdown document under `docs/` gives the request to run, in a code block, along with the event name it matches and where it sends mail
