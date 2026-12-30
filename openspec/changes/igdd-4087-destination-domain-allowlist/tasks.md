---
schema_version: '1.0'
created:
  date: '2026-12-20T16:42:23.081Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~fbfda3e3-d4d3-4e94-80c9-544b09808838
  summary: Draft tasks for IGDD-4087 destination domain allowlist
updated:
  - date: '2026-12-22T13:02:26.003Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~72dbbeff-c09b-4d47-b48c-0428920fe8b9
    summary: >-
      Tasks for parameter store rules, always on, draft warning, shared refusal
      text, APHL rollout; New release not patch, AWS SDK dependency
      pre-approved, same pin set in all environments; Version decided: rides in
      unreleased 1.22.0, no bump; Remove the fixture-correction task and
      renumber group 6
  - date: '2026-12-21T16:46:39.033Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~91a500b5-85a8-4502-8164-a3dea5d39e1f
    summary: 'Tasks for multi-value pins, two-label minimum and ticket-recorded values'
  - date: '2026-12-21T16:33:50.017Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~2e8730f1-a921-4440-94f2-7a4c4812ddd8
    summary: >-
      Update tasks for block default, renamed variable, backend-only rules;
      Rename enforce to block in task 4.5
  - date: '2026-12-20T23:23:00.642Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~ecddaa2e-4523-4c93-8e0a-3b217f40b35c
    summary: 'Update tasks for fixtures, Hub hostname and relative path list'
change_request: igdd-4087-destination-domain-allowlist
ticket: IGDD-4087
document_type:
  - openspec-tasks
---
# Tasks: Destination domain allowlist

There are no open questions. The check is always on, so the parameters in task group 6 must exist in each environment's store before the code is deployed there.

## 1. Version

- [x] 1.1 Version: decided by the developer. This ships in the unreleased 1.22.0 that `develop` already carries (release in January), so there is no bump and `package.json` is not edited.

## 2. Matcher and rules reader

- [x] 2.1 Add `@aws-sdk/client-ssm` (not a dependency today; AWS SDK packages are pre-approved for this component). Match the version line of the other `@aws-sdk` packages, run `npm audit` on it, and run `npm audit fix` after the install.
- [x] 2.2 Create `src/lib/security/destinationAllowlist.ts` with the label-by-label matcher (design D3): leading `*.`, `??`, bare domain, case and trailing-dot handling, non-ASCII rejection.
- [x] 2.3 Add the rules reader (design D4, D7): one environment variable for the prefix, one `GetParameters` call per guarded operation for `url-rule/global`, `url-rule/hub`, `url-rule/paths` and `url-rule/pin/<destId>`, no cache, read calls only, destination ID restricted to `^[A-Za-z0-9_.-]{1,64}$` for the key name, the default path list, multi-value pins, the two-label minimum, `exact:` and `hub` entries, and the fail-closed rules. Confirm the call shape against the SDK documentation.
- [x] 2.4 Add `destinationAllowlist.test.ts` with a mocked store client, covering every matcher scenario in the spec (allowed hosts, lookalikes, case, trailing dot, bare domain boundary, pins, multi-value pins, `exact:` pins, one-label entries rejected) and every rules scenario (change applies without restart, only read calls sent, invalid destination ID, no keys, unset prefix, store unavailable, malformed pin, empty list). Use synthetic hostnames only.

## 3. Guard integration

- [x] 3.1 Add the optional `{ destId, userId, operation, skipAllowlist }` context to `assertSafeDestinationUrl` and `assertSafeDestinationUri` (design D2) and call the allowlist after the TLD check and before DNS resolution (design D1).
- [x] 3.2 Skip the domain check for relative Hub paths, but require a match against the path list with path normalization and traversal rejection (design D6).
- [x] 3.3 Implement the fixture rules (design D11): `exact:localhost` and `exact:192.0.2.0` skip the TLD and public-address rules for the pinned destination only, `hub` matches the `url-rule/hub` value only, and hosts under `.invalid` are allowed without reading the store. Test each fixture scenario in the spec, including loopback on an unpinned destination and a loopback path off the list.
- [x] 3.4 Emit the `DestinationAllowlistViolation` event with the fields in design D9, including `operation` and `reason`.
- [x] 3.5 Extend `destinationUriGuard.test.ts` for check order (syntactic failure wins, no DNS lookup for a rejected host) and for the relative-path list.
- [x] 3.6 Produce the refusal text (design D12): "This URL (url) is not permitted. Contact IZ Gateway support for approval." with scheme, host, port and path only. Unreadable or malformed rules and every other refusal keep the generic message.

- [x] 3.7 No connection-test step follows a redirect: switch `impl/WSDL.ts` from `follow-redirects` to Node's `https`, fail the step on a 3xx without echoing `Location`, and remove the direct `follow-redirects` dependency (design D16).
- [x] 3.8 Regression test: an allowed host that redirects to the metadata address, the task credentials address, loopback or an internal address fails the step, and no second request is made (`impl/remoteResponse.test.ts`).
- [x] 3.9 Stop returning the target's response body in step results; report status, size and a bounded SOAP fault reason only, and test it with a canary value (design D16).
- [x] 3.10 Present the client certificate only to a target the guard and the allowlist approved (`clientCertificateApproved`), never to a fixture literal, and test both cases (design D16).
- [x] 3.11 Code review fixes (2026-12-30): a draft test runs as the slug destination (no body `destId` pin), no certificate for a changed draft URL, fault reason only from the SOAP Fault, echoback not shown, loopback fixture on one port, `//host` URIs refused, WSDL redirect a WARNING (design D16).

## 4. Call sites

- [x] 4.1 Pass the destination ID, user and operation to the guard in `src/lib/connectiontests/index.ts` and confirm the URL validation test result carries the refusal text and the `reject_connection_test_target` log.
- [x] 4.2 Pass the destination ID and user in `src/pages/api/destinationuri/validate.ts`.
- [x] 4.3 In `src/pages/api/changerequest/index.ts`: for a draft save, call the guard with `skipAllowlist` so every other rule still applies, and return a `warning` with the refusal text in the response when the allowlist would refuse the URL (design D14). For a submission, enforce the allowlist before the Jira ticket is created and keep the existing "only when the URL changed" condition. A refused submission leaves the draft stored.
- [x] 4.4 Call the guard from `src/pages/api/changerequest/deploy/[...slug].ts` before the destination is written (design D8), refusing with the existing deploy refusal logging pattern. Skip it when the stored URL equals the destination's live URL.
- [x] 4.5 Add or extend route tests for each call site: allowed host, refused host, draft save with a refused host (stored, warning returned, nothing fetched), draft save with an `http://` URL still refused, submission refused with no ticket and the draft kept, unchanged URL not re-checked at submission or deploy, deploy refusal writes nothing.
- [x] 4.6 Add a test that the refusal text is identical for a refused test, validation, submission, deploy and the draft-save warning, that it names no pattern, pin, Hub hostname, path list or store, and that every other refusal still returns the generic text.
- [x] 4.7 Show the `warning` from a draft save in the console UI as text, without evaluating any rule in the client. The UI's other checks are not changed.

## 5. Documentation and configuration

- [x] 5.1 Add the prefix variable to `src/.env.template` and `CONFIGURATION.md`, with the key layout from design D4 using synthetic values only. It does not use the `NEXT_PUBLIC_` prefix. No real hostname appears in code, tests or documentation.
- [x] 5.2 Add a startup warning when the prefix variable is not set (every external destination is refused), and test it.
- [x] 5.3 Add the alert rule to `docs/elastic-security-alerts.md` (design D9).
- [x] 5.4 Update `CLAUDE.md` (Backends or Architecture section) in one or two sentences, then run `cp CLAUDE.md .github/copilot-instructions.md`.
- [ ] 5.5 Add the capability spec to `openspec/specs/` at archive time through the normal OpenSpec archive step.

## 6. Rollout preparation

- [ ] 6.1 Format the initial values as store keys and values (`url-rule/global`, `url-rule/pin/<destId>`, `url-rule/hub`, `url-rule/paths`), derived from the live destination tables. The values are the same in all six environments except `url-rule/hub`, which is each environment's own Hub name. Development adjusts them as needed afterwards, guided by the alert. Record them in the configuration comment on the ticket, never in the repository or in code defaults.
- [ ] 6.2 Add a comment to [IGDD-4087](https://izgateway.atlassian.net/browse/IGDD-4087) with the final per-environment values and the new environment variable, and confirm the `configuration` label is set.
- [ ] 6.3 For Dev, Test and Mock: create the parameters, add a read-only grant on the prefix to the console task role (infrastructure change, `terraform apply` is run by the developer), and set the prefix variable in the task definition.
- [ ] 6.4 For Staging, Onboarding and Production: operations security staff submit a ticket to APHL with the keys, the values, the read-only policy for the console task role and the new environment variable.
- [ ] 6.5 Rehearse in Dev: with the parameters in place, deploy and confirm a listed host passes a connection test, an unlisted host is refused with the message and logs `DestinationAllowlistViolation`, and a draft with an unlisted host saves with the warning.
- [ ] 6.6 Roll to Test and Mock, then Staging, Onboarding and Production through APHL, testing a sample of destinations after each.
- [ ] 6.7 Recommended: alert on parameter changes under the prefix in CloudTrail, so every rule change is visible.

## 7. Verification

- [x] 7.1 `npm run code-quality-check` passes.
- [x] 7.2 `npm run build` passes.
- [x] 7.3 `npm test`: new and changed suites pass, and the failure list matches the known baseline in `CLAUDE.md`. Report any new failure in an area changed here.
- [x] 7.4 `accessregistry.test.ts` and `policy.test.ts` still pass (no route authorization changed).
- [ ] 7.5 Manual check in Dev: a listed host passes, an unlisted host is refused with the message, a rule added to the store applies to the next test with no restart, and a draft with an unlisted host saves with the warning.
- [ ] 7.6 Update the IGDD-4087 ticket with results at each phase gate, and run `/review` (code-review) before moving it to Ready for Code Review.
