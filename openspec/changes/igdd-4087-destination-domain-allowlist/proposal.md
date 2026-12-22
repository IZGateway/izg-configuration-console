---
schema_version: '1.0'
created:
  date: '2026-12-20T16:41:20.690Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~fbfda3e3-d4d3-4e94-80c9-544b09808838
  summary: Draft proposal for IGDD-4087 destination domain allowlist
updated:
  - date: '2026-12-22T12:58:47.398Z'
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
      Rules move to a read-only parameter store, always on, no log mode, drafts
      saved but refused at test, submit and deploy, refusal message with the
      URL; Draft save warns with the same text as later refusals; Dependency
      pre-approved, new release; Release is 1.22.0, no bump
  - date: '2026-12-21T16:46:41.547Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~91a500b5-85a8-4502-8164-a3dea5d39e1f
    summary: Shared multi-value pins and ticket-recorded values
  - date: '2026-12-21T16:33:41.654Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~2e8730f1-a921-4440-94f2-7a4c4812ddd8
    summary: 'Default action block, no off value, rules stay in the backend'
  - date: '2026-12-20T23:23:08.790Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~ecddaa2e-4523-4c93-8e0a-3b217f40b35c
    summary: Resolve vendor and fixture open questions in proposal
change_request: igdd-4087-destination-domain-allowlist
ticket: IGDD-4087
document_type:
  - openspec-proposal
---
# Proposal: Destination domain allowlist

## Why

A connection test sends the destination's stored credentials to whatever host the destination URL names. The existing guard (`src/lib/security/destinationUriGuard.ts`) already refuses non-HTTPS URLs, query strings, embedded credentials, IP literals, single-label hosts and non-public addresses. It also requires the hostname to end in an approved TLD, but that list includes `com`, `org`, `net` and `health`. Any public host on those TLDs therefore passes, including a host an attacker controls.

A stolen or abused session can still point a destination at an attacker's public host and run a connection test, which sends the stored credentials there. The guard stops internal targets (SSRF). It does not stop a public exfiltration target.

The fix is a destination-level allowlist: a destination may only point at a host that belongs to an approved domain. Almost every destination is operated by a public health agency, so most hosts match two simple patterns (`*.gov` and `*.state.??.us`). A single shared vendor domain is on the global list. Per-destination pins cover every other program domain and the exceptions, and a small set of test fixtures is pinned by destination ID.

The rules are read from a parameter store that the console can read but never write, and that only named staff can change. Approving a legitimate new endpoint is then a reviewed change to the store, not an application restart or a deployment, and a forged console session cannot approve anything.

## User stories

As the IZ Gateway operations team, I want the Configuration Console to send connection tests, and accept destination URL changes, only for hostnames on an approved domain allowlist, so that a stolen or abused session cannot send stored destination credentials to an arbitrary server.

As a console user who enters a URL that is not permitted, I want to keep my draft and be told which URL was refused and to contact IZ Gateway support for approval, so that a legitimate endpoint change is not lost while it is reviewed.

## What changes

- A new allowlist check in the destination URI guard, applied wherever the guard is applied today (connection tests, the URL validation endpoint, change-request submission) and also when a change request is deployed. The check is always on.
- Saving a draft change request is not refused for a URL that fails the allowlist. The URL is stored and never fetched, and the save returns a warning with the same text that a refusal uses. Testing, submitting and deploying it are refused, with that same text, until the rules permit it.
- Global allow patterns: `*.gov` and `*.state.??.us`, matched label by label.
- A global list of approved domains shared by several destinations.
- Pins for destinations whose host is on a domain of its own, and for test fixtures (loopback, an unreachable address, this environment's own Hub name).
- A limited list of relative Hub paths for fixtures, instead of exempting every relative path.
- Pins that list several domains, with a two-label minimum, so one pin set serves every environment.
- The rules are keys in a parameter store, under one prefix per environment. One new environment variable names the prefix. Rules are read each time a guarded operation runs, so a changed rule applies at once with no restart.
- The console's role gets read-only access to its prefix. No console code writes to the store. IZ Gateway manages the Dev, Test and Mock stores. APHL manages the Staging, Onboarding and Production stores, and IZ Gateway operations security staff request rule changes from APHL by ticket.
- A refused URL returns "This URL (url) is not permitted. Contact IZ Gateway support for approval." The detailed rules stay in the backend and are not named in any response. The UI keeps its simple checks.
- Rejections are logged as a distinct event that can be alerted on.
- No list values in code or in the repository. The initial values are recorded in the ticket's configuration comment.

## Out of scope

- Egress filtering at the network layer (task-level security groups or NAT rules). Worth doing, tracked separately.
- Requiring a new username and password when a destination URL changes, and other hardening-release items.
- Managing the rules from the console UI.
- A new "Configuration Hold" change-request state. It is not essential; a draft with a refused URL stays a draft. It can be added later without changing the rules.
- Using the parameter store for anything other than the URL rules. The key layout leaves room for it.
- Changes to the Hub.

## Impact

- **Authorization and jurisdiction scoping:** none. The check is additional to RBAC and runs after it.
- **Encrypted fields:** none. The check reads the URL only, never credentials.
- **Operations:** a read-only IAM grant on the prefix for the console task role in each environment, one new environment variable in each task definition (a `configuration` change), and the parameters populated before the code is deployed. With no parameters the check refuses every external destination.
- **Dependency:** the AWS SDK Systems Manager client is not a dependency today. It is added in this change with the usual vulnerability check (task 2.1). AWS SDK packages are pre-approved for this component.
- **Release:** this ships in the unreleased 1.22.0 that `develop` already carries (release in January). No version bump.
- **Availability:** a guarded operation is refused while the store cannot be read. Volume is low (a few reads a day), and failing closed is intended.
- **Risk:** a legitimate destination missing from the rules is refused until the rules are updated. The user keeps the draft, and the approval is a ticket to APHL (or a store change for the environments IZ Gateway manages).

## Open questions

None.

Resolved: program domains are pinned per destination, and test destinations are kept as fixtures pinned by destination ID. Correcting Production destination data is done by its owner and is outside this change.

## Jira

[IGDD-4087](https://izgateway.atlassian.net/browse/IGDD-4087)
