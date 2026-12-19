---
schema_version: '1.0'
created:
  date: '2026-12-18T18:30:14.379Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~e2bf0cda-5a4b-4a6e-b226-db1096225bb5
  summary: Draft proposal for IGDD-4081 Okta session origin validation
updated:
  - date: '2026-12-18T23:13:27.079Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~bac8ee0a-ea73-4c1c-9eef-67da0f1899da
    summary: Refused deploys alert the help desk; only the console calls deploy
  - date: '2026-12-18T23:10:37.720Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~3e868f09-b7f4-4ee4-b9d6-d7cba449a73d
    summary: Add the GET-to-POST change to the deploy-approval scope
  - date: '2026-12-18T23:07:21.715Z'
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
      Add the deploy-approval requirement: second user story, what changes,
      capability, impact
  - date: '2026-12-18T22:44:46.073Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~ca8a1720-f1d7-4b10-b2ea-756d079c7eb8
    summary: >-
      Align proposal wording with approved design: server-held sign-in record,
      recheck, no new Okta credential
  - date: '2026-12-18T22:30:41.088Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6f3f2caf-a042-448c-a80d-f91f4d2b6434
    summary: Origin check covers gated page renders as well as API requests
  - date: '2026-12-18T19:20:17.370Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~840117a3-52e1-4f8f-9cf2-0f9d8e198625
    summary: Add bound-key rejection and bound-key logging to the proposal
  - date: '2026-12-18T19:16:19.136Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~d83709e6-4c63-4469-9a09-14940cdd3ba0
    summary: Remove the dev-only test-session path from the proposal
  - date: '2026-12-18T19:00:56.866Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~ab9c105a-b564-4b81-a594-9a42dc130991
    summary: >-
      Allow a dev-only disable flag for the test path; never an enable flag
      outside development
  - date: '2026-12-18T18:58:28.212Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~b4474f43-fc1b-4357-9f4b-c1dea2e0b7f7
    summary: >-
      Define dev-only test-session path gated on NEXT_PUBLIC_APP_ENV with a
      CI/CD GitHub secret
  - date: '2026-12-18T18:53:40.114Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~ec85b3ae-c433-4f37-a163-e7b296a9a614
    summary: >-
      Settle that verification and logging are server-side; leave Okta
      credential question open for design
  - date: '2026-12-18T18:51:50.060Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~b1d006e2-7fdb-44d0-90c7-e7fa2d6a6445
    summary: >-
      Alert definition becomes a docs/ markdown file with the watcher request in
      a code block; Align Impact bullet with docs/ markdown watcher
      documentation
  - date: '2026-12-18T18:43:32.512Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~792f4afc-f723-4ac5-a9f1-ac47fef280a0
    summary: >-
      Revise proposal: not breaking, alert definition in repo with email to
      support, fail-closed error page with help desk link
change_request: igdd-4081-okta-session-validation
ticket: IGDD-4081
---
## User Story

As an IZ Gateway Security Lead, I want the Configuration Console to check that a session came from a real Okta sign-in, so that an API call made from anything other than an Okta-authenticated user is not performed, and we are not compromised through our API.

As an IZ Gateway Security Lead, I want the console's deploy route to confirm on the server that a change request's Jira ticket is approved, so that a change cannot be deployed by calling the API directly without going through the approval process.

## Why

Today a correctly signed session token is enough to be treated as authenticated. Both the Edge middleware (`withAuth`) and the per-request context (`buildRequestContext`) accept any token that verifies against the signing secret and carries a `user`. Nothing confirms that the token was produced by a real Okta sign-in, or that the Okta session behind it is still valid.

That makes the signing secret the single point of failure for every API route. A party that obtains the secret, or any other way of minting a validly signed token, can present a session with an invented identity (for example a made-up user ID, name and email, with none of the claims an Okta sign-in produces) and the console will act on it. Rotating the secret closes one instance of this, but not the class of problem: the console still cannot tell a real sign-in from a forged one.

This is security-sensitive: it changes how every authenticated API request is admitted, and it touches the audit identity that downstream records rely on.

## What Changes

- Add a session-origin check to the server-side request path that every `/api/*` request and every gated page render goes through. A request is admitted only if the server holds a sign-in record, created when Okta authenticated the user, that matches the session, and the record's Okta check is current.
- Reject sessions that lack the markers of a real Okta sign-in (the console-issued session ID, the Okta token reference and authentication time, and an Okta-format subject), as a cheap first gate that also gives precise failure reasons.
- Reject `/api/*` requests whose session has no browser key bound to it. Today such a request skips the proof-of-possession check entirely, so a minted session that was never bound avoids it. Existing exemptions (sign-in, session binding, health checks) stay, so a session can still become bound. This may affect older or in-flight sessions and will be worked through in implementation.
- Keep each sign-in record in server memory and recheck it with Okta every 30 minutes, not on every request. A record within its recheck interval is accepted even when Okta cannot be reached. Sign-out deletes the record, and sign-in is refused if Okta cannot confirm the user.
- If a record is due for recheck and Okta cannot be reached after a retry or two, the request is **not** authorized (fail closed). The user is sent to a dedicated "we could not verify your login credentials" page, which is different from the existing authorization-denied page. The page reads: "I'm sorry, we could not verify your login credentials to perform this request. If you feel you have reached this message in error, please submit a Help Desk ticket or email support@izgateway.org." The words "Help Desk ticket" link to the same help desk request page the console already links to (`src/components/Home/RequestSupport.tsx`).
- When a request carries an invalid or unverifiable token, log everything that can be learned about it: source IP address, forwarding headers, requested route and method, the token's decoded claims, whether the session has a bound browser key (present or absent, never the key itself), and which checks failed, the claimed username and email, and the session data. The raw token itself is never logged.
- Emit those log entries with a stable, searchable event name and severity so Elasticsearch monitoring can match them and alert the security team of a potential attack.
- Add a Markdown document under `docs/` that documents how the Elasticsearch alert (watcher) is created, with the request to POST to our logging environments shown in a code block. When a matching log entry appears, the alert builds an email from the log message content and sends it to support@izgateway.org, or through another approved connection mechanism, so the details reach the help desk and a ticket can be created. This supports the monitoring team's work; it does not replace it.
- Make the deploy route check approval itself. Today only the console's page hides the Deploy button until the Jira ticket is approved; the route performs no check, so a change request saved as a draft (no ticket) can be deployed by calling the API. The route will refuse unless the change request has a Jira ticket and Jira reports it approved at the time of the call, fail closed when Jira cannot be reached, change nothing when it refuses, and log each refusal. A refusal for a missing or unapproved ticket also raises an Elasticsearch alert that emails the help desk, with a subject line the help desk system can use to route it. The route also moves from GET to POST: it changes data on a GET today, although its API documentation has always said POST. This is a **breaking change** for any caller that deploys with GET. Only the console is meant to call this route, and it is updated with the change.
- Sessions that were never verified with Okta stop working and their users sign in again. This is security hardening, not a breaking change to any supported behaviour. No test-only bypass is added (see Impact).

## Capabilities

### New Capabilities

- `okta-session-validation`: verification that an API request's session originates from a live Okta sign-in; the server-held sign-in record and its recheck; rejection behaviour; forensic logging of invalid-token requests; and the monitoring alert raised from those log entries.
- `change-request-deploy-approval`: the deploy route's server-side check that the change request's Jira ticket is approved, its fail-closed behaviour, the logging and help desk alert for refused deploys, and deploying by POST only.

### Modified Capabilities

- `audit-log-user-identity`: the identity fields attached to log lines and audit records are currently populated whenever a session user exists. They must be populated only for sessions that pass origin verification, so a forged session can never be attributed as a real user.

## Impact

- **Authentication and authorization:** every `/api/*` request and gated page render now passes through the origin check before RBAC. The check runs ahead of capability and jurisdiction decisions and answers with an authentication failure, not an authorization one.
- **Server-side only:** the Okta check and the forensic logging run on the server, in the Node runtime (`buildRequestContext`, called by `withMiddleware` and the page gate), never in the browser and not in Edge middleware, which cannot use Node-only facilities such as AsyncLocalStorage or the winston logger. The Edge middleware may still do cheap rejection, but it is not where verification or logging happens.
- **Okta dependency:** adds a runtime call to Okta at sign-in and every 30 minutes per active session. The call uses the existing `userinfo` endpoint with the access token held in server memory, so no new Okta configuration or credential is needed. Outage behaviour: a record within its recheck interval is accepted; a record due for recheck fails closed with the "could not verify your login credentials" page.
- **Automated testing:** no test-only bypass is added. The Playwright end-to-end tests sign in through Okta in a real browser, so their sessions pass the check. Any backend API test that relies on a locally minted session will stop working; none exists in this repository. If a real consumer is found, a test-session mechanism can be designed for it in a separate change.
- **Logging and monitoring:** new structured log events, and a new Elasticsearch alert (watcher), documented in a Markdown file under `docs/` that shows the request used to create it in each logging environment. Its email routing (support@izgateway.org or another approved connection) needs confirming with the monitoring owners.
- **Jurisdiction scoping and encrypted fields:** no change to either. Existing authorization decisions are unaffected for sessions that pass the check.
- **Deploy route and Jira:** the deploy route gains a read of the Jira ticket's status on every deploy (the existing change request status lookup is reused). It needs no new Jira credential. The approved status name moves from a constant in the page to a configuration value (`JIRA_API_ISSUE_DEPLOY_STATE`, already in the environment template and unused today), read by both the page and the server.
- **Release:** delivered as hotfix `1.21.1` from the `v1.21.0` tag. The fix is later merged back to `develop`.
- **Configuration:** the Okta verification may need an additional Okta setting or scope. If so, that is a deployment configuration change and the ticket will need the `configuration` label; the design will say which.

Jira: IGDD-4081
