// This theme will be used in the future, do not use.//

import { ThemeOptions } from '@mui/material/styles'
import palette from './palette'

import { DROP_SHADOW } from './shadows'
const blueThemeOptions: ThemeOptions = {
  palette: {
    mode: 'light',
    background: {
      // App-wide page background, painted on <body> by CssBaseline.
      default: palette.greyLight,
    },
    common: {
      black: '#000',
      white: '#FFF',
    },
    primary: {
      light: '#82d9ff',
      main: '#005daa',
      dark: '#043054',
    },
    secondary: {
      light: '#4ab8d0',
      main: '#177b8f',
      dark: '#092c30',
    },
    warning: {
      light: '#F2D0A7',
      main: '#83380E',
      dark: '#5C3607',
    },
    error: {
      light: '#FFC8CA',
      main: '#B50E16',
      dark: '#6D191D',
    },
    success: {
      light: '#00D998',
      main: '#025eaa',
      dark: '#1E4D3B',
    },
    info: {
      light: '#8BC0FF',
      main: '#0655B6',
      dark: '#0A3F7E',
    },
    grey: {
      50: '#FEFEFE',
      100: '#FAFAFA',
      200: '#EEEEEE',
      300: '#BDBDBD',
      400: '#A7A7A7',
      500: '#757575',
      600: '#616161',
      700: '#424242',
      800: '#323232',
      900: '#212121',
    },
  },
  shadows: [
    //Drop Shadows//
    'none',
    '0px 3px 5px rgba(0, 0, 0, 0.25)',
    '0px 3px 5px rgba(0, 0, 0, 0.30)',
    '0px 3px 5px rgba(0, 0, 0, 0.35)',
    DROP_SHADOW,
    '0px 3px 5px rgba(0, 0, 0, 0.45)',
    '0px 3px 5px rgba(0, 0, 0, 0.50)',
    '0px 3px 5px rgba(0, 0, 0, 0.55)',
    '0px 3px 5px rgba(0, 0, 0, 0.60)',
    '0px 3px 5px rgba(0, 0, 0, 0.65)',
    '0px 3px 5px rgba(0, 0, 0, 0.70)',
    '0px 3px 5px rgba(0, 0, 0, 0.80)',
    '0px 3px 5px rgba(0, 0, 0, 0.85)',
    '0px 3px 5px rgba(0, 0, 0, 0.90)',
    '0px 3px 5px rgba(0, 0, 0, 0.95)',
    'auto',
    'auto',
    'auto',
    'auto',
    'auto',
    'auto',
    'auto',
    'auto',
    //Inner Shadows//
    'inset 0px 0px 25px rgba(0, 0, 0, 0.25)',
    'inset 0px 0px 25px rgba(0, 0, 0, 0.50)',
  ],
  typography: {
    fontFamily: [
      'Ubuntu',
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'Roboto',
      '"Helvetica Neue"',
      'Arial',
      'sans-serif',
      '"Apple Color Emoji"',
      '"Segoe UI Emoji"',
      '"Segoe UI Symbol"',
    ].join(','),
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: '30px',
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          display: 'flex',
          borderRadius: '0px 20px 20px 0px',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          height: 'auto',
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          backgroundColor: '#C4C4C4',
        },
      },
    },
    MuiFilledInput: {
      styleOverrides: {
        root: {
          '&.Mui-disabled': {
            border: '1px dotted',
            borderRadius: '4px',
          },
          '&.Mui-disabled:before': {
            borderBottom: 'hidden',
            borderRadius: '4px',
          },
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: ({ ownerState }) => {
          if (ownerState.variant !== 'filled') return {}
          const severity = ownerState.color ?? ownerState.severity
          if (severity === 'success')
            return { backgroundColor: '#82d9ff', color: '#043054' }
          if (severity === 'info') return { backgroundColor: '#0A3F7E' }
          if (severity === 'warning')
            return { backgroundColor: '#F2D0A7', color: '#5C3607' }
          return {}
        },
      },
    },
  },
}

export default blueThemeOptions
