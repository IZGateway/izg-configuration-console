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
  - date: '2026-12-20T17:04:13.645Z'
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
      Add upgrade note for legacy watches (Copilot review); Watch 4: global
      100-row cap via multi_terms, hash grouping, truncation reported (Copilot
      review)
  - date: '2026-12-20T16:43:07.473Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~06bd7d53-5b8b-40d3-a10a-70c493050a95
    summary: >-
      Reports send an HTML table (escaped) with the plain text as fallback,
      since mail clients collapse plain-text tables; Report IPv4 addresses
      without the ::ffff: mapping prefix
  - date: '2026-12-20T16:24:11.255Z'
    user: boonek
    agent:
      name: claude-code
      version: '2'
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6d80c34d-2b21-4599-b3ad-c7b1bd370cd4
    summary: >-
      Rewrite for the 5-minute report form, new recipients, environments and the
      two usage watches (IGDD-4086); Painless has no \n escape: build the
      newline with String.valueOf((char)10); Per-environment watch ids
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
change_request: igdd-4086-cc-usage-monitoring
ticket: IGDD-4086
---
# Elasticsearch security alerts

The Configuration Console writes structured security events to its log. Elasticsearch watches (Watcher) turn selected events into a report e-mailed to the security team's JSM mailboxes. This document holds every watch the console needs, each with its creation request, what it matches, and how to test it.

The watches are not created by the console and not by CI. An administrator of the Elastic cluster creates them once per environment, from the requests below.

## The four watches

| Watch | Event matched | Mailbox | Title |
|---|---|---|---|
| `cc-invalid-session` | `InvalidSession` | `security-cc-invalid-session@izgateway.jsmalerts.atlassian.net` | Invalid Sessions Rejected |
| `cc-deploy-refused` | `DeployRefused` | `security-cc-deploy-refused@izgateway.jsmalerts.atlassian.net` | Change Request Deploys Refused |
| `cc-url-changed` | `ChangeRequestActivity` at stage `draft` or `submitted` with `urlChanged` `true` or `<unknown>` | `security-cc-url-changed@izgateway.jsmalerts.atlassian.net` | Change Requests With URL Changes Detected |
| `cc-test-used` | `ConnectionTestRun` with `urlChanged` `true` or `<unknown>` | `security-cc-test-used@izgateway.jsmalerts.atlassian.net` | Endpoint Test Used |

**Upgrading:** each watch is now created per environment (`cc-...-<ENV_ID>`). If an installation still has an earlier, unsuffixed `cc-invalid-session` or `cc-deploy-refused` watch, deactivate or delete it once its replacements are active (`DELETE _watcher/watch/cc-invalid-session`), or both keep sending mail.

## Before you create a watch

- **Report form.** Every watch runs every 5 minutes, looks back 5 minutes, and sends one e-mail holding a table of the matching events. A window with no events sends nothing. The table lists up to 100 rows and the e-mail states the total; every event stays in the logs. An event that reaches the log more than a few seconds after its window closed is not in that report.
- **Environments.** Create each watch once per stream, with the stream as `<LOG_INDEX>`, the label as `<ENV_LABEL>` in the title, and the suffix as `<ENV_ID>` on the watch id (an id must be unique in a cluster, and the production cluster holds two streams):

  | Elasticsearch | Stream (`<LOG_INDEX>`) | `<ENV_LABEL>` | `<ENV_ID>` |
  |---|---|---|---|
  | Production cluster | `izgw-config-console-prod` | `[PROD]` | `prod` |
  | Production cluster | `izgw-config-console-preprod` | `[PREPROD]` | `preprod` |
  | Test cluster | `izgw-config-console-dev` | `[DEV/TEST]` | `dev` |

  The label opens every e-mail title, so a report says where it came from.
- **E-mail account.** The requests send through the cluster's default e-mail account, as the cluster's other watches do. Watcher cannot send e-mail until an account is configured (`xpack.notification.email.account.*`). If the cluster has no default account, add `"account": "<EMAIL_ACCOUNT>"` to the `email` action.
- **Plain text.** E-mail bodies are plain text, so a hostile value in a logged field is never rendered as markup. The table shows only fields the console wrote. The claimed session values on an `InvalidSession` event (name, e-mail, subject, session id) are left out on purpose, because they come from a request that failed verification and may be hostile.
- **Missing values.** The usage events write `<unknown>` for a value they cannot produce, and the two usage watches report an event whose `urlChanged` is `<unknown>`, so a change that cannot be ruled out is not hidden. A report that shows `<unknown>` means the console could not read the stored value at that moment.
- **Expected noise.** A deployment or restart discards the server's sign-in records, so every active user produces one `no_sign_in_record` invalid session on their next request. That burst is expected and each event carries `serverStartedAt`.

## Watch 1: invalid session

**Event matched:** `eventType: InvalidSession`, logged at error level when a request carries a session the server cannot verify as coming from a real Okta sign-in (IGDD-4081). The `subtype` field says why: `no_sign_in_record`, `sign_in_record_mismatch`, `missing_okta_markers`, or `no_bound_key`.

```json
PUT _watcher/watch/cc-invalid-session-<ENV_ID>
{
  "metadata": {
    "email_to": "security-cc-invalid-session@izgateway.jsmalerts.atlassian.net",
    "env_label": "<ENV_LABEL>"
  },
  "trigger": { "schedule": { "interval": "5m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX>"],
        "rest_total_hits_as_int": true,
        "body": {
          "size": 100,
          "track_total_hits": true,
          "sort": [{ "@timestamp": "asc" }],
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "InvalidSession" } },
                { "range": { "@timestamp": { "gte": "now-5m", "lt": "now" } } }
              ]
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "transform": {
    "script": {
      "lang": "painless",
      "source": "String fld(def s, String p) { if (s.containsKey(p)) { def x = s.get(p); return x == null ? '' : x.toString(); } def c = s; for (String k : p.splitOnToken('.')) { if (!(c instanceof Map) || !c.containsKey(k)) { return ''; } c = c.get(k); } return c == null ? '' : c.toString(); } String esc(String s) { return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace(String.valueOf((char)34),'&quot;'); } String tbl(List head, List rows) { StringBuilder b = new StringBuilder('<table border=1 cellpadding=4 cellspacing=0><tr>'); for (def c : head) { b.append('<th align=left>').append(esc(c)).append('</th>'); } b.append('</tr>'); for (def r : rows) { b.append('<tr>'); for (def c : r) { b.append('<td>').append(esc(c)).append('</td>'); } b.append('</tr>'); } return b.append('</table>').toString(); } String txt(List head, List rows) { List lines = new ArrayList(); lines.add(String.join(' | ', head)); for (def r : rows) { lines.add(String.join(' | ', r)); } return String.join(String.valueOf((char)10), lines); } List head = ['Time','Subtype','Method','URL path','Denied at','Source IP','Forwarded for']; List rows = new ArrayList(); for (def h : ctx.payload.hits.hits) { def s = h._source; rows.add([fld(s,'@timestamp'), fld(s,'subtype'), fld(s,'method'), fld(s,'url.path'), fld(s,'deniedAt'), fld(s,'sourceIp').replace('::ffff:',''), fld(s,'forwardedFor').replace('::ffff:','')]); } return ['total': ctx.payload.hits.total, 'shown': rows.size(), 'html': tbl(head, rows), 'table': txt(head, rows)];"
    }
  },
  "actions": {
    "email_report": {
      "email": {
        "to": "{{ctx.metadata.email_to}}",
        "subject": "{{ctx.metadata.env_label}} Invalid Sessions Rejected ({{ctx.payload.total}})",
        "body": {
          "html": "<p>{{ctx.payload.total}} invalid session(s) were rejected by the Configuration Console in the last 5 minutes ({{ctx.payload.shown}} shown).</p>{{ctx.payload.html}}<p>The full events are in the logs.</p>",
          "text": "{{ctx.payload.total}} invalid session(s) were rejected by the Configuration Console in the last 5 minutes ({{ctx.payload.shown}} shown).\n\n{{ctx.payload.table}}\n\nThe full events are in the logs."
        }
      }
    }
  }
}
```

## Watch 2: refused deploy

**Event matched:** `eventType: DeployRefused`, logged at error level when the deploy route refuses to deploy a change request. The `reason` field says why: `no_ticket` (no Jira ticket on the change request), `not_approved` (the ticket is not in the approved status), `ticket_not_found` (Jira has no such ticket), or `change_request_not_found` (no such change request, which can be someone probing the route).

**Not matched:** `eventType: DeployUnconfirmed`. That event is a warning, logged when the approval status could not be read from Jira. It means the deploy was refused because approval could not be confirmed, which is a Jira or credential problem rather than a bypass attempt.

```json
PUT _watcher/watch/cc-deploy-refused-<ENV_ID>
{
  "metadata": {
    "email_to": "security-cc-deploy-refused@izgateway.jsmalerts.atlassian.net",
    "env_label": "<ENV_LABEL>"
  },
  "trigger": { "schedule": { "interval": "5m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX>"],
        "rest_total_hits_as_int": true,
        "body": {
          "size": 100,
          "track_total_hits": true,
          "sort": [{ "@timestamp": "asc" }],
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "DeployRefused" } },
                { "range": { "@timestamp": { "gte": "now-5m", "lt": "now" } } }
              ]
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "transform": {
    "script": {
      "lang": "painless",
      "source": "String fld(def s, String p) { if (s.containsKey(p)) { def x = s.get(p); return x == null ? '' : x.toString(); } def c = s; for (String k : p.splitOnToken('.')) { if (!(c instanceof Map) || !c.containsKey(k)) { return ''; } c = c.get(k); } return c == null ? '' : c.toString(); } String esc(String s) { return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace(String.valueOf((char)34),'&quot;'); } String tbl(List head, List rows) { StringBuilder b = new StringBuilder('<table border=1 cellpadding=4 cellspacing=0><tr>'); for (def c : head) { b.append('<th align=left>').append(esc(c)).append('</th>'); } b.append('</tr>'); for (def r : rows) { b.append('<tr>'); for (def c : r) { b.append('<td>').append(esc(c)).append('</td>'); } b.append('</tr>'); } return b.append('</table>').toString(); } String txt(List head, List rows) { List lines = new ArrayList(); lines.add(String.join(' | ', head)); for (def r : rows) { lines.add(String.join(' | ', r)); } return String.join(String.valueOf((char)10), lines); } List head = ['Time','Reason','Change request','Jira ticket','Jira status','Destination','User','Source IP']; List rows = new ArrayList(); for (def h : ctx.payload.hits.hits) { def s = h._source; rows.add([fld(s,'@timestamp'), fld(s,'reason'), fld(s,'changeRequestId'), fld(s,'jiraId'), fld(s,'jiraStatus'), fld(s,'destId') + ' (' + fld(s,'destinationType') + ')', fld(s,'user'), fld(s,'sourceIp').replace('::ffff:','')]); } return ['total': ctx.payload.hits.total, 'shown': rows.size(), 'html': tbl(head, rows), 'table': txt(head, rows)];"
    }
  },
  "actions": {
    "email_report": {
      "email": {
        "to": "{{ctx.metadata.email_to}}",
        "subject": "{{ctx.metadata.env_label}} Change Request Deploys Refused ({{ctx.payload.total}})",
        "body": {
          "html": "<p>{{ctx.payload.total}} change request deploy(s) were refused by the Configuration Console in the last 5 minutes ({{ctx.payload.shown}} shown).</p>{{ctx.payload.html}}<p>The full events are in the logs.</p>",
          "text": "{{ctx.payload.total}} change request deploy(s) were refused by the Configuration Console in the last 5 minutes ({{ctx.payload.shown}} shown).\n\n{{ctx.payload.table}}\n\nThe full events are in the logs."
        }
      }
    }
  }
}
```

## Watch 3: change requests with URL changes

**Event matched:** `eventType: ChangeRequestActivity` at stage `draft` or `submitted`, where `urlChanged` is `true` or `<unknown>`. The console logs the event when a change request is saved as a draft, submitted, or deployed; the `deployed` stage is logged for investigation and is not reported here, so one change is not listed three times. A password-only change has `urlChanged` `false` and is not reported. The URL shown is the URL the requester asked for.

```json
PUT _watcher/watch/cc-url-changed-<ENV_ID>
{
  "metadata": {
    "email_to": "security-cc-url-changed@izgateway.jsmalerts.atlassian.net",
    "env_label": "<ENV_LABEL>"
  },
  "trigger": { "schedule": { "interval": "5m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX>"],
        "rest_total_hits_as_int": true,
        "body": {
          "size": 100,
          "track_total_hits": true,
          "sort": [{ "@timestamp": "asc" }],
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "ChangeRequestActivity" } },
                { "terms": { "stage.keyword": ["draft", "submitted"] } },
                { "terms": { "urlChanged.keyword": ["true", "<unknown>"] } },
                { "range": { "@timestamp": { "gte": "now-5m", "lt": "now" } } }
              ]
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "transform": {
    "script": {
      "lang": "painless",
      "source": "String fld(def s, String p) { if (s.containsKey(p)) { def x = s.get(p); return x == null ? '' : x.toString(); } def c = s; for (String k : p.splitOnToken('.')) { if (!(c instanceof Map) || !c.containsKey(k)) { return ''; } c = c.get(k); } return c == null ? '' : c.toString(); } String esc(String s) { return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace(String.valueOf((char)34),'&quot;'); } String tbl(List head, List rows) { StringBuilder b = new StringBuilder('<table border=1 cellpadding=4 cellspacing=0><tr>'); for (def c : head) { b.append('<th align=left>').append(esc(c)).append('</th>'); } b.append('</tr>'); for (def r : rows) { b.append('<tr>'); for (def c : r) { b.append('<td>').append(esc(c)).append('</td>'); } b.append('</tr>'); } return b.append('</table>').toString(); } String txt(List head, List rows) { List lines = new ArrayList(); lines.add(String.join(' | ', head)); for (def r : rows) { lines.add(String.join(' | ', r)); } return String.join(String.valueOf((char)10), lines); } List head = ['Destination','URL','userId']; List rows = new ArrayList(); for (def h : ctx.payload.hits.hits) { def s = h._source; rows.add([fld(s,'destId') + ' (' + fld(s,'destinationType') + ')', fld(s,'requestedUrl'), fld(s,'userId')]); } return ['total': ctx.payload.hits.total, 'shown': rows.size(), 'html': tbl(head, rows), 'table': txt(head, rows)];"
    }
  },
  "actions": {
    "email_report": {
      "email": {
        "to": "{{ctx.metadata.email_to}}",
        "subject": "{{ctx.metadata.env_label}} Change Requests With URL Changes Detected ({{ctx.payload.total}})",
        "body": {
          "html": "<p>{{ctx.payload.total}} change request(s) with a URL change were saved or submitted in the last 5 minutes ({{ctx.payload.shown}} shown).</p>{{ctx.payload.html}}<p>The changed fields and the full events are in the logs. A password is never logged.</p>",
          "text": "{{ctx.payload.total}} change request(s) with a URL change were saved or submitted in the last 5 minutes ({{ctx.payload.shown}} shown).\n\n{{ctx.payload.table}}\n\nThe changed fields and the full events are in the logs. A password is never logged."
        }
      }
    }
  }
}
```

## Watch 4: endpoint test used

**Event matched:** `eventType: ConnectionTestRun`, logged each time a connection test runs, where `urlChanged` is `true` or `<unknown>`: a draft test with a URL other than the stored one, or a test of a pending change request whose URL differs. A test of the stored URL has `urlChanged` `false` and is not reported. The report has one row per user and URL, with the number of tests run summed.

```json
PUT _watcher/watch/cc-test-used-<ENV_ID>
{
  "metadata": {
    "email_to": "security-cc-test-used@izgateway.jsmalerts.atlassian.net",
    "env_label": "<ENV_LABEL>"
  },
  "trigger": { "schedule": { "interval": "5m" } },
  "input": {
    "search": {
      "request": {
        "indices": ["<LOG_INDEX>"],
        "rest_total_hits_as_int": true,
        "body": {
          "size": 0,
          "track_total_hits": true,
          "query": {
            "bool": {
              "filter": [
                { "match_phrase": { "eventType": "ConnectionTestRun" } },
                { "terms": { "urlChanged.keyword": ["true", "<unknown>"] } },
                { "range": { "@timestamp": { "gte": "now-5m", "lt": "now" } } }
              ]
            }
          },
          "aggs": {
            "pairs": {
              "multi_terms": {
                "terms": [
                  { "field": "userId.keyword" },
                  { "field": "testedUrlHash.keyword" },
                  { "field": "testedUrl.keyword" }
                ],
                "size": 100
              },
              "aggs": { "tests": { "sum": { "field": "testsRun" } } }
            }
          }
        }
      }
    }
  },
  "condition": { "compare": { "ctx.payload.hits.total": { "gt": 0 } } },
  "transform": {
    "script": {
      "lang": "painless",
      "source": "String esc(String s) { return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace(String.valueOf((char)34),'&quot;'); } String tbl(List head, List rows) { StringBuilder b = new StringBuilder('<table border=1 cellpadding=4 cellspacing=0><tr>'); for (def c : head) { b.append('<th align=left>').append(esc(c)).append('</th>'); } b.append('</tr>'); for (def r : rows) { b.append('<tr>'); for (def c : r) { b.append('<td>').append(esc(c)).append('</td>'); } b.append('</tr>'); } return b.append('</table>').toString(); } String txt(List head, List rows) { List lines = new ArrayList(); lines.add(String.join(' | ', head)); for (def r : rows) { lines.add(String.join(' | ', r)); } return String.join(String.valueOf((char)10), lines); } List head = ['userId','Tests run','URL']; List rows = new ArrayList(); for (def t : ctx.payload.aggregations.pairs.buckets) { rows.add([t.key[0], String.valueOf(Math.round(t.tests.value)), t.key[2]]); } return ['total': ctx.payload.hits.total, 'shown': rows.size(), 'more': ctx.payload.aggregations.pairs.sum_other_doc_count, 'html': tbl(head, rows), 'table': txt(head, rows)];"
    }
  },
  "actions": {
    "email_report": {
      "email": {
        "to": "{{ctx.metadata.email_to}}",
        "subject": "{{ctx.metadata.env_label}} Endpoint Test Used ({{ctx.payload.total}})",
        "body": {
          "html": "<p>{{ctx.payload.total}} connection test run(s) used a changed URL in the last 5 minutes ({{ctx.payload.shown}} user and URL row(s) shown; {{ctx.payload.more}} more run(s) not shown).</p>{{ctx.payload.html}}<p>The full events are in the logs.</p>",
          "text": "{{ctx.payload.total}} connection test run(s) used a changed URL in the last 5 minutes ({{ctx.payload.shown}} user and URL row(s) shown; {{ctx.payload.more}} more run(s) not shown).\n\n{{ctx.payload.table}}\n\nThe full events are in the logs."
        }
      }
    }
  }
}
```

The test watch shows the 100 busiest user and URL pairs overall and reports how many runs fall outside them. Rows are grouped on a hash of the full URL as well, so two URLs that share their first 256 characters stay separate rows. A run that has no `testsRun` value counts as 0 tests for its row.

## Testing a watch

Run the watch against recent data without sending mail by simulating its actions:

```json
POST _watcher/watch/cc-invalid-session-prod/_execute
{
  "action_modes": { "_all": "simulate" },
  "record_execution": false
}
```

The response shows the search hits, the transformed table, and the e-mail each action would have sent. Use the id of the watch you are testing in its place. To see a real e-mail, set `"action_modes": { "_all": "force_execute" }`; that sends one report to the mailbox in `metadata.email_to`, so first change it to a test address.

To check a watch when the window is empty, execute an inline watch with an `alternative_input` holding sample hits instead of the live search.

To produce a real event on a development environment: request an API route with a correctly signed session cookie that the server did not create (watch 1), call the deploy route for a change request that has no Jira ticket (watch 2), save a draft change request with a different URL (watch 3), or run a draft connection test with a different URL (watch 4). Then wait up to 10 minutes: the event must fall inside one 5-minute window, and the report is sent when that window's run happens.

## Event fields

Every event is written by the console with a stable set of fields. A field that does not apply is an explicit `null`, never omitted; a usage-event value the console cannot produce is `<unknown>`. The `url` field on the security events is an ECS object (`url.path`, and `url.query` when there is one), because a plain string `url` is rejected by the Elastic index. The usage events never use `url`: their URLs are the string fields `requestedUrl` and `testedUrl`, with any credentials embedded in the URL removed.

| Event | Fields |
|---|---|
| `InvalidSession` | `subtype`, `failedChecks`, `url`, `method`, `deniedAt` (`api` or `page`), `sourceIp`, `forwardedFor`, `userAgent`, `boundKey` (`present` or `absent`), `serverStartedAt`, `claimedSession` (name, email, sub, sessionId, jti, authTime, `truncated`) |
| `DeployRefused` | `reason`, `changeRequestId`, `jiraId`, `jiraStatus`, `destId`, `destinationType`, `user`, `sourceIp`, `forwardedFor`, `userAgent`, `deniedAt` |
| `DeployUnconfirmed` | the same fields as `DeployRefused` |
| `ChangeRequestActivity` | `stage` (`draft`, `submitted`, `deployed`), `destId`, `destinationType`, `userId`, `requestedUrl`, `urlChanged` (`true`, `false`, `<unknown>`), `changedFields` (names of the fields that differ from the stored values), `changes` (each changed field's new value), `password` (`<UPDATED>`, `<UNCHANGED>`, `<unknown>`) |
| `ConnectionTestRun` | `destId`, `destinationType`, `userId`, `testedUrl`, `testedUrlHash` (SHA-256 of the full URL, used for grouping), `urlChanged` (`true`, `false`, `<unknown>`), `testsRun` (a number, or `null` when it could not be produced) |

The flags are strings and `testsRun` is a number or `null` on purpose: the Elastic index drops a document whose field type disagrees with the type it already learned.

The raw session cookie or token is never logged, and neither is a password. A password change appears only as `password: <UPDATED>`.
