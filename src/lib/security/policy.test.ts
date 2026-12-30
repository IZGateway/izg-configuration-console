/**
 * @jest-environment node
 */
import accessLevel from './accesslevel'
import type { PageKey } from './accesslevel'
import { ANY_JURISDICTION, can, mergePageAccess, hasGlobalTenancy } from './policy'
import type { JurisdictionScope } from './policy'
import { ROLE_PRECEDENCE, type CcRole } from './rolemapping'
import type { AuthzSubject } from './authzsubject'
import {
  decideCapability,
  PAGE_ENTRY,
  REQUIRES_GLOBAL_TENANCY,
  requiresGlobalTenancy,
  type CapabilityRef,
} from './accessregistry'

const subject = (roles: CcRole[], jurisdictions: string[] = []): AuthzSubject => ({
  roles,
  jurisdictions,
})

describe('policy: single-role behaviour is unchanged', () => {
  it.each<[CcRole, boolean]>([
    // IZG Operations narrowed off apikeys.* entirely (IGDD-3549) — IZG
    // Security is the global role with full access now.
    ['IZG Operations', false],
    ['IZG Security', true],
    ['IZG Support', false],
    // API key management moved from Jurisdiction Operations to Jurisdiction
    // Security (IGDD-3500).
    ['Jurisdiction Security', true],
    ['Jurisdiction Operations', false],
    ['Jurisdiction Support', false],
  ])('%s canListApiKeys === %s', (role, expected) => {
    const s = subject([role], ['az'])
    expect(can(s, 'apikeys', 'canListApiKeys', ANY_JURISDICTION).allowed).toBe(expected)
  })

  it('global roles reach any jurisdiction; scoped roles only their own', () => {
    expect(can(subject(['IZG Security']), 'apikeys', 'canListApiKeys', 'vha').allowed).toBe(true)
    expect(
      can(subject(['Jurisdiction Security'], ['az']), 'apikeys', 'canListApiKeys', 'az').allowed
    ).toBe(true)
    expect(
      can(subject(['Jurisdiction Security'], ['az']), 'apikeys', 'canListApiKeys', 'vha').allowed
    ).toBe(false)
  })
})

describe('policy: THE escalation guard (permission and reach must come from one role)', () => {
  // IZG Support has globalTenancy but no apikeys permissions.
  // Jurisdiction Security has apikeys permissions but is scoped to `az`.
  // Naively unioning the halves would grant listing over EVERY jurisdiction.
  const mixed = subject(['IZG Support', 'Jurisdiction Security'], ['az'])

  it('allows the scoped role only within its own jurisdiction', () => {
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(true)
  })

  it('does NOT let IZG Support global reach carry the other role permission', () => {
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'vha').allowed).toBe(false)
    expect(can(mixed, 'apikeys', 'canRevokeApiKey', 'vha').allowed).toBe(false)
    expect(can(mixed, 'apikeys', 'canCreateApiKey', 'azova').allowed).toBe(false)
  })

  it('attributes the decision to the role that actually granted it', () => {
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'az').grantedBy).toBe(
      'Jurisdiction Security'
    )
  })

  it('IZG Support alone gets nothing on apikeys despite global reach', () => {
    const s = subject(['IZG Support'], ['az'])
    expect(can(s, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(false)
    expect(can(s, 'apikeys', 'canListApiKeys', ANY_JURISDICTION).allowed).toBe(false)
  })
})

describe('policy: prefix matching is exact, never substring', () => {
  // Real data contains both `az` (Arizona) and `azova` (a sender org).
  const arizona = subject(['Jurisdiction Security'], ['az'])

  it('az must not match azova', () => {
    expect(can(arizona, 'apikeys', 'canListApiKeys', 'azova').allowed).toBe(false)
  })

  it('azova must not match az', () => {
    const azova = subject(['Jurisdiction Security'], ['azova'])
    expect(can(azova, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(false)
  })

  it('is case-insensitive on an exact match', () => {
    expect(can(arizona, 'apikeys', 'canListApiKeys', 'AZ').allowed).toBe(true)
  })
})

describe('policy: union grants what neither role alone would', () => {
  it('Jurisdiction Support + Jurisdiction Security gets the latter permissions', () => {
    const s = subject(['Jurisdiction Support', 'Jurisdiction Security'], ['az'])
    expect(can(s, 'apikeys', 'canRevokeApiKey', 'az').allowed).toBe(true)
  })

  it('mergePageAccess ORs flags across held roles', () => {
    const supportOnly = mergePageAccess(subject(['Jurisdiction Support']), 'apikeys')
    expect(supportOnly.canListApiKeys).toBeFalsy()

    const both = mergePageAccess(
      subject(['Jurisdiction Support', 'Jurisdiction Security']),
      'apikeys'
    )
    expect(both.canListApiKeys).toBe(true)
  })
})

describe('policy: Sender Operations is scoped to its own organization', () => {
  const sender = subject(['Sender Operations'], ['vha'])

  it('has full apikeys lifecycle within its own jurisdiction', () => {
    expect(can(sender, 'apikeys', 'canListApiKeys', 'vha').allowed).toBe(true)
    expect(can(sender, 'apikeys', 'canCreateApiKey', 'vha').allowed).toBe(true)
    expect(can(sender, 'apikeys', 'canRevokeApiKey', 'vha').allowed).toBe(true)
    expect(can(sender, 'apikeys', 'canRenewApiKey', 'vha').allowed).toBe(true)
    expect(can(sender, 'apikeys', 'canCancelApiKey', 'vha').allowed).toBe(true)
  })

  it('has no reach outside its own jurisdiction', () => {
    expect(can(sender, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(false)
    expect(can(sender, 'apikeys', 'canListApiKeys', ANY_JURISDICTION).allowed).toBe(true)
  })

  it('has no access to any IIS-only page', () => {
    const access = mergePageAccess(sender, 'manageconnections')
    expect(access.canViewConnections).toBeFalsy()
    expect(mergePageAccess(sender, 'test').canRunConnectionTest).toBeFalsy()
    expect(mergePageAccess(sender, 'changerequest').canViewDetails).toBeFalsy()
    expect(mergePageAccess(sender, 'history').canViewChangeHistory).toBeFalsy()
    expect(mergePageAccess(sender, 'onboarding').canViewOnboarding).toBeFalsy()
  })
})

describe('policy: THE escalation guard generalizes to Sender Operations', () => {
  // Mirrors the IZG Support + Jurisdiction Security case above, but with the
  // sender role as the scoped, permission-granting half.
  const mixed = subject(['IZG Support', 'Sender Operations'], ['vha'])

  it('allows only the sender organization, never every jurisdiction', () => {
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'vha').allowed).toBe(true)
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(false)
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'azova').allowed).toBe(false)
  })

  it('attributes the decision to Sender Operations, not IZG Support', () => {
    expect(can(mixed, 'apikeys', 'canListApiKeys', 'vha').grantedBy).toBe(
      'Sender Operations'
    )
  })
})

describe('policy: union with Sender Operations keeps each role scoped independently', () => {
  it('Jurisdiction Security + Sender Operations reaches both, and only both', () => {
    const s = subject(['Jurisdiction Security', 'Sender Operations'], ['az', 'vha'])
    expect(can(s, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(true)
    expect(can(s, 'apikeys', 'canListApiKeys', 'vha').allowed).toBe(true)
    expect(can(s, 'apikeys', 'canListApiKeys', 'md').allowed).toBe(false)
  })
})

describe('policy: IZG Program gets exactly what the target matrix grants it (IGDD-3547)', () => {
  const program = subject(['IZG Program'], ['az'])

  it('has global reach', () => {
    expect(hasGlobalTenancy(program)).toBe(true)
  })

  it('can view, test and operate on connections, but not edit them', () => {
    const access = mergePageAccess(program, 'manageconnections')
    expect(access.canViewConnections).toBe(true)
    expect(access.canRunConnectionTest).toBe(true)
    expect(access.canScheduleMaintainance).toBe(true)
    expect(access.canResetCircuitBreaker).toBe(true)
    expect(access.canEditConnection).toBeFalsy()
  })

  // Deliberately false despite the matrix showing ✓ on the Manage Connections
  // summary cells: both flags double as the visibility switch for a link into
  // /history and /changerequest, and IZG Program's "History — all view
  // flags" / "Change Request — view details" rows are both "—". Granting the
  // summary flag without the detail-page flag renders a button that always
  // Access-Denies — see the comment in _IZGProgramAccess.ts.
  it('does not get a dead link to History or Change Request from Manage Connections', () => {
    const access = mergePageAccess(program, 'manageconnections')
    expect(access.canViewHistory).toBeFalsy()
    expect(access.canViewChangeRequest).toBeFalsy()
  })

  it('can run the standalone connection test', () => {
    expect(mergePageAccess(program, 'test').canRunConnectionTest).toBe(true)
  })

  it('can view onboarding senders but not manage them', () => {
    const access = mergePageAccess(program, 'onboarding')
    expect(access.canViewOnboarding).toBe(true)
    expect(access.canManageSenders).toBeFalsy()
  })

  it('holds the hub-wide admin reset/refresh capabilities, but not password encryption or admin log search', () => {
    const access = mergePageAccess(program, 'adminoperations')
    expect(access.canViewAdminOperations).toBe(true)
    expect(access.canResetHubCircuitBreakers).toBe(true)
    expect(access.canRefreshHubDatabase).toBe(true)
    expect(access.canManagePasswordEncryption).toBeFalsy()
    expect(mergePageAccess(program, 'console').canViewConsole).toBeFalsy()
  })

  it('has no access to edit, change request, history, apikeys, access control or the API doc', () => {
    expect(mergePageAccess(program, 'edit').canChangeCredentials).toBeFalsy()
    expect(mergePageAccess(program, 'changerequest').canViewDetails).toBeFalsy()
    expect(mergePageAccess(program, 'history').canViewChangeHistory).toBeFalsy()
    expect(mergePageAccess(program, 'apikeys').canListApiKeys).toBeFalsy()
    expect(mergePageAccess(program, 'accesscontrol').canViewAccessControl).toBeFalsy()
    expect(mergePageAccess(program, 'api-doc').canViewApiDoc).toBeFalsy()
  })
})

describe('policy: Jurisdiction Security gets exactly what the target matrix grants it (IGDD-3500)', () => {
  const security = subject(['Jurisdiction Security'], ['az'])

  it('is scoped to its own jurisdictions', () => {
    expect(hasGlobalTenancy(security)).toBe(false)
    expect(can(security, 'apikeys', 'canCreateApiKey', 'az').allowed).toBe(true)
    expect(can(security, 'apikeys', 'canCreateApiKey', 'ma').allowed).toBe(false)
  })

  it('holds the full API key lifecycle within its own jurisdiction', () => {
    for (const capability of [
      'canListApiKeys',
      'canCreateApiKey',
      'canRevokeApiKey',
      'canRenewApiKey',
      'canCancelApiKey',
    ] as const) {
      expect({ capability, allowed: can(security, 'apikeys', capability, 'az').allowed }).toEqual({
        capability,
        allowed: true,
      })
    }
  })

  // Everything Jurisdiction Operations holds except Admin Log Search, plus
  // approving a change request: compared flag by flag, so a grant added to
  // either role later shows up here as a decision to make.
  it('holds what Jurisdiction Operations does, except Admin Log Search, plus API keys and approve', () => {
    const pages = Object.keys(accessLevel['Jurisdiction Security']).filter(
      (k) => k !== 'globalTenancy'
    ) as PageKey[]
    const differences = pages.flatMap((page) =>
      Object.keys(accessLevel['Jurisdiction Security'][page])
        .filter(
          (flag) =>
            accessLevel['Jurisdiction Security'][page][flag] !==
            accessLevel['Jurisdiction Operations'][page][flag]
        )
        .map((flag) => `${page}.${flag}: ${accessLevel['Jurisdiction Security'][page][flag]}`)
    )
    expect(differences.sort()).toEqual([
      'apikeys.canCancelApiKey: true',
      'apikeys.canCreateApiKey: true',
      'apikeys.canListApiKeys: true',
      'apikeys.canRenewApiKey: true',
      'apikeys.canRevokeApiKey: true',
      'console.canViewConsole: false',
      'edit.canApproveChangeRequest: true',
    ])
  })
})

describe('policy: Jurisdiction Operations is narrowed off API keys and approve (IGDD-3500)', () => {
  const operations = subject(['Jurisdiction Operations'], ['az'])

  it('holds no API key capability, not even for its own jurisdiction', () => {
    const access = mergePageAccess(operations, 'apikeys')
    expect(Object.values(access).some(Boolean)).toBe(false)
    expect(can(operations, 'apikeys', 'canCreateApiKey', 'az').allowed).toBe(false)
  })

  it('cannot approve a change request', () => {
    expect(can(operations, 'edit', 'canApproveChangeRequest', 'az').allowed).toBe(false)
  })

  it('keeps everything else it held, including editing connections in its own jurisdiction', () => {
    expect(can(operations, 'edit', 'canChangeCredentials', 'az').allowed).toBe(true)
    expect(can(operations, 'onboarding', 'canManageSenders', 'az').allowed).toBe(true)
    expect(can(operations, 'console', 'canViewConsole', 'az').allowed).toBe(true)
  })
})

describe('policy: API key and approve holders follow the target matrix (IGDD-3500)', () => {
  const holders = (page: PageKey, capability: string) =>
    ROLE_PRECEDENCE.filter(
      (role) => can(subject([role], ['az']), page, capability as never, 'az').allowed
    )

  // Sender Operations keeps its keys until it is retired in code; its Okta
  // group is already gone (IGDD-3600).
  it('only the Security roles and Sender Operations manage API keys', () => {
    expect(holders('apikeys', 'canCreateApiKey')).toEqual([
      'IZG Security',
      'Jurisdiction Security',
      'Sender Operations',
    ])
  })

  it('only the Security roles approve a change request', () => {
    expect(holders('edit', 'canApproveChangeRequest')).toEqual([
      'IZG Security',
      'Jurisdiction Security',
    ])
  })
})

describe('policy: IZG Security holds every capability, everywhere (IGDD-3498)', () => {
  const security = subject(['IZG Security'])

  it('has global reach', () => {
    expect(hasGlobalTenancy(security)).toBe(true)
  })

  // Enumerated from another role's blocks rather than from IZG Security's own,
  // so a flag missing from _IZGSecurityAccess.ts is caught. The block-shape
  // drift test keeps every role's flag set identical.
  const EVERY_CAPABILITY = Object.entries(accessLevel['IZG Operations'])
    .filter(([page]) => page !== 'globalTenancy')
    .flatMap(([page, block]) =>
      Object.keys(block as object).map((capability) => ({ page, capability }))
    )

  it.each(EVERY_CAPABILITY)('holds $page.$capability in any jurisdiction', (ref) => {
    expect(
      can(security, ref.page as PageKey, ref.capability as never, ANY_JURISDICTION).allowed
    ).toBe(true)
    expect(can(security, ref.page as PageKey, ref.capability as never, 'vha').allowed).toBe(true)
  })
})

describe('policy: IZG Support gets the hub-wide corrective actions (IGDD-3498)', () => {
  const support = subject(['IZG Support'], ['az'])

  it('can reach Admin Operations, reset hub circuit breakers and refresh the hub database', () => {
    const access = mergePageAccess(support, 'adminoperations')
    expect(access.canViewAdminOperations).toBe(true)
    expect(access.canResetHubCircuitBreakers).toBe(true)
    expect(access.canRefreshHubDatabase).toBe(true)
  })

  // Target matrix v13: the per-connection reset, maintenance scheduling and
  // the change request's Jira link, for any destination (global reach).
  it.each([
    ['manageconnections', 'canResetCircuitBreaker'],
    ['manageconnections', 'canScheduleMaintainance'],
    ['changerequest', 'canViewJiraTicket'],
  ] as const)('holds %s.%s in any jurisdiction', (page, capability) => {
    for (const jurisdiction of ['az', 'ny', ANY_JURISDICTION] as JurisdictionScope[]) {
      expect({
        jurisdiction,
        allowed: can(support, page, capability as never, jurisdiction).allowed,
      }).toEqual({ jurisdiction, allowed: true })
    }
  })

  it('does not get password encryption, Access Control or the API doc', () => {
    expect(mergePageAccess(support, 'adminoperations').canManagePasswordEncryption).toBeFalsy()
    const accessControl = mergePageAccess(support, 'accesscontrol')
    expect(accessControl.canViewAccessControl).toBeFalsy()
    expect(accessControl.canManageAccessGroups).toBeFalsy()
    expect(accessControl.canManageDenyList).toBeFalsy()
    expect(accessControl.canManageAdsFileTypes).toBeFalsy()
    expect(mergePageAccess(support, 'api-doc').canViewApiDoc).toBeFalsy()
  })
})

describe('policy: deny by default', () => {
  it('no roles denies everything and yields empty page access', () => {
    const none = subject([])
    expect(can(none, 'apikeys', 'canListApiKeys', ANY_JURISDICTION).allowed).toBe(false)
    expect(can(none, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(false)
    expect(mergePageAccess(none, 'apikeys').canListApiKeys).toBeFalsy()
    expect(hasGlobalTenancy(none)).toBe(false)
  })

  it('a scoped role with no jurisdictions reaches nothing', () => {
    const s = subject(['Jurisdiction Security'], [])
    expect(can(s, 'apikeys', 'canListApiKeys', 'az').allowed).toBe(false)
  })
})

describe('policy: Jurisdiction Support resets a connection circuit breaker in its own jurisdictions (IGDD-3853)', () => {
  const support = subject(['Jurisdiction Support'], ['az'])

  it('resets one in its own jurisdiction', () => {
    expect(can(support, 'manageconnections', 'canResetCircuitBreaker', 'az').allowed).toBe(true)
  })

  it('does not reset one in another jurisdiction', () => {
    expect(can(support, 'manageconnections', 'canResetCircuitBreaker', 'ny').allowed).toBe(false)
  })
})

describe('registry drift', () => {
  it('ROLE_PRECEDENCE and the access matrix describe the same role set', () => {
    expect([...ROLE_PRECEDENCE].sort()).toEqual(Object.keys(accessLevel).sort())
  })

  it('every role declares globalTenancy explicitly', () => {
    for (const role of ROLE_PRECEDENCE) {
      expect(typeof accessLevel[role].globalTenancy).toBe('boolean')
    }
  })
})

// ---------------------------------------------------------------------------
// IGDD-3472 — admin page capabilities
// ---------------------------------------------------------------------------

const ADMIN_CAPABILITIES: CapabilityRef[] = [
  { page: 'accesscontrol', capability: 'canViewAccessControl' },
  { page: 'accesscontrol', capability: 'canManageAccessGroups' },
  { page: 'accesscontrol', capability: 'canManageDenyList' },
  { page: 'accesscontrol', capability: 'canManageAdsFileTypes' },
  { page: 'adminoperations', capability: 'canViewAdminOperations' },
  { page: 'adminoperations', capability: 'canManagePasswordEncryption' },
  { page: 'adminoperations', capability: 'canResetHubCircuitBreakers' },
  { page: 'adminoperations', capability: 'canRefreshHubDatabase' },
  { page: 'adminoperations', capability: 'canViewDeepHealthCheckDetail' },
  { page: 'console', capability: 'canViewConsole' },
  { page: 'api-doc', capability: 'canViewApiDoc' },
]

// IZG Support left this list in IGDD-3498, when it gained the hub-wide Admin
// Operations capabilities; its admin grants are asserted in their own block.
const NON_OPERATIONS_ROLES: CcRole[] = [
  'Jurisdiction Security',
  'Jurisdiction Operations',
  'Jurisdiction Support',
  'Sender Operations',
]

// The capabilities the target matrix takes from IZG Operations: two in v13
// (IGDD-3498), and the API doc (IGDD-3853).
const NARROWED_FROM_OPERATIONS: CapabilityRef[] = [
  { page: 'accesscontrol', capability: 'canManageAccessGroups' },
  { page: 'adminoperations', capability: 'canManagePasswordEncryption' },
  { page: 'api-doc', capability: 'canViewApiDoc' },
]
const isNarrowed = (ref: CapabilityRef) =>
  NARROWED_FROM_OPERATIONS.some(
    (n) => n.page === ref.page && n.capability === ref.capability
  )

describe('admin capability holders follow the ratified matrix (IGDD-3472, IGDD-3498)', () => {
  // If either table ever needs editing, the change is granting or removing
  // access and must be reviewed as such.
  it.each(ADMIN_CAPABILITIES)('IZG Security holds $page.$capability', (ref) => {
    const s = subject(['IZG Security'])
    expect(can(s, ref.page, ref.capability as never, ANY_JURISDICTION).allowed).toBe(true)
  })

  it.each(ADMIN_CAPABILITIES.filter((ref) => !isNarrowed(ref)))(
    'IZG Operations holds $page.$capability',
    (ref) => {
      const s = subject(['IZG Operations'])
      expect(can(s, ref.page, ref.capability as never, ANY_JURISDICTION).allowed).toBe(
        true
      )
    }
  )

  it.each(NARROWED_FROM_OPERATIONS)(
    'IZG Operations does not hold $page.$capability (target matrix)',
    (ref) => {
      const s = subject(['IZG Operations'])
      expect(can(s, ref.page, ref.capability as never, ANY_JURISDICTION).allowed).toBe(
        false
      )
    }
  )

  it('IZG Operations cannot approve a change request (target matrix v13)', () => {
    const s = subject(['IZG Operations'])
    expect(can(s, 'edit', 'canApproveChangeRequest', ANY_JURISDICTION).allowed).toBe(false)
  })

  it('only IZG Security holds password encryption', () => {
    const holders = ROLE_PRECEDENCE.filter(
      (role) =>
        can(subject([role]), 'adminoperations', 'canManagePasswordEncryption', ANY_JURISDICTION)
          .allowed
    )
    expect(holders).toEqual(['IZG Security'])
  })

  // IGDD-3552: replaced Okta OPERATIONS_GROUP membership (`isAdmin`). IZG
  // Operations keeps it and IZG Security holds every capability. The route
  // skips DPoP, so a wider grant needs that fixed first (see
  // _IZGOperationsAccess.ts).
  it('the deep health check detail is held by IZG Operations and IZG Security only', () => {
    const holders = ROLE_PRECEDENCE.filter(
      (role) =>
        can(subject([role]), 'adminoperations', 'canViewDeepHealthCheckDetail', ANY_JURISDICTION)
          .allowed
    )
    expect(holders.sort()).toEqual(['IZG Operations', 'IZG Security'])
  })

  // console.canViewConsole (Admin Log Search) is the one admin-tier grant
  // these roles hold: own jurisdiction only, Jurisdiction Operations and
  // Jurisdiction Support (IGDD-3474, target matrix v11). Every other admin
  // flag is still checked for every role in the list.
  const CONSOLE_HOLDERS: CcRole[] = [
    'Jurisdiction Operations',
    'Jurisdiction Support',
  ]
  const ADMIN_CAPABILITIES_EXCEPT_CONSOLE = ADMIN_CAPABILITIES.filter(
    (ref) => !(ref.page === 'console' && ref.capability === 'canViewConsole')
  )

  it.each(NON_OPERATIONS_ROLES)('%s holds no new admin capability', (role) => {
    const s = subject([role], ['az'])
    const capabilities = CONSOLE_HOLDERS.includes(role)
      ? ADMIN_CAPABILITIES_EXCEPT_CONSOLE
      : ADMIN_CAPABILITIES
    for (const ref of capabilities) {
      expect(
        can(s, ref.page, ref.capability as never, ANY_JURISDICTION).allowed
      ).toBe(false)
    }
  })

  it('IZG Support holds console.canViewConsole for every jurisdiction (IGDD-3170)', () => {
    const s = subject(['IZG Support'], ['az'])
    expect(
      can(s, 'console', 'canViewConsole', ANY_JURISDICTION).allowed
    ).toBe(true)
    expect(can(s, 'console', 'canViewConsole', 'ma').allowed).toBe(true)
  })

  it.each(['Jurisdiction Operations', 'Jurisdiction Support'] as CcRole[])(
    '%s holds console.canViewConsole for its own jurisdiction only (IGDD-3474)',
    (role) => {
      const s = subject([role], ['az'])
      expect(can(s, 'console', 'canViewConsole', 'az').allowed).toBe(true)
      expect(can(s, 'console', 'canViewConsole', 'AZ').allowed).toBe(true)
      expect(can(s, 'console', 'canViewConsole', 'ma').allowed).toBe(false)
    }
  )
})

describe('IGDD-3472 block-shape drift', () => {
  // Catches a hand-written block with a typo'd flag name. Omitting the `as`
  // assertions restores excess-property checking for a literal, but it cannot
  // catch a flag that is simply absent from one role and present in another.
  const roles = Object.keys(accessLevel) as CcRole[]

  it('every role declares the same set of page keys', () => {
    const reference = Object.keys(accessLevel[roles[0]])
      .filter((k) => k !== 'globalTenancy')
      .sort()
    for (const role of roles) {
      const keys = Object.keys(accessLevel[role])
        .filter((k) => k !== 'globalTenancy')
        .sort()
      expect({ role, keys }).toEqual({ role, keys: reference })
    }
  })

  it('every role declares the same capability set within each page block', () => {
    const pages = Object.keys(accessLevel[roles[0]]).filter(
      (k) => k !== 'globalTenancy'
    ) as PageKey[]
    for (const page of pages) {
      const reference = Object.keys(accessLevel[roles[0]][page]).sort()
      for (const role of roles) {
        const keys = Object.keys(accessLevel[role][page]).sort()
        expect({ role, page, keys }).toEqual({ role, page, keys: reference })
      }
    }
  })
})

describe('IGDD-3472 tenancy invariant on unfiltered data paths', () => {
  // DERIVED from REQUIRES_GLOBAL_TENANCY, never hardcoded: the test and the
  // guard cannot drift, and adding a capability to the set extends the
  // coverage automatically.
  //
  // Do NOT widen this to every admin flag. Only capabilities over an
  // unfiltered data path are invariants; the rest are today's provisional
  // seeds, and a test asserting "adminoperations is false for every scoped
  // role" fails legitimately the first time the ratified matrix grants one.
  // Whoever hits that red build under deadline deletes the test rather than
  // narrowing it, taking the real invariants with it. The set is the line.
  it('no jurisdiction-scoped role holds a guarded capability', () => {
    for (const ref of REQUIRES_GLOBAL_TENANCY) {
      for (const role of Object.keys(accessLevel) as CcRole[]) {
        if (accessLevel[role].globalTenancy) continue
        const held = !!accessLevel[role][ref.page][ref.capability as never]
        expect({ role, ...ref, held }).toEqual({ role, ...ref, held: false })
      }
    }
  })

  // REGRESSION, PR #700. The guard used to be evaluated as two independent
  // questions — `can(subject, …)` for the capability and
  // `hasGlobalTenancy(subject)` for the reach. Both are subject-wide, so that
  // computes `(∃r: holds) ∧ (∃r: global)` and a scoped role holding a guarded
  // capability could borrow reach from any unrelated global role the user also
  // held. That is the leak the guard exists to prevent, reintroduced by the
  // guard itself.
  //
  // No real role can express this today — every holder of a guarded capability
  // is already global — which is exactly why the invariant test above passed
  // throughout and caught nothing. So the tenancy predicate is injected here
  // to model the arrangement the ratified matrix is expected to create.
  describe('the guard is role-local, not subject-wide', () => {
    // Not console.canViewConsole: IGDD-3170 granted that to IZG Support, so it
    // no longer demonstrates two roles each supplying one half.
    // accesscontrol.canViewAccessControl still splits the same way (IZG
    // Operations holds it, IZG Support does not) and is still guarded.
    const GUARDED: CapabilityRef = {
      page: 'accesscontrol',
      capability: 'canViewAccessControl',
    }

    it('denies when the capability and the global reach come from different roles', () => {
      // IZG Operations holds canViewAccessControl; IZG Support does not.
      // Treat only IZG Support as global, so no single role supplies both
      // halves.
      const held = decideCapability(
        subject(['IZG Operations', 'IZG Support']),
        GUARDED,
        (role) => role === 'IZG Support'
      )
      expect(held).toBe(false)
    })

    it('allows when one role supplies both halves', () => {
      const held = decideCapability(
        subject(['IZG Operations', 'IZG Support']),
        GUARDED,
        (role) => role === 'IZG Operations'
      )
      expect(held).toBe(true)
    })

    it('ignores the guard entirely for an unguarded capability', () => {
      // onboarding.canViewOnboarding is not guarded, so a scoped holder passes
      // with no global role anywhere in the subject. /api/organizations depends
      // on this: two scoped roles reach it through this alternative alone.
      const held = decideCapability(
        subject(['Jurisdiction Support'], ['az']),
        { page: 'onboarding', capability: 'canViewOnboarding' },
        () => false
      )
      expect(held).toBe(true)
    })
  })

  it('the guarded set is exactly the capabilities over unfiltered reads', () => {
    // A change to this list is a claim about a data path, so it should be a
    // deliberate edit here as well as in the source.
    expect(
      REQUIRES_GLOBAL_TENANCY.map((r) => `${r.page}.${String(r.capability)}`).sort()
    ).toEqual([
      'accesscontrol.canManageAccessGroups',
      'accesscontrol.canManageAdsFileTypes',
      'accesscontrol.canManageDenyList',
      'accesscontrol.canViewAccessControl',
    ])
  })

  it('the guard is evaluated per alternative in an any-of rule', () => {
    // The /api/organizations rule. Its first alternative is guarded;
    // Jurisdiction Support reaches the route through the unguarded ones and
    // must continue to. Applying the strictest guard across the array would
    // break that silently. (console.canViewConsole left the guarded set in
    // IGDD-3474, when the log search moved to a server-filtered data path.)
    const organizationsRule: CapabilityRef[] = [
      { page: 'accesscontrol', capability: 'canViewAccessControl' },
      { page: 'console', capability: 'canViewConsole' },
      { page: 'onboarding', capability: 'canViewOnboarding' },
    ]
    const scoped = subject(['Jurisdiction Support'], ['az'])

    const satisfies = (ref: CapabilityRef) =>
      can(scoped, ref.page, ref.capability as never, ANY_JURISDICTION).allowed &&
      (!requiresGlobalTenancy(ref) || hasGlobalTenancy(scoped))

    expect(organizationsRule.some(satisfies)).toBe(true)
    // ...and only via the unguarded alternatives.
    expect(satisfies(organizationsRule[0])).toBe(false)
    expect(satisfies(organizationsRule[1])).toBe(true)
    expect(satisfies(organizationsRule[2])).toBe(true)
  })
})

describe('IGDD-3472 extension contract: a role is data, not code', () => {
  // The design claims adding a role with one narrow capability requires no
  // edit to any enforcement function. The compiler already covers the
  // completeness half (PageControls is a required-key type). This covers the
  // isolation half: holding one capability must not confer any other.
  it('a synthetic role holding exactly one capability gets that one and nothing else', () => {
    const ONE: CapabilityRef = {
      page: 'adminoperations',
      capability: 'canRefreshHubDatabase',
    }
    // Built from the matrix's own shape with every flag forced false, rather
    // than cloning an existing role: cloning inherits whatever that role
    // happens to hold, which makes "and nothing else" vacuous.
    const synthetic = JSON.parse(JSON.stringify(accessLevel['Sender Operations']))
    synthetic.globalTenancy = true
    for (const key of Object.keys(synthetic)) {
      if (key === 'globalTenancy') continue
      for (const flag of Object.keys(synthetic[key])) {
        synthetic[key][flag] = false
      }
    }
    synthetic[ONE.page][ONE.capability] = true

    const ROLE = 'Synthetic Narrow Role'
    ;(accessLevel as Record<string, unknown>)[ROLE] = synthetic
    try {
      const s = subject([ROLE as CcRole])
      expect(can(s, ONE.page, ONE.capability as never, ANY_JURISDICTION).allowed).toBe(
        true
      )

      const pages = Object.keys(synthetic).filter(
        (k) => k !== 'globalTenancy'
      ) as PageKey[]
      for (const page of pages) {
        for (const capability of Object.keys(accessLevel[ROLE][page])) {
          if (page === ONE.page && capability === ONE.capability) continue
          expect({
            page,
            capability,
            allowed: can(s, page, capability as never, ANY_JURISDICTION).allowed,
          }).toEqual({ page, capability, allowed: false })
        }
      }
    } finally {
      delete (accessLevel as Record<string, unknown>)[ROLE]
    }
  })
})

describe('IGDD-3472 PAGE_ENTRY', () => {
  it('names a capability that exists on every page block it points at', () => {
    for (const [page, capability] of Object.entries(PAGE_ENTRY)) {
      for (const role of Object.keys(accessLevel) as CcRole[]) {
        expect({
          page,
          capability,
          present: capability in accessLevel[role][page as PageKey],
        }).toEqual({ page, capability, present: true })
      }
    }
  })

  it('covers every page key in the access matrix', () => {
    const matrixPages = Object.keys(accessLevel['IZG Operations'])
      .filter((k) => k !== 'globalTenancy')
      .sort()
    expect(Object.keys(PAGE_ENTRY).sort()).toEqual(matrixPages)
  })
})

describe('policy: Destination Details page (IGDD-4136)', () => {
  const HOLDERS: CcRole[] = [
    'IZG Security',
    'IZG Operations',
    'IZG Support',
    'IZG Program',
  ]

  it.each(ROLE_PRECEDENCE)('%s holds canViewDestinationDetails only if IZG-tier', (role) => {
    expect(
      mergePageAccess(subject([role], ['az']), 'destinationdetails')
        .canViewDestinationDetails
    ).toBe(HOLDERS.includes(role))
  })
})
