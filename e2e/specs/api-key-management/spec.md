# Playwright Acceptance Criteria: API Key Management

Plain-language behaviors that must hold true in the running app. Each bullet maps 1:1
to a Playwright assertion; the test file is noted per group. This file describes what
the tests check, not how they do it. The requirements themselves live in
`openspec/changes/api-key-management-ui/specs/api-key-management/spec.md` and
`openspec/changes/api-key-management/specs/credential-lifecycle/spec.md`.

**Selectors:** use the `data-testid` hooks on the Create Key dialog
(`create-key-organization`, `create-key-environment`, `create-key-description`,
`create-key-use-types`, `create-key-dns-name`), the token dialog (`api-key-token`), and the
stat cards (`stat-card-total-keys`, `stat-card-active`, `stat-card-revoked`, each with a
`stat-card-value`). Do not select by CSS class or by the Create Key form labels: those
labels are not linked to their inputs. Real `<label>`s (e.g. Revoke's "Reason (optional)")
and action tooltips (e.g. "Revoke key") can be selected with `getByLabel`.

**Feature flag:** every spec below runs only when the run sets
`FEATURE_API_KEY_MANAGEMENT_ENABLED=true` (`.env.test` locally, the repository variable
of the same name in the nightly workflow), to match a console that has the feature on.
Any other value, unset included, skips them with a reason. `true` against a console that
has the feature off fails at sign-in, naming the flag. Any other value against a console
that has it on fails `apiKeyFlagMatchesConsole.spec.ts` (every browser project, signs in
with `OKTA_USERNAME`), so a wrong setting can't skip the API key specs unnoticed.

---

## Create Key: existing authorized domain

**Test:** `e2e/tests/apiKeyCreateExistingDomain.spec.ts`
**Source scenario:** credential-lifecycle, "Existing authorized domain creates credential
in active status immediately"

- Clicking **Create Key** in the Keys table footer opens the "Create API Key" dialog with
  Organization, Environment, Description (optional), Use Types, and DNS Name fields
- After an Organization and Environment are selected, the DNS Name dropdown lists the
  domains already authorized for that pair, plus "Other"
- Submitting with a previously authorized domain (not "Other") skips the DNS challenge:
  `POST /api/apikeys` returns 201 (not 202), and no "Verify Domain Ownership" step is shown
- If an active key with the exact same scope already exists, the duplicate-scope warning
  appears and **CREATE ANYWAY** still creates the key (warns, does not block). Covered by
  its own test, which seeds a same-scope key first so the warning is always exercised
- The "View API Key" dialog opens immediately with "Validation Completed. Copy this token
  now", a JWT in the token field, a **COPY TOKEN** button, and the warning that the secret
  cannot be retrieved after closing the dialog
- After the dialog is closed, the new key appears in the Keys table with status **Active**
  and no View (eye) action, because the token has already been revealed once

**Test data:** constants at the top of the test file (organization, environment,
pre-authorized domain, use type). The domain must already be authorized for that
organization and environment. The created key is left Active; each run adds one.

---

## Create Key: new domain (DNS challenge)

**Test:** `e2e/tests/apiKeyCreateNewDomain.spec.ts`
**Source scenario:** credential-lifecycle, "New domain requires DNS TXT challenge
before the credential becomes active"

- Choosing **Other** in DNS Name reveals a Custom DNS Name field that rejects malformed
  values inline ("Enter a valid domain name") and keeps **NEXT** disabled until the value
  is a real FQDN
- Submitting an unauthorized domain issues a challenge instead of a token: the dialog
  moves to **"Verify Domain Ownership"**, showing the TXT record host (the domain apex
  itself) and an `izg-challenge=<uuid>` value, plus the 48-hour propagation notice
- **VALIDATE** on a satisfied challenge shows **"Validation Completed!"** with a green
  check, repeats the same host/value pair for cleanup, and offers **VIEW KEY**, which
  reveals the one-time JWT; the row then appears **Active** with no View (eye) action
- **VALIDATE** on an unsatisfied challenge shows **"Validation Failed"** with a warning
  icon and repeats the TXT instructions; **TRY AGAIN** re-posts the identical lookup and
  mints no new challenge UUID (no second `POST /api/apikeys`)
- Closing the dialog at the challenge step leaves the row **Ready for Validation** with
  its own Validate domain action, which re-reads the same persisted challenge, reports
  success/failure as a snackbar rather than a dialog step, and moves the row to
  **Active** without reopening the create dialog

**Test data** (`.env.test`): optionally `E2E_APIKEY_ORG`, `E2E_APIKEY_ENV`,
`E2E_APIKEY_USE_TYPE` to pin the pickers; each test mints its own throwaway domain.
The three tests that drive a challenge to success require
`ALLOW_DNS_VERIFY_BYPASS=true` on the console under test and are opted in with
`DNS_VERIFY_BYPASS_AVAILABLE=true`; they skip with a reason otherwise. These tests do
not revoke the keys they create.

---

## View / reveal token

**Test:** `e2e/tests/apiKeyViewToken.spec.ts`
**Source scenario:** credential-lifecycle, "Token is retrievable exactly once"

- An **Active** credential whose token has never been viewed shows the eye
  ("View key") action under ACTION
- Clicking it opens the "View API Key" dialog with the full JWT, a **COPY TOKEN**
  button, and the warning that the secret cannot be retrieved after closing
- **COPY TOKEN** acknowledges with "COPIED!" and then reverts to "COPY TOKEN"
- After closing, the eye action is gone and only Renew and Revoke remain — and it
  stays gone across a page reload, because the one-shot is persisted as `viewedAt`
  rather than held in client state

**Test data** (`.env.test`): same optional picker pins as above. The spec provisions its
own unviewed key by running the DNS challenge and closing the success dialog with CLOSE
instead of VIEW KEY, so it requires `DNS_VERIFY_BYPASS_AVAILABLE=true` and skips
otherwise. The key it creates is left in place.

---

## Revoke an active key

**Test:** `e2e/tests/apiKeyRevoke.spec.ts`
**Source scenario:** credential-lifecycle, "Revoke sets status and timestamp on an active
or grace_period credential"

**Precondition:** the test creates a fresh Active key on the already-authorized domain
`revokeKey.fastTrack.playwright.org` (same fast path as Create Key above), so it never
revokes a key someone else is using.

- Clicking the row's Revoke action (red circle-minus) opens the "Revoke API Key" dialog,
  which names the jurisdiction and key ID and says the action cannot be undone
- The dialog shows the red warning that any integration using the key stops working
  immediately, and an optional **Reason** field
- After entering a reason and clicking **CONFIRM REVOCATION**, a success snackbar reads
  "{Jurisdiction} API Key revoked" / "This key can no longer be used."
- The row's status changes to **Revoked** with a flag icon, and the Action column shows
  "Revoked {date}" with no action buttons left
- The **Revoked** stat card count goes up by exactly one

**Manual only (not in the Playwright test):** an `API_KEY_REVOKED` event appears in
Elasticsearch with the reason, actor, and timestamp, and contains no token material. The
browser can't see Elasticsearch, so this stays a manual check.

---

## Renew API Key

**Test:** `e2e/tests/apiKeyRenew.spec.ts`
**Source scenario:** credential-lifecycle, "Renewal supersedes the old credential and
starts a grace period"

**Precondition:** the test mints its own fresh Active key on a **single-use custom
domain** — "Other" in the DNS Name dropdown plus a typed Custom DNS Name of the form
`renew-YYYYMMDD-HHMMSS-mmm.automation.izgateway.org` — so it never renews a key someone
else is using and needs no domain provisioned in advance. Renewal is one-way
(Active → Grace Period), so acting on a found row would make this order-dependent and
consume a shared fixture.

Because minting a domain means completing the DNS challenge, this test requires
`ALLOW_DNS_VERIFY_BYPASS=true` on the console under test and is opted in with
`DNS_VERIFY_BYPASS_AVAILABLE=true`; it skips with a reason otherwise (§9.10).

- An **Active** credential shows the Renew (circular-arrow) action under ACTION
- Clicking it opens the "Renew API Key" dialog, which states that a new key will be
  issued and that the old key stays valid for **10 business days**
- Jurisdiction, Environment, Use Types and **Domain (upn)** are carried over from the row
  and are read-only — the server sources the domain, jurisdiction and environment(s) from
  the stored credential and ignores the request body, so a renewal cannot be redirected
  to a different scope. Description is the only editable field, and it is optional
- **RENEW KEY** returns 201 and opens the "Renewal Complete" dialog — _not_ the token
  dialog, because renewal confirms first and reveals on demand; **VIEW KEY** there opens
  the one-time "View API Key" dialog with the JWT for the **new** credential
- The old row's status then reads **"Grace period expires on \<date\>"** and only Revoke
  is left — no Renew, no View
- The new row reads **Active** on the same DNS name, organization and environment, with
  no View action (its token was just revealed)
- The new expiry in the DURATION cell is **1 year from the renewal date**, because the
  key being renewed expires more than 30 days out — the test asserts that precondition
  first, so it fails loudly rather than silently checking the wrong rule. The other
  branch (renewing within 30 days of expiry, where the new expiry is 1 year past the
  **old** expiry) cannot be set up through the UI, since a freshly created key is always
  ~365 days out; it is covered by the endpoint's unit tests instead
- Both outcomes survive a page reload, so they are persisted rather than SWR state

**Test data:** constants at the top of the test file (organization, environment,
pre-authorized domain, use type). It shares the Create Key spec's domain rather than
using a `renewKey.` domain of its own, because that is the only playwright-owned domain
currently authorized for this organization and environment —
`/api/apikeys/domains?envId=&jurisdictionId=` returns exactly the set the DNS Name
dropdown offers. The shared scope means the soft duplicate-scope warning fires on
create, which the fixture clicks through. The test leaves two keys behind (one in Grace
Period, one Active) and revokes neither.

---

## Cancel a pending key

**Test:** `e2e/tests/apiKeyCancel.spec.ts`
**Source scenarios:** api-key-credential-lifecycle, "Cancel is a soft delete that retains
the record" and "Cancelled credentials are hidden by default but filterable"

**Precondition:** the test creates its own **Ready for Validation** key: Create Key on a
throwaway "Other" domain, closed at the "Verify Domain Ownership" step. Nothing is
validated, so no DNS bypass is needed.

- The pending row offers the Cancel action (red circle-minus, "Cancel key") and not Revoke
- Clicking it opens the "Cancel API Key Request" dialog, which names the jurisdiction and
  key ID, says the record is retained for audit, and has **no** reason field
- **CONFIRM CANCELLATION** sends `DELETE /api/apikeys` (not the revoke `PATCH`), which
  returns 200
- A success snackbar reads "{Jurisdiction} API Key request cancelled" / "The pending
  request has been cancelled."
- The row disappears from the default (unfiltered) Keys view
- The **Total Keys**, **Active** and **Revoked** stat cards are unchanged: they count every
  fetched key, cancelled ones included
- Filtering Status = **Cancelled** brings the row back, showing "Cancelled {date}" with no
  action buttons

**Test data** (`.env.test`): same optional picker pins as Create Key: new domain. Each
run leaves one Cancelled `e2e-cancel-*` row, hidden from the default view.

---

## RBAC scoping (Jurisdiction Security vs. IZG Security)

**Test:** `e2e/tests/apiKeyRbacScoping.spec.ts`
**Source scenario:** test plan §9.8, security regression (cross-reference IGDD-3184).
Keep permanently: a missing ownership check regresses silently, because the UI hides
other jurisdictions' keys whether or not the server enforces it.

**Precondition:** IZG Security creates a throwaway key in Jurisdiction B, "Utah
Department of Health (sender + jurisdiction)" (`TEST_ORG_NAME` at the top of the test file), and every probe
targets that key, never a real one. It is Active if B has a domain already authorized in Development, otherwise
Ready for Validation on a throwaway domain. If ownership is broken, the probes do
mutate their target. The key is revoked (or cancelled, if pending) during cleanup, so
each run leaves at most a few revoked/cancelled rows, all in B.

Jurisdiction A is the Jurisdiction Security user. Its organizations are the sender
organizations whose prefix is in A's own session (what the server checks); no name is
pinned. A creates a throwaway key in the first of them the same way, so its list is
never empty, and cleanup removes it too. The run fails before creating anything in B
if B's prefix is among A's prefixes, if A's session has no jurisdictions or names no
sender organization, if A does not hold Jurisdiction Security, or if A holds a
global-reach role.

- **IZG Security:** the Create Key Organization dropdown lists every sender
  organization returned by `/api/jurisdictions` (the unscoped list)
- **IZG Security:** sees every key that Jurisdiction A's user sees
- **Jurisdiction Security (A):** `GET /api/apikeys` returns the key A created, every
  key returned is in one of A's organizations, and B's key is in neither the response
  nor the table
- **Jurisdiction Security (A):** calling the routes directly on B's key — view token
  (`POST /api/apikeys/token`), renew (`POST /api/apikeys/renew`), revoke
  (`PATCH /api/apikeys`) and cancel (`DELETE /api/apikeys`) — each returns 403
- Afterwards B's key has the status it was created with: not revoked, renewed or
  cancelled
- **No API key role:** there is no API Key Management nav entry, `/apikeys` shows "You
  do not have access to this page." with no Create Key button, and the list route and
  every probe above return 403

Probes run as `fetch()` inside the signed-in page, because `/api/*` requires a DPoP
proof that only the app's fetch wrapper adds. A Playwright `request` call with copied
cookies is redirected to sign-in before the ownership check ever runs. Failed
assertions compare only the status, never the response body, so a regressed
view-token probe cannot print a live JWT into the CI log. A failure is a security
finding: log it per test plan §8.

**Test data** (`.env.test`; locally the spec skips with a reason if any are unset, in CI
it fails): IZG Security is `E2E_RBAC_IZG_SECURITY_USERNAME` / `_PASSWORD`; Jurisdiction
A is `E2E_RBAC_JURIS_SECURITY_USERNAME` / `_PASSWORD`, whose jurisdictions claim must
name at least one sender organization other than B; the no-role user is
`E2E_RBAC_NO_ROLE_USERNAME`, `_PASSWORD`, `_FULLNAME`. Neither Security account needs a
full name: the sign-in skips the header name check. The nightly workflow passes all of
these from repository secrets. Only B is a constant in the test file
(`TEST_ORG_NAME`, by its Organization dropdown name).
