import { Box, Typography, Button, List, ListItem } from '@mui/material'
import Image from 'next/image'
import { signOut } from 'next-auth/react'
import generalError from '../public/IZG_GeneralError_Graphic.png'
import type { BindFailure } from '../lib/sessionBinding'

const HELP_DESK_URL = 'https://support.izgateway.org/plugins/servlet/desk/site/izg'

/**
 * Whether signing in again can fix the failure. A new sign-in creates a new
 * session with no key bound, so it clears a key conflict or an ended session.
 * It does not help when the browser cannot keep a key, or when the server
 * cannot re-issue the cookie (for example, too many groups for the size limit).
 */
const SIGN_IN_FIXES: Record<BindFailure, boolean> = {
  key_conflict: true,
  session_ended: true,
  bind_unreachable: true,
  bind_failed: false,
  key_unavailable: false,
}

const DETAIL: Record<BindFailure, string> = {
  key_conflict:
    'This session is already linked to a different security key, for example because the browser storage was cleared.',
  session_ended: 'Your session has ended.',
  bind_unreachable: 'The console could not be reached to secure your session.',
  bind_failed: 'The console could not secure your session.',
  key_unavailable:
    'Your browser could not create or store the security key this console needs.',
}

type Props = { reason: BindFailure }

/**
 * Shown instead of the app when DPoP binding fails (IGDD-4081, review of PR
 * #832). An unbound session cannot make API calls, so rendering the app would
 * only produce failed requests and security alerts.
 */
const SessionBindingFailed = ({ reason }: Props) => {
  const signInFixes = SIGN_IN_FIXES[reason]
  return (
    <Box
      sx={{ justifyContent: 'center', paddingLeft: 10, paddingTop: 10 }}
      data-reason={reason}
    >
      <Typography
        variant="h1"
        sx={{
          display: 'flex',
          flexGrow: 1,
          fontWeight: '700',
          lineHeight: 'auto',
          width: { xs: '6em', sm: '8em', md: '8em', lg: '10em', xl: '12em' },
          fontSize: { xs: '2rem', sm: '3rem', md: '4rem', lg: '4rem', xl: '4rem' },
        }}
      >
        We could not secure your session.
      </Typography>
      <Typography
        variant="h2"
        sx={{
          paddingTop: 2,
          flexGrow: 1,
          display: 'flex',
          fontWeight: '400',
          fontSize: '24px',
          lineHeight: '28px',
        }}
      >
        {DETAIL[reason]}
      </Typography>
      <List
        sx={{
          listStyleType: 'disc',
          fontWeight: '400',
          fontSize: '14px',
          lineHeight: '16px',
          padding: 2,
        }}
      >
        {signInFixes ? (
          <ListItem sx={{ display: 'list-item' }}>
            Sign in again to start a new session.
          </ListItem>
        ) : null}
        {reason === 'key_unavailable' ? (
          <ListItem sx={{ display: 'list-item' }}>
            Use a supported browser in a normal (not private) window, with site
            storage allowed, then sign in again.
          </ListItem>
        ) : null}
        <ListItem sx={{ display: 'list-item' }}>
          {signInFixes
            ? 'If this keeps happening, contact the help desk with the time you tried.'
            : 'Signing in again may not fix this. Contact the help desk with the time you tried.'}
        </ListItem>
      </List>
      <Button
        variant="contained"
        color="primary"
        disableElevation
        onClick={() => signOut({ callbackUrl: '/' })}
        sx={{
          marginRight: 2,
          marginTop: 2,
          width: '15em',
          borderRadius: '30px',
          textTransform: 'none',
        }}
      >
        Sign in again
      </Button>
      <Button
        target="_blank"
        href={HELP_DESK_URL}
        variant="outlined"
        color="primary"
        sx={{
          marginTop: 2,
          width: '15em',
          borderRadius: '30px',
          textTransform: 'none',
        }}
      >
        Need Help
      </Button>
      <Box sx={{ position: { md: 'fixed' }, right: '0', bottom: '0' }}>
        <Image src={generalError} width={600} height={500} alt="" />
      </Box>
    </Box>
  )
}

export default SessionBindingFailed
