---
schema_version: '1.0'
updated:
  - date: '2026-12-19T04:19:19.065Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6a9268ae-1ac1-4278-833e-a86bf45d8e89
    summary: Remove recheck setting and text
  - date: '2026-12-19T01:05:13.763Z'
    user: boonek
    agent:
      name: Claude Code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~f21200bb-81a0-4164-9181-693b2656d504
    summary: >-
      Document new session settings and sign-in records; Document deploy
      approval settings and behavior
ticket: IGDD-4081
change_request: igdd-4081-okta-session-validation
created:
  date: '2023-10-10T18:36:33.000Z'
  user: akanuri9
---
# Configurable Environment variables for Configuration Console

| KEY                             | DESCRIPTION                                                                                                                                             | DEFAULT VALUE | REQUIRED |
| :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------ | :-----------: | :------: |
| OKTA_CLIENT_SECRET              | Secret generated when creating a client in Okta. Used for Okta authentication.                                                                          |   undefined   |   true   |
| OKTA_CLIENT_ID                  | ID for a particular Okta client. Used for Okta authentication.                                                                                          |   undefined   |   true   |
| OKTA_ISSUER                     | URL to the Okta instance.                                                                                                                               |   undefined   |   true   |
| JIRA_API_AUTH_BASE64            | Key for Jira authentication.                                                                                                                            |   undefined   |   true   |
| JIRA_API_ISSUE_TYPE             | The type of issue ticket to be created.                                                                                                                 |   undefined   |   true   |
| JIRA_API_PROJECT_ID             | The Jira project where a ticket is created.                                                                                                             |   undefined   |   true   |
| JIRA_API_URL                    | The endpoint url for Jira connection                                                                                                                    |   undefined   |   true   |
| IZG_ENDPOINT_CRT_PATH           | Certificate used to connect to IZGATEWAY Hub endpoint.                                                                                                  |   undefined   |   true   |
| IZG_ENDPOINT_KEY_PATH           | Key used with the certificate to connect to IZGATEWAY Hub endpoint.                                                                                     |   undefined   |   true   |
| IZG_ENDPOINT_PASSCODE           | Passcode in association with the certificate to authorize and connect with IZGateway Hub.                                                               |   undefined   |   true   |
| IZG_STATUS_ENDPOINT_URL         | IZGateway Status History endpoint used to display Test History.                                                                                         |   undefined   |   true   |
| IZG_MAX_STATUS_HISTORY_RETURNED | Count of history to be returned.                                                                                                                        |       4       |  false   |
| NEXTAUTH_SECRET                 | Used to encrypt the NextAuth.js JWT, and to hash email verification tokens. This is the default value for the secret option in NextAuth and Middleware. |   undefined   |   true   |
| NEXTAUTH_DEBUG                  | Set debug to true to enable debug messages for authentication and database operations.                                                                  |     false     |  false   |
| NEXTAUTH_URL                    | When deploying to production, set the NEXTAUTH_URL environment variable to the canonical URL of your site.                                              |   undefined   |   true   |
| ELASTIC_API_KEY                 | Key for elastic search endpoint.                                                                                                                        |   undefined   |   true   |
| ELASTIC_HOST                    | Elastic Search endpoint used Monitoring.                                                                                                                |   undefined   |   true   |
| ELASTIC_INDEX                   | Elastic Search Index to be used for config console.                                                                                                     |   undefined   |   true   |
| ELASTIC_INDEX_NGINX             | Elastic Search Index to be used for config console's nginx process.                                                                                     |   undefined   |   true   |
| ELASTIC_ENV_TAG                 | Environment tag if is dev or prod.                                                                                                                      |   undefined   |   true   |
| DATABASE_URL                    | Database endpoint to connect to the DB.                                                                                                                 |   undefined   |   true   |
| LOG_LEVEL                       | Logging level, eg : error,warn,info,http,verbose,debug,silly                                                                                            |     info      |  false   |
| JIRA_HEALTHCHECK_URL            | The healthcheck endpoint url for Jira connection                                                                                                        |   undefined   |   true   |
| IZG_HEALTHCHECK_URL             | The healthcheck endpoint url for IZ Gateway                                                                                                             |   undefined   |   true   |
| SESSION_RECORD_IDLE_MINUTES     | Minutes without a request after which the server forgets a sign-in record (the user signs in again).                                                    |      30       |  false   |
| OKTA_VERIFY_TIMEOUT_MS          | Timeout for each Okta userinfo call, in milliseconds.                                                                                                   |     2000      |  false   |
| OKTA_VERIFY_RETRIES             | Retries after a network error, timeout, 5xx, or 429 from Okta.                                                                                          |       2       |  false   |
| JIRA_API_ISSUE_DEPLOY_STATE     | The Jira status a change request must have before it can be deployed. Checked on the server on every deploy.                                            |   Approved    |  false   |
| JIRA_VERIFY_TIMEOUT_MS          | Timeout for each Jira status read made before a deploy, in milliseconds.                                                                                |     2000      |  false   |
| JIRA_VERIFY_RETRIES             | Retries after a network error, timeout, 5xx, or 429 from Jira on a status read.                                                                         |       2       |  false   |
| JIRA_VERIFY_RETRY_DELAY_MS      | Pause between Jira status read retries, in milliseconds.                                                                                                |      200      |  false   |
| OKTA_VERIFY_RETRY_DELAY_MS      | Pause between Okta retries, in milliseconds.                                                                                                            |      200      |  false   |
| CONFIG_PARAMETER_PREFIX         | Parameter store path prefix holding the destination allowlist rules (`<prefix>/url-rule/...`). Unset means every external destination URL is refused.  |   undefined   |   true   |

## Sessions

The console keeps a record, in server memory only, of every Okta sign-in it performed. A request is admitted only if its session matches a record, so a session cookie the server did not create is refused (IGDD-4081). Records are discarded when the server restarts, so everyone signs in again once after a deployment or restart. Okta is called once, at sign-in; if Okta cannot confirm the user then, the sign-in is refused. Invalid sessions are logged as `InvalidSession` events, which raise an alert (see `docs/elastic-security-alerts.md`).

## Deploying a change request

`POST /api/changerequest/deploy/{id}` deploys a change request only if it has a Jira ticket and Jira reports that ticket in the approved status (`JIRA_API_ISSUE_DEPLOY_STATE`, default `Approved`). The status is read from Jira on every deploy and is never taken from the request. A change request with no ticket, a ticket that is not approved, or a ticket Jira does not have is refused with 403 and nothing is changed; a missing change request gets 404; if Jira cannot be read the deploy is refused with 503. Refusals are logged as `DeployRefused` events, which raise an alert (see `docs/elastic-security-alerts.md`). Any method other than POST is answered 405.

## Destination allowlist

Connection tests, `POST /api/destinationuri/validate`, change-request submission and deploy accept a destination URL only if its host is on the destination allowlist (IGDD-4087). The rules are plain `String` parameters in a parameter store under `CONFIG_PARAMETER_PREFIX`. They are read on every guarded operation, with no cache, so a change applies to the next operation without a restart. The console only reads the store; its task role needs read access to the prefix and nothing more. The check is always on: if the store cannot be read, or a value read for the check is malformed, the URL is refused.

| Key | Value | If the key is missing |
|---|---|---|
| `<prefix>/url-rule/global` | Comma-separated patterns, for example `*.gov,*.state.??.us,shared-vendor.example`. A leading `*.` matches one or more labels, `??` matches two letters, and a bare domain matches itself and its subdomains. | Empty list |
| `<prefix>/url-rule/pin/<destId>` | Comma-separated entries: a domain (`program.example`), `exact:<hostname>`, or `hub`. A pinned destination must match its pin and ignores the global list. | Unpinned |
| `<prefix>/url-rule/hub` | This environment's own Hub hostname, used by `hub` pins. | `hub` pins refuse |
| `<prefix>/url-rule/paths` | Path patterns for relative Hub paths and fixture pins; a trailing `*` matches any suffix. | `/dev*,/rest/*` |

- A domain entry needs at least two labels (`*.gov` is the only exception). Shared-cloud hosts are pinned with `exact:`.
- `exact:localhost` (port 443 only, or the one port named as `exact:localhost:<port>`; path on the path list) and `exact:192.0.2.0` are test fixtures. They skip the approved-TLD and public-address rules for the pinned destination only.
- A relative destination URI (`/dev/...`) is not checked against the domains, but its path must be on the path list, and `..` is refused.
- Hosts under `.invalid` are always allowed; they never resolve.
- The destination ID is used in a key only if it matches `^[A-Za-z0-9_.-]{1,64}$`.
- A refused URL is reported as "This URL (`<url>`) is not permitted. Contact IZ Gateway support for approval." A draft may still be saved with such a URL; the save returns that text as `warning`. Refusals are logged as `DestinationAllowlistViolation` events (see `docs/elastic-security-alerts.md`).
- The real values are not kept in this repository.
