import {
  HourglassEmptyRounded,
  IosShareRounded,
  PersonOffRounded,
} from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { useNotification } from '../../service/NotificationProvider'
import { GetUserCircle, GetUserProfile } from '../../utils/Fetcher'
import { getInviteOrigin, shareInviteLink } from '../../utils/InviteLink'
import {
  clearJoinRequest,
  getJoinRequest,
  JOIN_STATUS,
  resolveJoinRequest,
} from '../../utils/JoinRequest'
import { haptic } from '../../utils/Onboarding'
import { authButtonSx } from '../Authorization/authStyles'
import {
  enter,
  IconHalo,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { useScreenNavigate } from './screenMotion'

const CHECK_EVERY_MS = 15 * 1000

const readJson = async response => {
  if (!response?.ok) throw new Error('Join request check failed')
  return (await response.json()).res
}

const fetchJoinRequest = async code => {
  const [circles, profile] = await Promise.all([
    GetUserCircle().then(readJson),
    GetUserProfile().then(readJson),
  ])
  return { ...resolveJoinRequest({ circles, code, profile }), profile }
}

/**
 * Where a new user waits for a circle admin to let them in. It checks on its
 * own, and again whenever the app comes back to the front, so the button is
 * there for reassurance more than need.
 */
const CircleWaitingView = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const moveTo = useScreenNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { showNotification } = useNotification()

  const [code] = useState(() => location.state?.code ?? getJoinRequest())
  const [note, setNote] = useState(null)
  const [isChecking, setIsChecking] = useState(false)
  const [isSharing, setIsSharing] = useState(false)
  const finished = useRef(false)

  const { data, refetch } = useQuery({
    queryKey: ['joinRequest', code],
    queryFn: () => fetchJoinRequest(code),
    enabled: Boolean(code),
    gcTime: 0,
    // Offline has to fail and say so, not pause and leave the button spinning.
    networkMode: 'always',
    refetchInterval: query =>
      !query.state.data || query.state.data.status === JOIN_STATUS.PENDING
        ? CHECK_EVERY_MS
        : false,
    refetchOnWindowFocus: 'always',
    retry: false,
    staleTime: 0,
  })
  const status = data?.status
  const circleName = data?.circleName
  const isDeclined = status === JOIN_STATUS.DECLINED

  useEffect(() => {
    if (!code) navigate('/', { replace: true })
    else track('onboarding_step_viewed', { step: 'circle_waiting' })
  }, [code, navigate])

  useEffect(() => {
    if (!status || status === JOIN_STATUS.PENDING || finished.current) return
    finished.current = true
    clearJoinRequest()
    track('onboarding_option_selected', {
      step: 'circle_waiting',
      option: status,
    })
    if (status !== JOIN_STATUS.APPROVED) return

    haptic('medium')
    // Everything cached so far belongs to the circle they just left.
    queryClient.setQueryData(
      ['userProfile', localStorage.getItem('token')],
      data.profile,
    )
    queryClient.invalidateQueries({
      predicate: query => query.queryKey[0] !== 'joinRequest',
    })
    navigate('/ready', {
      replace: true,
      state: { joinedCircle: true, circleName },
    })
  }, [circleName, data, navigate, queryClient, status])

  const checkNow = async () => {
    haptic()
    setNote(null)
    setIsChecking(true)
    const result = await refetch()
    setIsChecking(false)
    if (result.isError) setNote(t('circleWaiting.checkFailed'))
    else if (result.data?.status === JOIN_STATUS.PENDING) {
      setNote(t('circleWaiting.notYet'))
    }
  }

  const remindAdmin = async () => {
    haptic()
    setIsSharing(true)
    try {
      const outcome = await shareInviteLink({
        url: `${getInviteOrigin()}/settings/circle?focus=requests`,
        title: t('circleWaiting.shareTitle'),
        text: circleName
          ? t('circleWaiting.shareTextNamed', { name: circleName })
          : t('circleWaiting.shareText'),
        dialogTitle: t('circleWaiting.shareTitle'),
      })
      if (outcome === 'copied') {
        showNotification({
          type: 'success',
          message: t('circleWaiting.linkCopied'),
        })
      }
    } finally {
      setIsSharing(false)
    }
  }

  const leaveTo = (path, { back, state } = {}) => {
    finished.current = true
    clearJoinRequest()
    moveTo(path, { back, replace: true, state })
  }

  const enterOtherCode = () =>
    leaveTo('/circle-setup', { back: true, state: { mode: 'join' } })

  const lookAround = () => {
    track('onboarding_skipped', { step: 'circle_waiting' })
    finished.current = true
    clearJoinRequest()
    navigate('/', { replace: true })
  }

  if (!code || status === JOIN_STATUS.APPROVED) return null

  if (isDeclined) {
    return (
      <OnboardingShell key='declined'>
        <IconHalo icon={<PersonOffRounded />} />
        <OnboardingHeading
          title={t('circleWaiting.declinedTitle')}
          subtitle={t('circleWaiting.declinedBody')}
        />
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            ...enter(120),
          }}
        >
          <Button
            size='lg'
            fullWidth
            onClick={() => leaveTo('/starter')}
            sx={authButtonSx}
          >
            {t('circleSetup.startOwn')}
          </Button>
          <Button
            size='lg'
            variant='plain'
            color='neutral'
            fullWidth
            onClick={enterOtherCode}
            sx={authButtonSx}
          >
            {t('circleWaiting.differentCode')}
          </Button>
        </Box>
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell key='waiting'>
      <IconHalo isWaiting icon={<HourglassEmptyRounded />} />
      <OnboardingHeading
        title={t('circleWaiting.title')}
        subtitle={
          circleName
            ? t('circleWaiting.bodyNamed', { name: circleName })
            : t('circleWaiting.body')
        }
      />

      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          ...enter(120),
        }}
      >
        <Button
          size='lg'
          fullWidth
          loading={isSharing}
          onClick={remindAdmin}
          startDecorator={<IosShareRounded />}
          sx={authButtonSx}
        >
          {t('circleWaiting.remind')}
        </Button>
        <Button
          size='lg'
          variant='soft'
          color='neutral'
          fullWidth
          loading={isChecking}
          onClick={checkNow}
          sx={authButtonSx}
        >
          {t('circleWaiting.check')}
        </Button>

        {/* Always mounted, so screen readers announce the note, and the links
            below do not jump when it appears. */}
        <Typography
          level='body-sm'
          role='status'
          sx={{
            minHeight: '3em',
            textAlign: 'center',
            color: 'text.secondary',
            textWrap: 'pretty',
          }}
        >
          {note ?? t('circleWaiting.autoCheck')}
        </Typography>

        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            columnGap: 2.5,
          }}
        >
          <QuietLink onClick={enterOtherCode}>
            {t('circleWaiting.differentCode')}
          </QuietLink>
          <QuietLink onClick={lookAround}>
            {t('circleWaiting.lookAround')}
          </QuietLink>
        </Box>
        <Typography
          level='body-xs'
          sx={{ textAlign: 'center', color: 'text.secondary' }}
        >
          {t('circleWaiting.lookAroundHint')}
        </Typography>
      </Box>
    </OnboardingShell>
  )
}

export default CircleWaitingView
