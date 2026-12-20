---
schema_version: '1.0'
created:
  date: '2026-12-20T16:00:34.302Z'
  user: boonek
  agent:
    name: claude-code
    version: '2'
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~14b44111-9b5e-4a7a-9aad-3acc07130fed
  summary: Tasks for IGDD-4086 usage monitoring
updated:
  - date: '2026-12-20T17:05:28.977Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~a6a93c85-f613-4970-9371-238f53bf851f
    summary: >-
      Record review fixes and post-release watch verification task; Record
      Copilot fixes and watch re-PUT task
  - date: '2026-12-20T16:25:58.716Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6d80c34d-2b21-4599-b3ad-c7b1bd370cd4
    summary: 'Doc, simulations and all twelve watches done; Verification tasks done'
  - date: '2026-12-20T16:15:36.852Z'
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
  - date: '2026-12-20T16:14:30.942Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~02ff0d31-37d5-4e2d-870d-f46e0832ac2e
    summary: Mark code and tests done; add watch deployment tasks
change_request: igdd-4086-cc-usage-monitoring
ticket: IGDD-4086
document_type:
  - openspec-tasks
---
# Tasks

## 1. Audit module

- [x] 1.1 Add `src/lib/security/ccUsageAudit.ts` with `logChangeRequestActivity` and `logConnectionTestRun`: string flags, `<unknown>` fallbacks, `testsRun` number or `null`, credentials stripped, never throws
- [x] 1.2 Unit tests: URL changed, password-only, password `<UPDATED>`/`<UNCHANGED>`, embedded credentials removed, stored read fails, logger throws, missing user

## 2. Change request route

- [x] 2.1 Read the stored destination once and log `draft` after a draft is saved
- [x] 2.2 Log `submitted` after the ticket is created and the record stored
- [x] 2.3 Route tests: draft and submit each log one event; a logging failure does not change the response

## 3. Deploy route

- [x] 3.1 Log `deployed` after the three writes succeed
- [x] 3.2 Route test: deployed event carries the new URL and `<UPDATED>` for a password change

## 4. Connection test route

- [x] 4.1 Log `ConnectionTestRun` after `connectionTest` returns, with `urlChanged` for draft, deploy and stored-configuration tests
- [x] 4.2 Route tests for the three cases and for a 403, which logs nothing

## 5. Watches and docs

- [x] 5.1 Rewrite `docs/elastic-security-alerts.md`: 5-minute report form, new recipients, the two new watches, the new event fields
- [x] 5.2 Update the Authentication and Backends text in `CLAUDE.md` if the alert description changes (no change needed: it still says `InvalidSession` and `DeployRefused` raise alerts and points at the doc)
- [x] 5.3 Write the four watch definitions (Painless table transform, `[PROD]`, `[PREPROD]` and `[DEV/TEST]` title prefixes) and run each in simulate mode against the real streams, sending no e-mail
- [x] 5.4 Create the four watches on `izgw-config-console-prod` and `izgw-config-console-preprod` in the production cluster (done 2026-12-20: ids `cc-*-prod` and `cc-*-preprod`, all active)
- [x] 5.5 Create the four watches on the dev stream in the test Elasticsearch environment (done 2026-12-20: ids `cc-*-dev`, all active; `izgw-config-console-dev` is the only config console stream there)

## 6. Verify

- [x] 6.1 `npm run code-quality-check` passes
- [x] 6.2 Jest on `src/lib` and `src/__tests__` shows only the known failures
- [x] 6.3 `npm run build` passes

## 7. Hand-off

- [ ] 7.1 Confirm e-mail delivery to the four `jsmalerts` addresses (the watches themselves are created in 5.4 and 5.5)
- [ ] 7.3 After release, simulate watches 3 and 4 against a real `ChangeRequestActivity` / `ConnectionTestRun` event in each stream, to confirm the `.keyword` subfields on `stage`, `urlChanged`, `userId` and `testedUrl` exist (they do for existing string fields in the prod and dev streams; the preprod stream could not be checked)
- [x] 7.4 Review fixes: test event always logged (try/finally), `testsRun` counts executed tests, stored-URL read runs in parallel with the test, `deployed` logged once the destination update succeeds (before the hub refresh) with the session e-mail as user
- [x] 7.5 Copilot review fixes: credentials redacted from normalized URLs (fail closed), null-status results not counted, legacy-watch upgrade note, test report capped globally with a URL hash for grouping and the overflow reported, one destination read per change request, stored-URL read for tests bounded to 2 seconds
- [ ] 7.6 At release, re-PUT the three `cc-test-used-<ENV_ID>` watches from the updated doc (they group on `testedUrlHash`, which only exists once this code is deployed; do it with or after the release, not before)
- [ ] 7.2 Update the Jira ticket and projects-in-progress at each gate
