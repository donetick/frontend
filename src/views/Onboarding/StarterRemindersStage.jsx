import {
  NightsStayRounded,
  NotificationsActiveRounded,
  WbSunnyRounded,
  WbTwilightRounded,
} from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../../analytics'
import { useLocalization } from '../../contexts/LocalizationContext'
import { DEFAULT_REMINDER_HOUR, REMINDER_TIMES } from '../../data/starterTasks'
import {
  markNotificationsAsked,
  requestNotificationPermission,
} from '../../utils/NotificationPermission'
import { haptic } from '../../utils/Onboarding'
import { authButtonSx } from '../Authorization/authStyles'
import { describeDue } from './describeDue'
import {
  ChoiceTile,
  EASE,
  enter,
  FooterLinks,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { NotificationBanner, Stage } from './OnboardingVignettes'

const TIME_ICONS = {
  morning: <WbSunnyRounded />,
  afterWork: <WbTwilightRounded />,
  evening: <NightsStayRounded />,
}

/** The phone at that hour, with one of their own tasks on it. */
const LockScreen = ({ day, time, title }) => {
  const { t } = useTranslation()
  return (
    <Stage sx={{ mb: 4, '@media (max-height: 740px)': { mb: 2 } }}>
      <Box
        // Remounting replays the entrance, so each pick rings again.
        key={time}
        sx={{
          textAlign: 'center',
          animation: `clockIn 460ms ${EASE} both`,
          '@keyframes clockIn': {
            from: { opacity: 0, transform: 'translateY(8px)' },
            to: { opacity: 1, transform: 'none' },
          },
        }}
      >
        <Typography level='body-sm' textColor='text.secondary'>
          {day}
        </Typography>
        <Typography
          textColor='text.primary'
          sx={{
            fontSize: '3.25rem',
            fontWeight: 700,
            letterSpacing: '-0.03em',
            lineHeight: 1.15,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {time}
        </Typography>
      </Box>
      <NotificationBanner
        key={`banner-${time}`}
        icon={<NotificationsActiveRounded />}
        title={title}
        body={t('starterTasks.reminders.dueNow')}
        delay={220}
      />
    </Stage>
  )
}

/**
 * When to be reminded, asked before the phone's own popup so that has a reason
 * behind it. Either answer saves the tasks with the chosen time, so turning
 * notifications on later just works. `onSkip` leaves without saving.
 */
const StarterRemindersStage = ({
  isAllowed,
  isTyped,
  onBack,
  onDone,
  onSave,
  onSkip,
  tasks,
}) => {
  const { t } = useTranslation()
  const { fmt } = useLocalization()
  const [hour, setHour] = useState(DEFAULT_REMINDER_HOUR)
  const [busy, setBusy] = useState(null)

  // Tasks typed with a time keep it. If they all have one, there is only the
  // permission left to ask for.
  const asksForTime = tasks.some(task => task.usesHour)
  const byDue = tasks
    .map(task => ({ ...task, due: task.dueAt(hour) }))
    .filter(task => task.due)
    .sort((a, b) => new Date(a.due) - new Date(b.due))
  const sample = byDue.find(task => task.usesHour) ?? byDue[0]
  const clock = value => fmt.time(moment().startOf('day').hour(value))

  const finish = async wantsReminders => {
    setBusy(wantsReminders ? 'on' : 'off')
    haptic('medium')
    if (!(await onSave(hour))) {
      setBusy(null)
      return
    }
    if (asksForTime) {
      track('onboarding_option_selected', {
        step: 'reminder_time',
        option: REMINDER_TIMES.find(time => time.hour === hour).key,
      })
    }
    markNotificationsAsked()
    if (wantsReminders) {
      const granted = await requestNotificationPermission()
      if (!isAllowed) {
        track('onboarding_option_selected', {
          step: 'notifications',
          option: granted ? 'allowed' : 'denied',
        })
      }
    } else {
      track('onboarding_option_selected', {
        step: 'notifications',
        option: 'not_now',
      })
    }
    onDone()
  }

  const title = asksForTime ? 'title' : 'titleOwnTimes'
  let subtitle = 'subtitle'
  if (!asksForTime) subtitle = 'subtitleOwnTimes'
  else if (isTyped) subtitle = 'subtitleTyped'

  return (
    // Going on saves the tasks and brings up the phone's popup: only a tap.
    <OnboardingShell
      progress={60}
      onSwipeBack={busy ? undefined : onBack}
      footer={
        <>
          <Button
            size='lg'
            fullWidth
            loading={busy === 'on'}
            disabled={Boolean(busy)}
            onClick={() => finish(true)}
            sx={authButtonSx}
          >
            {isAllowed
              ? t('starterTasks.reminders.continue')
              : t('starterTasks.reminders.turnOn')}
          </Button>
          {!isAllowed && (
            <Button
              size='lg'
              variant='plain'
              color='neutral'
              fullWidth
              loading={busy === 'off'}
              disabled={Boolean(busy)}
              onClick={() => finish(false)}
              sx={{ ...authButtonSx, mt: 0.5 }}
            >
              {t('starterTasks.reminders.notNow')}
            </Button>
          )}
          <FooterLinks>
            <QuietLink disabled={Boolean(busy)} onClick={onBack}>
              {t('starterTasks.back')}
            </QuietLink>
            {onSkip && (
              <QuietLink disabled={Boolean(busy)} onClick={onSkip}>
                {t('starterTasks.skip')}
              </QuietLink>
            )}
          </FooterLinks>
        </>
      }
    >
      <LockScreen
        day={describeDue(sample.due, { fmt, t, withTime: false })}
        time={fmt.time(sample.due)}
        title={sample.title}
      />
      <OnboardingHeading
        mb={3}
        title={t(`starterTasks.reminders.${title}`)}
        subtitle={t(`starterTasks.reminders.${subtitle}`)}
      />

      {asksForTime && (
        <Box
          role='radiogroup'
          aria-label={t('starterTasks.reminders.title')}
          sx={{ display: 'flex', gap: 1, ...enter(120) }}
        >
          {REMINDER_TIMES.map(time => (
            <ChoiceTile
              key={time.key}
              detail={clock(time.hour)}
              disabled={Boolean(busy)}
              icon={TIME_ICONS[time.key]}
              isActive={time.hour === hour}
              onClick={() => {
                haptic()
                setHour(time.hour)
              }}
            >
              {t(`starterTasks.reminders.times.${time.key}`)}
            </ChoiceTile>
          ))}
        </Box>
      )}

      <Typography
        level='body-sm'
        aria-live='polite'
        sx={{ mt: 2, textAlign: 'center', color: 'text.secondary' }}
      >
        {t('starterTasks.reminders.first', {
          when: describeDue(byDue[0].due, { fmt, t }),
        })}
      </Typography>
    </OnboardingShell>
  )
}

export default StarterRemindersStage
