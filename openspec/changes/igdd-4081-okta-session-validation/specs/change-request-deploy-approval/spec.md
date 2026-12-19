---
schema_version: '1.0'
created:
  date: '2026-12-18T23:07:16.380Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~aba5ff3c-d698-4adf-8e01-0e09f3b5478c
  summary: >-
    Draft change-request-deploy-approval spec: server-side approved-ticket check
    on deploy
updated:
  - date: '2026-12-19T02:12:15.954Z'
    user: boonek
    agent:
      name: Claude Code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~df18c64a-5468-473c-9f6b-27437a1d0b5d
    summary: Add requirement closing the ticket-attachment bypass found in review
  - date: '2026-12-19T00:26:00.175Z'
    user: boonek
    agent:
      name: Claude Code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~2f7ec21a-06e7-41ef-9903-6ea8bd5f10d0
    summary: Widen deploy alert to every refusal reason per approved Decision 12
  - date: '2026-12-18T23:13:24.170Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~bac8ee0a-ea73-4c1c-9eef-67da0f1899da
    summary: >-
      Add requirement: refused deploys for a missing or unapproved ticket raise
      a help desk alert
  - date: '2026-12-18T23:10:34.493Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~3e868f09-b7f4-4ee4-b9d6-d7cba449a73d
    summary: 'Add requirement: deploy is a POST and a GET changes nothing'
change_request: igdd-4081-okta-session-validation
ticket: IGDD-4081
---
## ADDED Requirements

### Requirement: A change request is deployed only if its Jira ticket is approved

The deploy route SHALL refuse to deploy a change request unless, at the time of the request, the change request has a Jira ticket identifier and Jira reports that ticket in the approved status. The server SHALL read the status from Jira on every deploy request, SHALL NOT cache it, and SHALL NOT take it from the request. This check SHALL apply to every caller of the route, whether the call came from the console's pages or directly.

The name of the approved status SHALL be a configuration value, defaulting to "Approved", and the console's page and the server SHALL use that one value.

#### Scenario: Approved ticket deploys

- **WHEN** a user with deploy permission deploys a change request whose Jira ticket is in the approved status
- **THEN** the change is deployed as it is today

#### Scenario: Draft with no ticket is refused

- **WHEN** a deploy is requested for a change request that has no Jira ticket identifier (a saved draft that was never submitted)
- **THEN** the request is refused, and no destination, audit record, or change request is changed

#### Scenario: Ticket not yet approved is refused

- **WHEN** a deploy is requested for a change request whose Jira ticket is in any status other than the approved status
- **THEN** the request is refused, and no destination, audit record, or change request is changed

#### Scenario: Ticket that Jira does not know is refused

- **WHEN** a deploy is requested for a change request whose ticket identifier Jira reports as not found
- **THEN** the request is refused as not approved

#### Scenario: A direct API call is held to the same rule

- **WHEN** a deploy is requested directly against the API, without the console's pages, for a change request that is not approved
- **THEN** the request is refused exactly as it would be from the console

### Requirement: Deploy is a POST and no other method changes data

The deploy route SHALL change data only in response to a POST request. A request to the route with any other method SHALL be answered with "method not allowed" and SHALL NOT change any data. The console's Deploy button and the API documentation SHALL use POST.

#### Scenario: POST deploys

- **WHEN** an authorized caller sends a POST to the deploy route for an approved change request
- **THEN** the change is deployed

#### Scenario: GET changes nothing

- **WHEN** a GET is sent to the deploy route for an approved change request
- **THEN** the response is "method not allowed" and nothing is deployed

#### Scenario: The console deploys with POST

- **WHEN** a user presses Deploy in the console
- **THEN** the console sends a POST, and the deploy succeeds as it does today

### Requirement: An unconfirmable approval fails closed

If Jira cannot be reached, or does not answer, so that the ticket's status cannot be read, the deploy route SHALL NOT deploy. The response SHALL distinguish "approval could not be confirmed" from "not approved".

#### Scenario: Jira unreachable

- **WHEN** a deploy is requested and Jira cannot be reached
- **THEN** the request is refused with a response that says approval could not be confirmed, and nothing is changed

### Requirement: A refused deploy changes nothing

A deploy that is refused for any reason in this capability SHALL NOT update the destination, write a deployment audit record, delete the change request, or signal the hub to refresh.

#### Scenario: Refusal is complete

- **WHEN** a deploy is refused because the ticket is missing, not approved, or unconfirmable
- **THEN** the destination, the deployment audit records, the change request, and the hub are all unchanged

### Requirement: Refused deploys are logged

Each refused deploy SHALL log one event with a stable name, containing the change request identifier, the Jira ticket identifier (null when there is none), the status Jira reported (null when unknown), the destination, the verified user, the source IP address, the user agent, and the reason (no ticket, not approved, not found, unconfirmable). A ticket that is not approved or has no ticket SHALL be logged at error severity; an unconfirmable approval SHALL be logged at a lower severity under a different event name.

A deploy that succeeds SHALL log the Jira ticket identifier and the approved status it was deployed under. A success SHALL NOT be logged with a null ticket identifier.

#### Scenario: Refusal is logged with its reason

- **WHEN** a deploy is refused because the ticket is not approved
- **THEN** one error-level event is logged naming the change request, ticket, status Jira reported, user, and source IP

#### Scenario: Success names the ticket

- **WHEN** a deploy succeeds
- **THEN** the success log line carries the ticket identifier and approved status, and the ticket identifier is never null

### Requirement: A refused deploy alerts the help desk

An Elasticsearch alert (watcher) SHALL exist for the refused-deploy event whatever its reason (no ticket, not approved, ticket not found, or change request not found). When a matching event is logged, the alert SHALL send one email per event to support@izgateway.org, or through another approved connection mechanism. The email's subject line SHALL name the kind of event and its reason, so the help desk system can route it to the right handling. The alert SHALL NOT fire for the event logged when approval could not be confirmed. Deduplication is the responsibility of Elasticsearch or the help desk system.

The alert SHALL be documented in a Markdown document under `docs/` that shows the request used to create it in a code block, alongside the alert for invalid sessions.

#### Scenario: Unapproved deploy produces a help desk email

- **WHEN** a refused-deploy event with the reason "not approved" is logged to Elasticsearch
- **THEN** the alert sends one email to the help desk address whose subject line names a refused deploy and the reason, and whose body carries the event's details

#### Scenario: Deploy with no ticket produces a help desk email

- **WHEN** a refused-deploy event with the reason "no ticket" is logged
- **THEN** the alert sends one email whose subject line shows the reason is "no ticket"

#### Scenario: Unconfirmable approval does not alert

- **WHEN** the event for an approval that could not be confirmed is logged
- **THEN** the alert does not fire

### Requirement: A change request's ticket identifier comes only from the ticket the console created

The ticket identifier stored on a change request SHALL be set only from the Jira ticket the console itself creates when the change request is submitted. No request body, including a draft save or an update, SHALL be able to set or change it, and the content of a change request SHALL NOT be changeable without a new submission and a new ticket, because deploy treats the stored ticket's approval as approval of the stored content.

#### Scenario: Draft save ignores a supplied ticket identifier

- **WHEN** a draft is saved with a ticket identifier in the request body
- **THEN** the draft is stored with no ticket identifier

#### Scenario: Update other than rescheduling is refused

- **WHEN** a change request is updated by PUT without the schedule-update flag
- **THEN** the request is refused with 400 and nothing is written
