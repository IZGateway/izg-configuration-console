import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Avatar,
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { darken, lighten, useTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import CheckIcon from '@mui/icons-material/Check'
import SearchIcon from '@mui/icons-material/Search'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import type { DestinationDetails } from '../../lib/type/DestinationDetails'

interface Props {
  destinations: DestinationDetails[]
  favoriteKeys: string[]
  keyOf: (d: DestinationDetails) => string
  onToggleFavorite: (d: DestinationDetails) => void
}

const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Clipboard blocked: the value is still on screen to select by hand.
    return false
  }
}

// One-click copy with a brief confirmation.
const CopyButton = ({ text, label }: { text: string; label: string }) => {
  const [done, setDone] = useState(false)
  return (
    <Tooltip title={done ? 'Copied' : `Copy ${label}`}>
      <IconButton
        size="small"
        className="dd-copy"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          if (await copyText(text)) {
            setDone(true)
            setTimeout(() => setDone(false), 1200)
          }
        }}
      >
        {done ? (
          <CheckIcon fontSize="small" color="success" />
        ) : (
          <ContentCopyIcon fontSize="small" />
        )}
      </IconButton>
    </Tooltip>
  )
}

// Page-only monochrome sub-theme: every destination gets one of 16 shades of the
// app's primary color, chosen from a hash of its key. The hash depends only on
// the key, so a destination keeps the same shade on every visit, for every
// user, and whatever else is in the list. No new colors enter the palette.
// 16 evenly spaced steps from nearly black (-0.65) to a pale tint (+0.75), so
// neighbouring shades are as far apart as the one hue allows.
const SHADE_COUNT = 16
const SHADE_STEPS = Array.from(
  { length: SHADE_COUNT },
  (_, i) => -0.65 + (i * 1.4) / (SHADE_COUNT - 1)
)

const hashOf = (text: string): number => {
  let h = 5381
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 33 + text.charCodeAt(i)) >>> 0
  }
  return h
}

const shadeFor = (theme: Theme, key: string): string => {
  const base = theme.palette.primary.main
  const step = SHADE_STEPS[hashOf(key) % SHADE_STEPS.length]
  return step < 0 ? darken(base, -step) : lighten(base, step)
}

const Card = ({
  d,
  id,
  favorite,
  onToggleFavorite,
}: {
  d: DestinationDetails
  id: string
  favorite: boolean
  onToggleFavorite: () => void
}) => {
  const fields: Array<[string, string]> = [
    ['SOAP Facility ID', d.facilityId],
    ['MSH-5', d.MSH5],
    ['MSH-6', d.MSH6],
    ['MSH-11', d.MSH11],
  ]
  const all = [['Destination ID', d.destId] as [string, string], ...fields]
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')

  const theme = useTheme()
  const shade = shadeFor(theme, id)
  return (
    <Paper
      variant="outlined"
      data-testid={`card-${id}`}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        p: 3,
        pl: 4,
        borderRadius: '8px',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        transition: 'box-shadow 150ms ease, transform 150ms ease',
        animation: 'dd-fade-in 200ms ease both',
        '@keyframes dd-fade-in': {
          from: { opacity: 0, transform: 'translateY(6px)' },
          to: { opacity: 1, transform: 'none' },
        },
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        // Stripe on the left edge, in the destination's own shade.
        '&::before': {
          content: '""',
          position: 'absolute',
          inset: '0 auto 0 0',
          width: 6,
          bgcolor: shade,
        },
        '&:hover, &:focus-within': {
          boxShadow: (t) => t.shadows[4],
          transform: 'translateY(-1px)',
        },
        // Copy buttons stay quiet until the card is hovered or focused
        // (always shown on touch screens, which cannot hover).
        '& .dd-copy': { opacity: 0.35, transition: 'opacity 120ms' },
        '&:hover .dd-copy, &:focus-within .dd-copy': { opacity: 1 },
        '@media (hover: none)': { '& .dd-copy': { opacity: 1 } },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Avatar
          sx={{
            width: 48,
            height: 48,
            fontSize: '1rem',
            fontWeight: 'bold',
            textTransform: 'uppercase',
            bgcolor: shade,
            color: theme.palette.getContrastText(shade),
          }}
        >
          {d.destId.slice(0, 2)}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant="h3"
            noWrap
            sx={{ fontSize: '1.125rem', fontWeight: 'bold', lineHeight: 1.25 }}
            data-testid={`c-dest-id-${id}`}
          >
            {d.destId}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ textTransform: 'capitalize' }}
          >
            IIS destination
            {d.destType ? ` · ${d.destType.toLowerCase()}` : ''}
          </Typography>
        </Box>
        <Tooltip title="Copy all values">
          <IconButton
            size="small"
            className="dd-copy"
            onClick={() => copyText(all)}
            aria-label={`Copy all values for ${d.destId} ${d.destType}`}
          >
            <ContentCopyIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip
          title={favorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <IconButton
            size="small"
            onClick={onToggleFavorite}
            aria-label={`${favorite ? 'Remove' : 'Add'} ${d.destId} ${
              d.destType
            } ${favorite ? 'from' : 'to'} favorites`}
            aria-pressed={favorite}
            data-testid={`star-${id}`}
          >
            {favorite ? <StarIcon color="primary" /> : <StarBorderIcon />}
          </IconButton>
        </Tooltip>
      </Box>

      <Box
        component="dl"
        sx={{
          m: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 2,
        }}
      >
        {fields.map(([label, value]) => (
          <Box
            key={label}
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 0.5,
              px: 1.5,
              py: 1.25,
              borderRadius: '6px',
              bgcolor: 'action.hover',
              minWidth: 0,
              // Full-width for the longest value so it never gets cramped.
              gridColumn: label === 'SOAP Facility ID' ? '1 / -1' : undefined,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                component="dt"
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', letterSpacing: 0.4 }}
              >
                {label}
              </Typography>
              <Typography
                component="dd"
                sx={{
                  m: 0,
                  fontFamily: 'monospace',
                  fontSize: '0.9375rem',
                  wordBreak: 'break-all',
                }}
              >
                {value || '—'}
              </Typography>
            </Box>
            {value && (
              <CopyButton text={value} label={`${label} for ${d.destId}`} />
            )}
          </Box>
        ))}
      </Box>
    </Paper>
  )
}

// Every destination as a card with all five values showing: no selection
// step. One filter box searches every value; environment chips narrow it
// further; favorites form their own group on top.
const DestinationCards = ({
  destinations,
  favoriteKeys,
  keyOf,
  onToggleFavorite,
}: Props) => {
  const [filter, setFilter] = useState('')
  const [env, setEnv] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // "/" jumps to the filter from anywhere on the page, as in most tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const envs = useMemo(
    () =>
      Array.from(new Set(destinations.map((d) => d.destType))).filter(Boolean),
    [destinations]
  )

  const matches = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return destinations.filter(
      (d) =>
        (!env || d.destType === env) &&
        (!q ||
          [d.destId, d.destType, d.facilityId, d.MSH5, d.MSH6, d.MSH11].some(
            (v) => v.toLowerCase().includes(q)
          ))
    )
  }, [destinations, filter, env])

  const isFav = (d: DestinationDetails) => favoriteKeys.includes(keyOf(d))
  const favs = matches.filter(isFav)
  const others = matches.filter((d) => !isFav(d))

  const grid = (list: DestinationDetails[]) => (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
        gap: 3,
      }}
    >
      {list.map((d) => (
        <Card
          key={keyOf(d)}
          d={d}
          id={keyOf(d)}
          favorite={isFav(d)}
          onToggleFavorite={() => onToggleFavorite(d)}
        />
      ))}
    </Box>
  )

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          width: '100%',
          maxWidth: 640,
          mx: 'auto',
        }}
      >
        <TextField
          autoFocus
          placeholder="Find a destination, facility or MSH value   ( / )"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          data-testid="destination-filter"
          inputRef={inputRef}
          slotProps={{
            htmlInput: { 'aria-label': 'Filter destinations' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon color="action" />
                </InputAdornment>
              ),
            },
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              borderRadius: '24px',
              bgcolor: 'background.paper',
              '&:hover, &.Mui-focused': {
                boxShadow: (t) => t.shadows[4],
              },
            },
          }}
        />

        {envs.length > 1 && (
          <Box
            sx={{
              display: 'flex',
              gap: 1,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <Chip
              label="All"
              clickable
              color={env === null ? 'primary' : 'default'}
              onClick={() => setEnv(null)}
            />
            {envs.map((e) => (
              <Chip
                key={e}
                label={e.toLowerCase()}
                clickable
                color={env === e ? 'primary' : 'default'}
                onClick={() => setEnv(env === e ? null : e)}
                sx={{ textTransform: 'capitalize' }}
              />
            ))}
          </Box>
        )}
      </Box>

      {favs.length > 0 && (
        <Box data-testid="favorites-group">
          <Box
            sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, mb: 2.5 }}
          >
            <Typography
              variant="h2"
              sx={{ fontSize: '1.375rem', fontWeight: 'bold' }}
            >
              Favorites
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {favs.length}
            </Typography>
          </Box>
          {grid(favs)}
        </Box>
      )}

      {others.length > 0 && (
        <Box>
          <Box
            sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, mb: 2.5 }}
          >
            <Typography
              variant="h2"
              sx={{ fontSize: '1.375rem', fontWeight: 'bold' }}
            >
              All destinations
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {others.length}
            </Typography>
          </Box>
          {grid(others)}
        </Box>
      )}

      {matches.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <SearchIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
          <Typography color="text.secondary" sx={{ mt: 1, mb: 2 }}>
            No matching destinations
          </Typography>
          <Button
            variant="outlined"
            onClick={() => {
              setFilter('')
              setEnv(null)
            }}
          >
            Clear filters
          </Button>
        </Box>
      )}

      <Typography variant="caption" color="text.secondary">
        {matches.length} of {destinations.length} destinations
      </Typography>
    </Box>
  )
}

export default DestinationCards
