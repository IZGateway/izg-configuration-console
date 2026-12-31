import React from 'react'
import { InferGetServerSidePropsType } from 'next'
import Container from '../../components/Container'
import ErrorBoundary from '../../components/ErrorBoundary'
import AppHeaderBar from '../../components/AppHeader'
import AccessDenied from '../../components/AccessDenied'
import DestinationDetailsView, {
  DesignTabs,
  DesignView,
} from '../../components/DestinationDetails'
import { withPageAccess } from '../../lib/security/pageAccessGate'
import DbClientFactory from '../../lib/db/DbClientFactory'
import { subjectOf } from '../../lib/security/authzsubject'
import { hasGlobalTenancy } from '../../lib/security/policy'
import {
  DestinationDetails,
  toDestinationDetails,
} from '../../lib/type/DestinationDetails'

const DestinationDetailsPage = (
  props: InferGetServerSidePropsType<typeof getServerSideProps>
) => {
  // Design 1 (the cards) opens first. The tabs live in the app bar.
  const [view, setView] = React.useState<DesignView>('all')

  if (props.accessDenied) return <AccessDenied title="Destination Details" />

  return (
    <Container title="Destination Details">
      <AppHeaderBar open>
        <DesignTabs value={view} onChange={setView} />
      </AppHeaderBar>
      <ErrorBoundary>
        <DestinationDetailsView
          destinations={props.destinations}
          view={view}
        />
      </ErrorBoundary>
    </Container>
  )
}

DestinationDetailsPage.showFooter = true

export default DestinationDetailsPage

// IGDD-4136. Gated on destinationdetails.canViewDestinationDetails. Reads the
// DB directly, like onboarding, and row-scopes by the caller's reach, so a role
// that is ever granted the flag without global reach still sees only its own
// destinations. Only the five displayed values are put in the props.
export const getServerSideProps = withPageAccess<
  'destinationdetails',
  { destinations: DestinationDetails[] }
>('destinationdetails', async (_context, requestContext) => {
  const subject = subjectOf(requestContext.session)
  const dbClient = await DbClientFactory.getDbClient()
  const destinations = await dbClient.fetchLoggedInUsersDestinations(
    hasGlobalTenancy(subject),
    subject.jurisdictions
  )

  return {
    props: {
      destinations: destinations
        .map(toDestinationDetails)
        .sort(
          (a, b) =>
            a.destId.localeCompare(b.destId) || a.destTypeId - b.destTypeId
        ),
    },
  }
})
