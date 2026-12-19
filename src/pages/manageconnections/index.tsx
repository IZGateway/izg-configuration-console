/* eslint-disable @typescript-eslint/no-explicit-any */
import * as React from 'react'
import ConnectionsTable from '../../components/ConnectionTable'
import ErrorBoundary from '../../components/ErrorBoundary'
import Container from '../../components/Container'
import { useEffect, useState, useContext } from 'react'
import CustomSnackbar from '../../components/SnackBar'
import CombinedContext from '../../contexts/app'
import { InferGetServerSidePropsType } from 'next'
import AppHeaderBar from '../../components/AppHeader'
import AccessDenied from '../../components/AccessDenied'
import VerificationFailed from '../../components/VerificationFailed'
import { withPageAccess } from '../../lib/security/pageAccessGate'
import DbClientFactory from '../../lib/db/DbClientFactory'
import { Destination } from '../../lib/type/Destination'
import {
  hasActiveMaintenance,
  hasFutureMaintenance,
} from '../../lib/utils/endpointmaintainance'
import { fetchEndpointStatus } from '../../lib/services/fetchEndpointStatus'
const Manage = (
  props: InferGetServerSidePropsType<typeof getServerSideProps>
) => {
  const { alert, setAlert } = useContext(CombinedContext)
  const [showSnackbar, setShowSnackbar] = useState(false)

  useEffect(() => {
    setShowSnackbar(!!alert.level)
  }, [alert])

  const handleClose = () => {
    setShowSnackbar(false)
    setAlert({
      level: '',
      jurisdiction: '',
      dest_type: '',
      message: '',
    })
  }

  if (props.accessDenied) return <AccessDenied title="Manage Connections" />

  if (props.verificationFailed) return <VerificationFailed title="Manage Connections" />

  return (
    <Container title="Manage Connections">
      <AppHeaderBar open />
      <ErrorBoundary>
        <ConnectionsTable data={props.data} />
        <CustomSnackbar
          open={showSnackbar}
          severity={alert.level}
          message={alert.message}
          onClose={handleClose}
          autoHideDuration={alert.persistent ? null : undefined}
        />
      </ErrorBoundary>
    </Container>
  )
}

Manage.showFooter = true

export default Manage

// Migrated from a hand-rolled gate to the shared one (IGDD-3472). It already
// checked the right capability — `canViewConnections`, the same flag
// PAGE_ENTRY names — but it answered with `redirect: { destination: '/' }`,
// so a role without it (Sender Operations) was bounced to the landing page
// with no explanation and no audit event. The capability check is unchanged;
// only the outcome is.
export const getServerSideProps = withPageAccess<
  'manageconnections',
  { data: unknown[] }
>('manageconnections', async (context, requestContext) => {
  const session = requestContext.session

  const endpointStatuses = await fetchEndpointStatus(
    session.user.roles,
    session.user.jurisdictions
  )

  const endpoints = await Promise.all(
    endpointStatuses.map(async (endpoint) => {
      const dbClient = await DbClientFactory.getDbClient()
      const destination = await dbClient.fetchDestination(
        endpoint.destId,
        endpoint.destTypeId
      )
      const destinationChangeRequest =
        await dbClient.fetchDestinationChangeRequestByDestIdAndDestType(
          endpoint.destId,
          endpoint.destTypeId
        )

      return {
        ...endpoint,
        // Hub's statushistory destUri is a polling cache that lags behind
        // the destination record until the next scheduled status check
        // (IGDD-2126); the destination record is updated synchronously on
        // deploy, so prefer it when available.
        destUri: destination?.destUri ?? endpoint.destUri,
        hasChangeRequest: !!destinationChangeRequest,
        hasActiveDraft: destinationChangeRequest?.jiraId === null,
        hasActiveMaintenance: hasActiveMaintenance(
          destination?.maintStart,
          destination?.maintEnd
        ),
        hasFutureMaintenance: hasFutureMaintenance(
          destination?.maintStart,
          destination?.maintEnd
        ),
        maintenanceValues: getMaintenanceValues(destination),
      }
    })
  )

  return { props: { data: endpoints } }
})

const getMaintenanceValues = (destination: Destination | null) => ({
  maint_start: destination?.maintStart?.toISOString() || null,
  maint_end: destination?.maintEnd?.toISOString() || null,
})
