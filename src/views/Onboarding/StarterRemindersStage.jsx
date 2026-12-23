import { NotificationsActiveRounded } from '@mui/icons-material'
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
import { QuietLink } from './OnboardingParts'
import { EASE, enter, Heading, Shell } from './StarterParts'

const SampleNotification = ({ time, title }) => {
  const { t } = useTranslation()
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        p: 1.75,
        mb: 3,
        borderRadius: '16px',
        bgcolor: 'neutral.softBg',
        ...enter(60),
      }}
    >
      <Box
        sx={{
          flex: '0 0 auto',
          width: 38,
          height: 38,
          borderRadius: '10px',
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'primary.500',
          color: 'common.white',
          '--Icon-color': 'currentColor',
        }}
      >
        <NotificationsActiveRounded />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          level='body-sm'
          sx={{ fontWeight: 600 }}
          textColor='text.primary'
        >
          {title}
        </Typography>
        <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
          {t('starterTasks.reminders.dueNow')}
        </Typography>
      </Box>
      <Typography level='body-xs' sx={{ alignSelf: 'flex-start' }}>
        {time}
      </Typography>
    </Box>
  )
}

/**
 * When to be reminded, asked before the phone's own popup so that has a reason
 * behind it. Either answer saves the tasks with the chosen time, so turning
 * notifications on later just works.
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
    <Shell progress={60}>
      <Heading
        title={t(`starterTasks.reminders.${title}`)}
        subtitle={t(`starterTasks.reminders.${subtitle}`)}
      />

      <SampleNotification time={fmt.time(sample.due)} title={sample.title} />

      {asksForTime && (
        <Box
          role='radiogroup'
          aria-label={t('starterTasks.reminders.title')}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1.25,
            ...enter(100),
          }}
        >
          {REMINDER_TIMES.map(time => {
            const active = time.hour === hour
            return (
              <Box
                key={time.key}
                component='button'
                type='button'
                role='radio'
                aria-checked={active}
                disabled={Boolean(busy)}
                onClick={() => {
                  haptic()
                  setHour(time.hour)
                }}
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  minHeight: 54,
                  px: 2.25,
                  borderRadius: '14px',
                  border: '1px solid',
                  borderColor: active ? 'primary.500' : 'divider',
                  bgcolor: active ? 'primary.softBg' : 'background.surface',
                  color: active ? 'primary.plainColor' : 'text.primary',
                  font: 'inherit',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}`,
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: 'primary.500',
                    outlineOffset: '2px',
                  },
                }}
              >
                <span>{t(`starterTasks.reminders.times.${time.key}`)}</span>
                <span>{clock(time.hour)}</span>
              </Box>
            )
          })}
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

      <Box sx={{ mt: 4, ...enter(140) }}>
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
            sx={{ ...authButtonSx, mt: 1 }}
          >
            {t('starterTasks.reminders.notNow')}
          </Button>
        )}
      </Box>
      <Box
        sx={{ display: 'flex', justifyContent: 'center', gap: 2.5, mt: 0.5 }}
      >
        <QuietLink disabled={Boolean(busy)} onClick={onBack}>
          {t('starterTasks.back')}
        </QuietLink>
        <QuietLink disabled={Boolean(busy)} onClick={onSkip}>
          {t('starterTasks.skip')}
        </QuietLink>
      </Box>
    </Shell>
  )
}

export default StarterRemindersStage
