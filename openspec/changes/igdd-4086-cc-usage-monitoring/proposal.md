---
schema_version: '1.0'
created:
  date: '2026-12-20T15:38:22.814Z'
  user: boonek
  agent:
    name: claude-code
    version: '2'
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~d805d873-993e-415b-8eda-5fb49fe0dd06
  summary: Draft proposal for IGDD-4086 CC usage monitoring watchers
updated:
  - date: '2026-12-20T16:15:34.601Z'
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
  - date: '2026-12-20T16:14:25.701Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~02ff0d31-37d5-4e2d-870d-f46e0832ac2e
    summary: Add environments and title prefixes
  - date: '2026-12-20T15:59:25.046Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~af776c56-0c31-4fc3-a34e-aec5b52500e9
    summary: Log deployed change requests too; password <UNCHANGED>
  - date: '2026-12-20T15:56:16.599Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~266d98d9-2779-4bfd-a4c9-6c4f747e7603
    summary: Drafts count; password reported only as <UPDATED>
  - date: '2026-12-20T15:47:59.295Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~38052e8a-5d33-46f6-994d-e3bbcc538df7
    summary: All four alerts become 5-minute reports
  - date: '2026-12-20T15:47:15.813Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~617e70b3-52dc-4c2e-a935-f8c35298c050
    summary: Re-point the two existing watches to the jsmalerts addresses
change_request: igdd-4086-cc-usage-monitoring
ticket: IGDD-4086
document_type:
  - openspec-proposal
---
# Proposal

## Why

As a security leader I want to know when the Testing and Change Requests features are used with a changed URL, so that development can look for suspicious activity.

A change request that points a destination at a new URL, or a connection test run against a URL that is not the destination's current one, is the way an attacker with a console session would redirect or probe traffic. Nobody is told when either happens. The two alerts from IGDD-4081 cover bad sign-ins and refused deploys, not this.

## What Changes

- Four Elasticsearch watches, all in the same form: each runs every 5 minutes, reports on the last 5 minutes as one e-mail containing a table of the events, and sends nothing when the window is empty. This replaces the per-event, every-minute e-mails of the two IGDD-4081 watches. Two watches are new:
  - **Change requests with URL changes** to `security-cc-url-changed@izgateway.jsmalerts.atlassian.net`. Title: Change Requests With URL Changes Detected. Table: destination, URL (the new URL in the change request), userId.
  - **Endpoint test used** to `security-cc-test-used@izgateway.jsmalerts.atlassian.net`. Title: Endpoint Test Used. Table: userId, number of tests run, URL (the URL tested).
- The two existing watches, `cc-invalid-session` and `cc-deploy-refused`, move to the same 5-minute report form and send to `security-cc-invalid-session@izgateway.jsmalerts.atlassian.net` and `security-cc-deploy-refused@izgateway.jsmalerts.atlassian.net` instead of `support@izgateway.org`. Their table columns are set in the specs from the event fields already logged. The document's single delivery path becomes the `jsmalerts` addresses, and its text about one e-mail per event, the 70-second window and the 100-event limit is rewritten for the report form.
- The trigger for the first watcher is a change request, saved as a draft or submitted, whose URL differs from the destination's current URL. A password-only change request does not trigger it. The logged event carries the changed content except the password, which is reported only as `<UPDATED>` when it changed and `<UNCHANGED>` when it did not.
- The same event, with the same content, is also logged when a change request is submitted and when it is deployed, so the log shows the full path of a change. The URL change report covers the draft and submitted stages; the deployed stage is logged for investigation.
- The trigger for the second watcher is any use of the testing feature with a URL that differs from the destination's current URL.
- Log entries gain the fields and flags the watchers need to tell these cases apart (for example, whether the URL changed, the URL itself, and the user). Where a value cannot be produced, the entry carries `<unknown>` for it. Logging never fails or blocks the request over missing content, so entries written before this change, and incomplete requests, can still be read by the watchers.
- `docs/elastic-security-alerts.md` gains the two new watches and changes the schedule, window, format and recipient of the two existing ones.
- All four watches are created for the production and preprod streams, and for the dev and test streams in the test Elasticsearch environment. A production report's title starts with `[PROD]`, a preprod report's with `[PREPROD]`, and a dev or test report's with `[DEV/TEST]`.

## Capabilities

### New Capabilities

- `cc-usage-monitoring`: the log events and the two scheduled alerts that report change requests with URL changes and tests run with a changed URL.

### Modified Capabilities

None expected. Whether the change request logging belongs in `change-request-submission` is decided when the specs are written.

## Impact

- **Code:** the change request route (`src/pages/api/changerequest/index.ts`) and the connection test route and runner (`src/pages/api/tests/connectiontest/[...slug].ts`, `src/lib/connectiontests/index.ts`) gain log fields. No change to authorization or to what is stored.
- **Logs and PHI/secrets:** the URL is logged in full, so the design must decide how to keep credentials or query strings in a URL out of the log. Passwords are never logged.
- **Documentation:** `docs/elastic-security-alerts.md` (new watches, new recipients on the existing two, and the delivery-path text that names `support@izgateway.org`).
- **Operations:** the monitoring team deploys the new watchers and re-creates the two existing ones with the new recipients, and confirms e-mail delivery. That step does not block the code.
- **Dependencies:** none.
