import React, { useEffect, useState } from 'react'
import {
  Autocomplete,
  Avatar,
  Box,
  ButtonBase,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  Tab,
  Tabs,
  Tooltip,
  TextField,
  Typography,
} from '@mui/material'
import { useSession } from 'next-auth/react'
import Cookies from 'js-cookie'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import type { DestinationDetails } from '../../lib/type/DestinationDetails'
import DestinationCards from './DestinationCards'

interface Props {
  destinations: DestinationDetails[]
}

const labelOf = (d: DestinationDetails) =>
  d.destType ? `${d.destId} (${d.destType})` : d.destId

const keyOf = (d: DestinationDetails) => `${d.destTypeId}#${d.destId}`

// Favorites belong to the signed-in user: they are kept in a cookie whose name
// includes the user's id, so two people sharing a browser each see only their
// own. Nothing is sent to the database, so they do not follow the user to
// another browser. A key no longer in the list the caller may see is simply
// not shown.
export const FAVORITES_COOKIE_PREFIX = 'destinationDetails.favorites.'
const FAVORITES_COOKIE_DAYS = 365

const loadFavorites = (cookieName: string): string[] => {
  try {
    const parsed = JSON.parse(Cookies.get(cookieName) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === 'string')
      : []
  } catch {
    return []
  }
}

const saveFavorites = (cookieName: string, keys: string[]) => {
  Cookies.set(cookieName, JSON.stringify(keys), {
    path: '/',
    expires: FAVORITES_COOKIE_DAYS,
    sameSite: 'strict',
    secure: window.location.protocol === 'https:',
  })
}

// Search-first layout: one centred pill-shaped box, results beneath it as a
// single clean card. The pill's border and shadow follow the usual search-box
// states (hairline at rest, soft shadow on hover and focus).
const pillSx = {
  '& .MuiOutlinedInput-root': {
    borderRadius: '24px',
    height: 48,
    pl: 2,
    bgcolor: 'background.paper',
    '& fieldset': { borderColor: 'divider' },
    '&:hover, &.Mui-focused': {
      boxShadow: '0 1px 6px rgb(32 33 36 / 28%)',
      '& fieldset': { borderColor: 'transparent' },
    },
  },
}

const DestinationDetailsView = ({ destinations }: Props) => {
  const [selected, setSelected] = useState<DestinationDetails | null>(null)
  const [favoriteKeys, setFavoriteKeys] = useState<string[]>([])
  // The table shows every value with no selection step, so it opens first.
  const [tab, setTab] = useState<'all' | 'search'>('all')

  const { data: session } = useSession()
  const userId = session?.user?.id
  const cookieName = userId ? `${FAVORITES_COOKIE_PREFIX}${userId}` : null

  // After mount (and once the session is known), so server and first client
  // render agree, and so one user's list is never shown to the next.
  useEffect(
    () => setFavoriteKeys(cookieName ? loadFavorites(cookieName) : []),
    [cookieName]
  )

  const favorites = favoriteKeys
    .map((key) => destinations.find((d) => keyOf(d) === key))
    .filter((d): d is DestinationDetails => !!d)
  // Escape closes the open details, unless it is closing the search list.
  useEffect(() => {
    if (!selected) return undefined
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (e.key === 'Escape' && target?.tagName !== 'INPUT') setSelected(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected])

  const isFavorite = (d: DestinationDetails) => favoriteKeys.includes(keyOf(d))

  const toggleFavorite = (d: DestinationDetails) => {
    const next = isFavorite(d)
      ? favoriteKeys.filter((k) => k !== keyOf(d))
      : [...favoriteKeys, keyOf(d)]
    setFavoriteKeys(next)
    if (cookieName) saveFavorites(cookieName, next)
  }

  const rows: Array<[string, string, string]> = selected
    ? [
        ['Destination ID', 'dest-id', selected.destId],
        ['SOAP Facility ID', 'soap-facility-id', selected.facilityId],
        ['MSH-5', 'msh-5', selected.MSH5],
        ['MSH-6', 'msh-6', selected.MSH6],
        ['MSH-11', 'msh-11', selected.MSH11],
      ]
    : []

  return (
    <Box sx={{ maxWidth: 1100, mx: 'auto', pt: 2 }}>
      <Tabs
        value={tab}
        onChange={(_e, v: 'all' | 'search') => setTab(v)}
        aria-label="Destination Details views"
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab label="Design 1" value="all" data-testid="tab-all" />
        <Tab label="Design 2" value="search" data-testid="tab-search" />
      </Tabs>

      {tab === 'all' && (
        <DestinationCards
          destinations={destinations}
          favoriteKeys={favoriteKeys}
          keyOf={keyOf}
          onToggleFavorite={toggleFavorite}
        />
      )}

      {tab === 'search' && (
        <Box
          sx={{
            maxWidth: 584,
            mx: 'auto',
            pt: selected ? 2 : 8,
            transition: 'padding-top 200ms ease',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <Box sx={{ textAlign: 'center' }}>
            <Typography
              variant="h1"
              sx={{ fontSize: '2rem', fontWeight: 400, mb: 3 }}
            >
              Destination Details
            </Typography>
            <Autocomplete
              id="destination-select"
              options={destinations}
              value={selected}
              getOptionLabel={labelOf}
              getOptionKey={keyOf}
              isOptionEqualToValue={(a, b) => keyOf(a) === keyOf(b)}
              onChange={(_event, value) => setSelected(value)}
              noOptionsText="No matching destinations"
              slotProps={{
                paper: { sx: { borderRadius: '16px', mt: 0.5 } },
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  placeholder="Search IIS destinations"
                  sx={pillSx}
                  // MUI v5 props (this repo's declared version): inputProps is the
                  // <input>, InputProps the outlined wrapper.
                  inputProps={{
                    ...params.inputProps,
                    'aria-label': 'Destination',
                  }}
                  InputProps={{
                    ...params.InputProps,
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon color="action" />
                      </InputAdornment>
                    ),
                  }}
                />
              )}
            />
          </Box>

          {selected && (
            <Paper
              variant="outlined"
              sx={{ borderRadius: '16px', p: 3 }}
              data-testid="destination-values"
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Typography variant="h2" sx={{ fontSize: '1.375rem', mb: 0.5 }}>
                  {selected.destId}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Tooltip
                    title={
                      isFavorite(selected)
                        ? 'Remove from favorites'
                        : 'Add to favorites'
                    }
                  >
                    <IconButton
                      onClick={() => toggleFavorite(selected)}
                      aria-label={
                        isFavorite(selected)
                          ? 'Remove from favorites'
                          : 'Add to favorites'
                      }
                      aria-pressed={isFavorite(selected)}
                      data-testid="favorite-toggle"
                    >
                      {isFavorite(selected) ? (
                        <StarIcon sx={{ color: '#f9ab00' }} />
                      ) : (
                        <StarBorderIcon />
                      )}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Close details">
                    <IconButton
                      onClick={() => setSelected(null)}
                      aria-label="Close details"
                      data-testid="close-details"
                    >
                      <CloseIcon />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                IIS destination
                {selected.destType ? ` · ${selected.destType}` : ''}
              </Typography>
              <Divider />
              <Box
                component="dl"
                sx={{
                  m: 0,
                  pt: 2,
                  display: 'grid',
                  gridTemplateColumns: 'max-content 1fr',
                  columnGap: 4,
                  rowGap: 1.5,
                }}
              >
                {rows.map(([label, id, value]) => (
                  <React.Fragment key={id}>
                    <Typography
                      component="dt"
                      variant="body2"
                      color="text.secondary"
                    >
                      {label}
                    </Typography>
                    <Typography component="dd" sx={{ m: 0 }} data-testid={id}>
                      {value || '—'}
                    </Typography>
                  </React.Fragment>
                ))}
              </Box>
            </Paper>
          )}

          {favorites.length > 0 && (
            <Box data-testid="favorites">
              <Divider sx={{ mb: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Favorite Destinations
                </Typography>
              </Divider>
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: 2,
                }}
              >
                {favorites.map((d) => {
                  const active = selected && keyOf(selected) === keyOf(d)
                  return (
                    <Tooltip key={keyOf(d)} title={labelOf(d)}>
                      <ButtonBase
                        onClick={() => setSelected(d)}
                        aria-label={`Open ${labelOf(d)}`}
                        aria-pressed={!!active}
                        data-testid={`favorite-${keyOf(d)}`}
                        sx={{
                          width: 88,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 0.75,
                          p: 1,
                          borderRadius: '12px',
                          '&:hover': { bgcolor: 'action.hover' },
                        }}
                      >
                        <Avatar
                          sx={{
                            width: 48,
                            height: 48,
                            fontSize: '1.125rem',
                            textTransform: 'uppercase',
                            bgcolor: active
                              ? 'primary.main'
                              : 'action.selected',
                            color: active
                              ? 'primary.contrastText'
                              : 'text.primary',
                          }}
                        >
                          {d.destId.slice(0, 2)}
                        </Avatar>
                        <Typography
                          variant="caption"
                          noWrap
                          sx={{
                            maxWidth: '100%',
                            lineHeight: 1.2,
                            fontWeight: 'bold',
                          }}
                        >
                          {d.destId}
                        </Typography>
                        {d.destType && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            sx={{
                              maxWidth: '100%',
                              lineHeight: 1.2,
                              fontSize: '0.6875rem',
                              textTransform: 'capitalize',
                            }}
                            data-testid={`favorite-env-${keyOf(d)}`}
                          >
                            {d.destType.toLowerCase()}
                          </Typography>
                        )}
                      </ButtonBase>
                    </Tooltip>
                  )
                })}
              </Box>
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}

export default DestinationDetailsView
