import { AddRounded, CheckRounded } from '@mui/icons-material'
import { Box, Button, Input, Link, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import {
  buildCustomFirstChore,
  FIRST_CHORE_STARTERS,
} from '../../data/firstChoreStarters'
import { useCreateChore } from '../../queries/ChoreQueries'
import { useNotification } from '../../service/NotificationProvider'
import { haptic } from '../../utils/Onboarding'
import {
  getOnboardingFlow,
  markFirstChoreAdded,
} from '../../utils/OnboardingFunnel'
import { authButtonSx } from '../Authorization/authStyles'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const enter = (delay = 0) => ({
  animation: `firstChoreIn 520ms ${EASE} ${delay}ms both`,
  '@keyframes firstChoreIn': {
    from: { opacity: 0, transform: 'translateY(12px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

/**
 * The step between setting up the household and the upgrade offer: put one
 * real, recurring chore in the account.
 *
 * An empty task list makes every claim the paywall makes abstract — "never
 * argue about trash day again" only lands once trash day is actually in there.
 * The starters are one tap because typing a task name is the single most
 * skippable thing you can ask a new user to do.
 */
const FirstChoreView = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { showError } = useNotification()
  const createChore = useCreateChore()
  const [selected, setSelected] = useState(null)
  const [customName, setCustomName] = useState('')
  const [busy, setBusy] = useState(false)

  const flow = getOnboardingFlow()
  const isCustom = selected === 'custom'
  const canSubmit = isCustom ? Boolean(customName.trim()) : Boolean(selected)

  // The attribution survey sits between here and the offer, so the marketing
  // question is asked once the user has something to show for the signup.
  const next = () => navigate('/heard-about', { replace: true })

  const select = id => {
    haptic()
    setSelected(current => (current === id ? null : id))
  }

  const skip = () => {
    track('onboarding_skipped', { flow, step: 'first_chore' })
    next()
  }

  const addChore = async () => {
    if (!canSubmit || busy) return

    const starter = FIRST_CHORE_STARTERS.find(item => item.id === selected)
    const chore = starter
      ? starter.buildChore()
      : buildCustomFirstChore(customName)

    setBusy(true)
    haptic('medium')
    try {
      // Reuses the app's own create mutation, so this task gets the same
      // offline queueing, cache seeding and `chore_created` event as one made
      // from the task list.
      await createChore.mutateAsync({ ...chore, source: 'quick_add' })
      markFirstChoreAdded()
      track('first_chore_added', {
        flow,
        starter_id: starter ? starter.id : 'custom',
      })
      next()
    } catch (error) {
      console.error('Failed to create first chore:', error)
      // Never strand a new user on this screen: the task list is one tap away
      // and they can add it there.
      showError({
        title: t('onboarding.firstChore.errorTitle'),
        message: t('onboarding.firstChore.errorMessage'),
      })
      setBusy(false)
    }
  }

  return (
    <Box
      component='main'
      sx={{
        minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        px: 3,
        pb: 3,
        bgcolor: 'background.body',
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: 420,
          my: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box sx={{ textAlign: 'center', mb: 3, ...enter(0) }}>
          <Typography
            level='h1'
            sx={{
              fontSize: '1.75rem',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              textWrap: 'balance',
            }}
          >
            {t('onboarding.firstChore.title')}
          </Typography>
          <Typography
            level='body-md'
            sx={{ mt: 1, color: 'text.secondary', textWrap: 'pretty' }}
          >
            {t('onboarding.firstChore.subtitle')}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            ...enter(60),
          }}
        >
          {FIRST_CHORE_STARTERS.map(starter => {
            const active = selected === starter.id
            return (
              <Box
                key={starter.id}
                component='button'
                type='button'
                onClick={() => select(starter.id)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                  px: 2,
                  py: 1.5,
                  borderRadius: '14px',
                  border: '1px solid',
                  borderColor: active ? 'primary.500' : 'divider',
                  bgcolor: active ? 'primary.softBg' : 'background.surface',
                  color: 'text.primary',
                  font: 'inherit',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}`,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography level='title-sm' sx={{ fontWeight: 600 }}>
                    {t(`onboarding.firstChore.starters.${starter.id}Label`)}
                  </Typography>
                  <Typography
                    level='body-sm'
                    sx={{ mt: 0.25, color: 'text.secondary' }}
                  >
                    {t(`onboarding.firstChore.starters.${starter.id}Schedule`)}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    flex: '0 0 auto',
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    border: '1.5px solid',
                    borderColor: active
                      ? 'primary.500'
                      : 'neutral.outlinedBorder',
                    bgcolor: active ? 'primary.500' : 'transparent',
                    color: 'common.white',
                    '& svg': { fontSize: '0.9rem' },
                  }}
                >
                  {active && <CheckRounded />}
                </Box>
              </Box>
            )
          })}

          {isCustom ? (
            <Box sx={{ mt: 0.5 }}>
              <Input
                placeholder={t('onboarding.firstChore.customPlaceholder')}
                value={customName}
                onChange={e => setCustomName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') addChore()
                }}
                size='lg'
                fullWidth
                autoFocus
              />
            </Box>
          ) : (
            <Box sx={{ textAlign: 'center', mt: 0.5 }}>
              <Link
                component='button'
                type='button'
                level='body-sm'
                color='neutral'
                underline='hover'
                startDecorator={<AddRounded fontSize='small' />}
                onClick={() => select('custom')}
              >
                {t('onboarding.firstChore.addOwn')}
              </Link>
            </Box>
          )}
        </Box>

        <Box sx={{ mt: 3, ...enter(120) }}>
          <Button
            size='lg'
            fullWidth
            loading={busy}
            disabled={!canSubmit}
            onClick={addChore}
            sx={authButtonSx}
          >
            {t('onboarding.firstChore.addButton')}
          </Button>
        </Box>

        <Box sx={{ textAlign: 'center', mt: 1.5, ...enter(150) }}>
          <Link
            component='button'
            type='button'
            level='body-sm'
            color='neutral'
            underline='hover'
            disabled={busy}
            onClick={skip}
          >
            {t('onboarding.firstChore.skip')}
          </Link>
        </Box>
      </Box>
    </Box>
  )
}

export default FirstChoreView
