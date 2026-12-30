import * as React from 'react'
import { Box, Typography } from '@mui/material'
import useSWR from 'swr'
import HealthCheck from './healthCheck'
import ViewChangeRequestTicket from './viewChangeRequestTicket'
import DeployConfirmation from './deployConfirmation'
import DetailsChangeRequest from './detailsChangeRequest'
import MakeChanges from './makeChanges'
import { ChangeRequestPageAccessControl } from '../../lib/type/PageAccessControls'
import useRoleAccess from '../../lib/security/useRoleAccess'
import { DestinationChangeRequest } from '../../lib/type/DestinationChangeRequest'

interface DeployConnectionProps {
  changeRequest: DestinationChangeRequest
  jiraUrl: string
}

interface ChangeRequestStatusData {
  status: string | null
  // The status the server requires before it will deploy (IGDD-4081).
  approvedStatus: string
}

const DeployConnection: React.FC<DeployConnectionProps> = (props) => {
  const { changeRequest } = props
  const accessLevels: ChangeRequestPageAccessControl = useRoleAccess()
  const humanReadableScheduledTime = new Date(changeRequest.scheduledAt)
  const {
    data: changerequestStatusData,
    error: changerequestStatusError,
    isLoading: changerequestStatusLoading,
  } = useSWR<ChangeRequestStatusData>(
    // By destination: the ticket id is not sent to every role that may view
    // the change request, so the server looks the ticket up itself.
    changeRequest
      ? `/api/changerequeststatus/${changeRequest.destType.typeId}/${changeRequest.destId}`
      : null
  )

  if (changerequestStatusError)
    throw new Error(changerequestStatusError.message)
  if (changerequestStatusLoading) return <div>loading...</div>

  const status = changerequestStatusData.status
  const approved = status === changerequestStatusData.approvedStatus

  return (
    <>
      <Box sx={{ marginTop: 4 }}>
        <Typography
          variant="h1"
          id="title-change-request"
          sx={{
            fontWeight: 700,
            fontSize: '32px',
          }}
        >
          {changeRequest.jurisdiction.description} {changeRequest.destType.type}{' '}
          changes requested for {humanReadableScheduledTime.toLocaleString()} ET
        </Typography>
      </Box>
      <Box
        sx={{
          display: 'flex',
          gap: 4,
          alignItems: 'flex-start',
          marginTop: 4,
          flexDirection: { xs: 'column', md: 'row' },
        }}
      >
        <Box sx={{ width: { xs: '100%', md: '40%' } }}>
          {accessLevels.canRunHealthCheck && (
            <HealthCheck
              destId={changeRequest.destId}
              destTypeId={changeRequest.destType.typeId}
            />
          )}
          {accessLevels.canDeployChange &&
            approved && (
              <DeployConfirmation {...changeRequest} />
            )}
          <ViewChangeRequestTicket
            changeScheduledAt={changeRequest.scheduledAt}
            status={status}
            jiraUrl={props.jiraUrl}
            jiraId={changeRequest.jiraId}
          />
          {/* The card carries two independently-granted actions, so it shows
              when EITHER is held and each button gates on its own flag. It
              used to show on canRescheduleRequest alone, which also decided
              whether Cancel appeared. */}
          {!approved &&
            (accessLevels.canRescheduleRequest ||
              accessLevels.canCancelRequest) && (
              <MakeChanges
                {...changeRequest}
                canRescheduleRequest={!!accessLevels.canRescheduleRequest}
                canCancelRequest={!!accessLevels.canCancelRequest}
              />
            )}
        </Box>
        <Box sx={{ width: { xs: '100%', md: '60%' } }}>
          {accessLevels.canViewDetails && (
            <DetailsChangeRequest changeRequestData={changeRequest} />
          )}
        </Box>
      </Box>
    </>
  )
}

export default DeployConnection
