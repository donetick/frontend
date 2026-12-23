import {
  ChecklistRounded,
  CheckRounded,
  CleaningServicesRounded,
  ComputerRounded,
  DescriptionRounded,
  DirectionsCarRounded,
  FamilyRestroomRounded,
  FavoriteRounded,
  GroupRounded,
  HomeRepairServiceRounded,
  KitchenRounded,
  LocalLaundryServiceRounded,
  PersonRounded,
  PetsRounded,
  SavingsRounded,
} from '@mui/icons-material'
import { Box, Button, Link, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import {
  buildStarterSuggestions,
  HOUSEHOLD_TYPES,
  scheduleStarterDue,
  STARTER_INTERESTS,
  starterImportText,
} from '../../data/starterTasks'
import { useCreateChore } from '../../queries/ChoreQueries'
import { useResource } from '../../queries/ResourceQueries'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { haptic } from '../../utils/Onboarding'
import { buildImportPayload } from '../../utils/taskImport/buildImportPayload'
import { createImportTasks } from '../../utils/taskImport/createImportTasks'
import {
  parseTaskImportDocument,
  resolveTaskImport,
} from '../../utils/taskImport/parseTaskImport'
import { authButtonSx } from '../Authorization/authStyles'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const enter = (delay = 0) => ({
  animation: `starterIn 520ms ${EASE} ${delay}ms both`,
  '@keyframes starterIn': {
    from: { opacity: 0, transform: 'translateY(12px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

const HOUSEHOLD_ICONS = {
  solo: <PersonRounded />,
  partner: <FavoriteRounded />,
  roommates: <GroupRounded />,
  family: <FamilyRestroomRounded />,
}

const INTEREST_ICONS = {
  cleaning: <CleaningServicesRounded />,
  kitchen: <KitchenRounded />,
  pets: <PetsRounded />,
  money: <SavingsRounded />,
  car: <DirectionsCarRounded />,
  homeMaintenance: <HomeRepairServiceRounded />,
  appliances: <LocalLaundryServiceRounded />,
  tech: <ComputerRounded />,
  documents: <DescriptionRounded />,
  todos: <ChecklistRounded />,
}

const Shell = ({ children }) => (
  <Box
    component='main'
    sx={{
      minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      px: 3,
      py: 3,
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
      {children}
    </Box>
  </Box>
)

const Heading = ({ subtitle, title }) => (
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
      {title}
    </Typography>
    <Typography
      level='body-md'
      sx={{ mt: 1, color: 'text.secondary', textWrap: 'pretty' }}
    >
      {subtitle}
    </Typography>
  </Box>
)

const SectionLabel = ({ children }) => (
  <Typography
    level='title-sm'
    sx={{ mb: 1, color: 'text.secondary', fontWeight: 600 }}
  >
    {children}
  </Typography>
)

// A pill that toggles. `role` and `aria-checked` come from the caller: radio
// for the single-choice household question, checkbox for interests.
const ChoicePill = ({ active, children, icon, onClick, role }) => (
  <Box
    component='button'
    type='button'
    role={role}
    aria-checked={active}
    onClick={onClick}
    sx={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 0.75,
      px: 1.5,
      py: 1,
      borderRadius: '999px',
      border: '1px solid',
      borderColor: active ? 'primary.500' : 'divider',
      bgcolor: active ? 'primary.softBg' : 'background.surface',
      color: active ? 'primary.plainColor' : 'text.primary',
      font: 'inherit',
      fontWeight: 600,
      fontSize: '0.875rem',
      cursor: 'pointer',
      transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}`,
      '& svg': { fontSize: '1.15rem' },
      '&:focus-visible': {
        outline: '2px solid',
        outlineColor: 'primary.500',
        outlineOffset: '2px',
      },
    }}
  >
    {icon}
    {children}
  </Box>
)

const Tick = ({ active }) => (
  <Box
    sx={{
      flex: '0 0 auto',
      width: 22,
      height: 22,
      borderRadius: '6px',
      display: 'grid',
      placeItems: 'center',
      border: '1.5px solid',
      borderColor: active ? 'primary.500' : 'neutral.outlinedBorder',
      bgcolor: active ? 'primary.500' : 'transparent',
      color: 'common.white',
      '& svg': { fontSize: '0.9rem' },
    }}
  >
    {active && <CheckRounded />}
  </Box>
)

const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * For someone starting their own circle: turns "what do you want remembered" into a
 * handful of real, recurring tasks, so the first visit to the task list is not
 * an empty page. Two beats: the questions, then the suggestions to tick.
 * Skippable throughout.
 */
const StarterTasksView = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { showError } = useNotification()
  const { data: userProfile } = useUserProfile()
  const { data: resource } = useResource()
  const createChore = useCreateChore()

  const [stage, setStage] = useState('questions')
  const [household, setHousehold] = useState(null)
  const [interests, setInterests] = useState([])
  const [suggestions, setSuggestions] = useState([])
  const [isAdding, setIsAdding] = useState(false)

  useEffect(() => {
    track('onboarding_step_viewed', {
      step: stage === 'questions' ? 'starter' : 'starter_review',
    })
  }, [stage])

  // A solo household has nobody to invite, and a single-circle server has no
  // invites: skip that screen. An unanswered question keeps it.
  const nextPath =
    household === 'solo' || resource?.single_circle_instance
      ? '/bridge-intro'
      : '/circle-invite'
  const goNext = () => navigate(nextPath, { replace: true })

  const toggleInterest = interest => {
    haptic()
    setInterests(current =>
      current.includes(interest)
        ? current.filter(item => item !== interest)
        : [...current, interest],
    )
  }

  const selectedCount = suggestions.filter(item => item.selected).length
  const onlyTodos = interests.length > 0 && interests.every(i => i === 'todos')

  const recordAnswers = () => {
    if (household) {
      track('onboarding_option_selected', {
        step: 'household',
        option: household,
      })
    }
    if (interests.length) {
      track('onboarding_option_selected', {
        step: 'interests',
        option: [...interests].sort().join(','),
      })
    }
  }

  const showSuggestions = () => {
    haptic('medium')
    recordAnswers()
    const next = buildStarterSuggestions({ household, interests })
    if (!next.length) {
      // Only "my own to-dos": nothing to suggest, the task list's own input
      // is the right next step.
      goNext()
      return
    }
    setSuggestions(next)
    setStage('review')
  }

  const skip = () => {
    track('onboarding_skipped', {
      step: stage === 'questions' ? 'starter' : 'starter_review',
    })
    if (stage === 'questions') recordAnswers()
    goNext()
  }

  const toggleSuggestion = key => {
    haptic()
    // Reschedule so a ticked task stays due today when the one that was is
    // unticked. Order stays put: rows must not jump under the finger.
    setSuggestions(current =>
      scheduleStarterDue(
        current.map(item =>
          item.key === key ? { ...item, selected: !item.selected } : item,
        ),
      ),
    )
  }

  const addTasks = async () => {
    const picked = suggestions.filter(item => item.selected)
    if (!picked.length || !userProfile?.id) return
    setIsAdding(true)
    haptic('medium')

    const results = new Map()
    try {
      const document = parseTaskImportDocument(starterImportText(picked))
      const { errors, tasks } = resolveTaskImport(document)
      if (errors.length) console.error('Starter tasks did not resolve', errors)

      await createImportTasks({
        tasks,
        successful: new Set(),
        buildPayload: task => ({
          ...buildImportPayload(task, {
            labelIds: [],
            projectId: 'default',
            userId: userProfile.id,
          }),
          source: 'starter',
        }),
        create: payload => createChore.mutateAsync(payload),
        onResult: (key, result) => results.set(key, result),
      })
    } catch (error) {
      console.error('Starter tasks failed', error)
    } finally {
      setIsAdding(false)
    }

    const created = [...results.values()].filter(result => result.ok).length
    if (!created) {
      showError({
        title: t('starterTasks.failedTitle'),
        message: t('starterTasks.failedBody'),
      })
      return
    }
    goNext()
  }

  const dueLabel = days =>
    days === 0
      ? t('starterTasks.dueToday')
      : days === 1
        ? t('starterTasks.dueTomorrow')
        : t('starterTasks.dueInDays', { count: days })

  if (stage === 'review') {
    return (
      <Shell>
        <Heading
          title={t('starterTasks.reviewTitle')}
          subtitle={t('starterTasks.reviewSubtitle')}
        />

        <Box
          role='group'
          aria-label={t('starterTasks.reviewTitle')}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            ...enter(60),
          }}
        >
          {suggestions.map(item => (
            <Box
              key={item.key}
              component='button'
              type='button'
              role='checkbox'
              aria-checked={item.selected}
              onClick={() => toggleSuggestion(item.key)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                px: 1.75,
                py: 1.25,
                borderRadius: '14px',
                border: '1px solid',
                borderColor: item.selected ? 'primary.500' : 'divider',
                bgcolor: item.selected
                  ? 'primary.softBg'
                  : 'background.surface',
                color: 'text.primary',
                font: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
                transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}`,
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.500',
                  outlineOffset: '2px',
                },
              }}
            >
              <Tick active={item.selected} />
              <Box sx={{ minWidth: 0 }}>
                <Typography level='body-sm' sx={{ fontWeight: 600 }}>
                  {item.title}
                </Typography>
                <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
                  {[
                    item.repeat ? capitalize(item.repeat) : null,
                    dueLabel(item.due),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>

        <Box sx={{ mt: 3, ...enter(120) }}>
          <Button
            size='lg'
            fullWidth
            loading={isAdding}
            disabled={!selectedCount}
            onClick={addTasks}
            sx={authButtonSx}
          >
            {t('starterTasks.addTasks', { count: selectedCount })}
          </Button>
        </Box>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'center',
            gap: 2.5,
            mt: 1.5,
            ...enter(150),
          }}
        >
          <Link
            component='button'
            type='button'
            level='body-sm'
            color='neutral'
            underline='hover'
            disabled={isAdding}
            onClick={() => setStage('questions')}
          >
            {t('starterTasks.back')}
          </Link>
          <Link
            component='button'
            type='button'
            level='body-sm'
            color='neutral'
            underline='hover'
            disabled={isAdding}
            onClick={skip}
          >
            {t('starterTasks.skip')}
          </Link>
        </Box>
      </Shell>
    )
  }

  return (
    <Shell>
      <Heading
        title={t('starterTasks.title')}
        subtitle={t('starterTasks.subtitle')}
      />

      <Box sx={{ mb: 3, ...enter(60) }}>
        <SectionLabel>{t('starterTasks.householdLabel')}</SectionLabel>
        <Box
          role='radiogroup'
          aria-label={t('starterTasks.householdLabel')}
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}
        >
          {HOUSEHOLD_TYPES.map(type => (
            <ChoicePill
              key={type}
              role='radio'
              active={household === type}
              icon={HOUSEHOLD_ICONS[type]}
              onClick={() => {
                haptic()
                setHousehold(current => (current === type ? null : type))
              }}
            >
              {t(`starterTasks.household.${type}`)}
            </ChoicePill>
          ))}
        </Box>
      </Box>

      <Box sx={{ ...enter(100) }}>
        <SectionLabel>{t('starterTasks.interestsLabel')}</SectionLabel>
        <Box
          role='group'
          aria-label={t('starterTasks.interestsLabel')}
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}
        >
          {STARTER_INTERESTS.map(interest => (
            <ChoicePill
              key={interest}
              role='checkbox'
              active={interests.includes(interest)}
              icon={INTEREST_ICONS[interest]}
              onClick={() => toggleInterest(interest)}
            >
              {t(`starterTasks.interests.${interest}`)}
            </ChoicePill>
          ))}
        </Box>
      </Box>

      <Box sx={{ mt: 4, ...enter(140) }}>
        <Button
          size='lg'
          fullWidth
          disabled={!interests.length}
          onClick={showSuggestions}
          sx={authButtonSx}
        >
          {onlyTodos
            ? t('starterTasks.continue')
            : t('starterTasks.showSuggestions')}
        </Button>
      </Box>
      <Box sx={{ textAlign: 'center', mt: 1.5, ...enter(170) }}>
        <Link
          component='button'
          type='button'
          level='body-sm'
          color='neutral'
          underline='hover'
          onClick={skip}
        >
          {t('starterTasks.skip')}
        </Link>
      </Box>
    </Shell>
  )
}

export default StarterTasksView
