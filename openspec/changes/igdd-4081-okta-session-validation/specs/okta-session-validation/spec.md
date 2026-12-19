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
  - date: '2026-12-19T13:00:00.000Z'
    user: cahilp
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-opus-5-5
      version: '5.5'
    summary: >-
      Require the sign-in record to last while the session is extended (review of PR #832, design Decision 17)
  - date: '2026-12-19T12:00:00.000Z'
    user: cahilp
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-opus-5-5
      version: '5.5'
    summary: >-
      Add scenarios for a failed key binding (review of PR #832, design Decision 16)
  - date: '2026-12-19T11:00:00.000Z'
    user: cahilp
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-opus-5-5
      version: '5.5'
    summary: >-
      Require a sign-in nonce in the record match and forbid logging it (review of PR #832, design Decision 15)
  - date: '2026-12-19T04:18:03.249Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6a9268ae-1ac1-4278-833e-a86bf45d8e89
    summary: >-
      Drop the Okta recheck and unreachable requirements per user decision (the
      recheck was an addition beyond the request); Remove recheck-only subtypes,
      null subtype and unreachable-event alert scenario from the spec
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

The server SHALL prove a real Okta sign-in with a sign-in record that it creates itself at the moment of sign-in, after Okta has authenticated the user. The record is held in server memory, keyed by the session identifier, and holds the subject, Okta token reference, authentication time, expiry, and a one-way hash of a random sign-in nonce that the server creates at sign-in and places only in the session cookie. A request is admitted only if its session's claims match the record and its sign-in nonce matches the stored hash. Because the subject, session identifier, Okta token reference, and authentication time appear in ordinary logs, the sign-in nonce is what a forger cannot supply. A session with no matching record SHALL NOT be treated as authenticated, however valid its signature, because only the server can create a record.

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

#### Scenario: Session built from logged values without the sign-in nonce is rejected

- **GIVEN** a live sign-in record for a user
- **WHEN** an API request carries a correctly signed session whose session identifier, subject, Okta token reference, and authentication time all equal that record's, but whose sign-in nonce is missing or different
- **THEN** the request is rejected as unauthenticated, no handler logic runs, and the rejection is logged as an invalid-session event with the subtype "sign-in record mismatch"

#### Scenario: Verification precedes authorization

- **WHEN** an API request carries an unverifiable session and would also fail a role or jurisdiction check
- **THEN** the response is the authentication failure, not an authorization failure

### Requirement: Sign-in records end with the session

The sign-in record created at sign-in is the proof that the session came from a real Okta sign-in. The system SHALL NOT call Okta again for an admitted request: a request whose session matches a live record is admitted without a call to Okta. A record SHALL NOT outlive the session it verifies, and SHALL NOT expire while the session it verifies is still being extended.

#### Scenario: Repeat request does not call Okta

- **WHEN** a session has a sign-in record and a further API request with the same session arrives
- **THEN** the request is admitted without a call to Okta

#### Scenario: Sign-in record lasts as long as the session is extended

- **GIVEN** a signed-in user whose session is extended without an API request, for example when the browser tab regains focus
- **WHEN** the user then makes an API request after the record's inactivity period counted from the last API request, but within the extended session
- **THEN** the request is admitted, because extending the session also extended its record
- **AND** extending a session whose cookie does not match its record, including its sign-in nonce, extends nothing

#### Scenario: Sign-in record does not outlive the session

- **WHEN** a session reaches its expiry, or is ended by sign-out or an inactivity-logout time
- **THEN** its sign-in record is deleted and no longer accepted

### Requirement: API requests require a session bound to the browser's key

An `/api/*` request SHALL be rejected as unauthenticated if its session has no browser key bound to it, because the proof-of-possession check can only apply to a bound session. The paths that are already exempt from session and proof checks (the sign-in and session-binding endpoints, framework assets, and the health checks) SHALL remain exempt, so a session can still be bound after sign-in.

#### Scenario: Unbound session is rejected

- **WHEN** an API request carries a session that has no bound browser key
- **THEN** the request is rejected as unauthenticated and logged as an invalid-session event that records the key as absent

#### Scenario: Bound session proceeds to the proof check

- **WHEN** an API request carries a session with a bound browser key and a valid proof
- **THEN** the request continues to Okta origin verification and the existing authorization checks

#### Scenario: Failed binding shows an explanation instead of the app

- **GIVEN** a signed-in user whose browser cannot create its key, or whose binding request is refused or fails
- **WHEN** the console finishes trying to bind the session
- **THEN** the console does not render the app or send API requests from the unbound session, and shows a page that explains the failure, offers to sign in again, and links to the help desk

#### Scenario: Binding refusals that lock a user out are logged

- **WHEN** the session-binding endpoint refuses a binding because a different key is already bound, or because the re-issued session cookie would exceed the size limit
- **THEN** the server logs the refusal with its reason, without the session token, any key, or the sign-in nonce

#### Scenario: Session can still be bound after sign-in

- **WHEN** a freshly signed-in session calls the session-binding endpoint before it has a bound key
- **THEN** the call is allowed, so the session can become bound

### Requirement: Requests with an invalid session are logged with full forensic detail

When a request is rejected because its session is invalid or its origin cannot be verified, the system SHALL log one event containing all details that can be gathered about the request, so the event can be investigated. The event SHALL include: the source IP address and any forwarding headers, the requested route and HTTP method, the user agent, the decoded claims of the session (including the claimed user name, email, subject, session identifier, token reference, and authentication time), whether the session has a bound browser key (recorded as present or absent, never the key itself), which verification checks failed and why, the time of the request, and the time the server process started (so a burst of events after a restart can be told from an attack). The system SHALL NOT log the raw session token, the sign-in nonce or its hash, or any cookie or credential value, in whole or in part.

Everything the session claims about itself, including the claimed user name, email, subject, session identifier, token reference, authentication time, and any other claim it carries, SHALL be logged precisely because it could not be verified. Unverifiability is never a reason to leave a detail out. These values SHALL be recorded under one field that labels them as claimed and unverified, and SHALL NOT be recorded as the request's authenticated identity. Because these values are supplied by the requester, they SHALL be length-limited and encoded so they cannot forge or break log entries or the alert email built from them, and any value that was truncated SHALL be marked as truncated.

The event is one type, invalid session, so that all of them can be found with one query. Where the reason for the rejection can be determined, the event SHALL also carry a subtype that names it, so that log analysis can separate different security situations. The subtypes are: missing Okta sign-in markers, no bound browser key, no sign-in record on this server, and sign-in record mismatch. The subtype field SHALL always be present on the event; it SHALL NOT be omitted, and SHALL NOT be an empty string or a placeholder value.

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

- **WHEN** a sign-in record is created or deleted
- **THEN** the Okta token it holds does not appear in the session cookie, a response, a log entry, or any stored data

### Requirement: The sign-in nonce never leaves the session cookie

The server SHALL create a new random sign-in nonce for every sign-in and carry it only in the encrypted session cookie. The sign-in record SHALL keep only a one-way hash of it. Neither the nonce nor its hash SHALL appear in a log entry, a response body, the session object sent to the browser, or any stored data.

#### Scenario: Sign-in nonce stays in the cookie

- **WHEN** a user signs in, and later makes requests that are admitted or rejected
- **THEN** the sign-in nonce appears only in the encrypted session cookie, a fresh nonce is created for every sign-in, and neither the nonce nor its hash appears in any log entry, response, or stored data

### Requirement: An Elasticsearch alert reports invalid-session events to the help desk

An Elasticsearch alert (watcher) SHALL exist for the invalid-session event. When a matching event is logged, the alert SHALL build an email from the event's content and send it to support@izgateway.org, or through another approved connection mechanism, so that the details reach the help desk and a ticket can be created. It SHALL fire for every invalid-session event, including the subtype "no sign-in record on this server", even though a deployment or restart produces such an event for each active user; operators correlate those bursts with deployments using the logged server start time. The alert SHALL send one message per event and SHALL NOT aggregate, throttle, or digest events; deduplication is the responsibility of Elasticsearch or the help desk system that receives the message.

The repository SHALL contain a Markdown document under `docs/` that documents how the alert is created in Elasticsearch, showing the request used to create it in a code block, so it can be applied to each logging environment.

#### Scenario: Invalid-session event produces a help desk email

- **WHEN** an invalid-session event is logged to Elasticsearch
- **THEN** the alert sends an email to the help desk address containing the event's details, and no raw token

#### Scenario: Alert creation is documented

- **WHEN** an operator needs to create the alert in a logging environment
- **THEN** a Markdown document under `docs/` gives the request to run, in a code block, along with the event name it matches and where it sends mail
