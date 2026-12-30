# Release Notes

## [1.21.1] - 2026-12-19

### Changes
- fix(security): verify Okta sign-in server-side and require approval to deploy (IGDD-4081) ([#832](https://github.com/IZGateway/izg-configuration-console/pull/832))
- fix(security): review fixes for IGDD-4081 (log-proof sign-in match, binding failures, record expiry) ([#836](https://github.com/IZGateway/izg-configuration-console/pull/836))


## [1.21.0] - 2026-12-07

### Changes
- feat(security): IZG Security role, narrow IZG Operations, IZG Support admin operations (IGDD-3498) ([#767](https://github.com/IZGateway/izg-configuration-console/pull/767))
- IGDD-3550: stop embedding the API spec in /api-doc and ship it to the runner ([#769](https://github.com/IZGateway/izg-configuration-console/pull/769))
- Protect connection pages and endpoints (IGDD-3545, IGDD-3548) ([#771](https://github.com/IZGateway/izg-configuration-console/pull/771))
- IGDD-3621: Playwright RBAC matrix check for the CC ([#772](https://github.com/IZGateway/izg-configuration-console/pull/772))
- IGDD-3547 - Reapply after 1.20.0 release ([#775](https://github.com/IZGateway/izg-configuration-console/pull/775))
- IGDD-3554 - Remove five unreachable pages and API routes ([#776](https://github.com/IZGateway/izg-configuration-console/pull/776))
- retire CDC Program/CDC CISO ([#777](https://github.com/IZGateway/izg-configuration-console/pull/777))
- Declare permissions on seven API key endpoints (IGDD-3545/3548 follow-on, IGDD-3549) ([#778](https://github.com/IZGateway/izg-configuration-console/pull/778))
- fix(security): guard draft fetch on canEditConnection, confirm Okta g… ([#779](https://github.com/IZGateway/izg-configuration-console/pull/779))
- docs(security): drop stale CDC Program/CDC CISO references (IGDD-3501) ([#780](https://github.com/IZGateway/izg-configuration-console/pull/780))
- playwright - fix API key, navbar, and logout failures in e2e tests ([#781](https://github.com/IZGateway/izg-configuration-console/pull/781))
- fix: remove redundant npm audit fix that reverted dev-channel installs (IGDD-3645) ([#782](https://github.com/IZGateway/izg-configuration-console/pull/782))
- chore(deps): security and dependency updates ([#783](https://github.com/IZGateway/izg-configuration-console/pull/783))
- IGDD-3355 ([#784](https://github.com/IZGateway/izg-configuration-console/pull/784))
- chore(deps): security and dependency updates ([#785](https://github.com/IZGateway/izg-configuration-console/pull/785))
- Remove the isAdmin authorization mechanism (IGDD-3552) ([#786](https://github.com/IZGateway/izg-configuration-console/pull/786))
- chore(deps): security and dependency updates ([#787](https://github.com/IZGateway/izg-configuration-console/pull/787))
- chore(deps): security and dependency updates ([#788](https://github.com/IZGateway/izg-configuration-console/pull/788))
- chore(deps): security and dependency updates ([#789](https://github.com/IZGateway/izg-configuration-console/pull/789))
- feat(security): add Jurisdiction Security role, narrow Jurisdiction Operations ([#790](https://github.com/IZGateway/izg-configuration-console/pull/790))
- chore(deps): security and dependency updates ([#791](https://github.com/IZGateway/izg-configuration-console/pull/791))
- fix(change-request): keep the password when a change request is rescheduled (IGDD-3742) ([#792](https://github.com/IZGateway/izg-configuration-console/pull/792))
- fix(e2e): RBAC matrix v14 follow-up (IGDD-3621) ([#793](https://github.com/IZGateway/izg-configuration-console/pull/793))
- chore(deps): security and dependency updates ([#794](https://github.com/IZGateway/izg-configuration-console/pull/794))
- chore(deps): security and dependency updates ([#795](https://github.com/IZGateway/izg-configuration-console/pull/795))
- chore(deps): security and dependency updates ([#796](https://github.com/IZGateway/izg-configuration-console/pull/796))
- chore(deps): security and dependency updates ([#797](https://github.com/IZGateway/izg-configuration-console/pull/797))
- chore(deps): security and dependency updates ([#798](https://github.com/IZGateway/izg-configuration-console/pull/798))
- fix(ci) Change NPM_TOKEN to BuildKit secret ([#801](https://github.com/IZGateway/izg-configuration-console/pull/801))
- chore(deps): security and dependency updates ([#802](https://github.com/IZGateway/izg-configuration-console/pull/802))
- chore(deps): security and dependency updates ([#803](https://github.com/IZGateway/izg-configuration-console/pull/803))


## [1.20.0] - 2026-11-04

### Changes
- OpenSpec Archive ([#705](https://github.com/IZGateway/izg-configuration-console/pull/705))
- chore(deps): security and dependency updates ([#706](https://github.com/IZGateway/izg-configuration-console/pull/706))
- chore(deps): security and dependency updates ([#707](https://github.com/IZGateway/izg-configuration-console/pull/707))
- fix(e2e): restore nightly Playwright signal and fix empty Onboarding table ([#708](https://github.com/IZGateway/izg-configuration-console/pull/708))
- chore(deps): security and dependency updates ([#709](https://github.com/IZGateway/izg-configuration-console/pull/709))
- IGDD-3477: Add tests for create new key with validated domain ([#710](https://github.com/IZGateway/izg-configuration-console/pull/710))
- fix(dns): clarify DNS verification bypass conditions for development environment ([#712](https://github.com/IZGateway/izg-configuration-console/pull/712))
- chore(deps): security and dependency updates ([#713](https://github.com/IZGateway/izg-configuration-console/pull/713))
- Fix branch cleanup race after security-update PR merges ([#714](https://github.com/IZGateway/izg-configuration-console/pull/714))
- chore(deps): remove unused node-forge dependency (IGDD-3559) ([#717](https://github.com/IZGateway/izg-configuration-console/pull/717))
- fix(logging): write url, user and error as ECS objects and log Errors safely ([#718](https://github.com/IZGateway/izg-configuration-console/pull/718))
- chore(deps): security and dependency updates ([#719](https://github.com/IZGateway/izg-configuration-console/pull/719))
- IGDD-3478 playwright tests for create key - new domain ([#720](https://github.com/IZGateway/izg-configuration-console/pull/720))
- IGDD-3479 Adding tests for view token ([#721](https://github.com/IZGateway/izg-configuration-console/pull/721))
- IGDD-3476: Add API key dashboard tests ([#722](https://github.com/IZGateway/izg-configuration-console/pull/722))
- IGDD-3460 - Add API Key Use Types to grid ([#723](https://github.com/IZGateway/izg-configuration-console/pull/723))
- chore(deps): security and dependency updates ([#724](https://github.com/IZGateway/izg-configuration-console/pull/724))
- IGDD-3481: Add playwright test for revoking key ([#725](https://github.com/IZGateway/izg-configuration-console/pull/725))
- chore(deps): security and dependency updates ([#726](https://github.com/IZGateway/izg-configuration-console/pull/726))
- chore(deps): security and dependency updates ([#727](https://github.com/IZGateway/izg-configuration-console/pull/727))
- chore(deps): security and dependency updates ([#728](https://github.com/IZGateway/izg-configuration-console/pull/728))
- Igdd 3542 ([#729](https://github.com/IZGateway/izg-configuration-console/pull/729))
- chore(deps): security and dependency updates ([#730](https://github.com/IZGateway/izg-configuration-console/pull/730))
- Igdd 3481 revoke key ([#731](https://github.com/IZGateway/izg-configuration-console/pull/731))
- fix(e2e): scope DESCRIPTION tooltip locator by accessible name ([#732](https://github.com/IZGateway/izg-configuration-console/pull/732))
- chore(deps): security and dependency updates ([#733](https://github.com/IZGateway/izg-configuration-console/pull/733))
- IGDD-3480 Added self-contained Renew API Key coverage. ([#735](https://github.com/IZGateway/izg-configuration-console/pull/735))
- chore(deps): security and dependency updates ([#736](https://github.com/IZGateway/izg-configuration-console/pull/736))
- IGDD-3483: Add E2E test for RBAC for API key dashboard ([#737](https://github.com/IZGateway/izg-configuration-console/pull/737))
- IGDD-3354 ([#738](https://github.com/IZGateway/izg-configuration-console/pull/738))
- chore(deps): security and dependency updates ([#739](https://github.com/IZGateway/izg-configuration-console/pull/739))
- Update IZG support role permissions ([#740](https://github.com/IZGateway/izg-configuration-console/pull/740))
- test(e2e): add Playwright spec for cancelling a pending API key ([#741](https://github.com/IZGateway/izg-configuration-console/pull/741))
- Igdd 3170 update izg support role ([#743](https://github.com/IZGateway/izg-configuration-console/pull/743))
- chore(deps): security and dependency updates ([#744](https://github.com/IZGateway/izg-configuration-console/pull/744))
- Code to remove fields from public (not authenticated) deephealthcheck. ([#745](https://github.com/IZGateway/izg-configuration-console/pull/745))
- Igdd 3170 update izg support role ([#746](https://github.com/IZGateway/izg-configuration-console/pull/746))
- chore(deps): security and dependency updates ([#747](https://github.com/IZGateway/izg-configuration-console/pull/747))
- IGDD-3566 Report the outcome when a change request submission is slow or fails ([#748](https://github.com/IZGateway/izg-configuration-console/pull/748))
- chore(deps): security and dependency updates ([#749](https://github.com/IZGateway/izg-configuration-console/pull/749))
- chore(deps): security and dependency updates ([#750](https://github.com/IZGateway/izg-configuration-console/pull/750))
- chore(deps): security and dependency updates ([#751](https://github.com/IZGateway/izg-configuration-console/pull/751))
- chore(deps): security and dependency updates ([#752](https://github.com/IZGateway/izg-configuration-console/pull/752))
- IGDD-3599 Report circuit breaker reset per Hub region, and fix the early database refresh timeout ([#753](https://github.com/IZGateway/izg-configuration-console/pull/753))
- chore(deps): security and dependency updates ([#754](https://github.com/IZGateway/izg-configuration-console/pull/754))
- chore(deps): security and dependency updates ([#755](https://github.com/IZGateway/izg-configuration-console/pull/755))
- feat(console): own-jurisdiction Console and Onboarding access for jurisdiction roles ([#756](https://github.com/IZGateway/izg-configuration-console/pull/756))
- IGDD-3620: Deploy Config Console to dev on push to develop ([#757](https://github.com/IZGateway/izg-configuration-console/pull/757))
- chore(deps): security and dependency updates ([#758](https://github.com/IZGateway/izg-configuration-console/pull/758))
- chore(deps): security and dependency updates ([#759](https://github.com/IZGateway/izg-configuration-console/pull/759))
- IGDD-3623: Remove ur change allowed port restrictions ([#760](https://github.com/IZGateway/izg-configuration-console/pull/760))
- IGDD-3357 Update Swagger API to IZG theme ([#761](https://github.com/IZGateway/izg-configuration-console/pull/761))
- chore(deps): security and dependency updates ([#762](https://github.com/IZGateway/izg-configuration-console/pull/762))
- feat(security): add IZG Program as a recognized role (IGDD-3547) ([#763](https://github.com/IZGateway/izg-configuration-console/pull/763))
- chore(deps): security and dependency updates ([#764](https://github.com/IZGateway/izg-configuration-console/pull/764))
- chore(deps): security and dependency updates ([#765](https://github.com/IZGateway/izg-configuration-console/pull/765))
- fix: Update support email ([#766](https://github.com/IZGateway/izg-configuration-console/pull/766))
- chore(deps): security and dependency updates ([#768](https://github.com/IZGateway/izg-configuration-console/pull/768))
- IGDD-3640: stop destination URL check hanging on public DNS ([#770](https://github.com/IZGateway/izg-configuration-console/pull/770))
- Temporary revert of IGDD-3547 ([#773](https://github.com/IZGateway/izg-configuration-console/pull/773))
- chore(deps): security and dependency updates ([#774](https://github.com/IZGateway/izg-configuration-console/pull/774))


## [1.19.0] - 2026-09-30

### Changes
- IGDD-3173: Add destUri Guard ([#664](https://github.com/IZGateway/izg-configuration-console/pull/664))
- feat: implement multi-role authorization model ([#666](https://github.com/IZGateway/izg-configuration-console/pull/666))
- Add RBAC rejection logging (DO NOT MERGE) ([#672](https://github.com/IZGateway/izg-configuration-console/pull/672))
- Sync release 1.18.0 back to develop ([#676](https://github.com/IZGateway/izg-configuration-console/pull/676))
- chore(deps): security and dependency updates ([#677](https://github.com/IZGateway/izg-configuration-console/pull/677))
- IGDD-2397: Automate release cutting ([#678](https://github.com/IZGateway/izg-configuration-console/pull/678))
- chore(deps): security and dependency updates ([#679](https://github.com/IZGateway/izg-configuration-console/pull/679))
- feat(ci): auto-merge dependency-update PRs once checks pass ([#680](https://github.com/IZGateway/izg-configuration-console/pull/680))
- chore(deps): security and dependency updates ([#683](https://github.com/IZGateway/izg-configuration-console/pull/683))
- chore(deps): security and dependency updates ([#686](https://github.com/IZGateway/izg-configuration-console/pull/686))
- IGDD- 3335 Add Sender operations role ([#687](https://github.com/IZGateway/izg-configuration-console/pull/687))
- chore(deps): security and dependency updates ([#688](https://github.com/IZGateway/izg-configuration-console/pull/688))
- IGDD-3173: Restrict creation of CR for faulty uri ([#689](https://github.com/IZGateway/izg-configuration-console/pull/689))
- FAQ updates ([#690](https://github.com/IZGateway/izg-configuration-console/pull/690))
- chore(deps): security and dependency updates ([#691](https://github.com/IZGateway/izg-configuration-console/pull/691))
- chore(deps): security and dependency updates ([#692](https://github.com/IZGateway/izg-configuration-console/pull/692))
- chore(deps): security and dependency updates ([#693](https://github.com/IZGateway/izg-configuration-console/pull/693))
- chore(deps): security and dependency updates ([#694](https://github.com/IZGateway/izg-configuration-console/pull/694))
- chore(deps): security and dependency updates ([#695](https://github.com/IZGateway/izg-configuration-console/pull/695))
- fix(denylist): derive audit identity from session, not request body (IGDD-3175) ([#696](https://github.com/IZGateway/izg-configuration-console/pull/696))
- chore(deps): security and dependency updates ([#697](https://github.com/IZGateway/izg-configuration-console/pull/697))
- IGDD-3083: Add API key audit logging ([#698](https://github.com/IZGateway/izg-configuration-console/pull/698))
- chore(deps): security and dependency updates ([#699](https://github.com/IZGateway/izg-configuration-console/pull/699))
- feat(authz): controlled read/write access to all admin console pages (IGDD-3472) ([#700](https://github.com/IZGateway/izg-configuration-console/pull/700))
- chore(deps): security and dependency updates ([#701](https://github.com/IZGateway/izg-configuration-console/pull/701))
- chore(deps): security and dependency updates ([#702](https://github.com/IZGateway/izg-configuration-console/pull/702))
- chore(deps): bump brace-expansion ([#703](https://github.com/IZGateway/izg-configuration-console/pull/703))
- chore: Update brace-expansion per npm audit ([#704](https://github.com/IZGateway/izg-configuration-console/pull/704))


## Release v1.18.0

- IGDD-3444 — Add environment variable to be able to turn off/on API Key Feature
- IGDD-3341 — Creating a new API key for a domain that has an existing API key does not recognize the TXT validation has already occurred
- IGDD-3184 — API Key Management (Config Console) - follow-up work
- IGDD-3337 — Snackbar contains incorrect message when clicking 'verify' on a new api key when txt record doesn't exist
- IGDD-3286 — Config Console: intermittent "not valid JSON" page failures from DPoP verification crash and startup race
- IGDD-3107 — Add revoke and renew key feature on cc UI
- IGDD-3106 — Add create key feature on cc UI
- IGDD-2709 — Update Roles and Access Definitions for API Key Management
- IGDD-2276 — Display issue upon scheduling a maintenance period needs correction
- IGDD-2272 — Add Circuit Breaker Reset and Database Refresh capabilities to CC for Admin Users
- IGDD-2126 — End point url on connections table isnt updated after updating and deploying url change through edit workflow

## Release v1.17.0

- IGDD-2223 — Report the user that initiated a log-message action 
- IGDD-2273 — Reset circuit breaker for a single destination + show breaker status
- IGDD-2794 — Prevent full req/res objects from being logged
- Dependency updates
- Base Docker image update

## Release v1.16.1

- Dependency updates
- Base docker image update

## Release v1.16.0

- chore(deps): security and dependency updates
([#584](https://github.com/IZGateway/izg-configuration-console/pull/584))
- chore(deps): security and dependency updates
([#583](https://github.com/IZGateway/izg-configuration-console/pull/583))
- chore(deps): security and dependency updates
([#578](https://github.com/IZGateway/izg-configuration-console/pull/578))
- build(deps): bump actions/cache from 5 to 6
([#575](https://github.com/IZGateway/izg-configuration-console/pull/575))
- chore(deps): security and dependency updates
([#576](https://github.com/IZGateway/izg-configuration-console/pull/576))
- chore(deps): security and dependency updates
([#574](https://github.com/IZGateway/izg-configuration-console/pull/574))
- chore(deps): security and dependency updates
([#571](https://github.com/IZGateway/izg-configuration-console/pull/571))
- chore(deps): security and dependency updates
([#570](https://github.com/IZGateway/izg-configuration-console/pull/570))
- chore(deps): security and dependency updates
([#569](https://github.com/IZGateway/izg-configuration-console/pull/569))
- build(deps): bump actions/checkout from 6 to 7
([#568](https://github.com/IZGateway/izg-configuration-console/pull/568))
- chore(deps): security and dependency updates
([#567](https://github.com/IZGateway/izg-configuration-console/pull/567))
- chore(deps): security and dependency updates
([#559](https://github.com/IZGateway/izg-configuration-console/pull/559))
- chore(openspec): archive session-replay-remediation change
([#558](https://github.com/IZGateway/izg-configuration-console/pull/558))
- IGDD-2853 log changeType for AllowedUser create/update
([#550](https://github.com/IZGateway/izg-configuration-console/pull/550))
- chore(deps): security and dependency updates
([#556](https://github.com/IZGateway/izg-configuration-console/pull/556))
- chore(deps): security and dependency updates
([#551](https://github.com/IZGateway/izg-configuration-console/pull/551))
- Openspec update for GitHub Copilot & setup for Claude
([#548](https://github.com/IZGateway/izg-configuration-console/pull/548))
- chore(deps): security and dependency updates
([#546](https://github.com/IZGateway/izg-configuration-console/pull/546))
- chore(deps): security and dependency updates
([#545](https://github.com/IZGateway/izg-configuration-console/pull/545))
- chore(deps): security and dependency updates
([#543](https://github.com/IZGateway/izg-configuration-console/pull/543))
- chore(deps): security and dependency updates
([#542](https://github.com/IZGateway/izg-configuration-console/pull/542))

## Release v1.15.0

- IGDD-2576 Allow a user to encrypt plain-text passwords using Config Console

## Release v1.14.2

- IGDD-2233 Automation tests for save draft,. test, reset buttons
- IGDD-2236 Automation test for overwriting draft of edit connection
- IGDD-2237 Automation tests for test feature while editing connection
- IGDD-2759 Fix UI inconsistencies with Console Colors in dashboard.
- IGDD-2770 IZG CC - JWT tokens being logged, NEXTAUTH_DEBUG not being respected
- IGDD-2773 Configuration Console and Transformation UI Access Log review
- IGDD-2774 CC and XForm UI OAuth2 workflow in nextjs applications
- Dependency version bumps and updated Base Image

## Release v1.14.1

- IGDD-2881 CVE-2026-4890 - dnsmasq
- IGDD-2883 CVE-2026-2291 - dnsmasq
- IGDD-2884 CVE-2026-4892 - dnsmasq
- IGDD-2894 CVE-2025-14819 - curl
- IGDD-2895 CVE-2026-3783 - curl
- IGDD-2896 CVE-2025-14017 - curl
- IGDD-2897 CVE-2026-1965 - curl
- IGDD-2898 CVE-2025-14524 - curl
- IGDD-2900 CVE-2026-3784 - curl

## Release v1.14.0

- IGDD-2233 Automation tests for save draft,. test, reset buttons
- IGDD-2236 Automation test for overwriting draft of edit connection
- IGDD-2237 Automation tests for test feature while editing connection
- IGDD-2759 Fix UI inconsistencies with Console Colors in dashboard.
- IGDD-2770 IZG CC - JWT tokens being logged, NEXTAUTH_DEBUG not being respected
- IGDD-2773 Configuration Console and Transformation UI Access Log review
- IGDD-2774 CC and XForm UI OAuth2 workflow in nextjs applications

## Release v1.13.3

- Update dependencies and base Docker image
 
## Release v1.13.2

- Update dependencies and base Docker image

## Release v1.13.1

- Update dependencies and base Docker image

## Release v1.13.0

- IGDD-2541 Evaluate displayed metrics and color code/highlight out of range values in status console page
- IGDD-2548 Add manual refresh functionality to re send elastic query
- IGDD-2549 Add Environment filtering along with destination filtering on console page
- IGDD-2550 Configure dev Config Console so that you can configure endpoints for both the dev and test hub endpoints
- IGDD-2582 System Resources widget changes
- IGDD-2586 Update logging for Access Groups in CC
- IGDD-2660 bind version bump in base image
- IGDD-2661 libpng version bump in base image
- IGDD-2678 Update scheduled nightly dependency update workflow

## Release v1.12.1

- Dependency version updates

## Release v1.12.0

- IGDD-2136 - Display System Resources Widget on the Home page
- IGDD-2137 - Create the Inbound Messages Widget and display it in the status page
- IGDD-2138 - Create the Outbound Messages Widget and display it in the status page
- IGDD-2139 - Create the detailed status page and the Destination Widget describing the destination IIS
- IGDD-2546 - Bump version of js-yaml dependency
- IGDD-2557 - Bump version of minimatch
- IGDD-2575 - Enhance deny list loggings


## Release v1.10.1

* Release 1.10.1 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/351

Maintenance release to build from latest IZG base image

**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.10.0...v1.10.1

---


## Release v1.10.0

* [IGDD-2231](https://izgateway.atlassian.net/browse/IGDD-2231) - Update to use FormHelperTextProps to set id's for helper text insteadGǪ by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/297
* [IGDD-2231](https://izgateway.atlassian.net/browse/IGDD-2231) - 12->h->iii e2e tests by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/299
* [IGDD-2204](https://izgateway.atlassian.net/browse/IGDD-2204): Add automation tests for change request page by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/300
* Add E2E test for password visibility toggle by @ebrockainq in https://github.com/IZGateway/izg-configuration-console/pull/305
* Bump version of Playwright for medium vulnerability scan results. by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/302
* Add cancel and reschedule cr feature test by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/304
* Igdd 2119 by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/307
* Add e2e test for deploy change request workflow by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/310
* Igdd 2116 by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/311
* removed editing of url as it was conflicting with the hub build by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/312
* Change destination ID from 'devwup' to 'ct' for deploy e2e test by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/314
* Remove destination URI verification from test by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/315
* build(deps): bump validator from 13.11.0 to 13.15.20 by @dependabot[bot] in https://github.com/IZGateway/izg-configuration-console/pull/306
* [IGDD-2308](https://izgateway.atlassian.net/browse/IGDD-2308) - Prevent 500 status when there aren't errors by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/316
* build(deps): bump next-auth from 4.24.11 to 4.24.12 by @dependabot[bot] in https://github.com/IZGateway/izg-configuration-console/pull/309
* feat: Display AccessGroup list from the api by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/317
* Igdd 2134 denylist by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/318
* [IGDD-2296](https://izgateway.atlassian.net/browse/IGDD-2296): Add resizable columns with persistence and tooltips to Connection Table by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/319
* Menu dropdown ui fix by @mattystank in https://github.com/IZGateway/izg-configuration-console/pull/321
* fix: use uncrypted password for qbp test on deploy page health check GǪ by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/320
* [IGDD-2365](https://izgateway.atlassian.net/browse/IGDD-2365) - Update to bump node-forge version for dependency finding by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/325
* fix: Added delete and add ads file type logic by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/324
* Access Control feature by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/322
* Igdd 2133 by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/328
* Update next via npm install next@15.5.7 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/329
* Add environment icons to AccessGroups component & change color to secondary for chip by @mattystank in https://github.com/IZGateway/izg-configuration-console/pull/330
* Bump next to 15.5.9 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/333
* [IGDD-2274](https://izgateway.atlassian.net/browse/IGDD-2274): Remove prisma and cypress related unused files by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/331
* [IGDD-2130](https://izgateway.atlassian.net/browse/IGDD-2130) - Sender Onboarding Enhancements by @pcahillai in https://github.com/IZGateway/izg-configuration-console/pull/336
* [IGDD-2343](https://izgateway.atlassian.net/browse/IGDD-2343) - add js-yaml override for mitigation by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/339
* Fix duplicate sender validation logic by @ebrockainq in https://github.com/IZGateway/izg-configuration-console/pull/338
* [IGDD-2370](https://izgateway.atlassian.net/browse/IGDD-2370) enable audit data reporting by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/337
* Pass session object instead of username string to hasAccessToDestId by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/340
* [IGDD-2432](https://izgateway.atlassian.net/browse/IGDD-2432) - Bump preact version by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/342
* Remove v2 (old) AWS-SDK dependency that is not used. by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/343
* [IGDD-2415](https://izgateway.atlassian.net/browse/IGDD-2415): Add missing new and old values in logs by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/344

## New Contributors
* @ebrockainq made their first contribution in https://github.com/IZGateway/izg-configuration-console/pull/305
* @pcahillai made their first contribution in https://github.com/IZGateway/izg-configuration-console/pull/336

**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.8.1...v1.10.0

---


## Release v1.9.2

* Release/1.9.2 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/334

**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.9.1...v1.9.2

---


## Release v1.9.1

* [IGDD-2231](https://izgateway.atlassian.net/browse/IGDD-2231) - Update to use FormHelperTextProps to set id's for helper text insteadGǪ by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/297
* [IGDD-2231](https://izgateway.atlassian.net/browse/IGDD-2231) - 12->h->iii e2e tests by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/299
* [IGDD-2204](https://izgateway.atlassian.net/browse/IGDD-2204): Add automation tests for change request page by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/300
* Add E2E test for password visibility toggle by @ebrockainq in https://github.com/IZGateway/izg-configuration-console/pull/305
* Bump version of Playwright for medium vulnerability scan results. by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/302
* Add cancel and reschedule cr feature test by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/304
* Igdd 2119 by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/307
* Add e2e test for deploy change request workflow by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/310
* Igdd 2116 by @akanuri9 in https://github.com/IZGateway/izg-configuration-console/pull/311
* removed editing of url as it was conflicting with the hub build by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/312
* Release 1.9.1 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/327

## New Contributors
* @ebrockainq made their first contribution in https://github.com/IZGateway/izg-configuration-console/pull/305

**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.9.0...v1.9.1

---


## Release v1.9.0

* Release 1.9.0 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/326


**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.8.1...v1.9.0

---


## Release v1.8.1

* [IGDD-2212](https://izgateway.atlassian.net/browse/IGDD-2212) - Nightly E2E test fix for width test in navbar by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/280
* IGDD_2205: Add poc on jira approval through api for end to end testing by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/285
* Add automation test for edit connection workflow by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/286
* [IGDD-2243](https://izgateway.atlassian.net/browse/IGDD-2243): Update GitHub Actions to Node 24 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/287
* [IGDD-2004](https://izgateway.atlassian.net/browse/IGDD-2004): Add structured logging instead of error messages by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/288
* [IGDD-2254](https://izgateway.atlassian.net/browse/IGDD-2254) Config Console not Masking Password in change history by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/290
* Release/1.7.3 by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/294
* fix: change log message by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/295
* [IGDD-1231](https://izgateway.atlassian.net/browse/IGDD-1231): Add shutdown logs by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/289


**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.7.1...v1.8.1

---


## Release v1.7.1

* fix: Add logging for changed values back by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/278
* Hotfix 1.7.1 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/283
* Release 1.7.1 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/284


**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.7.0...v1.7.1

---


## Release v1.7.0

* [IGDD-2054](https://izgateway.atlassian.net/browse/IGDD-2054) encrypt and decrypt passwords by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/255
* [IGDD-1826](https://izgateway.atlassian.net/browse/IGDD-1826): Update request support link by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/258
* [IGDD-1843](https://izgateway.atlassian.net/browse/IGDD-1843): Update width of columns on my connections table by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/256
* [IGDD-2182](https://izgateway.atlassian.net/browse/IGDD-2182) UI testing nightly failures by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/260
* [IGDD-2055](https://izgateway.atlassian.net/browse/IGDD-2055) UI Update by @mattystank in https://github.com/IZGateway/izg-configuration-console/pull/262
* fix: fix for failed tests by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/263
* [IGDD-1198](https://izgateway.atlassian.net/browse/IGDD-1198) Mobile-Clean-Up by @mattystank in https://github.com/IZGateway/izg-configuration-console/pull/259
* [IGDD-2181](https://izgateway.atlassian.net/browse/IGDD-2181) - Update Github Action to push to APHL with new name by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/261
* [IGDD-2189](https://izgateway.atlassian.net/browse/IGDD-2189) - Override sha.js to 2.4.12 for vulnerability by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/266
* [IGDD-2055](https://izgateway.atlassian.net/browse/IGDD-2055) Updated DbCrypto to support encrypt/decrypt/reset of database by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/267
* Igdd 2055 password encryption by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/268
* Igdd 2055 password encryption by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/270
* Bump version to 1.7.0 for release by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/273
* [IGDD-2207](https://izgateway.atlassian.net/browse/IGDD-2207) - Update next to latest 15.5.2 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/274
* [IGDD-2055](https://izgateway.atlassian.net/browse/IGDD-2055) Fix Encryption Wrapper for fetch of Change Request by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/271
* [IGDD-2169](https://izgateway.atlassian.net/browse/IGDD-2169) - Update nginx.conf to set read timeout via environment variable by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/269
* [IGDD-1836](https://izgateway.atlassian.net/browse/IGDD-1836): Add custom fields for jira to send email notification by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/275
* Release 1.7.0 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/279


**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/v1.6.0...v1.7.0

---


## Release v1.6.0


* Update package.json for 1.6.0 by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/230
* [IGDD-2112](https://izgateway.atlassian.net/browse/IGDD-2112) navigation tests by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/233
* IGDD- 2082 manage connections automation by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/235
* Igdd 2117 home page automation by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/237
* [IGDD-2113](https://izgateway.atlassian.net/browse/IGDD-2113) test connection tests by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/238
* [IGDD-2113](https://izgateway.atlassian.net/browse/IGDD-2113) test connection tests fixes by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/240
* [IGDD-2113](https://izgateway.atlassian.net/browse/IGDD-2113) test connection tests by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/239
* [IGDD-2113](https://izgateway.atlassian.net/browse/IGDD-2113) test connection tests: Fix test names by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/242
* More name fixes for connection tests by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/243
* Fix for DNS.name by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/244
* [IGDD-2111](https://izgateway.atlassian.net/browse/IGDD-2111) - login logout playwright by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/236
* [IGDD-2175](https://izgateway.atlassian.net/browse/IGDD-2175) - update form-data by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/247
* [IGDD-2113](https://izgateway.atlassian.net/browse/IGDD-2113) Test Connectivity Page Tests by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/245
* [IGDD-2111](https://izgateway.atlassian.net/browse/IGDD-2111) - Update playwright-nightly.yml to include nonadmin environment variables. by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/248
* [IGDD-2172](https://izgateway.atlassian.net/browse/IGDD-2172): Update pipeline to push to develop on PR by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/246
* Update testcon.spec.ts by @palakpatel311 in https://github.com/IZGateway/izg-configuration-console/pull/251
* [IGDD-2157](https://izgateway.atlassian.net/browse/IGDD-2157) - Update GitHub Action for east/west region setup by @austinmoody in https://github.com/IZGateway/izg-configuration-console/pull/253
* [IGDD-2169](https://izgateway.atlassian.net/browse/IGDD-2169) Test Report uses wrong username and password by @keithboone in https://github.com/IZGateway/izg-configuration-console/pull/254


**Full Changelog**: https://github.com/IZGateway/izg-configuration-console/compare/1.3.0...v1.6.0

---


## Release v0.0.1


---

