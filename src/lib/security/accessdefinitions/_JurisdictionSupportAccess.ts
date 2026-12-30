import {
  ApiKeyManagementPageAccessControl,
  ManageConnectionsPageAccessControl,
  OnboardingPageAccessControl,
  TestPageAccessControl,
  EditPageAccessControl,
  ChangeRequestPageAccessControl,
  HistoryPageAccessControl,
} from '../../type/PageAccessControls'
import {
  defaultAccessControlPageAccessControl,
  defaultAdminOperationsPageAccessControl,
  defaultApiDocPageAccessControl,
  defaultApiKeyManagementPageAccessControl,
  defaultConsolePageAccessControl,
  defaultDestinationDetailsPageAccessControl,
  defaultManageConnectionsPageAccessControl,
  defaultOnboardingPageAccessControl,
  defaultTestPageAccessControl,
  defaultEditPageAccessControl,
  defaultChangeRequestPageAccessControl,
  defaultHistoryPageAccessControl,
} from './defaultaccesslevels'
import { RoleAccess } from '../accesslevel'

const JurisdictionSupportAccess: RoleAccess = {
  // Scoped to the jurisdictions in the user's Okta `jurisdictions` claim.
  globalTenancy: false,
  manageconnections: {
    ...defaultManageConnectionsPageAccessControl,
    canViewConnections: true,
    canRunConnectionTest: true,
    canViewHistory: true,
    canViewChangeRequest: true,
    // Target matrix (v15): "Manage Connections — reset circuit breaker"
    // grants Jurisdiction Support, for its own jurisdictions only: the reset
    // route decides this capability and the destination together (IGDD-3853).
    canResetCircuitBreaker: true,
  } as ManageConnectionsPageAccessControl,
  test: {
    ...defaultTestPageAccessControl,
    canRunConnectionTest: true,
  } as TestPageAccessControl,
  edit: {
    ...defaultEditPageAccessControl,
  } as EditPageAccessControl,
  changerequest: {
    ...defaultChangeRequestPageAccessControl,
    canRunHealthCheck: true,
    canViewDetails: true,
  } as ChangeRequestPageAccessControl,
  history: {
    ...defaultHistoryPageAccessControl,
    canViewChangeHistory: true,
    canViewConnectionInfo: true,
    canViewConnectionInfoDetails: true,
    canViewHubStatusHistory: true,
  } as HistoryPageAccessControl,
  apikeys: {
    ...defaultApiKeyManagementPageAccessControl,
  } as ApiKeyManagementPageAccessControl,
  onboarding: {
    ...defaultOnboardingPageAccessControl,
    canViewOnboarding: true,
  } as OnboardingPageAccessControl,

  // The four admin blocks below carry no `as` assertion, deliberately: an
  // assertion permits excess properties, so a typo'd flag name would
  // type-check and then be `false` forever. The `RoleAccess` annotation on the
  // parent already types each property and restores excess-property checking.

  // [PROVISIONAL — IGDD-3472] accesscontrol, adminoperations and api-doc are
  // denied outright. Spreading the all-false defaults and adding nothing is
  // what makes that deny deliberate rather than incidental.
  accesscontrol: {
    ...defaultAccessControlPageAccessControl,
  },
  adminoperations: {
    ...defaultAdminOperationsPageAccessControl,
  },
  // [IGDD-3474] Admin Log Search (/console), own jurisdiction only — target
  // matrix v11. Safe for a scoped role because /api/console/metrics builds the
  // query server-side and checks reach on the selected destination per role.
  console: {
    ...defaultConsolePageAccessControl,
    canViewConsole: true,
  },
  'api-doc': {
    ...defaultApiDocPageAccessControl,
  },
  // IGDD-4136: PM page of IIS technical values. Granted to the IZG-tier roles
  // that see every destination; jurisdiction and sender roles are denied.
  destinationdetails: {
    ...defaultDestinationDetailsPageAccessControl,
  },
}

export default JurisdictionSupportAccess
