import { AutoAwesome } from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { APPROVAL_MODE } from './assistantActions'
import { getAssistantWaitStatus } from './assistantProgress'

const AssistantProgress = ({ approvalMode, startedAt }) => {
  const { t } = useTranslation('common')
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    const update = () => setNow(performance.now())
    update()
    const interval = setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [startedAt])

  const { elapsed, phase } = getAssistantWaitStatus(startedAt, now)
  const detail =
    phase === 'longWait'
      ? t('assistant.progress.keepWorking')
      : approvalMode === APPROVAL_MODE.AUTO
        ? t('assistant.progress.autoChanges')
        : t('assistant.progress.reviewChanges')

  return (
    <Box
      sx={{
        alignItems: 'flex-start',
        display: 'flex',
        gap: 1.25,
        py: 0.5,
        animation: 'assistantIn 220ms cubic-bezier(.2,.8,.2,1) both',
        '@keyframes assistantIn': {
          from: { opacity: 0, transform: 'translateY(4px)' },
        },
        '@media (prefers-reduced-motion: reduce)': {
          animation: 'none',
        },
      }}
    >
      <Box
        aria-hidden='true'
        sx={{
          alignItems: 'center',
          backgroundColor: 'primary.softBg',
          backgroundImage:
            'linear-gradient(130deg, transparent 20%, var(--joy-palette-background-surface) 50%, transparent 80%)',
          backgroundSize: '220% 100%',
          borderRadius: 'md',
          color: 'primary.solidBg',
          display: 'flex',
          flexShrink: 0,
          height: 32,
          justifyContent: 'center',
          width: 32,
          animation: 'assistantActivity 2.6s ease-in-out infinite',
          '@keyframes assistantActivity': {
            '0%, 25%': { backgroundPosition: '100% 0' },
            '75%, 100%': { backgroundPosition: '0 0' },
          },
          '@media (prefers-reduced-motion: reduce)': {
            animation: 'none',
            backgroundImage: 'none',
          },
        }}
      >
        <AutoAwesome sx={{ fontSize: 17 }} />
      </Box>
      <Box role='status' sx={{ flex: 1, minWidth: 0, pt: 0.25 }}>
        <Typography level='title-sm'>
          {t(`assistant.progress.${phase}`)}
        </Typography>
        <Typography level='body-xs' textColor='text.tertiary'>
          {detail}
        </Typography>
      </Box>
      {elapsed && (
        <Typography
          component='span'
          level='body-xs'
          role='timer'
          aria-label={t('assistant.progress.elapsed')}
          sx={{
            color: 'text.tertiary',
            fontVariantNumeric: 'tabular-nums',
            mt: 0.25,
          }}
        >
          {elapsed}
        </Typography>
      )}
    </Box>
  )
}

AssistantProgress.propTypes = {
  approvalMode: PropTypes.oneOf(Object.values(APPROVAL_MODE)).isRequired,
  startedAt: PropTypes.number.isRequired,
}

export default AssistantProgress
