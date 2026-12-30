---
schema_version: '1.0'
updated:
  - date: '2026-12-19T04:19:21.830Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~6a9268ae-1ac1-4278-833e-a86bf45d8e89
    summary: Update Authentication text after dropping the Okta recheck
  - date: '2026-12-19T03:29:52.797Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~cda744df-6326-4aa5-bea2-cc71f9322e5e
    summary: >-
      Keep develop's playwright-nightly description while merging the hotfix
      back
  - date: '2026-12-19T01:05:17.340Z'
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
      Document sign-in record and bound-key enforcement in Authentication
      section; Document deploy approval check in Backends section
  - date: '2026-12-18T18:18:09.473Z'
    user: boonek
    agent:
      name: claude-code
      version: unknown
    llm:
      name: claude-sonnet-5-5
      version: '5.5'
    prompt_uri: >-
      prompt:/claude-code/170e4f74-f0cc-44f2-abe1-e87b1ac79c78/~eb4a435d-5d7e-483e-8411-27eeeab4f609
    summary: >-
      Add hotfix branching guidance to the Git rule for the 1.21.1 hotfix
      (IGDD-4081)
ticket: IGDD-4081
created:
  date: '2026-12-11T14:35:50.000Z'
  user: akanuri9
change_request: igdd-4081-okta-session-validation
---
# CLAUDE.md

This is the single instruction file for AI coding agents (Claude Code and GitHub Copilot) in this repository. `.github/copilot-instructions.md` is an exact copy, kept for Copilot clients that do not read `CLAUDE.md`. Edit only the root `CLAUDE.md` (never the copy), then run `cp CLAUDE.md .github/copilot-instructions.md`. A CI check fails the pull request if the two differ.

`izg-configuration-console` is the IZ Gateway Configuration Console: a web app for managing IZ Gateway Hub destinations, change requests, connection tests, access control, API keys, and Hub status. Stack: Next.js 16 (**Pages Router**, `src/pages/`; there is no App Router), React 19, MUI v9, TypeScript (`strict: false`), next-auth@4 with Okta, DynamoDB. It runs as one Docker container on AWS ECS Fargate, with nginx in front of Next.js.

## Rules

- **Public repo.** Never put secrets, credentials, tokens, AWS account or resource IDs, internal hostnames or URLs, people's names, or PHI in code, test data, commits, PR descriptions, or docs (this file included). Test data must be synthetic.
- **Definition of done:** `npm run code-quality-check` and `npm run build` both pass. tsc, jest, and eslint alone are not enough (see Commands).
- **Never put a non-route file under `src/pages/`** (tests, helpers, types, fixtures). Next.js serves it as a route (see Architecture).
- **Every API route** default-exports `withMiddleware(<RouteAuthz>)(handler)`. A test fails if a route skips it.
- **Audit identity** (who created or changed a record) comes from the server session, never from the request body.
- **Git:** branch off `develop`, named after the Jira ticket (`IGDD-1234`). PRs target `develop`. **Hotfixes** are the exception: branch `hotfix/<version>` (for example `hotfix/1.21.1`) from the release tag on `main`, open PRs against that hotfix branch, and run the manual `hotfix.yml` workflow from it. Commits follow Conventional Commits, enforced by commitlint in a Husky `commit-msg` hook, e.g. `fix(rbac): close the remaining gaps (IGDD-1234)`. Commit, push, or open a PR only when asked: a PR against `develop` builds an image and deploys it to the dev environment.
- **Dependencies:** ask before adding or bumping one. Never pass the GitHub Packages token as a Docker `ARG`, on an npm command line, or with `npm config set ... _authToken`. npm writes its command line to its logs.
- **OpenSpec:** `openspec/specs/` holds the current capability specs and `openspec/changes/` holds in-flight changes. This repo requires the OpenSpec CLI **2.0.0 or later**. The `openspec-*` skills drive the workflow. OpenSpec installs them globally on each machine (for Claude Code, in `~/.claude/skills/`), and this repo does not contain them. Use them only when asked. Before any OpenSpec work, run `openspec --version`. If the command is missing, the version is below 2.0.0, or the `openspec-*` skills are not available, stop and tell the user to upgrade (`npm install -g @fission-ai/openspec@latest`, then `openspec update` in this repo). Before you change behavior that a spec covers, read the spec and keep the code consistent with it.
- **Style:** Prettier (no semicolons, single quotes, 2 spaces, es5 trailing commas). ESLint flat config is `eslint.config.cjs`. The legacy `.eslintrc.json` is still present.

## Runtime environment

- **Node 24.x** in production and CI. The base image `ghcr.io/izgateway/alpine-node-openssl-fips:latest` (Alpine 3.23, FIPS OpenSSL) supplies `nodejs`, `npm`, and nginx. Workflows use `setup-node` with `24.x`. Locally, Node 22.12 is the floor (commitlint 21 in the `commit-msg` hook requires it). Use 24 for production fidelity. `globalThis.crypto` is native, so no polyfill is needed.
- The `:latest` base tag is deliberate. The base image is rebuilt daily with security patches and has no version tags, so don't pin a digest.
- **nginx comes from the base image.** Don't add it to this Dockerfile's `apk add`. This repo supplies only the config (`nginx.conf.template`, `mkdir -p /etc/nginx/conf.d`) and `EXPOSE 443`. The runner stage fails the build if the base image stops shipping the `nginx` binary or the `nginx` user that `user nginx;` needs.
- **Dockerfile:** three stages. `deps` runs `npm ci`. `builder` runs `npm run build`. `runner` runs `npm ci --omit=dev` and copies `.next` and `generated/api-doc-spec.json`; it does not ship `src/`. The GitHub Packages token is a BuildKit secret: `--secret id=npm_token,env=NPM_TOKEN`.
- **Container start** (`run_and_monitor.sh` under `tini`): generates a self-signed cert and DH params, renders `nginx.conf.template` with `envsubst` (`NGINX_READ_TIMEOUT`, default `60s`), starts nginx (TLS on :443, proxy to Next.js on :3000), runs `replace-variable.sh`, then runs `next start`. Filebeat and Metricbeat start only when `ELASTIC_API_KEY` is set. The container exits if any of these processes stops.
- **`NEXT_PUBLIC_*` at runtime:** the builder bakes `BAKED_NEXT_PUBLIC_*` placeholders. `replace-variable.sh` replaces them in the `.next` and `public` JS with the container's env values, and fails startup if `NEXT_PUBLIC_OKTA_ISSUER`, `NEXT_PUBLIC_GA_ID`, or `NEXT_PUBLIC_APP_ENV` is unset. A new public var must be added to both the Dockerfile `ARG`s and the script's `VARIABLES` list. `NEXT_PUBLIC_BUILD_ID` is set from `BUILD_ID` at build time.
- Server-side env vars are listed in `src/.env.template`.

## Commands

```bash
npm ci                       # needs GitHub Packages auth for the @izgateway scope (see below)
npm run dev                  # next dev on :3000
npm run start:local-dev      # nginx container from local-docker/ (TLS :443 -> host :3000), then npm run dev
npm run build                # prebuild generates generated/api-doc-spec.json, then next build
npm run lint                 # eslint src (lint:fix to autofix)
npm run type-check           # tsc --noEmit
npm run code-quality-check   # lint + type-check (the CI gate)
npm test                     # jest (jsdom); see Testing for the current failure baseline
npx jest src/lib/security/policy.test.ts     # single test file
npx jest -t "route coverage"                 # tests whose name matches
npm run test:rbac            # Playwright RBAC matrix (playwright.rbac.config.ts, e2e/rbac/, Chrome only)
npx playwright test e2e/tests/home.spec.ts --project=Chrome   # single e2e spec; needs .env.test
npm run swagger:generate-doc # write the API spec to swaggerAPI.json (or a path given as an argument)
```

- **`npm run build` is the real verification.** `prebuild` builds the API spec from JSDoc in `src/pages/api/*/*.ts` and `src/pages/api/*/*/*.ts`, and exits 1 if it finds no paths. `next build` then compiles every file under `src/pages/` as a route. CI's lint job runs only `code-quality-check`; the build itself happens inside the Docker image build.
- **GitHub Packages:** the `@izgateway` scope resolves from GitHub Packages. `uuid` is overridden to `@izgateway/uuid-cjs`, and `@izgateway/dependency-scripts` is a devDependency. There is no repo `.npmrc`, so a local install needs a user-level npmrc with `@izgateway:registry=https://npm.pkg.github.com/` and a token that can read packages. Without it `npm ci` fails.
- Jest loads `.env.test.local`. Playwright loads `.env.test` (`BASE_URL` plus Okta test accounts) and runs against a running instance. The `Chrome` and `Edge` projects use the installed browser channels.

## Architecture

- **Routing (Pages Router):** UI pages are in `src/pages/*/index.tsx` and `[...slug].tsx`. API routes are in `src/pages/api/**`. `next.config.js` sets no `pageExtensions`, so **every** `.ts/.tsx/.js/.jsx` file under `src/pages/` becomes a route, including a test or helper file. That is why route tests live in `src/__tests__/api/` and `src/__tests__/pages/`, the middleware helper lives in `src/lib/api/`, and test-only env setup lives in `jest.setup.js`.
- **Authentication:** next-auth v4 with the Okta provider (`src/pages/api/auth/[...nextauth].ts`). Sessions are JWTs with a 30-minute max age. The `jwt` callback merges the Okta group sources and fetches Okta userinfo for `jurisdictions` (lowercased, `[]` when absent). The `session` callback exposes `roles` (every held role, via `rolesFromGroups`) and `jurisdictions`. There is deliberately no singular `session.user.role`. **Sign-in record (IGDD-4081):** a valid cookie signature does not prove an Okta sign-in, so the `jwt` callback also keeps a record of each sign-in in server memory (`src/lib/security/oktaSessionCheck.ts`, on `globalThis`, never in the cookie or a log), and refuses the sign-in if Okta `userinfo` cannot confirm the user. `buildRequestContext` verifies every request against it (markers, record match; Okta is not called again after sign-in) and returns a session only when verified, so `withMiddleware` answers 401 and `withPageAccess` redirects to sign-in, before any authorization decision. A restart clears the records and everyone signs in again. Invalid sessions log an `InvalidSession` event that raises an alert (`docs/elastic-security-alerts.md`).
- **DPoP session binding** (RFC 9449): `_app.tsx` generates a key pair, binds the public key to the session through `POST /api/auth/bind-session` (stored in the JWT as `boundPublicKey`, write-once), then wraps `window.fetch` to attach an `x-dpop-proof` to each request. `src/middleware.ts` (Edge, wraps next-auth `withAuth`) checks the proof only on `/api/*` and only when the session has a bound key. A missing or invalid proof redirects to `/api/auth/signin`, so address-bar or `curl` calls to `/api/*` fail. Edge passes an unbound session through; Node (`withMiddleware`) rejects an API session with no bound key. Page navigations are gated by `withAuth` and the sign-in record check, and are not required to be bound, because a page renders before the browser binds its key. Exempt paths: `/api/auth`, `/_next`, `/api/healthcheck`, `/api/deephealthcheck`.
- **API authorization:** `withMiddleware` (`src/lib/api/api-middleware-helper.ts`) takes a required `RouteAuthz` first argument, so a missing declaration fails the build. The shapes are:
  - `{ capability, scope?, featureFlag? }`. An array of capabilities means any-of. `scope` names the destination, and a `scope` that resolves to `null` denies every role.
  - `{ byMethod: { GET: {...}, POST: {...} }, featureFlag? }`. A method that isn't listed returns 405.
  - `{ session: true }`: any authenticated user; the handler filters rows by the caller's reach.
  - `{ inHandler: '<ticket>' }`: an acknowledged gap. Each one has a matching `AUTHZ_DEBT` row (`src/lib/security/authzDebt.ts`), and a ratchet test keeps the two counts equal, so a gap can be closed but never added.
  - `{ public: '<reason>', detail? }`: deliberately unauthenticated.

  `featureFlag` returning false answers 403 before any RBAC decision. `src/lib/security/accessregistry.test.ts` fails if any file under `src/pages/api/` skips the wrapper or is not a route. Only `[...nextauth].ts` and `bind-session.ts` are exempt.
- **RBAC model:** `src/lib/security/`: `rolemapping.ts` maps Okta groups to `CcRole`, `policy.ts` makes pure decisions on an `AuthzSubject`, `accessregistry.ts` holds the capabilities and destination-scope rules, `accessdefinitions/` holds per-role access levels, and `pageAccessGate.ts` / `useRoleAccess.ts` gate pages.
- **Data access:** `DbClientFactory.getDbClient()` (`src/lib/db/`) always returns the DynamoDB client (`dynamo.ts`). It uses one table from `DYNAMODB_TABLE`, and `DYNAMODB_ENDPOINT` points it at a local endpoint. `DB_TYPE` is read but ignored. When `DB_ENCRYPTION_KEYNAME` is set, the client is wrapped in `EncryptedRepository` (field crypto in `src/lib/security/crypto/`). `MOCK_ENDPOINT_STATUS=true` swaps in mock destinations in non-production builds. The README and the root `docker-compose.yml` still describe MySQL; the code does not use it.
- **Backends:**
  - IZ Gateway Hub over mutual TLS. The client cert comes from `IZG_ENDPOINT_CRT_PATH` / `IZG_ENDPOINT_KEY_PATH` / `IZG_ENDPOINT_PASSCODE`, and the Hub endpoints are a JSON array in `IZG_STATUS_ENDPOINT_URL`. It serves status history, refresh, circuit-breaker reset, and connection tests (`src/lib/connectiontests/`, one class per test type in `impl/`).
  - Jira REST API for change-request tickets (`src/lib/createchangerequestticket.ts`). `POST /api/changerequest/deploy/{id}` reads the ticket's status from Jira on every call (`src/lib/getChangeRequestStatus.ts`, certificate verified, timeout and retries) and deploys only when it equals `JIRA_API_ISSUE_DEPLOY_STATE` (default `Approved`); refusals log `DeployRefused` (alerted) or `DeployUnconfirmed` and change nothing (IGDD-4081).
  - Elasticsearch for console metrics (`src/lib/repositories/ElasticRepository.ts`, server-side only).
  - AWS Secrets Manager for the DB field-encryption key and the API key signing material (`cryptoSupport.ts`, `src/lib/apikeys/jwt.ts`).
- **Request context and logging:** `withMiddleware` stores per-request identity, including the role that granted access (`grantedBy`), in AsyncLocalStorage (`src/lib/Context.ts`, `requestContext.ts`). The winston/ECS logger (root `logger.ts`) reads it for audit attribution. Edge middleware cannot use either.
- **API docs:** the `/api-doc` page renders Swagger UI from `/api/swaggerjson`, which serves `generated/api-doc-spec.json`. The spec is built at `prebuild` because the runtime image does not ship `src/`.

## CI / deploy

- `deploy.yml` runs on push **and pull requests** to `develop` and `hotfix/**` (a hotfix deploys to dev the same way), skipping changes that touch only other workflow files. It runs `npm ci`, then `code-quality-check`, then the release and scan script tests (`test:release-validation`, `test:scan-workflow`), then a Docker build pushed to ECR, then a forced ECS redeploy of the dev service. The Jest step is commented out.
- `release.yml` / `hotfix.yml` (manual) call `_release_common.yml`, which creates the release branch and release notes and sets the version, then runs `code-quality-check`, `npm test` (`continue-on-error`), and `npm audit --audit-level=high`, then pushes the image.
- `security-updates.yml` runs daily. It applies minor-version bumps (`ncu --target minor`) and adds or prunes `overrides` using `@izgateway/dependency-scripts`, then runs `code-quality-check`, Jest (non-blocking), and `npm run build`. It merges its own PR once the checks pass (see `.github/workflows/README.md`).
- `playwright-nightly.yml` runs on weekdays. It starts the dev Hub and console, plus the test Hub if a schedule has parked it (the Test-type rows come from it). It waits until the Hubs have had 15 minutes to check destination status, allows the runner to reach the console for the run, then runs the e2e suite followed by the RBAC matrix (report-only). It stops what it started, and reports failures to Jira.
- `scan-ecr-image.yml` reports Inspector2 findings for an image tag. `gitleaks.yml` and `create-image.yml` are manual. `copilot-setup-steps.yml` installs the OpenSpec CLI for the Copilot agent.

## Dependency, CVE & deprecation notes

The goal is zero `npm warn deprecated` on a fresh `npm install`, and the lockfile currently has none. The `overrides` block changes often, because the daily security workflow adds and removes entries. Check `package.json` and `package-lock.json` before you rely on a version listed here.

- **uuid (GHSA-w5hq-g745-h8pq):** next-auth@4 depends on `uuid@^11`. The override `uuid: npm:@izgateway/uuid-cjs@^14.0.0` (a CommonJS build of uuid 14) routes every `uuid` require to it and clears the finding (`openspec/specs/uuid-override/`). Removing it brings the CVE back.
- **next-auth@4** is in maintenance mode. Moving to v5 is a separate change.
- **@xmldom/xmldom:** a direct dependency (`^0.9.12`), used by the CONNECTIVITY, QBP, and WSDL connection tests.
- **glob:** the maintainer deprecates every older major once a newer one ships (10, 11, and 13 are all flagged now). The override pins `glob` to exactly `14.0.9` for every consumer: jest 30 asks for `^13`, test-exclude for `^10`, swagger-jsdoc for `11.1.0`, and rimraf for `^14`. glob 14 keeps the v9+ API and supports Node 18, 20, and 22+. If 14 is deprecated, move the pin to the next release that isn't, then check that `npm test`, `npm run build`, and rimraf still work.
- `@axe-core/react` is the a11y checker (`src/pages/_app.tsx`). Don't add `react-axe`.
- **jest 30:** `ts-jest@29.4.x` is compatible (its peer range accepts jest `^29 || ^30`). **rimraf `^6.1`** depends on `glob@^14`, which matches the pin.
- **Swagger:** `swagger-jsdoc@6.3.0` comes in through `next-swagger-doc@0.5.0` and uses `@apidevtools/swagger-parser@12.1.0` (ajv-based). `lodash.get`, `lodash.isequal`, and `z-schema` are gone without any override.
- **commitlint 21** uses `@conventional-changelog/git-client` (no deprecated `git-raw-commits`). It requires Node 22.12 or later.
- **jsdom:** the security tooling overrides it to `^28.1.0` (jest-environment-jsdom asks for `^26`). That pulls `html-encoding-sniffer@6` → ESM-only `@exodus/bytes`, which works only on Node 22.12+ (native `require(esm)`). On older Node every jsdom suite fails with `ERR_REQUIRE_ESM`.
- **React 19 and MUI v9 (IGDD upgrade):** `@mui/base` is gone (it came from `@mui/lab@5` and `@mui/x-date-pickers@6`). `@mui/material`, `@mui/icons-material`, `@mui/x-data-grid`, and `@mui/x-date-pickers` move together, so bump them as a set. `@mui/lab` has only a beta for v9, so it is pinned exactly. swagger-ui-react still declares React 18 peers for `react-debounce-input` and `react-inspector`, so `overrides` raises `react-inspector` to `^9` and points the `react-debounce-input` React peer at the root `react`. Drop these overrides once swagger-ui-react ships React 19 peers.
- **MUI v9 rules:** system props (`justifyContent`, `paddingLeft`, `display`, and so on) are no longer accepted on `Box`, `Typography`, `Stack`, and similar, so write them in `sx`. The v7-deprecated props (`InputProps`, `PaperProps`, `TransitionComponent`, `FormHelperTextProps`, `componentsProps`) are removed: use `slotProps` and `slots`. MUI X data-grid panels take no `sx` or `anchorEl`: style them with `styled(GridPanel)` passed as `slots.panel`, and use `slotProps.panel.target` to anchor. Alert theme overrides use `styleOverrides.root` (there is no `filledSuccess` key). `react-to-print` v3 is the `useReactToPrint({ contentRef })` hook. MUI's codemods (`npx @mui/codemod v9.0.0/system-props`, `deprecations/all`) cover most of this.

## Testing

- **Jest** uses `jest.config.js` (via `next/jest`, jsdom by default, `e2e/` ignored). `jest.setup.js` loads jest-dom and sets `FEATURE_API_KEY_MANAGEMENT_ENABLED=true` for the whole run. Unit tests sit next to their code as `*.test.ts(x)` under `src/lib/` and `src/components/`. Route and page tests go in `src/__tests__/`.
- **Known failures:** a full Jest run on Node 24 is not green. These suites fail today:
  - `dynamo.integration`, `DbCrypto`, and both `cryptoSupport` tests fail to load with "Must use import to load ES Module", because the jsdom environment resolves `@aws-sdk/core`'s ESM browser build.
  - Several component suites fail (ConnectionTable, EditConnection, MetricCard, TestConnection).
  - `scripts/tests/security-updates.test.js` fails.

  This is why `deploy.yml` skips Jest and the other workflows run it non-blocking. Compare your results against this list, report any new failure in an area you changed, and update the list when a suite is fixed.
- **Guard tests to keep green:** `src/lib/security/accessregistry.test.ts` (route coverage and the `inHandler` ratchet), `roleMatrixSnapshot.test.ts` (update the snapshot only for an intended role change), and `policy.test.ts`.
- **Playwright:** `playwright.config.ts` runs `e2e/tests/` on Chrome, Firefox, Edge, and WebKit with 1 worker and 2 retries. `playwright.rbac.config.ts` runs `e2e/rbac/` on Chrome only, with no retries. In e2e code, `/api/*` calls need a DPoP proof: use `e2e/helpers/dpopFetch.ts`, which calls fetch inside the signed-in page. A Playwright `request` call with copied cookies is redirected to sign-in.
