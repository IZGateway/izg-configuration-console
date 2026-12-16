import React from 'react'
import { Typography, Box } from '@mui/material'
import CheckIcon from '@mui/icons-material/Check'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined'
import palette from '../../styles/theme/palette'

interface statusProps {
  isConnected: boolean
  color: boolean
}

const Status = (props: statusProps) => {
  if (props.color) {
    return (
      <Typography
        gutterBottom
        variant="body1"
        sx={{ color: palette.greyDarkTypography }}
        component="div"
      >
        {!props.isConnected ? (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography component="div">Not Connected</Typography>
            <ErrorOutlineIcon fontSize="small" sx={{ marginLeft: 0.5 }} />
          </Box>
        ) : (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography component="div">Connected</Typography>
            <CheckIcon fontSize="small" sx={{ marginLeft: 0.5 }} />
          </Box>
        )}
      </Typography>
    )
  } else {
    return (
      <Typography gutterBottom variant="body1" component="div">
        {!props.isConnected ? (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography>Not Connected</Typography>
            <ErrorOutlineIcon fontSize="small" sx={{ marginLeft: 0.5 }} />
          </Box>
        ) : (
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography>Connected</Typography>
            <CheckIcon fontSize="small" sx={{ marginLeft: 0.5 }} />
          </Box>
        )}
      </Typography>
    )
  }
}

export default Status
