---
schema_version: '1.0'
created:
  date: '2026-12-20T16:41:42.852Z'
  user: boonek
  agent:
    name: claude-code
    version: unknown
  llm:
    name: claude-sonnet-5-5
    version: '5.5'
  prompt_uri: >-
    prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~fbfda3e3-d4d3-4e94-80c9-544b09808838
  summary: Draft destination-domain-allowlist spec for IGDD-4087
updated:
  - date: '2026-12-22T12:52:38.090Z'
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
      Spec for parameter store rules, always on, draft save warning, shared
      refusal message
  - date: '2026-12-21T16:46:35.836Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~91a500b5-85a8-4502-8164-a3dea5d39e1f
    summary: Multi-value pins and two-label minimum
  - date: '2026-12-21T16:33:30.697Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~2e8730f1-a921-4440-94f2-7a4c4812ddd8
    summary: 'Default action block, remove off, add backend-only rules requirement'
  - date: '2026-12-20T23:22:53.586Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/de29ca20-5877-4e1c-9c3d-fc701308fe40/~ecddaa2e-4523-4c93-8e0a-3b217f40b35c
    summary: >-
      Restrict relative paths, add fixture, Hub hostname and invalid-host
      requirements
change_request: igdd-4087-destination-domain-allowlist
ticket: IGDD-4087
document_type:
  - openspec-spec
---
## ADDED Requirements

### Requirement: Hostname pattern matching

The system SHALL match destination hostnames against allow patterns label by label, case-insensitively, ignoring a trailing dot and ignoring the port. A leading `*.` matches one or more labels. A `??` label matches exactly two ASCII letters. A bare domain pattern (for example `example.org`) matches the domain itself and any subdomain of it. A pattern never matches by substring.

#### Scenario: Government domain matches

- **GIVEN** the global patterns `*.gov` and `*.state.??.us`
- **WHEN** the hostname is `service.example.gov` or `a.b.example.gov`
- **THEN** the hostname matches

#### Scenario: State namespace matches across several labels

- **GIVEN** the global pattern `*.state.??.us`
- **WHEN** the hostname is `hie.dept.state.xx.us`
- **THEN** the hostname matches

#### Scenario: Lookalike hostnames do not match

- **GIVEN** the global patterns `*.gov` and `*.state.??.us`
- **WHEN** the hostname is `service.gov.example.com`, `examplegov`, `gov`, `service.state.xxx.us`, `service.state.x1.us`, or `service.state.xx.us.example.com`
- **THEN** the hostname does not match

#### Scenario: Case and trailing dot are ignored

- **GIVEN** the global pattern `*.gov`
- **WHEN** the hostname is `Service.Example.GOV.`
- **THEN** the hostname matches

#### Scenario: Bare domain pattern covers subdomains only at a label boundary

- **GIVEN** the pattern `example.org`
- **WHEN** the hostname is `example.org` or `www.example.org`
- **THEN** the hostname matches
- **AND** `badexample.org` and `example.org.evil.test` do not match

### Requirement: Global allowlist

The system SHALL accept a destination URL only if its hostname matches at least one pattern in the global allowlist, unless the destination has a pin.

#### Scenario: Unpinned destination on an allowed domain

- **GIVEN** the global allowlist contains `*.gov`
- **AND** the destination has no pin
- **WHEN** its URL host is `service.example.gov`
- **THEN** the URL passes the allowlist check

#### Scenario: Unpinned destination on a host that is not listed

- **GIVEN** the global allowlist contains `*.gov` and `*.state.??.us`
- **AND** the destination has no pin
- **WHEN** its URL host is `capture.example.com`
- **THEN** the URL fails the allowlist check

### Requirement: Per-destination pins

The system SHALL support a pin for a destination ID. A pinned destination MUST match its pin, and the global allowlist does not apply to it. A pin has one or more comma-separated entries, and the destination passes if any entry matches. An entry is either a domain, which matches as a bare domain pattern, or `exact:<hostname>`, which matches only that full hostname.

#### Scenario: Pinned destination on its pinned domain

- **GIVEN** the pin `d1=example.org`
- **WHEN** destination `d1` has the host `www.example.org`
- **THEN** the URL passes the allowlist check

#### Scenario: Pinned destination moved to a globally allowed domain

- **GIVEN** the pin `d1=example.org` and the global pattern `*.gov`
- **WHEN** destination `d1` has the host `service.example.gov`
- **THEN** the URL fails the allowlist check

#### Scenario: Shared-cloud host is pinned by full hostname

- **GIVEN** the pin `d2=exact:app1.shared.example`
- **WHEN** destination `d2` has the host `app1.shared.example`
- **THEN** the URL passes the allowlist check
- **AND** `app2.shared.example` fails it

#### Scenario: Pin with two domains

- **GIVEN** the pin `d3=example.org,example-test.org`
- **WHEN** destination `d3` has the host `www.example-test.org`
- **THEN** the URL passes the allowlist check
- **AND** a host on neither domain fails it

### Requirement: Domain entries need two labels

The system SHALL treat a domain entry in a pin or in the global list that has fewer than two labels as malformed, and handle it as a configuration error. The global pattern `*.gov` is the only exception. A domain entry never matches by substring.

#### Scenario: One-label pin

- **GIVEN** the pin `d4=org`
- **WHEN** a URL for destination `d4` is checked
- **THEN** the check is refused
- **AND** the log names the key and the entry

#### Scenario: Global government pattern is allowed

- **GIVEN** the global list contains `*.gov`
- **WHEN** the rules are read
- **THEN** no error is reported

### Requirement: Rules are read from a parameter store

The system SHALL read the allowlist rules from the parameter store whose path prefix is given by one environment variable, using the keys `url-rule/global`, `url-rule/pin/<destId>`, `url-rule/hub` and `url-rule/paths` under that prefix. It SHALL read the rules each time a guarded operation runs and SHALL NOT cache them, so a changed rule applies to the next operation without a restart. It SHALL use read operations only and SHALL NOT write to the store. It SHALL use a destination ID in a key name only when the ID consists of letters, digits, `_`, `.` and `-`, and is at most 64 characters.

#### Scenario: A rule change applies without a restart

- **GIVEN** a URL for destination `d1` was refused because its host is not listed
- **WHEN** the host is added to the pin for `d1` in the store
- **THEN** the next check of that URL passes
- **AND** the console was not restarted

#### Scenario: The store is only read

- **WHEN** the rules are read for a check
- **THEN** only read operations are sent to the store

#### Scenario: Destination ID that is not a valid key segment

- **GIVEN** a destination ID containing `/`
- **WHEN** a URL for that destination is checked
- **THEN** no pin lookup is made for it
- **AND** the destination is treated as unpinned

### Requirement: No list defaults in code

The system SHALL start with no global list, no pins and no Hub hostname. The only built-in default SHALL be the relative path list. No real destination hostname SHALL appear in code, tests or documentation in the repository.

#### Scenario: Store holds no rules

- **GIVEN** the store has no `url-rule` keys
- **WHEN** an external destination URL is checked
- **THEN** the URL is refused

### Requirement: Internal Hub paths are limited to a path list

The system SHALL NOT apply the domain allowlist to a destination URI that is a relative path resolved against the configured Hub endpoint, but the path MUST match one of the patterns in the `url-rule/paths` value (default `/dev*,/rest/*`). A trailing `*` matches any suffix. The path SHALL be normalized first, and a path with a `..` segment or an encoded traversal SHALL be rejected. All other guard rules still apply.

#### Scenario: Relative path on the list

- **GIVEN** the default path list
- **WHEN** a destination URI is `/dev/service` or `/rest/fixture`
- **THEN** the domain check is skipped
- **AND** the existing guard rules still run

#### Scenario: Relative path off the list

- **GIVEN** the default path list
- **WHEN** a destination URI is `/admin/service`
- **THEN** the URI is rejected

#### Scenario: Traversal out of an allowed prefix

- **GIVEN** the default path list
- **WHEN** a destination URI is `/dev/../admin`
- **THEN** the URI is rejected

### Requirement: Fixture destinations

The system SHALL support test fixture destinations, identified only by destination ID through a pin, never by jurisdiction. A pin value `exact:localhost` SHALL allow the host `localhost` on port 443 only, and `exact:localhost:<port>` on that port only, and `exact:192.0.2.0` SHALL allow that address. For these two literals only, the approved-TLD and public-address rules of the existing guard SHALL NOT apply, and only for the pinned destination. For `localhost` the path MUST match the path list. No other pin value skips those rules, and neither literal is accepted in the global list.

#### Scenario: Pinned loopback fixture

- **GIVEN** the pin `f1=exact:localhost` and the default path list
- **WHEN** destination `f1` has the URI `https://localhost/dev/service`
- **THEN** the URL passes the allowlist check

#### Scenario: Loopback on another port

- **GIVEN** the pin `f1=exact:localhost`
- **WHEN** destination `f1` has the URI `https://localhost:3000/dev/service`
- **THEN** the URL is rejected

#### Scenario: Loopback on a destination without the pin

- **GIVEN** the pin `f1=exact:localhost`
- **WHEN** destination `d1` has the URI `https://localhost/dev/service`
- **THEN** the URL is rejected

#### Scenario: Loopback path off the list

- **GIVEN** the pin `f1=exact:localhost`
- **WHEN** destination `f1` has the URI `https://localhost:3000/api/session`
- **THEN** the URL is rejected

#### Scenario: Unreachable fixture address

- **GIVEN** the pin `f2=exact:192.0.2.0`
- **WHEN** destination `f2` has the URI `https://192.0.2.0/dev/service`
- **THEN** the URL passes the allowlist check

### Requirement: Hub hostname is bound to its environment

The system SHALL read this environment's own Hub hostname from the `url-rule/hub` value. A pin value `hub` SHALL allow only that exact hostname, with a path that matches the path list. A hostname belonging to another environment SHALL NOT be allowed, because each environment's store holds only its own value.

#### Scenario: Fixture on this environment's Hub host

- **GIVEN** the `url-rule/hub` value is `hub.example.org` and the pin `f3=hub`
- **WHEN** destination `f3` has the URI `https://hub.example.org/dev/service`
- **THEN** the URL passes the allowlist check

#### Scenario: Fixture on another environment's Hub host

- **GIVEN** the `url-rule/hub` value is `hub.example.org` and the pin `f3=hub`
- **WHEN** destination `f3` has the URI `https://other-hub.example.org/dev/service`
- **THEN** the URL is rejected

#### Scenario: Hub hostname not set

- **GIVEN** the store has no `url-rule/hub` value and the pin `f3=hub`
- **WHEN** a URL for destination `f3` is checked
- **THEN** the URL is rejected

### Requirement: Invalid-name hosts are allowed

The system SHALL allow any destination whose host is under the reserved `.invalid` top-level name, because such a name can never resolve. The approved-TLD rule of the existing guard SHALL NOT reject it. This does not depend on the store.

#### Scenario: Reserved invalid host

- **WHEN** a destination URI is `https://service.invalid`
- **THEN** the URL passes the allowlist check
- **AND** a connection attempt fails at name resolution

#### Scenario: Reserved invalid host while the store is unavailable

- **GIVEN** the store cannot be read
- **WHEN** a destination URI is `https://service.invalid`
- **THEN** the URL passes the allowlist check

### Requirement: The check is always on

The system SHALL apply the allowlist to every guarded operation. No environment variable, store key or value SHALL disable it or make it log only.

#### Scenario: Unlisted host is refused

- **GIVEN** the rules do not list the host
- **WHEN** a URL on that host is checked
- **THEN** the guard throws `UnsafeDestinationUriError`
- **AND** no connection is attempted and no DNS lookup is made for the check

### Requirement: Configuration errors fail closed

The system SHALL refuse a guarded operation when the rules cannot be read, and when a value read for the check is malformed. The log SHALL name the key and, for a malformed value, the entry. Only the keys read for the check matter.

#### Scenario: Store unavailable

- **GIVEN** the store cannot be read
- **WHEN** a URL on a public host is checked
- **THEN** the URL is refused
- **AND** the log records the failure with reason `rules_unavailable`

#### Scenario: Environment variable not set

- **GIVEN** the prefix variable is not set
- **WHEN** a URL on a public host is checked
- **THEN** the URL is refused

#### Scenario: Malformed pin

- **GIVEN** the pin `d5=exact:`
- **WHEN** a URL for destination `d5` is checked
- **THEN** the URL is refused
- **AND** the log names the key and the entry

#### Scenario: Empty global list

- **GIVEN** the global list is empty and the destination has no pin
- **WHEN** a non-exempt URL is checked
- **THEN** the URL is refused

### Requirement: Check order

The system SHALL evaluate the allowlist after the existing syntactic rules (HTTPS, no query string, no credentials, approved TLD) and before DNS resolution, so a rejected host triggers no lookup.

#### Scenario: Syntactic failure wins

- **WHEN** a URL uses `http://`
- **THEN** it is rejected for the scheme, as it is today

### Requirement: Where and when the check applies

The system SHALL apply the allowlist to connection tests (including a test run on a draft), the destination URL validation endpoint, change-request submission when the destination URL is changed, and change-request deployment, using the same guard. It SHALL NOT refuse a draft save because of the allowlist. All other guard rules still apply to a draft save.

#### Scenario: Connection test to an unlisted host

- **WHEN** a connection test is requested for a host that fails the allowlist check
- **THEN** the test result reports the URL validation test as failed with the refusal message
- **AND** a `reject_connection_test_target` warning is logged

#### Scenario: Draft saved with an unlisted URL

- **WHEN** a draft is saved with a URL on an unlisted host
- **THEN** the draft is stored
- **AND** the response carries a `warning` with the refusal message
- **AND** no connection is made to the host

#### Scenario: Draft saved with an unsafe URL for another reason

- **WHEN** a draft is saved with an `http://` URL
- **THEN** the save is refused, as it is today

#### Scenario: Submission with an unlisted URL

- **WHEN** a change request is submitted with a new destination URL on an unlisted host
- **THEN** the API answers with a client error carrying the refusal message
- **AND** no Jira ticket is created
- **AND** the draft remains stored

#### Scenario: Unchanged URL is not re-checked at submission

- **GIVEN** a change request whose destination URL equals the stored one
- **WHEN** it is submitted
- **THEN** the allowlist check is not run for the URL, as the existing guard behaves today

#### Scenario: Deploy re-checks a stored URL

- **GIVEN** a stored change request carries a destination URL on an unlisted host
- **WHEN** the change request is deployed
- **THEN** the deploy is refused with the refusal message
- **AND** nothing is written to the destination

#### Scenario: Deploy of an unchanged URL is not re-checked

- **GIVEN** a stored change request whose destination URL equals the destination's live URL
- **WHEN** the change request is deployed
- **THEN** the allowlist check is not run for the URL

### Requirement: Connection tests do not follow redirects

The system SHALL NOT follow an HTTP redirect in any connection-test step. A redirect response SHALL be reported as a warning for the step, and its `Location` value SHALL NOT be reported.

#### Scenario: Allowed host redirects to an internal address

- **GIVEN** a destination on an allowed host
- **WHEN** the host answers a test request with a redirect to the instance metadata address or another internal address
- **THEN** the step does not pass
- **AND** no request is made to the redirect target

### Requirement: Connection test results do not carry response bodies

The system SHALL NOT return the target's response body in a connection test result. A result MAY report the HTTP status, the body size and a SOAP fault reason read only from the SOAP envelope's Body/Fault and bounded to one line of at most 200 printable characters. Remote text such as the connectivity echoback SHALL NOT be returned.

#### Scenario: Error response with a body

- **WHEN** a target answers a test request with an error response and a body
- **THEN** the result reports the status and the body size or fault reason
- **AND** the body itself is not in the result

### Requirement: Client certificate only for approved targets

The system SHALL present the console's client certificate in a connection test only to a target that the destination URL guard and the allowlist approved for that test, and never to a pinned loopback or documentation-address fixture. A draft test whose URL differs from the URL stored for the destination SHALL NOT present the certificate.

#### Scenario: Unapproved target

- **WHEN** a test step runs for a target that was not approved
- **THEN** no client certificate is presented

#### Scenario: Draft test of a changed URL

- **GIVEN** a destination whose stored URL is on an allowed host
- **WHEN** a user runs a draft test with a different URL on an allowed host
- **THEN** the test runs
- **AND** no client certificate is presented

### Requirement: Refusal message

The system SHALL report a URL that fails the allowlist with the text "This URL (`<url>`) is not permitted. Contact IZ Gateway support for approval." where `<url>` is the scheme, host, port and path of the submitted URL. The same text SHALL be used for a refused test, validation, submission and deploy, and for the warning on a draft save. The text SHALL NOT include credentials or a query string, and SHALL NOT name a pattern, a pin, the Hub hostname, the path list or the store. A refusal caused by unreadable or malformed rules, and every other guard refusal, SHALL keep the existing generic unsafe-URI message.

#### Scenario: Same text everywhere

- **WHEN** a URL fails the allowlist in a test, a validation, a submission, a deploy and a draft save
- **THEN** each reports the same text, with the URL

#### Scenario: Credentials and query are not echoed

- **WHEN** a URL carries embedded credentials or a query string
- **THEN** it is refused by the existing rules with the generic message
- **AND** the allowlist message is not produced

#### Scenario: Rules not published

- **WHEN** a URL fails the allowlist
- **THEN** the text contains no pattern, pin, Hub hostname, path list or store name

#### Scenario: Unreadable rules use the generic message

- **GIVEN** the store cannot be read
- **WHEN** a URL is refused
- **THEN** the response text is the generic unsafe-URI message

### Requirement: Rules are not exposed to the client

The system SHALL keep the allowlist rules in the backend. The prefix variable SHALL NOT use the `NEXT_PUBLIC_` prefix. The UI keeps its existing simple checks, which are unchanged, and shows the `warning` returned by a draft save without evaluating any rule.

#### Scenario: Configuration is not in the browser bundle

- **WHEN** the client bundle is built
- **THEN** the prefix variable is not available to client code

### Requirement: Logging and alerting

The system SHALL log each refusal with a stable event name, the destination ID, the hostname, the operation, the reason and the acting user. It SHALL NOT log credentials or the full URL query. Documentation SHALL describe an alert on the event.

#### Scenario: Event fields

- **WHEN** a URL fails the allowlist check
- **THEN** the log entry includes `event`, `destId`, `hostname`, `operation`, `reason` and `userId`
- **AND** it includes no credential values
