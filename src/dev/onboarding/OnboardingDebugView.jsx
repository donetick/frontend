import {
  ChevronLeftRounded,
  ChevronRightRounded,
  RestartAltRounded,
} from '@mui/icons-material'
import {
  Box,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListSubheader,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { DEFAULT_OPTIONS, findScreen, ONBOARDING_SCREENS } from './screens'

const OPTIONS = [
  {
    key: 'server',
    label: 'Server',
    values: { official: 'donetick.com', selfhosted: 'Self-hosted' },
  },
  {
    key: 'device',
    label: 'Runs as',
    values: { phone: 'Phone app', web: 'Website' },
  },
  { key: 'theme', label: 'Theme', values: { light: 'Light', dark: 'Dark' } },
  {
    key: 'size',
    label: 'Screen size',
    values: { regular: '390 × 844', small: '360 × 640' },
  },
]

const SIZES = { regular: [390, 844], small: [360, 640] }

const GROUPS = [...new Set(ONBOARDING_SCREENS.map(screen => screen.group))]

/**
 * Development only: steps through every onboarding screen without a new
 * account. The frame runs the real screens against a fake server (see
 * sandbox.js), so tapping through them works and changes nothing real.
 */
const OnboardingDebugView = () => {
  const [params, setParams] = useSearchParams()
  const [restarts, setRestarts] = useState(0)
  const [shownPath, setShownPath] = useState(null)

  const screen = findScreen(params.get('screen'))
  const options = Object.fromEntries(
    Object.entries(DEFAULT_OPTIONS).map(([key, fallback]) => [
      key,
      params.get(key) ?? fallback,
    ]),
  )
  const index = ONBOARDING_SCREENS.indexOf(screen)
  const [width, height] = SIZES[options.size] ?? SIZES.regular

  const update = changes =>
    setParams({ screen: screen.id, ...options, ...changes }, { replace: true })
  const step = by => {
    const next = ONBOARDING_SCREENS[index + by]
    if (next) update({ screen: next.id })
  }

  useEffect(() => {
    const onMessage = event => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type === 'onboarding-preview') {
        setShownPath(event.data.pathname)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const { device, server, theme } = options
  const src = `/src/dev/onboarding/preview.html?${new URLSearchParams({
    screen: screen.id,
    device,
    server,
    theme,
  })}`

  const stepper = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <IconButton
        aria-label='Previous screen'
        disabled={index === 0}
        onClick={() => step(-1)}
      >
        <ChevronLeftRounded />
      </IconButton>
      <Typography level='body-sm' sx={{ minWidth: 48, textAlign: 'center' }}>
        {index + 1} / {ONBOARDING_SCREENS.length}
      </Typography>
      <IconButton
        aria-label='Next screen'
        disabled={index === ONBOARDING_SCREENS.length - 1}
        onClick={() => step(1)}
      >
        <ChevronRightRounded />
      </IconButton>
      <IconButton
        aria-label='Restart this screen'
        onClick={() => setRestarts(count => count + 1)}
      >
        <RestartAltRounded />
      </IconButton>
    </Box>
  )

  return (
    <Box
      sx={{
        height: '100dvh',
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        pt: 'env(safe-area-inset-top, 0px)',
        bgcolor: 'background.level1',
      }}
    >
      {/* On a phone the screen itself needs the room: one row of controls. */}
      <Box
        sx={{
          display: { xs: 'flex', md: 'none' },
          alignItems: 'center',
          gap: 1,
          px: 1,
          bgcolor: 'background.surface',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Select
          size='sm'
          value={screen.id}
          onChange={(_, id) => id && update({ screen: id })}
          slotProps={{ button: { 'aria-label': 'Screen' } }}
          sx={{ flex: 1, minWidth: 0 }}
        >
          {ONBOARDING_SCREENS.map(({ id, label }) => (
            <Option key={id} value={id}>
              {label}
            </Option>
          ))}
        </Select>
        {stepper}
      </Box>

      <Box
        component='nav'
        aria-label='Onboarding screens'
        sx={{
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          width: 280,
          flex: '0 0 auto',
          overflowY: 'auto',
          p: 2,
          bgcolor: 'background.surface',
          borderInlineEnd: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography level='title-lg'>Onboarding</Typography>
        {stepper}
        <Box sx={{ display: 'grid', gap: 1, my: 1.5 }}>
          {OPTIONS.map(({ key, label, values }) => {
            const pinned = key === 'server' ? screen.server : undefined
            return (
              <Box
                key={key}
                sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
              >
                <Typography level='body-sm' sx={{ flex: 1 }}>
                  {label}
                </Typography>
                <Select
                  size='sm'
                  value={pinned ?? options[key]}
                  disabled={Boolean(pinned)}
                  onChange={(_, value) => value && update({ [key]: value })}
                  slotProps={{ button: { 'aria-label': label } }}
                  sx={{ width: 150 }}
                >
                  {Object.entries(values).map(([value, name]) => (
                    <Option key={value} value={value}>
                      {name}
                    </Option>
                  ))}
                </Select>
              </Box>
            )
          })}
        </Box>
        <List size='sm'>
          {GROUPS.map(group => (
            <ListItem key={group} nested>
              <ListSubheader>{group}</ListSubheader>
              <List>
                {ONBOARDING_SCREENS.filter(item => item.group === group).map(
                  item => (
                    <ListItem key={item.id}>
                      <ListItemButton
                        selected={item === screen}
                        onClick={() => update({ screen: item.id })}
                      >
                        {item.label}
                      </ListItemButton>
                    </ListItem>
                  ),
                )}
              </List>
            </ListItem>
          ))}
        </List>
      </Box>

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          p: { xs: 0, md: 3 },
        }}
      >
        <Box
          key={`${src}#${restarts}`}
          component='iframe'
          title={screen.label}
          src={src}
          sx={{
            flex: { xs: 1, md: '0 0 auto' },
            my: { md: 'auto' },
            width: { xs: '100%', md: width },
            height: { md: height },
            border: 'none',
            borderRadius: { md: '28px' },
            boxShadow: { md: 'lg' },
            bgcolor: 'background.body',
          }}
        />
        <Typography
          level='body-xs'
          sx={{ display: { xs: 'none', md: 'block' }, mt: 1.5 }}
        >
          Now at {shownPath ?? screen.path}
        </Typography>
      </Box>
    </Box>
  )
}

export default OnboardingDebugView
