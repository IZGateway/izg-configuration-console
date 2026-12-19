/**
 * @jest-environment node
 */
import fs from 'fs'
import path from 'path'
import {
  PAGE_ENTRY,
  ROUTE_ENTRY,
  REQUIRES_DESTINATION_SCOPE,
  derivePageKey,
  entryCapabilityOf,
} from './accessregistry'
import { AUTHZ_DEBT } from './authzDebt'
import { ROUTE_AUTHZ, type RouteAuthz, type RouteKey } from './routeAuthz'

/**
 * The coverage tests. **These, not the compiler, are the guarantee.**
 *
 * TypeScript has no view of the filesystem-as-router: nothing in the type
 * system can force a newly added `src/pages/foo.tsx` — or a new
 * `src/pages/api/foo.ts` — to call anything at all. Two files bypassed
 * `withMiddleware` entirely before IGDD-3472, which is exactly the shape the
 * next one will take.
 *
 * The required route key is a second, sharper layer on top: once a file
 * *does* call the wrapper, forgetting the key — or naming one with no row in
 * `ROUTE_AUTHZ` — is a compile error. It is a refinement of these tests, not a
 * replacement for them.
 *
 * Both walk the tree with **static source regex, not dynamic import** —
 * importing a page or route would pull in `DbClientFactory` and need the full
 * mock stack — and normalize with `path.posix`, since this repo is developed
 * on Windows and built in Alpine. The route policy itself is read from
 * `routeAuthz.ts` by plain import: that module defines only data and `scope`
 * extractors, and nothing here calls an extractor (IGDD-3553).
 */

const SRC = path.join(process.cwd(), 'src')
const PAGES = path.join(SRC, 'pages')
const API = path.join(PAGES, 'api')

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full, exts))
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full)
  }
  return out
}

/** Repo-relative, forward-slashed, so assertions read the same on both OSes. */
const relPosix = (file: string) =>
  path.relative(process.cwd(), file).split(path.sep).join(path.posix.sep)

/** `src/pages/accesscontrol/index.tsx` -> `accesscontrol`; `404.tsx` -> `404`. */
function pageKeyOf(file: string): string {
  const rel = path.relative(PAGES, file).split(path.sep).join(path.posix.sep)
  const route = '/' + rel.replace(/\.tsx?$/, '').replace(/\/index$/, '')
  return derivePageKey(route)
}

const debtSubjects = (kind: string) =>
  AUTHZ_DEBT.filter((d) => d.kind === kind).map((d) => d.subject)

describe('entryCapabilityOf (IGDD-3498)', () => {
  it('defaults to PAGE_ENTRY', () => {
    expect(entryCapabilityOf('adminoperations')).toEqual({
      page: 'adminoperations',
      capability: 'canViewAdminOperations',
    })
  })

  it('no ROUTE_ENTRY key shadows a PAGE_ENTRY key', () => {
    const shadowed = Object.keys(ROUTE_ENTRY).filter((key) => key in PAGE_ENTRY)
    expect(shadowed).toEqual([])
  })
})

describe('derivePageKey matches every declared page key', () => {
  // This is why the api-doc page key is 'api-doc' and not 'apidoc': the
  // invariant "page key === key derived from that page's route" holds with no
  // exceptions, so a denial event's page field is always the matrix key.
  it.each([...Object.keys(PAGE_ENTRY), ...Object.keys(ROUTE_ENTRY)])(
    '/%s derives to itself',
    (key) => {
      expect(derivePageKey('/' + key)).toBe(key)
    }
  )

  it('strips dynamic segments', () => {
    expect(derivePageKey('/changerequest/[...slug]')).toBe('changerequest')
    expect(derivePageKey('/edit/[...slug]')).toBe('edit')
  })

  it('derives a distinct, non-collapsed key for every page on disk', () => {
    // `derivePageKey` deletes every slash rather than taking the first path
    // segment, so a future nested page at `/access/control` would derive to
    // `accesscontrol` and silently inherit that page's capability block in
    // `useRoleAccess`'s route-derived form. Raised by review on PR #700.
    //
    // The suggested fix — `pathname.split('/')[1]` — was considered and is
    // worse. A nested route whose collapsed form is not a matrix key today
    // gets `{}` from `mergePageAccess`, i.e. deny-by-default; the first
    // segment would instead hand it the *parent* page's flags. That trades a
    // hypothetical collision for a real widening. So the derivation stays as
    // it is, and this is what makes a collision impossible to add quietly.
    const declared = new Set([
      ...Object.keys(PAGE_ENTRY),
      ...Object.keys(ROUTE_ENTRY),
    ])
    const seen = new Map<string, string>()
    const pages = walk(PAGES, ['.tsx']).filter(
      (f) => !f.startsWith(API + path.sep)
    )

    for (const file of pages) {
      const key = pageKeyOf(file)
      expect({ key, alreadyClaimedBy: seen.get(key) ?? null }).toEqual({
        key,
        alreadyClaimedBy: null,
      })
      seen.set(key, relPosix(file))

      // A page whose derived key IS a matrix (or ROUTE_ENTRY) key must live at that key's own
      // route — never at a nested path that happens to collapse onto it.
      if (!declared.has(key)) continue
      const route =
        '/' +
        path
          .relative(PAGES, file)
          .split(path.sep)
          .join(path.posix.sep)
          .replace(/\.tsx?$/, '')
          .replace(/\/index$/, '')
          .replace(/\/\[.*?\]$/, '')
      expect({ key, route }).toEqual({ key, route: '/' + key })
    }
  })
})

describe('page coverage: an ungated page is a test failure', () => {
  // Deliberately and permanently fine. NOT AUTHZ_DEBT rows — debt is for
  // things that should eventually be zero, and mixing the two is what makes
  // an allowlist read as a clearance.
  const PERMANENTLY_FINE: Record<string, string> = {
    _app: 'framework file, not a route',
    _document: 'framework file, not a route',
    _error: 'framework file, not a route',
    '404': 'framework file, not a route',
    index: 'the landing page, deliberately reachable by any session',
    // `api-doc` used to sit here, on the reasoning that the spec endpoint
    // behind it was gated. That reasoning was wrong — the page embedded the
    // spec in its own static payload and never called the endpoint (PR #700).
    // It is gated with withPageAccess now (IGDD-3550), so needs no entry.
  }

  // Excluding src/pages/api/** matters: without it the .tsx API route is
  // wrongly flagged as an ungated page. That subtree is the next test's.
  const pageFiles = walk(PAGES, ['.tsx']).filter(
    (f) => !f.startsWith(API + path.sep)
  )

  it('accounts for all 17 pages, so a new page cannot appear unnoticed', () => {
    expect(pageFiles.length).toBe(17)
  })

  it.each(pageFiles.map((f) => [relPosix(f), f]))(
    '%s is gated, permanently fine, or declared debt',
    (_rel, file) => {
      const key = pageKeyOf(file as string)
      const src = fs.readFileSync(file as string, 'utf8')
      const accountedFor =
        src.includes('withPageAccess') ||
        key in PERMANENTLY_FINE ||
        debtSubjects('ungated-page').includes(key)
      expect({ key, accountedFor }).toEqual({ key, accountedFor: true })
    }
  )

  it('gating a page and handling the denial are checked separately', () => {
    // Crude, but it closes a real hole: a page can receive accessDenied: true
    // and simply not branch on it, and no other test in this suite would
    // notice while the jsdom environment is broken.
    for (const file of pageFiles) {
      const src = fs.readFileSync(file, 'utf8')
      if (!src.includes('withPageAccess')) continue
      expect({
        file: relPosix(file),
        rendersDenial: src.includes('AccessDenied'),
      }).toEqual({ file: relPosix(file), rendersDenial: true })
    }
  })

  it('every gated page also renders the verification-failed state (IGDD-4081)', () => {
    // withPageAccess answers { verificationFailed: true } when Okta cannot be
    // reached; a page that ignores the prop would render its normal content
    // for an unverified session.
    for (const file of pageFiles) {
      const src = fs.readFileSync(file, 'utf8')
      if (!src.includes('withPageAccess')) continue
      expect({
        file: relPosix(file),
        rendersVerificationFailed:
          src.includes('VerificationFailed') && /verificationFailed/.test(src),
      }).toEqual({ file: relPosix(file), rendersVerificationFailed: true })
    }
  })

  it('every ROUTE_ENTRY route is a page on disk that gates on its own key', () => {
    // A row whose page passes some other key to withPageAccess is dead: the
    // gate would read that key's PAGE_ENTRY instead of the row.
    for (const key of Object.keys(ROUTE_ENTRY)) {
      const file = pageFiles.find((f) => pageKeyOf(f) === key)
      const gatesOnKey =
        !!file &&
        new RegExp(`withPageAccess(<[^>]*>)?\\(\\s*'${key}'`).test(
          fs.readFileSync(file, 'utf8')
        )
      expect({ key, gatesOnKey }).toEqual({ key, gatesOnKey: true })
    }
  })

  it('gates exactly the twelve pages this change is responsible for', () => {
    // manageconnections and apikeys already checked the right capability
    // before this change; what they did on failure was a silent redirect, so
    // they were migrated to the shared gate for the outcome, not the check.
    // edit, history, test, changerequest and testreport were added by
    // protect-connection-pages-and-endpoints (IGDD-3545/3548). api-doc
    // joined in IGDD-3550, once it stopped exporting getStaticProps.
    const gated = pageFiles
      .filter((f) => fs.readFileSync(f, 'utf8').includes('withPageAccess'))
      .map(pageKeyOf)
      .sort()
    expect(gated).toEqual([
      'accesscontrol',
      'adminoperations',
      'api-doc',
      'apikeys',
      'changerequest',
      'console',
      'edit',
      'history',
      'manageconnections',
      'onboarding',
      'test',
      'testreport',
    ])
  })

  it('no page answers an authorization failure with a redirect', () => {
    // The specific regression this guards: a page that checks the right
    // capability and then returns `redirect: { destination: '/' }` is gated,
    // passes every other check here, and still leaves the user with no
    // message and no audit event. Two pages did exactly that.
    //
    // A redirect to the sign-in route is the one legitimate case — that is
    // authentication, not RBAC.
    for (const file of pageFiles) {
      // Strip whole-line comments first. A comment explaining why a redirect
      // was REMOVED still contains the word, and prose is not behaviour.
      const src = fs
        .readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => {
          const t = line.trim()
          return !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*')
        })
        .join('\n')
      // Annotated: `match() || []` infers `RegExpMatchArray | never[]`, and
      // `.filter` over that union types its parameter as `never`.
      const redirects: string[] = src.match(/destination:\s*'([^']+)'/g) ?? []
      const nonAuthRedirects = redirects.filter(
        (r) => !r.includes('/api/auth/signin')
      )
      expect({ file: relPosix(file), nonAuthRedirects }).toEqual({
        file: relPosix(file),
        nonAuthRedirects: [],
      })
    }
  })
})

/**
 * `src/pages/api/accessgroups/index.ts` -> `accessgroups`;
 * `src/pages/api/accessgroups/[sortKey].ts` -> `accessgroups/[sortKey]`.
 * The same normalisation `pageKeyOf` uses, without the page-key collapse: the
 * route key is the route's own path, so it can be derived here with no
 * configuration and compared with the key the file names (IGDD-3553).
 */
function routeKeyOf(file: string): string {
  const rel = path.relative(API, file).split(path.sep).join(path.posix.sep)
  return rel.replace(/\.tsx?$/, '').replace(/\/index$/, '')
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const ROUTE_ROWS = Object.entries(ROUTE_AUTHZ) as Array<[RouteKey, RouteAuthz]>

/** Every `CapabilityRef` a row declares — top-level (any-of included), per method, or `detail` — with whether a `scope` extractor governs it. */
function declaredRefs(
  authz: RouteAuthz
): Array<{ page: string; capability: string; hasScope: boolean }> {
  const ref = (r: { page: string; capability: unknown }, hasScope: boolean) => ({
    page: r.page,
    capability: String(r.capability),
    hasScope,
  })
  if ('capability' in authz) {
    const refs = Array.isArray(authz.capability) ? authz.capability : [authz.capability]
    return refs.map((r) => ref(r, !!authz.scope))
  }
  if ('byMethod' in authz) {
    return Object.values(authz.byMethod)
      .filter((entry) => !('inHandler' in entry))
      .map((entry) => ref(entry as { page: string; capability: unknown }, 'scope' in entry))
  }
  if ('public' in authz && authz.detail) return [ref(authz.detail, false)]
  return []
}

/** How many `{ inHandler }` declarations a row carries, top-level or per method. */
function inHandlerCountOf(authz: RouteAuthz): number {
  if ('inHandler' in authz) return 1
  if ('byMethod' in authz) {
    return Object.values(authz.byMethod).filter((entry) => 'inHandler' in entry).length
  }
  return 0
}

describe('route coverage: a route that bypasses the wrapper is a test failure', () => {
  // The two next-auth routes never call withMiddleware and never should —
  // sign-in must not depend on the authorization stack it bootstraps.
  const NEXT_AUTH = ['src/pages/api/auth/[...nextauth].ts', 'src/pages/api/auth/bind-session.ts']

  // The .tsx half of this glob is not padding: an API route may have a .tsx
  // extension. changerequeststatus/[id].tsx was one, and one of the two files
  // that bypassed the wrapper (replaced by changerequeststatus/[...slug].ts,
  // IGDD-3853). A **/*.ts glob would skip precisely the file this test
  // exists to catch.
  const routeFiles = walk(API, ['.ts', '.tsx'])
  const wrappedRouteFiles = routeFiles.filter((f) => !NEXT_AUTH.includes(relPosix(f)))

  it('enumerates at least the 42 files known at the time of this change', () => {
    // A lower bound, so a future glob change cannot silently empty the test by
    // matching nothing. 40 routes + the 2 next-auth files. It was 39 + 2 when
    // this change was branched; `apikeysaudit/index.ts` and
    // `apikeysaudit/[sortKey].ts` landed on develop in between, declaring
    // nothing at all, and the required RouteAuthz argument is what stopped the
    // build rather than a reviewer noticing. IGDD-3645 then deleted the
    // uncalled `accesscontrol/index.ts` and `filetype/index.ts`.
    expect(routeFiles.length).toBeGreaterThanOrEqual(42)
  })

  // IGDD-3553: a route names its row in ROUTE_AUTHZ, and only its OWN row.
  // `tsc` rejects a missing or unknown key; only this test can reject a real
  // key that belongs to another route — copying a neighbour's key would
  // otherwise silently give this route the neighbour's policy. And a route
  // that called `wrapWithAuthz` would skip the table entirely.
  it.each(routeFiles.map((f) => [relPosix(f), f]))(
    '%s declares its authorization by naming its own ROUTE_AUTHZ row',
    (rel, file) => {
      const src = fs.readFileSync(file as string, 'utf8')
      if (NEXT_AUTH.includes(rel as string)) {
        expect({ rel, declares: src.includes('withMiddleware') }).toEqual({
          rel,
          declares: false,
        })
        return
      }
      const key = routeKeyOf(file as string)
      const ownKey = new RegExp(
        `export default withMiddleware\\(\\s*'${escapeRegExp(key)}'\\s*[,)]`
      )
      expect({
        rel,
        namesOwnKey: ownKey.test(src),
        bypassesTable: src.includes('wrapWithAuthz'),
      }).toEqual({ rel, namesOwnKey: true, bypassesTable: false })
    }
  )

  it('every ROUTE_AUTHZ row belongs to exactly one route file on disk', () => {
    // A stale row (route deleted or renamed) would read as policy for a route
    // that no longer exists; a missing row already fails `tsc` at the route.
    const keysOnDisk = wrappedRouteFiles.map(routeKeyOf).sort()
    expect(new Set(keysOnDisk).size).toBe(keysOnDisk.length)
    expect(Object.keys(ROUTE_AUTHZ).sort()).toEqual(keysOnDisk)
  })

  it('ROUTE_AUTHZ rows are sorted by key, so the table reads like the route tree', () => {
    const keys = Object.keys(ROUTE_AUTHZ)
    expect(keys).toEqual([...keys].sort())
  })

  it('contains only routes — no helpers, types or test files', () => {
    // This is what would have caught the defect where the middleware helper
    // itself sat in the route tree and was routable at
    // /api/api-middleware-helper, resolving without a response. (The DPoP
    // middleware made it unreachable in practice — see the note on the helper
    // itself — but a module in the route tree is one config change away from
    // being served for real.) A "mentions withMiddleware" regex would not have
    // caught it: that file mentioned it on every other line.
    for (const file of routeFiles) {
      const rel = relPosix(file)
      expect({ rel, isTest: rel.includes('.test.') }).toEqual({
        rel,
        isTest: false,
      })
      if (NEXT_AUTH.includes(rel)) continue
      const src = fs.readFileSync(file, 'utf8')
      // Every route's default export is the wrapper applied to a handler.
      expect({ rel, exportsHandler: /export default withMiddleware\(/.test(src) }).toEqual(
        { rel, exportsHandler: true }
      )
    }
  })
})

describe('the acknowledged-gap ratchet', () => {
  // Read from the table, not from route sources (IGDD-3553): the table is
  // where declarations live now, and counting structure rather than the text
  // `inHandler:` cannot be fooled by a comment or a string that mentions it.
  const inHandlerCount = ROUTE_ROWS.reduce((n, [, authz]) => n + inHandlerCountOf(authz), 0)

  it('every { inHandler } in ROUTE_AUTHZ has a debt row naming a ticket', () => {
    // Derived, not a magic number: an { inHandler } cannot be added without a
    // row, and closing one means deleting its row, with no ceiling to
    // remember to decrement.
    //
    // An acknowledged authorization gap may be CLOSED, never ADDED.
    expect(inHandlerCount).toBe(debtSubjects('in-handler').length)
  })

  it('every debt row names a real ticket', () => {
    for (const row of AUTHZ_DEBT) {
      expect({ subject: row.subject, ticket: row.ticket }).toEqual({
        subject: row.subject,
        ticket: expect.stringMatching(/^IGDD-\d+$/),
      })
    }
  })

  it('every in-handler debt row points at a route file that exists, whose row still has an { inHandler }', () => {
    // The second half is what stops a gap being closed in ROUTE_AUTHZ while
    // its debt row stays behind reading as still open.
    for (const subject of debtSubjects('in-handler')) {
      const file = path.join(API, subject)
      const row = (ROUTE_AUTHZ as Record<string, RouteAuthz>)[routeKeyOf(file)]
      expect({
        subject,
        exists: fs.existsSync(file),
        rowHasInHandler: !!row && inHandlerCountOf(row) > 0,
      }).toEqual({ subject, exists: true, rowHasInHandler: true })
    }
  })

  it('every ROUTE_AUTHZ row with an { inHandler } is named by an in-handler debt row', () => {
    // The converse, so the count above cannot balance by two debt rows naming
    // one route while another route's gap has none.
    const debtKeys = new Set(
      debtSubjects('in-handler').map((subject) => routeKeyOf(path.join(API, subject)))
    )
    for (const [key, authz] of ROUTE_ROWS) {
      if (inHandlerCountOf(authz) === 0) continue
      expect({ key, hasDebtRow: debtKeys.has(key) }).toEqual({ key, hasDebtRow: true })
    }
  })

  it('every unwired-flag row names a capability that exists in the matrix', () => {
    // A stale row is worse than no row: it reads as an acknowledged gap for a
    // flag that may since have been wired or renamed.
    const accessLevel = require('./accesslevel').default
    for (const subject of debtSubjects('unwired-flag')) {
      const [page, capability] = subject.split('.')
      const block = accessLevel['IZG Operations'][page]
      expect({
        subject,
        exists: !!block && capability in block,
      }).toEqual({ subject, exists: true })
    }
  })

  it('every unwired-flag row carries an enforcement state', () => {
    // Using the target matrix's own vocabulary, so the code and the spike
    // document can be diffed directly rather than re-audited.
    for (const row of AUTHZ_DEBT.filter((d) => d.kind === 'unwired-flag')) {
      expect({ subject: row.subject, enforcement: row.enforcement }).toEqual({
        subject: row.subject,
        enforcement: expect.stringMatching(
          /^(Enforced|UI-only|Not enforced|Unconfirmed)$/
        ),
      })
    }
  })

  it('no unwired-flag row names a capability a route now declares', () => {
    // IGDD-3472 wires several previously-dead flags via route declarations.
    // A row left behind for one of them would be a false gap.
    //
    // Matched page-qualified, not by bare capability name. Some capability
    // names exist on more than one page block (e.g. `canRunConnectionTest` on
    // both `manageconnections` and `test`), so a bare-name match would
    // false-positive "wired" the moment a route declared the *other* page's
    // identically-named flag, even though this row's own page still had
    // nothing reading it. Every declared shape counts: a single capability,
    // an any-of alternative, a per-method entry, and a public route's `detail`.
    const declared = new Set(
      ROUTE_ROWS.flatMap(([, authz]) => declaredRefs(authz)).map(
        (r) => `${r.page}.${r.capability}`
      )
    )
    for (const subject of debtSubjects('unwired-flag')) {
      expect({ subject, declaredAtARoute: declared.has(subject) }).toEqual({
        subject,
        declaredAtARoute: false,
      })
    }
  })

  it('prints the debt table, so it is visible on every run', () => {
    const byKind = AUTHZ_DEBT.reduce<Record<string, number>>((acc, row) => {
      acc[row.kind] = (acc[row.kind] || 0) + 1
      return acc
    }, {})
    console.log(
      '\nAUTHZ_DEBT (' +
        AUTHZ_DEBT.length +
        ' rows): ' +
        JSON.stringify(byKind) +
        '\n' +
        AUTHZ_DEBT.map(
          (r) =>
            `  [${r.kind}] ${r.subject} — ${r.ticket}` +
            (r.enforcement ? ` (${r.enforcement})` : '')
        ).join('\n')
    )
    expect(AUTHZ_DEBT.length).toBeGreaterThan(0)
  })
})

/**
 * IGDD-3549 — the `hasScope` ratchet (design.md Decision 2).
 *
 * Omitting `scope` on a `REQUIRES_DESTINATION_SCOPE` declaration is now a
 * deliberate, valid choice (capability alone governs — see the doc comment on
 * `REQUIRES_DESTINATION_SCOPE`), not automatically a bug. So this cannot just
 * assert "every declaration has a scope" — `apikeys/index.ts` GET and
 * `apikeysaudit/index.ts` GET intentionally have none, while `domains.ts` and
 * `apikeysaudit/[sortKey].ts` declare the same `canListApiKeys` WITH a scope.
 *
 * Instead: every no-scope declaration of a `REQUIRES_DESTINATION_SCOPE`
 * capability must be named in `NO_SCOPE_ALLOWLIST` below, with a reason. A
 * future route that lands in the any-jurisdiction branch by omission — rather
 * than by deliberate choice — fails this test until someone either adds a
 * `scope` extractor or adds a reasoned allowlist entry, which is exactly the
 * acknowledgment-not-silence pattern `AUTHZ_DEBT` already uses elsewhere in
 * this file.
 *
 * Reads `ROUTE_AUTHZ` directly (IGDD-3553). This used to parse every route
 * file with the TypeScript compiler API, because the declarations were object
 * literals scattered across 40 files and `scope` sits at a different nesting
 * depth for the `byMethod` and top-level forms. With every declaration in one
 * typed table, `declaredRefs` reads the same structure without parsing.
 */
describe('REQUIRES_DESTINATION_SCOPE: a no-scope declaration must be named, not silent (IGDD-3549)', () => {
  const NO_SCOPE_ALLOWLIST: ReadonlyArray<{
    file: string
    page: string
    capability: string
    reason: string
  }> = [
    {
      file: 'src/pages/api/organizations/index.ts',
      page: 'console',
      capability: 'canViewConsole',
      reason:
        'pre-existing any-of alternative with no scope (predates IGDD-3549). Verified safe: ' +
        'every role holding console.canViewConsole also holds onboarding.canViewOnboarding, ' +
        'the unguarded alternative in the same any-of, so this changes which alternative ' +
        "admits a role, never the route's outcome for any role defined today.",
    },
    {
      file: 'src/pages/api/apikeys/index.ts',
      page: 'apikeys',
      capability: 'canListApiKeys',
      reason:
        'lists every jurisdiction the caller reaches; scopeToOwnedJurisdictions ' +
        'row-filters the result after the capability check, same as an unguarded ' +
        'REQUIRES_GLOBAL_TENANCY route but scoped to the caller instead of global',
    },
    {
      file: 'src/pages/api/apikeysaudit/index.ts',
      page: 'apikeys',
      capability: 'canListApiKeys',
      reason: 'same shape as apikeys/index.ts GET, row-filtered after the capability check',
    },
  ]

  const destScoped = new Set(
    REQUIRES_DESTINATION_SCOPE.map((r) => `${r.page}.${r.capability}`)
  )
  const allowed = new Set(
    NO_SCOPE_ALLOWLIST.map((a) => `${a.file}::${a.page}.${a.capability}`)
  )
  /** The repo-relative route file a key names, `.ts` or `.tsx`, flat or `/index`. */
  const fileOfKey = (key: string): string | undefined =>
    walk(API, ['.ts', '.tsx'])
      .filter((f) => routeKeyOf(f) === key)
      .map(relPosix)[0]

  it('every no-scope REQUIRES_DESTINATION_SCOPE declaration is on the allowlist', () => {
    const unnamed: string[] = []
    for (const [key, authz] of ROUTE_ROWS) {
      const rel = fileOfKey(key)
      for (const ref of declaredRefs(authz)) {
        const cap = `${ref.page}.${ref.capability}`
        if (!destScoped.has(cap)) continue
        if (ref.hasScope) continue
        if (allowed.has(`${rel}::${cap}`)) continue
        unnamed.push(`${key} (${rel}) declares ${cap} with no scope and no allowlist entry`)
      }
    }
    expect(unnamed).toEqual([])
  })

  it('every allowlist entry still names a real route that still declares that capability with no scope', () => {
    for (const entry of NO_SCOPE_ALLOWLIST) {
      const full = path.join(process.cwd(), entry.file)
      const exists = fs.existsSync(full)
      const row = (ROUTE_AUTHZ as Record<string, RouteAuthz>)[routeKeyOf(full)]
      const stillNoScope =
        exists &&
        !!row &&
        declaredRefs(row).some(
          (ref) =>
            ref.page === entry.page &&
            ref.capability === entry.capability &&
            !ref.hasScope
        )
      expect({ file: entry.file, exists, stillNoScope }).toEqual({
        file: entry.file,
        exists: true,
        stillNoScope: true,
      })
    }
  })
})
