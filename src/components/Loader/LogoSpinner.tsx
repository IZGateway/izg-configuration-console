import React from 'react'
import { Box } from '@mui/material'
import palette from '../../styles/theme/palette'
import {
  INNER_RING,
  SECOND_RING,
  OUTER_RING,
  THIRD_RING,
  LETTER_BAR,
  LETTER_Z,
  LETTER_G,
} from '../BackgroundLogo'

// The IZG mark as the loading indicator: the dark disc with the letters stays
// still while the logo's own rings and dots circle it, neighbouring rings in
// opposite directions. The one indicator used across the app, by both the
// route-change overlay and the in-page Loader. The ring paths are the ones the
// faint background mark uses, so the two always match.
//
// [path, seconds per turn, direction]; every ring is the one brand blue
const rings: Array<[string, number, 1 | -1]> = [
  [INNER_RING, 3, 1],
  [SECOND_RING, 4.2, -1],
  [OUTER_RING, 6, 1],
  [THIRD_RING, 3.6, -1],
]

// The circle's middle in the 50 x 50 drawing.
const CX = 23.38
const CY = 25

const turn = (seconds: number, dir: 1 | -1) => ({
  transformOrigin: `${CX}px ${CY}px`,
  transformBox: 'view-box',
  animation: `izg-loader-turn ${seconds}s linear infinite ${
    dir === 1 ? 'normal' : 'reverse'
  }`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

const LogoSpinner = () => {
  return (
    <Box
      role="progressbar"
      aria-label="Loading"
      sx={{
        m: 1,
        width: 80,
        height: 80,
        // The drawing's circle is 2.6px left of its box's middle.
        transform: 'translateX(2.6px)',
        '@keyframes izg-loader-turn': {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
      }}
    >
      <svg
        viewBox="0 0 50 50"
        width="100%"
        height="100%"
        focusable="false"
        aria-hidden="true"
      >
        {rings.map(([d, seconds, dir]) => (
          <Box component="g" key={d} sx={turn(seconds, dir)}>
            <path d={d} fill={palette.primary} />
          </Box>
        ))}
        <circle cx={CX} cy={CY} r="13.4" fill="#113154" />
        <g
          transform={`translate(${CX} ${CY}) scale(0.95) translate(-${CX} -${CY})`}
        >
          <rect {...LETTER_BAR} fill="#fff" />
          <polygon points={LETTER_Z} fill="#fff" />
          <path d={LETTER_G} fill="#fff" />
        </g>
      </svg>
    </Box>
  )
}

export default LogoSpinner
