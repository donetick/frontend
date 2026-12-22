import { ChevronRight, Pause, PlayArrow } from '@mui/icons-material'
import { Box, Button, Sheet, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useThemeSkin } from '../../contexts/ThemeSkinContext'
import { ChoreStatus } from '../../utils/Chores'

const getElapsed = ({ duration, status, timerUpdatedAt }) => {
  const base = duration || 0
  if (status !== ChoreStatus.ACTIVE || !timerUpdatedAt) return base
  const running = Math.floor(
    (Date.now() - new Date(timerUpdatedAt).getTime()) / 1000,
  )
  return base + Math.max(0, running)
}

const formatTime = seconds =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map(part => String(part).padStart(2, '0'))
    .join(':')

/** The running (or paused) timer: elapsed time, its one control, and a way in. */
const TimePassedCard = ({
  chore,
  disabled = false,
  onPause,
  onResume,
  onShowDetails,
}) => {
  const { t } = useTranslation(['timer', 'chores'])
  const { fmt } = useLocalization()
  const { skin } = useThemeSkin()
  const completionColor = skin === 'default' ? 'success' : 'primary'
  const { duration, startTime, status, timerUpdatedAt } = chore
  const isRunning = status === ChoreStatus.ACTIVE
  const [elapsed, setElapsed] = useState(() => getElapsed(chore))

  useEffect(() => {
    const tick = () =>
      setElapsed(getElapsed({ duration, status, timerUpdatedAt }))
    tick()
    if (!isRunning) return undefined
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [duration, isRunning, status, timerUpdatedAt])

  return (
    <Sheet
      variant='soft'
      color={isRunning ? 'warning' : 'neutral'}
      sx={{
        alignItems: 'center',
        borderRadius: 'md',
        display: 'flex',
        gap: 1,
        mb: 1,
        p: 1,
      }}
    >
      <Box
        component='button'
        type='button'
        onClick={onShowDetails}
        title={t('chores:choreView.timerDetails')}
        sx={{
          alignItems: 'center',
          bgcolor: 'transparent',
          border: 0,
          borderRadius: 'sm',
          color: 'text.primary',
          cursor: 'pointer',
          display: 'flex',
          flex: 1,
          font: 'inherit',
          gap: 0.5,
          minHeight: 44,
          minWidth: 0,
          px: 0.5,
          textAlign: 'start',
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.500',
          },
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            level='title-lg'
            role='timer'
            sx={{ color: 'inherit', fontVariantNumeric: 'tabular-nums' }}
          >
            {formatTime(elapsed)}
          </Typography>
          <Typography level='body-sm' sx={{ color: 'inherit' }}>
            {isRunning && startTime
              ? t('chores:choreView.timerRunningSince', {
                  time: fmt.time(startTime),
                })
              : t(
                  isRunning
                    ? 'chores:choreView.timer.active'
                    : 'chores:choreView.timer.paused',
                )}
          </Typography>
        </Box>
        <ChevronRight
          aria-hidden
          sx={{
            fontSize: 20,
            '[dir="rtl"] &': { transform: 'scaleX(-1)' },
          }}
        />
      </Box>
      <Button
        variant={isRunning ? 'outlined' : 'solid'}
        color={isRunning ? 'neutral' : completionColor}
        disabled={disabled}
        onClick={isRunning ? onPause : onResume}
        startDecorator={isRunning ? <Pause /> : <PlayArrow />}
        sx={{ minHeight: 44 }}
      >
        {t(isRunning ? 'pause' : 'resume')}
      </Button>
    </Sheet>
  )
}

export default TimePassedCard
