import {
  AddTaskRounded,
  ChevronRightRounded,
  GroupAddRounded,
} from '@mui/icons-material'
import {
  Box,
  Button,
  FormControl,
  FormHelperText,
  Input,
  Typography,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { useResource } from '../../queries/ResourceQueries'
import { JoinCircle } from '../../utils/Fetcher'
import { parseInviteCode, setJoinRequest } from '../../utils/JoinRequest'
import { haptic } from '../../utils/Onboarding'
import { clearPendingInvite, getPendingInvite } from '../../utils/PendingInvite'
import { authButtonSx } from '../Authorization/authStyles'
import {
  EASE,
  enter,
  IconHalo,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { CircleVignette } from './OnboardingVignettes'
import { moveScreen, useScreenNavigate } from './screenMotion'

const PathOption = ({ body, icon, onClick, title }) => (
  <Box
    component='button'
    type='button'
    onClick={onClick}
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.75,
      width: '100%',
      px: 2,
      py: 1.75,
      borderRadius: '16px',
      border: '1px solid',
      borderColor: 'divider',
      bgcolor: 'background.surface',
      color: 'text.primary',
      font: 'inherit',
      textAlign: 'start',
      cursor: 'pointer',
      transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}, transform 200ms ${EASE}`,
      '@media (hover: hover)': {
        '&:hover': { borderColor: 'primary.500' },
      },
      '&:active': { bgcolor: 'primary.softBg', transform: 'scale(0.985)' },
      '@media (prefers-reduced-motion: reduce)': {
        '&:active': { transform: 'none' },
        transition: 'none',
      },
      '&:focus-visible': {
        outline: '2px solid',
        outlineColor: 'primary.500',
        outlineOffset: '2px',
      },
    }}
  >
    <Box
      sx={{
        display: 'grid',
        color: 'primary.plainColor',
        '& svg': { fontSize: '1.5rem' },
      }}
    >
      {icon}
    </Box>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography level='title-md' sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
        {body}
      </Typography>
    </Box>
    <ChevronRightRounded
      sx={{
        color: 'text.tertiary',
        '[dir="rtl"] &': { transform: 'scaleX(-1)' },
      }}
    />
  </Box>
)

/**
 * The fork that decides the rest of onboarding, so it comes before any task is
 * made: tasks created now belong to the user's own circle and stay behind when
 * an admin lets them into another one. Starting alone leads to the starter
 * tasks; joining leads to the waiting screen, since that circle already has
 * its tasks.
 */
const CircleSetupView = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const moveTo = useScreenNavigate()
  const location = useLocation()
  const { data: resource } = useResource()
  const pendingInvite = getPendingInvite()

  const [mode, setMode] = useState(
    pendingInvite || location.state?.mode === 'join' ? 'join' : 'choose',
  )
  const [joinCode, setJoinCode] = useState(pendingInvite ?? '')
  const [joinError, setJoinError] = useState(null)
  const [isJoining, setIsJoining] = useState(false)

  // Everyone on such a server already shares its one circle: nothing to choose.
  const isSingleCircle = Boolean(resource?.single_circle_instance)

  useEffect(() => {
    if (isSingleCircle) navigate('/starter', { replace: true })
    else track('onboarding_step_viewed', { step: 'circle_setup' })
  }, [isSingleCircle, navigate])

  const choose = option => {
    haptic()
    track('onboarding_option_selected', { step: 'circle_setup', option })
    if (option === 'join') moveScreen(() => setMode('join'))
    else moveTo('/starter', { replace: true })
  }

  const joinCircle = async event => {
    event.preventDefault()
    const code = parseInviteCode(joinCode)
    if (!code || isJoining) return
    setIsJoining(true)
    setJoinError(null)
    haptic()
    try {
      const resp = await JoinCircle(code)
      if (resp.ok) {
        clearPendingInvite()
        setJoinRequest(code)
        moveTo('/circle-waiting', { replace: true, state: { code } })
        return
      }
      setJoinError(
        resp.status === 409
          ? t('circleSetup.alreadyMember')
          : resp.status === 400
            ? t('circleSetup.codeNotFound')
            : t('circleSetup.joinFailed'),
      )
    } catch {
      setJoinError(t('circleSetup.joinFailed'))
    } finally {
      setIsJoining(false)
    }
  }

  if (isSingleCircle) return null

  if (mode === 'join') {
    return (
      <OnboardingShell key='join'>
        <IconHalo icon={<GroupAddRounded />} />
        <OnboardingHeading
          title={t('circleSetup.joinTitle')}
          subtitle={t('circleSetup.joinSubtitle')}
        />
        <Box
          component='form'
          onSubmit={joinCircle}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            ...enter(120),
          }}
        >
          <FormControl error={Boolean(joinError)}>
            <Input
              placeholder={t('circleSetup.codePlaceholder')}
              value={joinCode}
              onChange={e => {
                setJoinCode(e.target.value)
                setJoinError(null)
              }}
              size='lg'
              fullWidth
              autoFocus
              slotProps={{
                input: {
                  'aria-label': t('circleSetup.codePlaceholder'),
                  autoCapitalize: 'none',
                  autoComplete: 'off',
                  autoCorrect: 'off',
                  enterKeyHint: 'go',
                  spellCheck: false,
                },
              }}
            />
            {joinError && (
              <FormHelperText role='alert'>{joinError}</FormHelperText>
            )}
          </FormControl>
          <Button
            type='submit'
            size='lg'
            fullWidth
            loading={isJoining}
            disabled={!joinCode.trim()}
            sx={authButtonSx}
          >
            {t('circleSetup.joinButton')}
          </Button>
          <Box sx={{ textAlign: 'center' }}>
            <QuietLink
              disabled={isJoining}
              onClick={() => {
                clearPendingInvite()
                moveScreen(
                  () => {
                    setJoinCode('')
                    setJoinError(null)
                    setMode('choose')
                  },
                  { back: true },
                )
              }}
            >
              {t('circleSetup.back')}
            </QuietLink>
          </Box>
        </Box>
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell key='choose'>
      <Box sx={{ mb: 2, ...enter(0) }}>
        <CircleVignette />
      </Box>
      <OnboardingHeading
        title={t('circleSetup.chooseTitle')}
        subtitle={t('circleSetup.chooseSubtitle')}
      />
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          ...enter(120),
        }}
      >
        <PathOption
          icon={<AddTaskRounded />}
          title={t('circleSetup.startOwn')}
          body={t('circleSetup.startOwnBody')}
          onClick={() => choose('own')}
        />
        <PathOption
          icon={<GroupAddRounded />}
          title={t('circleSetup.joinExisting')}
          body={t('circleSetup.joinExistingBody')}
          onClick={() => choose('join')}
        />
      </Box>
    </OnboardingShell>
  )
}

export default CircleSetupView
