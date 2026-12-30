---
schema_version: '1.0'
created:
  date: '2026-12-19T01:00:46.769Z'
  user: boonek
  agent:
    name: Claude Code
    version: '2'
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~f21200bb-81a0-4164-9181-693b2656d504
  summary: Elasticsearch watcher document for invalid session and refused deploy alerts
updated:
  - date: '2026-12-19T04:19:33.094Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6a9268ae-1ac1-4278-833e-a86bf45d8e89
    summary: >-
      Remove recheck-only subtypes and OktaUnreachable from the alert doc;
      Remove OktaUnreachable row from the field table
  - date: '2026-12-19T03:01:08.531Z'
    user: boonek
    agent:
      name: Claude Code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~70cea462-9a04-48c3-b39a-315561526e05
    summary: Fix alert email URL fields per Copilot review
  - date: '2026-12-19T01:00:52.142Z'
    user: boonek
    agent:
      name: Claude Code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~f21200bb-81a0-4164-9181-693b2656d504
    summary: Remove needless transform from watch 1
change_request: igdd-4081-okta-session-validation
ticket: IGDD-4081
---
# Elasticsearch security alerts

The Configuration Console writes structured security events to its log. Elasticsearch watches (Watcher) turn selected events into email to the help desk, where JSM routes them. This document holds every watch the console needs, each with its creation request, what it matches, and how to test it.

The watches are not created by the console and not by CI. An administrator of the Elastic cluster creates them once per environment, from the requests below.

## Before you create a watch

- **Placeholders.** The log index pattern and the email account name differ per environment and this repository is public, so both are placeholders in the requests below:
  - `<LOG_INDEX_PATTERN>`: the index (or data stream) pattern the console's logs are shipped to.
  - `<EMAIL_ACCOUNT>`: the name of an email account configured in the cluster's `elasticsearch.yml` (`xpack.notification.email.account.*`). Watcher cannot send email until one is configured, and the account must be allowed to send to support@izgateway.org.
- **Delivery path.** All watches send to support@izgateway.org. Confirm with the monitoring owners that this is the approved path (or substitute another approved connection) before relying on it.
- **Plain text.** Email bodies are plain text, so a hostile value in a logged field is never rendered as markup. Subjects carry only the event's subtype or reason and the document `_id`, both set by the console, never a value from the request.
- **One email per event.** Each watch sends one email for every matching event. It does not aggregate or debounce. Deduplication, debouncing, and routing are done by Elasticsearch or the help desk system (JSM).
- **Window.** Each watch runs every minute and looks back 70 seconds, so an event that arrives a few seconds late is still inside the next run's window. An event near a window edge can be emailed twice; JSM is expected to deduplicate.
- **Limit.** Each run emails at most 100 events (`size` and `max_iterations`). A burst above that emails the first 100 only. Every event remains in the logs. To raise the limit, change both numbers in the request and recreate the watch.

## Watch 1: invalid session

**Event matched:** `eventType: InvalidSession`, logged at error level when a request carries a session the server cannot verify as coming from a real Okta sign-in (IGDD-4081). The `subtype` field says why: `no_sign_in_record`, `sign_in_record_mismatch`, `missing_okta_markers`, or `no_bound_key`.

**Expected noise:** a deployment or restart discards the server's sign-in records, so every active user produces one `no_sign_in_record` event on their next request. That burst is expected. Operators know the deployment times, and each event carries `serverStartedAt` for correlation.

```json
PUT _watcher/watch/cc-invalid-session
{
  "metadata": { "email_to": "support@izgateway.org" },
  "trigger": { "schedule": { "interval": "1m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX_PATTERN>"],
        "body": {
          "size": 100,
          "sort": [{ "@timestamp": "asc" }],
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "InvalidSession" } },
                { "range": { "@timestamp": { "gte": "now-70s" } } }
              ]
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "actions": {
    "email_each_event": {
      "foreach": "ctx.payload.hits.hits",
      "max_iterations": 100,
      "email": {
        "account": "<EMAIL_ACCOUNT>",
        "to": "{{ctx.metadata.email_to}}",
        "subject": "Invalid session: {{ctx.payload._source.subtype}} ({{ctx.payload._id}})",
        "body": {
          "text": "Invalid session rejected by the Configuration Console.\n\nSubtype: {{ctx.payload._source.subtype}}\nTime: {{ctx.payload._source.@timestamp}}\nURL path: {{ctx.payload._source.url.path}}\nURL query: {{ctx.payload._source.url.query}}\nMethod: {{ctx.payload._source.method}}\nDenied at: {{ctx.payload._source.deniedAt}}\nSource IP: {{ctx.payload._source.sourceIp}}\nForwarded for: {{ctx.payload._source.forwardedFor}}\nUser agent: {{ctx.payload._source.userAgent}}\nBound key: {{ctx.payload._source.boundKey}}\nServer started at: {{ctx.payload._source.serverStartedAt}}\n\nThe full event, including the claimed session, is in the logs under document id {{ctx.payload._id}}."
        }
      }
    }
  }
}
```

The email body names the event's key fields and points to the document `_id` in the logs for the rest. The claimed session values (name, email, subject, session identifier, token reference, authentication time) are deliberately left out of the email, because they come from a request that failed verification and may be hostile.

## Watch 2: refused deploy

**Event matched:** `eventType: DeployRefused`, logged at error level when the deploy route refuses to deploy a change request. The `reason` field says why: `no_ticket` (no Jira ticket on the change request), `not_approved` (the ticket is not in the approved status), `ticket_not_found` (Jira has no such ticket), `change_request_not_found` (no such change request, which can be someone probing the route), or `destination_not_permitted` (the URL the change request would deploy is refused by the destination allowlist; a `DestinationAllowlistViolation` event is logged with it).

**Not matched:** `eventType: DeployUnconfirmed`. That event is a warning, logged when the approval status could not be read from Jira. It means the deploy was refused because approval could not be confirmed, which is a Jira or credential problem rather than a bypass attempt.

```json
PUT _watcher/watch/cc-deploy-refused
{
  "metadata": { "email_to": "support@izgateway.org" },
  "trigger": { "schedule": { "interval": "1m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX_PATTERN>"],
        "body": {
          "size": 100,
          "sort": [{ "@timestamp": "asc" }],
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "DeployRefused" } },
                { "range": { "@timestamp": { "gte": "now-70s" } } }
              ]
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "actions": {
    "email_each_event": {
      "foreach": "ctx.payload.hits.hits",
      "max_iterations": 100,
      "email": {
        "account": "<EMAIL_ACCOUNT>",
        "to": "{{ctx.metadata.email_to}}",
        "subject": "Deploy refused: {{ctx.payload._source.reason}} ({{ctx.payload._id}})",
        "body": {
          "text": "A change request deploy was refused by the Configuration Console.\n\nReason: {{ctx.payload._source.reason}}\nTime: {{ctx.payload._source.@timestamp}}\nChange request: {{ctx.payload._source.changeRequestId}}\nJira ticket: {{ctx.payload._source.jiraId}}\nJira status: {{ctx.payload._source.jiraStatus}}\nDestination: {{ctx.payload._source.destId}} ({{ctx.payload._source.destinationType}})\nUser: {{ctx.payload._source.user}}\nSource IP: {{ctx.payload._source.sourceIp}}\nUser agent: {{ctx.payload._source.userAgent}}\n\nThe full event is in the logs under document id {{ctx.payload._id}}."
        }
      }
    }
  }
}
```

The subject names the kind of event and its reason so JSM can route on it, for example treating `change_request_not_found` differently from `no_ticket`.

## Watch 3: destination allowlist violation

**Event matched:** `eventType: DestinationAllowlistViolation`, logged at warn level whenever the destination allowlist refuses a URL (IGDD-4087). `operation` says where (`connection_test`, `validate`, `change_request`, `deploy`) and `reason` says why: `not_allowed` (the host is not on the allowlist), `rules_unavailable` (the parameter store could not be read, or `CONFIG_PARAMETER_PREFIX` is not set), or `rules_malformed` (a value read for the check is malformed; `detail` names the key and entry). `warnedOnly` is `true` for a draft save, where the URL was stored with a warning rather than refused.

This is the first place an attempt to use an unapproved endpoint is seen, so every event is emailed. A `not_allowed` event from a legitimate user usually means a rule is missing; Development adjusts the rules from these alerts.

```json
PUT _watcher/watch/cc-destination-allowlist-violation
{
  "metadata": { "email_to": "support@izgateway.org" },
  "trigger": { "schedule": { "interval": "1m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX_PATTERN>"],
        "body": {
          "size": 100,
          "sort": [{ "@timestamp": "asc" }],
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "DestinationAllowlistViolation" } },
                { "range": { "@timestamp": { "gte": "now-70s" } } }
              ]
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "actions": {
    "email_each_event": {
      "foreach": "ctx.payload.hits.hits",
      "max_iterations": 100,
      "email": {
        "account": "<EMAIL_ACCOUNT>",
        "to": "{{ctx.metadata.email_to}}",
        "subject": "Destination allowlist: {{ctx.payload._source.reason}} on {{ctx.payload._source.operation}} ({{ctx.payload._id}})",
        "body": {
          "text": "The Configuration Console refused a destination URL.\n\nReason: {{ctx.payload._source.reason}}\nOperation: {{ctx.payload._source.operation}}\nWarned only (draft save): {{ctx.payload._source.warnedOnly}}\nTime: {{ctx.payload._source.@timestamp}}\nDestination: {{ctx.payload._source.destId}}\nHostname: {{ctx.payload._source.hostname}}\nUser: {{ctx.payload._source.userId}}\n\nThe full event is in the logs under document id {{ctx.payload._id}}."
        }
      }
    }
  }
}
```

## Testing a watch

Run the watch against recent data without sending mail by simulating its actions:

```json
POST _watcher/watch/cc-invalid-session/_execute
{
  "ignore_condition": true,
  "record_execution": false,
  "action_modes": { "_all": "simulate" }
}
```

The response shows the search hits and the email each action would have sent. Use `cc-deploy-refused` or `cc-destination-allowlist-violation` in place of `cc-invalid-session` for the other watches. To see a real email, set `"action_modes": { "_all": "force_execute" }`; that sends one email per matching event in the last 70 seconds, so run it against a quiet window or with a test address in `metadata.email_to`.

To produce a real event on a development environment, request an API route with a correctly signed session cookie that the server did not create (for the first watch), call the deploy route for a change request that has no Jira ticket (for the second), or run a connection test on a draft whose URL is on an unlisted host (for the third), then wait up to two minutes.

## Event fields

These events are written by the console with a stable set of fields. A field that does not apply is an explicit `null`, never omitted. The `url` field is an ECS object (`url.path`, and `url.query` when there is one), because a plain string `url` is rejected by the Elastic index.

| Event | Fields |
|---|---|
| `InvalidSession` | `subtype`, `failedChecks`, `url`, `method`, `deniedAt` (`api` or `page`), `sourceIp`, `forwardedFor`, `userAgent`, `boundKey` (`present` or `absent`), `serverStartedAt`, `claimedSession` (name, email, sub, sessionId, jti, authTime, `truncated`) |
| `DeployRefused` | `reason`, `changeRequestId`, `jiraId`, `jiraStatus`, `destId`, `destinationType`, `user`, `sourceIp`, `forwardedFor`, `userAgent`, `deniedAt` |
| `DeployUnconfirmed` | the same fields as `DeployRefused` |
| `DestinationAllowlistViolation` | `event`, `destId`, `hostname` (never the full URL), `userId`, `operation`, `reason`, `detail`, `warnedOnly` |

The raw session cookie or token is never logged.
