import {
  AccessControlPageAccessControl,
  AdminOperationsPageAccessControl,
  ApiDocPageAccessControl,
  ApiKeyManagementPageAccessControl,
  ConsolePageAccessControl,
  DestinationDetailsPageAccessControl,
  EditPageAccessControl,
  ManageConnectionsPageAccessControl,
  OnboardingPageAccessControl,
  TestPageAccessControl,
  ChangeRequestPageAccessControl,
  HistoryPageAccessControl,
} from '../../type/PageAccessControls'

const defaultEditPageAccessControl: EditPageAccessControl = {
  canChangeCredentials: false,
  canCreateChangeRequest: false,
  canApproveChangeRequest: false,
  canSaveDraft: false,
  canResetDraft: false,
  canRunDraftConnectionTest: false,
}

const defaultManageConnectionsPageAccessControl: ManageConnectionsPageAccessControl =
  {
    canViewConnections: false,
    canRunConnectionTest: false,
    canScheduleMaintainance: false,
    canViewHistory: false,
    canEditConnection: false,
    canViewChangeRequest: false,
    canResetCircuitBreaker: false,
  }

const defaultOnboardingPageAccessControl: OnboardingPageAccessControl = {
  canViewOnboarding: false,
  canManageSenders: false,
}

const defaultTestPageAccessControl: TestPageAccessControl = {
  canRunConnectionTest: false,
}

const defaultChangeRequestPageAccessControl: ChangeRequestPageAccessControl = {
  canRunHealthCheck: false,
  canViewJiraTicket: false,
  canRescheduleRequest: false,
  canCancelRequest: false,
  canViewDetails: false,
  canDeployChange: false,
}

const defaultHistoryPageAccessControl: HistoryPageAccessControl = {
  canViewConnectionInfo: false,
  canViewConnectionInfoDetails: false,
  canViewHubStatusHistory: false,
  canViewChangeHistory: false,
}

const defaultApiKeyManagementPageAccessControl: ApiKeyManagementPageAccessControl =
  {
    canListApiKeys: false,
    canCreateApiKey: false,
    canRevokeApiKey: false,
    canRenewApiKey: false,
    canCancelApiKey: false,
  }

const defaultAccessControlPageAccessControl: AccessControlPageAccessControl = {
  canViewAccessControl: false,
  canManageAccessGroups: false,
  canManageDenyList: false,
  canManageAdsFileTypes: false,
}

const defaultAdminOperationsPageAccessControl: AdminOperationsPageAccessControl =
  {
    canViewAdminOperations: false,
    canManagePasswordEncryption: false,
    canResetHubCircuitBreakers: false,
    canRefreshHubDatabase: false,
    canViewDeepHealthCheckDetail: false,
  }

const defaultConsolePageAccessControl: ConsolePageAccessControl = {
  canViewConsole: false,
}

const defaultApiDocPageAccessControl: ApiDocPageAccessControl = {
  canViewApiDoc: false,
}

const defaultDestinationDetailsPageAccessControl: DestinationDetailsPageAccessControl =
  {
    canViewDestinationDetails: false,
  }

export {
  defaultAccessControlPageAccessControl,
  defaultAdminOperationsPageAccessControl,
  defaultApiDocPageAccessControl,
  defaultApiKeyManagementPageAccessControl,
  defaultChangeRequestPageAccessControl,
  defaultConsolePageAccessControl,
  defaultDestinationDetailsPageAccessControl,
  defaultEditPageAccessControl,
  defaultHistoryPageAccessControl,
  defaultManageConnectionsPageAccessControl,
  defaultOnboardingPageAccessControl,
  defaultTestPageAccessControl,
}
