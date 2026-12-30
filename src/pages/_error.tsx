import { Box, Typography, Button, List, ListItem } from '@mui/material'
import generalError from '../public/IZG_GeneralError_Graphic.png'
import Image from 'next/image'
import { useRouter } from 'next/router'

const ErrorPage = () => {
  const router = useRouter()

  const refreshPage = () => {
    router.reload()
  }

  return (
    <Box
      sx={{
        justifyContent: 'center',
        paddingLeft: 10,
        paddingTop: 10,
      }}
    >
      <Typography
        variant="h1"
        sx={{
          display: 'flex',
          flexGrow: 1,
          fontWeight: '700',
          lineHeight: 'auto',

          width: {
            xs: '6em',
            sm: '8em',
            md: '8em',
            lg: '10em',
            xl: '12em',
          },

          fontSize: {
            xs: '2rem',
            sm: '3rem',
            md: '4rem',
            lg: '4rem',
            xl: '4rem',
          },
        }}
      >
        Oh No! We ran into a problem...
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
        Here&apos;s some tips to help you out.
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
        <ListItem sx={{ display: 'list-item' }}>
          Try reloading the page.
        </ListItem>
        <ListItem sx={{ display: 'list-item' }}>
          Use the navigation on the left hand side to move to a different page.
        </ListItem>
        <ListItem sx={{ display: 'list-item' }}>
          If error still occurs, please contact help desk.
        </ListItem>
      </List>
      <Button
        target="_blank"
        href="https://support.izgateway.org/plugins/servlet/desk/site/izg"
        variant="contained"
        color="primary"
        disableElevation
        sx={{
          marginRight: 2,
          marginTop: 2,
          width: '15em',
          borderRadius: '30px',
          textTransform: 'none',
        }}
      >
        Need Help
      </Button>
      <Button
        variant="outlined"
        color="primary"
        sx={{
          marginTop: 2,
          width: '15em',
          borderRadius: '30px',
          textTransform: 'none',
        }}
        onClick={refreshPage}
      >
        Reload
      </Button>
      <Box
        sx={{
          position: {
            md: 'fixed',
          },
          marginTop: {
            xs: '2em',
            sm: '2em',
            md: 'auto',
            lg: 'auto',
            xl: 'auto',
          },
          marginBottom: {
            xs: '-2em',
            sm: '-2em',
            md: 'auto',
            lg: 'auto',
            xl: 'auto',
          },
          right: '-5em',
          bottom: '-1em',
        }}
      >
        <Image
          src={generalError}
          width={600}
          height={500}
          alt="general error image"
        />
      </Box>
    </Box>
  )
}

export default ErrorPage
