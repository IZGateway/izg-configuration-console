/**
 * The Jira status that means a change request is approved for deploy
 * (IGDD-4081). Set `JIRA_API_ISSUE_DEPLOY_STATE` to change it. The deploy route
 * and the console's Deploy button both read it from here, so they cannot
 * disagree.
 */
export const DEFAULT_APPROVED_STATUS = 'Approved'

export const approvedStatusName = (): string => {
  const configured = process.env.JIRA_API_ISSUE_DEPLOY_STATE?.trim()
  // A copied `.env.template` placeholder (`<default is Approved>`) is not a status.
  return configured && !configured.startsWith('<')
    ? configured
    : DEFAULT_APPROVED_STATUS
}
