import React from 'react'
import { IconButton, Typography, Box } from '@mui/material'
import ContactSupportOutlinedIcon from '@mui/icons-material/ContactSupportOutlined'
import palette from '../../styles/theme/palette'

import { DROP_SHADOW } from '../../styles/theme/shadows'
const actionButtonStyle = {
  borderRadius: 90,
  background: palette.white,
  boxShadow: DROP_SHADOW,
  width: 50,
  height: 50,
  transition: 'transform 0.15s ease-in-out',
  '&:hover': {
    transform: 'scale3d(1.15, 1.15, 1)',
  },
}
const linkToJira =
  'https://help.izgateway.org/portal/1?createRequest=true&portalId=1&requestTypeId=16'
const RequestSupport = () => {
  return (
    <div>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
        }}
      >
        <IconButton sx={actionButtonStyle} href={linkToJira} target="_blank">
          <ContactSupportOutlinedIcon color="primary" />
        </IconButton>
        <Typography
          align="center"
          sx={{
            fontSize: { xs: '0.8rem', md: '1rem' },
          }}
        >
          Request <br /> Support
        </Typography>
      </Box>
    </div>
  )
}

export default RequestSupport
