import { NotificationsActiveRounded, Repeat } from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { prefersReducedMotion } from '../Chores/components/calendarUtils'
import { CheckCircle, EASE } from './OnboardingParts'
import {
  cardSx,
  MEMBERS,
  NotificationBanner,
  Stage,
} from './OnboardingVignettes'

const FACE = 44
const BANNER_HEIGHT = 60

// One hand-off, in order: whoever has it finishes, it moves to the next person,
// and that person is told. `ms` is how long each moment is shown.
const MOMENTS = {
  waiting: { ms: 1300, next: 'done' },
  done: { ms: 1000, next: 'passed' },
  passed: { ms: 700, next: 'told' },
  told: { ms: 2400, next: 'done' },
}

const nextTurn = turn => (turn + 1) % MEMBERS.length

const eased = (...properties) => ({
  transition: properties
    .map(property => `${property} 480ms ${EASE}`)
    .join(', '),
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
})

const Initial = ({ member, size }) => (
  <Box
    sx={{
      flex: '0 0 auto',
      width: size,
      height: size,
      borderRadius: '50%',
      display: 'grid',
      placeItems: 'center',
      fontSize: size * 0.4,
      fontWeight: 700,
      bgcolor: `${member.color}.softBg`,
      // The soft palettes' own text colours are too faint on these.
      color: 'text.primary',
    }}
  >
    {member.initial}
  </Box>
)

const Task = ({ isDone, member }) => {
  const { t } = useTranslation()
  return (
    <Box
      sx={{
        ...cardSx,
        height: 62,
        px: 1.75,
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
      }}
    >
      <CheckCircle isChecked={isDone} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography level='title-sm' noWrap sx={{ fontWeight: 600 }}>
          {t('onboarding.turns.task')}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.375 }}>
          {!isDone && <Repeat sx={{ fontSize: 13, color: 'text.tertiary' }} />}
          <Typography
            level='body-xs'
            noWrap
            sx={{ color: isDone ? 'primary.plainColor' : 'text.secondary' }}
          >
            {isDone
              ? t('onboarding.turns.doneBy', { name: member.name })
              : t('onboarding.turns.everyMonday')}
          </Typography>
        </Box>
      </Box>
      <Box
        // Pops in for each new person.
        key={member.name}
        sx={{
          animation: `turnFace 420ms ${EASE} backwards`,
          '@keyframes turnFace': {
            from: { opacity: 0, transform: 'scale(0.6)' },
          },
        }}
      >
        <Initial member={member} size={30} />
      </Box>
    </Box>
  )
}

/** Who has it now and who is next. The ring moves on by itself. */
const Faces = ({ turn }) => {
  const { t } = useTranslation()
  const column = 100 / MEMBERS.length
  return (
    <Box sx={{ ...cardSx, pt: 1.5, pb: 1.25, px: 1 }}>
      <Box sx={{ position: 'relative', display: 'flex' }}>
        <Box
          sx={{
            position: 'absolute',
            top: -4,
            insetInlineStart: `${turn * column}%`,
            width: `${column}%`,
            display: 'grid',
            justifyItems: 'center',
            ...eased('inset-inline-start'),
          }}
        >
          <Box
            sx={{
              width: FACE + 8,
              height: FACE + 8,
              borderRadius: '50%',
              border: '2px solid',
              borderColor: 'primary.500',
            }}
          />
        </Box>
        {MEMBERS.map((member, index) => {
          const isNow = index === turn
          const isNext = index === nextTurn(turn)
          return (
            <Box
              key={member.name}
              sx={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <Initial member={member} size={FACE} />
              <Typography
                level='body-xs'
                noWrap
                textColor='text.primary'
                sx={{ mt: 0.75, maxWidth: '100%', fontWeight: 600 }}
              >
                {member.name}
              </Typography>
              <Box
                sx={{
                  mt: 0.25,
                  px: 0.875,
                  height: 18,
                  maxWidth: '100%',
                  borderRadius: '999px',
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  lineHeight: '18px',
                  whiteSpace: 'nowrap',
                  bgcolor: isNow
                    ? 'primary.softBg'
                    : isNext
                      ? 'neutral.softBg'
                      : 'transparent',
                  color: isNow ? 'primary.softColor' : 'text.secondary',
                  ...eased('background-color', 'color'),
                }}
              >
                {isNow && t('onboarding.turns.now')}
                {isNext && t('onboarding.turns.next')}
              </Box>
            </Box>
          )
        })}
      </Box>
      <Typography
        level='body-xs'
        sx={{
          mt: 1,
          px: 0.5,
          textAlign: 'center',
          textWrap: 'balance',
          color: 'text.secondary',
        }}
      >
        {t('onboarding.turns.ways')}
      </Typography>
    </Box>
  )
}

/**
 * A task passed round the household: done, handed on, and the next person told,
 * without anyone having to ask. Moves only while its slide is the one on
 * screen; with reduced motion it shows the moment after a hand-off.
 */
export const TakesTurnsVignette = ({ isActive }) => {
  const { t } = useTranslation()
  const [{ moment, turn }, setShown] = useState(() =>
    prefersReducedMotion()
      ? { moment: 'told', turn: 1 }
      : { moment: 'waiting', turn: 0 },
  )

  useEffect(() => {
    if (!isActive || prefersReducedMotion()) return undefined
    const { ms, next } = MOMENTS[moment]
    const timer = setTimeout(
      () =>
        setShown({
          moment: next,
          turn: next === 'passed' ? nextTurn(turn) : turn,
        }),
      ms,
    )
    return () => clearTimeout(timer)
  }, [isActive, moment, turn])

  const member = MEMBERS[turn]
  return (
    <Stage
      sx={{
        // Leaves room for the copy and the buttons on a small phone.
        '@media (max-height: 700px)': { zoom: 0.88 },
        '@media (max-height: 600px)': { zoom: 0.75 },
      }}
    >
      <Task isDone={moment === 'done'} member={member} />
      <Faces turn={turn} />
      {/* Keeps its room, so nothing jumps when the banner comes and goes. */}
      <Box sx={{ minHeight: BANNER_HEIGHT }}>
        {moment === 'told' && (
          <NotificationBanner
            key={turn}
            icon={<NotificationsActiveRounded />}
            title={t('onboarding.turns.yourTurn', { name: member.name })}
            body={t('onboarding.turns.yourTurnBody')}
            delay={0}
          />
        )}
      </Box>
    </Stage>
  )
}
