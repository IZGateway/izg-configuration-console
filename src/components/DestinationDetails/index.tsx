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
  Tooltip,
  TextField,
  Typography,
} from '@mui/material'
import { useSession } from 'next-auth/react'
import Cookies from 'js-cookie'
import SearchIcon from '@mui/icons-material/Search'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import type { DestinationDetails } from '../../lib/type/DestinationDetails'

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
    <Box
      sx={{
        maxWidth: 584,
        mx: 'auto',
        pt: selected ? 4 : 12,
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
              slotProps={{
                ...params.slotProps,
                htmlInput: {
                  ...params.slotProps?.htmlInput,
                  'aria-label': 'Destination',
                },
                input: {
                  ...params.slotProps?.input,
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon color="action" />
                    </InputAdornment>
                  ),
                },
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
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            IIS destination{selected.destType ? ` · ${selected.destType}` : ''}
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
                        bgcolor: active ? 'primary.main' : 'action.selected',
                        color: active ? 'primary.contrastText' : 'text.primary',
                      }}
                    >
                      {d.destId.slice(0, 2)}
                    </Avatar>
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{ maxWidth: '100%' }}
                    >
                      {d.destId}
                    </Typography>
                  </ButtonBase>
                </Tooltip>
              )
            })}
          </Box>
        </Box>
      )}
    </Box>
  )
}

export default DestinationDetailsView
