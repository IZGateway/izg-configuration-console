import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Avatar,
  Box,
  Button,
  ButtonBase,
  Chip,
  Collapse,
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
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import SearchIcon from '@mui/icons-material/Search'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import EnvTag from './EnvTag'
import palette from '../../styles/theme/palette'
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

// A value you tap to copy: no separate button to find. A check mark confirms.
const CopyValue = ({
  label,
  value,
  owner,
  large,
}: {
  label: string
  value: string
  owner: string
  large?: boolean
}) => {
  const [done, setDone] = useState(false)
  return (
    <Tooltip title={value ? (done ? 'Copied' : 'Click to copy') : ''}>
      <span style={{ display: 'flex', minWidth: 0 }}>
        <ButtonBase
          disabled={!value}
          aria-label={`Copy ${label} for ${owner}`}
          onClick={async () => {
            if (await copyText(value)) {
              setDone(true)
              setTimeout(() => setDone(false), 1200)
            }
          }}
          sx={{
            flex: 1,
            minWidth: 0,
            display: 'block',
            textAlign: 'left',
            px: 1.75,
            py: 1.25,
            borderRadius: '14px',
            bgcolor: 'action.hover',
            transition: 'background-color 120ms',
            '&:hover': { bgcolor: 'action.selected' },
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontSize: '0.6875rem' }}
            >
              {label}
            </Typography>
            {done && <CheckIcon sx={{ fontSize: 14 }} color="success" />}
          </Box>
          <Typography
            sx={{
              fontFamily: 'monospace',
              fontSize: large ? '1.0625rem' : '0.875rem',
              fontWeight: 600,
              color: 'secondary.dark',
              wordBreak: 'break-all',
            }}
          >
            {value || '—'}
          </Typography>
        </ButtonBase>
      </span>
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
  const all = [
    ['Destination ID', d.destId],
    ['SOAP Facility ID', d.facilityId],
    ['MSH-5', d.MSH5],
    ['MSH-6', d.MSH6],
    ['MSH-11', d.MSH11],
  ]
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')

  const theme = useTheme()
  const shade = shadeFor(theme, id)
  return (
    <Paper
      elevation={0}
      data-testid={`card-${id}`}
      sx={{
        p: 2.5,
        borderRadius: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        // Soft, layered shadow instead of a border: the card floats.
        boxShadow: '0 1px 2px rgba(0,0,0,0.06), 0 6px 20px rgba(0,0,0,0.06)',
        transition: 'box-shadow 200ms ease, transform 200ms ease',
        animation: 'dd-fade-in 200ms ease both',
        '@keyframes dd-fade-in': {
          from: { opacity: 0, transform: 'translateY(6px)' },
          to: { opacity: 1, transform: 'none' },
        },
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        '&:hover, &:focus-within': {
          boxShadow: '0 2px 4px rgba(0,0,0,0.08), 0 14px 32px rgba(0,0,0,0.12)',
          transform: 'translateY(-2px)',
        },
        // Quiet until hovered or focused (always shown on touch screens).
        '& .dd-copy': { opacity: 0, transition: 'opacity 120ms' },
        '&:hover .dd-copy, &:focus-within .dd-copy': { opacity: 1 },
        '@media (hover: none)': { '& .dd-copy': { opacity: 1 } },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Avatar
          variant="rounded"
          sx={{
            width: 44,
            height: 44,
            borderRadius: '12px',
            fontSize: '0.9375rem',
            fontWeight: 600,
            textTransform: 'uppercase',
            background: `linear-gradient(145deg, ${lighten(
              shade,
              0.18
            )}, ${shade})`,
            color: theme.palette.getContrastText(shade),
          }}
        >
          {d.destId.slice(0, 2)}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant="h3"
            noWrap
            sx={{ fontSize: '1.0625rem', fontWeight: 600, lineHeight: 1.25 }}
            data-testid={`c-dest-id-${id}`}
          >
            {d.destId}
          </Typography>
          <Box sx={{ mt: 0.5 }}>
            <EnvTag destType={d.destType} />
          </Box>
        </Box>
        <Tooltip title="Copy all values">
          <IconButton
            size="small"
            className="dd-copy"
            onClick={() => copyText(all)}
            aria-label={`Copy all values for ${d.destId} ${d.destType}`}
          >
            <ContentCopyIcon sx={{ fontSize: 18 }} />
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
            {favorite ? (
              <StarIcon sx={{ color: palette.warning }} />
            ) : (
              <StarBorderIcon />
            )}
          </IconButton>
        </Tooltip>
      </Box>

      <Box
        role="group"
        aria-label="Technical values"
        sx={{
          m: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 1,
        }}
      >
        <Box sx={{ gridColumn: '1 / -1', display: 'flex' }}>
          <CopyValue
            large
            label="SOAP Facility ID"
            value={d.facilityId}
            owner={d.destId}
          />
        </Box>
        <CopyValue label="MSH-5" value={d.MSH5} owner={d.destId} />
        <CopyValue label="MSH-6" value={d.MSH6} owner={d.destId} />
        <CopyValue label="MSH-11" value={d.MSH11} owner={d.destId} />
      </Box>
    </Paper>
  )
}

// A titled group of cards that can be folded away. The chevron sits right
// after the title and count; the whole heading row is the button.
const Section = ({
  title,
  count,
  testId,
  children,
}: {
  title: string
  count: number
  testId?: string
  children: React.ReactNode
}) => {
  const [open, setOpen] = useState(true)
  return (
    <Box data-testid={testId}>
      <ButtonBase
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${open ? 'Collapse' : 'Expand'} ${title}`}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          mb: 2.5,
          borderRadius: 1,
          textAlign: 'left',
        }}
      >
        <Typography
          variant="h2"
          sx={{ fontSize: '1.375rem', fontWeight: 'bold' }}
        >
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {count}
        </Typography>
        <ExpandMoreIcon
          sx={{
            color: 'secondary.main',
            transition: 'transform 200ms ease',
            transform: open ? 'none' : 'rotate(-90deg)',
          }}
        />
      </ButtonBase>
      <Collapse in={open}>{children}</Collapse>
    </Box>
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
        gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
        gap: 2,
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
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Typography
        variant="h1"
        sx={{ fontSize: '2rem', fontWeight: 400, textAlign: 'center' }}
      >
        Destination Details
      </Typography>
      <Box
        aria-hidden
        sx={{
          width: 48,
          height: 3,
          borderRadius: 2,
          bgcolor: 'secondary.main',
          mx: 'auto',
          mt: -2.5,
        }}
      />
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
              color={env === null ? 'secondary' : 'default'}
              onClick={() => setEnv(null)}
            />
            {envs.map((e) => (
              <Chip
                key={e}
                label={e.toLowerCase()}
                clickable
                color={env === e ? 'secondary' : 'default'}
                onClick={() => setEnv(env === e ? null : e)}
                sx={{ textTransform: 'capitalize' }}
              />
            ))}
          </Box>
        )}
      </Box>

      {favs.length > 0 && (
        <Section title="Favorites" count={favs.length} testId="favorites-group">
          {grid(favs)}
        </Section>
      )}

      {others.length > 0 && (
        <Section title="All destinations" count={others.length}>
          {grid(others)}
        </Section>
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
