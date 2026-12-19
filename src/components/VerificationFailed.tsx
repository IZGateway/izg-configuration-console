import { Box, Link, Typography } from '@mui/material'
import Container from './Container'
import AppHeaderBar from './AppHeader'
import { HELP_DESK_URL } from '../lib/helpDesk'

type VerificationFailedProps = {
  /** Shown in the page chrome. Defaults to a neutral title. */
  title?: string
}

/**
 * Shown in place of a gated page when Okta could not be reached to verify the
 * session (IGDD-4081). Like `AccessDenied` it renders in place, so the URL stays
 * on the requested page and a reload tries again.
 */
const VerificationFailed = ({
  title = 'Verification Failed',
}: VerificationFailedProps) => (
  <Container title={title}>
    <AppHeaderBar open />
    <Box justifyContent="center" paddingLeft={10} paddingTop={10} maxWidth="48em">
      <Typography variant="h2" fontWeight={400} fontSize="24px" lineHeight="32px">
        I&apos;m sorry, we could not verify your login credentials to perform
        this request. If you feel you have reached this message in error, please
        submit a{' '}
        <Link href={HELP_DESK_URL} target="_blank" rel="noopener noreferrer">
          Help Desk ticket
        </Link>{' '}
        or email support@izgateway.org.
      </Typography>
    </Box>
  </Container>
)

export default VerificationFailed
