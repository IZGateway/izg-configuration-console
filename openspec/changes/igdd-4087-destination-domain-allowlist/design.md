---
schema_version: '1.0'
created:
  date: '2026-12-20T16:42:04.975Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~fbfda3e3-d4d3-4e94-80c9-544b09808838
  summary: Draft design for IGDD-4087 destination domain allowlist
updated:
  - date: '2026-12-22T13:02:21.066Z'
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
      Parameter store rules, always on, no cache, draft save allowed, refusal
      message with URL, no new state, APHL and IZ Gateway ownership; Draft save
      warns with the same text that test, submit and deploy report; Same pin set
      in all six environments; Remove incident wording from the public design;
      Remove fixture-correction statements from the design
  - date: '2026-12-21T16:46:29.882Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~91a500b5-85a8-4502-8164-a3dea5d39e1f
    summary: >-
      Multi-value pins, two-label minimum, shared pin set recorded on the
      ticket, no list defaults in code
  - date: '2026-12-21T16:33:18.934Z'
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
      Default action is block, no off value, rename variable, keep rules out of
      the UI
  - date: '2026-12-20T23:22:39.636Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~ecddaa2e-4523-4c93-8e0a-3b217f40b35c
    summary: 'Fold fixture, Hub hostname, relative path and pin decisions into design'
  - date: '2026-12-20T16:42:09.255Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~fbfda3e3-d4d3-4e94-80c9-544b09808838
    summary: Reword decision D8
change_request: igdd-4087-destination-domain-allowlist
ticket: IGDD-4087
document_type:
  - openspec-design
---
# Design: Destination domain allowlist

All decisions below are proposed and await review. Each is numbered so it can be approved or changed one at a time. Decisions changed on 2026-12-22 are marked (revised), and new ones (new).

## Existing code

- `src/lib/security/destinationUriGuard.ts` holds the SSRF guard: `assertSafeRawDestinationUri` (raw-string rules) and `assertSafeDestinationUrl` (hostname TLD pattern, then DNS resolution and the public-address rule).
- `src/lib/security/assertSafeDestinationUri.ts` wraps both for a raw URI and a destination type ID. It resolves a relative URI against the configured Hub endpoint.
- Call sites: `src/lib/connectiontests/index.ts` (connection tests), `src/pages/api/destinationuri/validate.ts`, and `src/pages/api/changerequest/index.ts` (only when the URL changed). `src/pages/api/changerequest/deploy/[...slug].ts` does not call the guard today.
- `changerequest/index.ts` already separates a draft save (`isDraft`, no Jira ticket) from a submission (creates the ticket). The guard runs for both today, ahead of the method branches.
- Correction (2026-12-28): the WSDL step followed HTTP redirects (`impl/WSDL.ts` used `follow-redirects`), and a redirect target was not re-checked by the guard. The incident analysis shows this was used to reach internal addresses. D16 closes it in this change.
- `@aws-sdk/client-dynamodb` and `@aws-sdk/client-secrets-manager` are dependencies. The Systems Manager client is not.

## Decisions

### D1. Add a new module, call it from the guard

Create `src/lib/security/destinationAllowlist.ts` with the matcher, the rules reader, and `checkDestinationAllowlist(hostname, destId)`. The guard calls it after the TLD pattern check and before DNS resolution. The reader is injected, so the module is unit-testable without AWS or DNS.

### D2. The guard needs the destination ID (revised)

Pins are keyed by destination ID, so `assertSafeDestinationUrl` and `assertSafeDestinationUri` gain an optional context argument `{ destId?, userId?, operation?, skipAllowlist? }`. Callers pass what they have. A call with no destination ID is checked against the global list only. `skipAllowlist` is set only for a draft save (D14).

### D3. Matching rules

- Lowercase the host, strip one trailing dot, reject any non-ASCII host (punycode is already ASCII).
- Split into labels. A pattern is a list of labels. A leading `*` label matches one or more labels. A `??` label matches exactly two letters. Every other label matches literally.
- A bare domain (no `*`) is expanded to `*.domain` plus the domain itself.
- No regular expressions are built from rule text. Matching is label comparison, so there is no injection or backtracking risk.

### D4. The rules live in a parameter store (revised)

One environment variable, proposed name `CONFIG_PARAMETER_PREFIX`, gives the path prefix of this environment's store (for example `/example/console/dev`). The rules are plain string parameters under `<prefix>/url-rule/`:

| Key | Value | If the key is missing |
|---|---|---|
| `<prefix>/url-rule/global` | Comma-separated patterns | Empty list |
| `<prefix>/url-rule/pin/<destId>` | One or more comma-separated entries, each a domain, `exact:<hostname>` or the keyword `hub` | The destination is unpinned |
| `<prefix>/url-rule/hub` | This environment's own Hub hostname | Pins to `hub` refuse |
| `<prefix>/url-rule/paths` | Path patterns; a trailing `*` matches any suffix | `/dev*,/rest/*` |

Other features use sibling prefixes (`<prefix>/<feature>/...`). This change adds only `url-rule`, and the store is not used for anything else here.

How the rules are read:

- Once per guarded operation, one `GetParameters` call for the four keys that operation needs (global, hub, paths, and the pin for the destination). The cost does not grow with the number of pins. No cache: volume is a few operations a day, and a changed rule applies to the next operation with no restart.
- Only read calls are used. No console code writes to the store, and the console's role has read-only access to its prefix.
- The destination ID goes into a key name only if it matches `^[A-Za-z0-9_.-]{1,64}$`. Any other ID gets no pin lookup, so a crafted ID cannot reach another key.
- None of this is secret, so plain `String` parameters are used. No `NEXT_PUBLIC_` variable is added.

Who writes: APHL manages the Staging, Onboarding and Production stores. IZ Gateway manages Dev, Test and Mock. Operations security staff request a change in an APHL environment by ticket to APHL.

Alternatives considered:

- **Environment variables** (the earlier design): every rule change needed a task definition revision and a restart.
- **Approvals kept in the console's own database with an administrator page:** not chosen. An approval path inside the console depends on the session layer, so a stolen or forged session could approve its own exfiltration host. A store the console cannot write has no such path.

### D5. Pin semantics

A pinned destination must match its pin and ignores the global list. A pin to a domain matches subdomains at a label boundary. A pin written `exact:<hostname>` matches only that hostname, for shared cloud domains where anyone can create a host under the suffix. Pins are the exception path: the global rules `*.gov` and `*.state.??.us` are not repeated as pins. Program domains that belong to one destination (including vendor-hosted programs with their own domain) are pinned, not added to the global list. Only a domain shared by several destinations (one vendor domain) goes in the global list.

A pin may list several values, and the destination passes if any one matches. The environments of a program share the tail of their DNS names, and a bare domain already matches any name in front of it, so one pin set serves every environment. A program whose test system is on a different domain lists both domains.

A domain entry (in a pin or in the global list) must have at least two labels, so `org` or `com` alone is malformed and is treated as a configuration error (D7). The single exception is the global pattern `*.gov`. Shared-cloud domains stay `exact:`, because anyone can register a host under them.

### D6. Relative Hub paths are limited to a path list (revised)

A destination URI that starts with `/` resolves to the configured Hub host (`resolveDestinationUrl`). That host is ours, so the domain check is skipped, but the path must match the `url-rule/paths` list (default `/dev*,/rest/*`, the Hub test fixtures). The path is normalized first and any `..` segment or encoded traversal is rejected. The other guard rules still run.

### D11. Fixture destinations (revised)

A small closed set of destinations are test fixtures, identified by destination ID, never by jurisdiction (anyone who can edit a destination can change its jurisdiction). They are listed as pins:

- `hub`: the host must equal the `url-rule/hub` value, the Hub name of this environment only. Each environment's store holds its own single value, so a Production console never allows a Development name and the reverse. The path must match the path list.
- `exact:localhost`: loopback on port 443 only, path limited to the path list. `exact:localhost:<port>` names one other port instead (review, 2026-12-30: any port reached every service in the container). On the console, loopback is the console's own container, so a pin to it is restricted to named fixture IDs. It is never a global rule.
- `exact:192.0.2.0`: the documentation-range address. Nothing listens on it, which reproduces an unreachable host.
- Hosts under `.invalid` can never resolve, so they are allowed for any destination and need no pin.

The literals `localhost` and `192.0.2.0` are the only values that skip the guard's approved-TLD and public-address rules, and only for a pinned destination. Any other pin value still passes those rules. The CDC upload destinations are pinned individually (a cloud storage host with `exact:`, and a loopback fixture with `exact:localhost`).

The fixture IDs and the Hub hostnames per environment live in the stores, not in the repository.

### D7. Fail closed (revised)

The check is always on. There is no log-only mode and no setting that turns it off.

- If the store cannot be read (no prefix configured, permission error, throttling, network), the guarded operation is refused and the failure is logged.
- If a value that the check read is malformed (a one-label domain, an empty `exact:`, an empty entry), the check is refused and the log names the key and the entry. Only the keys read for that check matter, so a malformed pin affects its own destination and a malformed global list affects every unpinned destination.
- An empty or missing global list with no matching pin refuses the URL.
- A host under `.invalid` and the syntactic guard rules do not need the store and are evaluated first.
- A refusal because the rules were unreadable or malformed is not a statement that the URL is not permitted, so it returns the generic unsafe-URI message (D12), not the support message.

### D8. Re-check at deploy (revised)

`deploy/[...slug].ts` writes the stored change request's `destUri` to the live destination. A change request stored before the control existed, or saved as a draft with a refused URL and later submitted through another path, could carry a disallowed URL. Deploy therefore calls the same guard function as the other call sites, which keeps one code path, and refuses with the existing deploy refusal logging pattern. When the stored URL equals the destination's current live URL, it is not re-checked, as submission already behaves, so an unrelated edit to a destination whose URL predates the rules is not blocked. This is a small addition to a route that already has the deploy approval check.

### D9. Logging (revised)

A single event name, `DestinationAllowlistViolation`, with fields `destId`, `hostname`, `userId`, `operation` (`connection_test`, `validate`, `change_request`, `deploy`) and `reason` (`not_allowed`, `rules_unavailable`, `rules_malformed`). Hostnames are logged, never full URLs with query strings and never credentials. This is the first place an attempt to use an unvalidated endpoint is known. `docs/elastic-security-alerts.md` gets a rule: alert on any event.

### D12. Refusal message and rules stay in the backend (revised)

The UI keeps its simple checks (for example that a URL is present and well formed). The allowlist, the pins, the path list, the Hub hostname and the store itself are evaluated only in the API and the connection test code.

When a URL fails the allowlist, the response is:

> This URL (`<url>`) is not permitted. Contact IZ Gateway support for approval.

`<url>` is the scheme, host, port and path of the submitted URL, with no credentials and no query string. The guard rejects URLs with credentials or a query string first, so they never reach this message. The message names no pattern, pin, Hub hostname, path list or store. The connection test result for it carries the same text, and so does the warning on a draft save (D14), so every place that reports it reads the same. Every other guard refusal keeps its existing generic message, and so does a refusal caused by unreadable or malformed rules (D7). The detail is in the server log (D9).

### D13. Where the values are recorded (revised)

There are no list defaults in code. The repository, its tests and its documentation contain only synthetic hostnames, because a committed list would publish every connected jurisdiction's endpoint domain in a public repository. The only built-in default is the path list, which names no external host.

The values for each environment are recorded in the configuration comment on IGDD-4087, formatted as store keys and values. All six environments use the same pin set, global list and path list. Only the `url-rule/hub` value differs, because each environment holds its own Hub name. The values are what operations security staff send to APHL by ticket for Staging, Onboarding and Production. IZ Gateway enters them for Dev, Test and Mock, and Development adjusts them as needed afterwards, guided by the alert (D9).

### D14. A draft may be saved with a refused URL (new)

A draft save (`isDraft === true`) calls the guard with `skipAllowlist`. All other guard rules still apply to a draft, so an `http://` URL or one with embedded credentials is refused as today. The URL is stored and never fetched. The save succeeds and its response carries a `warning` field with the same text a refusal uses (D12), which the console shows to the user. The warning is part of the response only and is not stored on the draft. A draft test (`canRunDraftConnectionTest`), the validate endpoint, a submission and a deploy all enforce the allowlist and report that same text as the refusal. Because the rules are read each time, a draft whose URL becomes permitted (the rule is added, or the user edits the URL) passes at the user's next test or submission, with nothing to release.

### D15. No new change-request state (new)

A draft with a refused URL stays a draft. The user is warned at save and told again, with the same text, when they test, submit or deploy. A visible "Configuration Hold" state could be added later without changing the rules; it is not needed for the control to work.

### D10. Rollout (revised)

1. Create the parameters in each environment's store before the code is deployed there. With no `url-rule/global` key and no pin, every external destination is refused.
2. Grant the console task role read access to its prefix, and set the one environment variable in the same task definition revision that deploys the code.
3. Dev first, with a sample of destinations tested afterwards (a listed host passes and an unlisted host is refused with the message). Then Test and Mock, then Staging, Onboarding and Production through APHL.
4. There is no dry-run mode, so Dev is the rehearsal. Existing live destinations are not affected until someone tests, edits or deploys them.

### D16. No redirects, no response bodies, certificate only to approved targets (new, 2026-12-28)

From the incident analysis comment on IGDD-4087:

- **Redirects:** no connection-test step follows a redirect. The WSDL step uses Node's `https` (as every other step already did), and a 3xx is reported as a WARNING without echoing the `Location` value, like any other WSDL that cannot be read, so the later steps still run against the approved URL. The direct `follow-redirects` dependency is removed. It stays in the lockfile only as a dependency of `axios`, which the connection tests do not use.
- **Response bodies:** a result no longer carries the target's response body. Steps report the HTTP status and the body size, plus at most a SOAP fault reason, read only from `Envelope/Body/Fault` (`faultstring`, or `Reason/Text` in SOAP 1.2) and bounded to one printable line of 200 characters (`src/lib/connectiontests/remoteContent.ts`). The CONNECTIVITY echoback is not shown: the result says whether it carried the expected phrase, and its length otherwise.
- **Client certificate:** the TLS, WSDL, CONNECTIVITY and QBP steps get the certificate and key only from `clientCertificateOptions`, which returns them only when `connectionTest()` has set `clientCertificateApproved` after the guard and the allowlist passed. A pinned loopback or documentation-address fixture gets none, and neither does a draft test whose URL differs from the URL stored for the destination: a host the caller typed never receives the certificate, even when the allowlist approves it. A draft test also runs as the destination in the route (its slug), so a `destId` in the body cannot select another destination's pin.
- **Host-naming relative URIs:** a raw URI that starts with `//` or contains a backslash is refused, and a relative URI counts as a Hub path only when it resolves to the Hub host, so `//other.example/...` cannot skip the domain check.

Making the test use the stored destination address instead of a caller-supplied one stays in IGDD-4137.

## Risks

- **A legitimate destination is refused:** the user keeps the draft and requests approval. The Dev rehearsal and pins for exceptions are the mitigation.
- **An environment is deployed without the parameters:** every external destination is refused until they exist. This fails closed on purpose; D10 creates them first.
- **The store is unavailable:** guarded operations are refused. Volume is low, and the store is regional and managed. This is the intended failure mode.
- **Whoever can write the store can approve an exfiltration host:** the console cannot, but anyone with write access to the prefix can. Keep write access to named staff in each account. Recommended: alert on parameter changes under the prefix in CloudTrail.
- **A shared pin set is slightly wider than one environment needs:** Production also allows a program's test domain, because the same pin lists both. The pin still limits the destination to its own program's domains.
- **Values live outside the repository:** they must be kept current on the ticket and in the stores. A destination added without a pin or a match is refused, which fails closed.
- **`*.gov` is broad:** any `.gov` host passes for any destination. Registration of `.gov` is restricted to governments, so the exposure is accepted. A stricter per-destination pin remains available for any destination that warrants it.
- **A destination host is hijacked at its own domain** (an allowed domain's DNS or a subdomain takeover): the allowlist does not help. The public-address rule and network egress filtering are the other layers.
- **A draft is saved with a refused URL:** the user is warned at save with the same text that a test, submission or deploy later reports (D14, D15). The warning is not a stored state, so a user who ignores it finds out again at the next test or submission.

## Decided

- **Vendor-hosted domains:** program domains are pinned per destination. Only the one domain shared by several destinations is global.
- **Test destinations in Production:** they stay, as pinned fixtures (D11).
- **Always on:** there is no `off` and no `log` mode.
- **Rules store:** a parameter store read on each guarded operation, with no cache and no restart. One environment variable names the prefix. APHL manages Staging, Onboarding and Production, and IZ Gateway manages Dev, Test and Mock.
- **Refusal message:** names the URL and tells the user to contact IZ Gateway support. It names no rule.
- **Drafts:** saved with a refused URL and a warning, and refused at test, submission and deploy. All of them report the same text.
- **UI:** the UI keeps its simple checks only. The detailed rules are backend-only (D12).
- **Values:** recorded in the ticket's configuration comment and not in code (D13).

## Open questions

None.
