import React from 'react'
import { Chip } from '@mui/material'
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch'
import ScienceIcon from '@mui/icons-material/Science'
import SchoolIcon from '@mui/icons-material/School'
import PreviewIcon from '@mui/icons-material/Preview'
import CodeIcon from '@mui/icons-material/Code'
import HelpOutlinedIcon from '@mui/icons-material/HelpOutlined'
import palette from '../../styles/theme/palette'

// Same icons, labels and teal chip as the environment tag on the Access
// Control groups, so an environment looks the same on every page.
const ENV: Record<string, { label: string; Icon: typeof CodeIcon }> = {
  PRODUCTION: { label: 'Production', Icon: RocketLaunchIcon },
  TEST: { label: 'Test', Icon: ScienceIcon },
  ONBOARD: { label: 'Onboarding', Icon: SchoolIcon },
  STAGE: { label: 'PreProduction', Icon: PreviewIcon },
  DEV: { label: 'Development', Icon: CodeIcon },
}

export const envInfo = (destType: string) =>
  ENV[destType?.toUpperCase()] ?? { label: destType, Icon: HelpOutlinedIcon }

const EnvTag = ({ destType }: { destType: string }) => {
  if (!destType) return null
  const { label, Icon } = envInfo(destType)
  return (
    <Chip
      size="small"
      icon={<Icon style={{ color: 'inherit' }} />}
      label={label}
      sx={{
        height: 20,
        fontSize: '0.7rem',
        fontWeight: 500,
        bgcolor: palette.secondary,
        color: palette.white,
        '& .MuiChip-icon': { fontSize: '0.875rem', ml: 0.75 },
      }}
    />
  )
}

export default EnvTag
