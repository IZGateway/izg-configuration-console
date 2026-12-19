---
schema_version: '1.0'
created:
  date: '2026-12-18T19:09:32.603Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~0735b297-7043-4337-8446-c05269fb4dcf
  summary: 'Delta spec: attribute identity only to Okta-verified sessions'
updated:
  - date: '2026-12-18T19:20:14.136Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~840117a3-52e1-4f8f-9cf2-0f9d8e198625
    summary: sessionUser records whether the session has a bound key
  - date: '2026-12-18T19:16:21.467Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~d83709e6-4c63-4469-9a09-14940cdd3ba0
    summary: Remove test-session exception from identity delta
change_request: igdd-4081-okta-session-validation
ticket: IGDD-4081
---
## ADDED Requirements

### Requirement: Identity is attributed only to sessions verified as originating from Okta

The `sessionUser` identity object, and every other identity value recorded in log events and audit records (such as who created or changed a record), SHALL be populated only from a session that has passed Okta origin verification (see the `okta-session-validation` capability). A session that carries a user but has not been verified SHALL NOT be attributed as that user: no `sessionUser` identity values SHALL be emitted for it, and it SHALL NOT be recorded as the author of any change.

The invalid-session event defined by `okta-session-validation` is not an attribution of identity: it records the identity the session *claimed*, clearly labelled as claimed and unverified, and SHALL NOT populate `sessionUser`.

#### Scenario: Verified session is attributed

- **WHEN** a request with an Okta-verified session logs a message
- **THEN** the event carries `sessionUser` populated from that session, as before

#### Scenario: sessionUser records whether the session is bound

- **WHEN** a request with a verified session logs a message
- **THEN** `sessionUser` includes a field that says whether the session has a bound browser key (present or absent, never the key itself)

#### Scenario: Unverified session is never attributed

- **WHEN** a request with a correctly signed session that fails Okta origin verification reaches any point where an identity would be attached
- **THEN** no `sessionUser` identity values are emitted and no audit record names that user

#### Scenario: Claimed identity in an invalid-session event is labelled as unverified

- **WHEN** an invalid-session event records the user name and email the rejected session claimed
- **THEN** those values appear under a field that marks them as claimed and unverified, and `sessionUser` is absent from the event
