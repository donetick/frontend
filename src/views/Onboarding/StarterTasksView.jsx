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
  DEFAULT_REMINDER_HOUR,
  HOUSEHOLD_TYPES,
  scheduleStarterDue,
  STARTER_INTERESTS,
  starterDueDate,
  starterImportText,
} from '../../data/starterTasks'
import { useCreateChore } from '../../queries/ChoreQueries'
import { useResource } from '../../queries/ResourceQueries'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { hasNotificationPermission } from '../../utils/NotificationPermission'
import { haptic, isNativeApp } from '../../utils/Onboarding'
import { ON_DUE } from '../../utils/ReminderDefaults'
import { hasOwnTime, withReminderHour } from '../../utils/StarterTyped'
import { buildImportPayload } from '../../utils/taskImport/buildImportPayload'
import { createImportTasks } from '../../utils/taskImport/createImportTasks'
import {
  parseTaskImportDocument,
  resolveTaskImport,
} from '../../utils/taskImport/parseTaskImport'
import { authButtonSx } from '../Authorization/authStyles'
import { buildChorePayload } from '../components/VoiceToTask/parseVoiceTask'
import { EASE, enter, Heading, Shell } from './StarterParts'
import StarterRemindersStage from './StarterRemindersStage'
import StarterTypedStage from './StarterTypedStage'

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
      '--Icon-color': 'currentColor',
      '& svg': { fontSize: '0.9rem' },
    }}
  >
    {active && <CheckRounded />}
  </Box>
)

const STAGE_STEPS = {
  questions: 'starter',
  review: 'starter_review',
  typed: 'starter_typed',
  reminders: 'starter_reminders',
}

const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * For someone starting their own circle: turns "what do you want remembered" into a
 * handful of real, recurring tasks, so the first visit to the task list is not
 * an empty page. The questions, then the suggestions to tick (or, for someone
 * who only has their own to-dos, a field to type them in), then when to be
 * reminded. Tasks are saved at the end. Skippable throughout.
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
  const [typed, setTyped] = useState([])
  const [isAdding, setIsAdding] = useState(false)
  const [isAllowed, setIsAllowed] = useState(false)

  useEffect(() => {
    track('onboarding_step_viewed', { step: STAGE_STEPS[stage] })
    window.scrollTo(0, 0)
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
    if (onlyTodos) {
      setStage('typed')
      return
    }
    const next = buildStarterSuggestions({ household, interests })
    if (!next.length) {
      goNext()
      return
    }
    setSuggestions(next)
    setStage('review')
  }

  const skip = () => {
    track('onboarding_skipped', { step: STAGE_STEPS[stage] })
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

  const picked = suggestions.filter(item => item.selected)

  /** The payloads to save, once it is known when to remind them. */
  const buildTasks = (hour, typedList) => {
    if (onlyTodos) {
      return typedList.map(({ key, parsed }) => ({
        key,
        payload: {
          ...withReminderHour(
            buildChorePayload(parsed, {
              notificationTemplates: [ON_DUE],
              projectId: 'default',
              userProfile,
            }),
            hour,
          ),
          source: 'starter_typed',
        },
      }))
    }
    const document = parseTaskImportDocument(
      starterImportText(picked, new Date(), hour),
    )
    const { errors, tasks } = resolveTaskImport(document)
    if (errors.length) console.error('Starter tasks did not resolve', errors)
    return tasks.map(task => ({
      key: task.key,
      payload: {
        ...buildImportPayload(task, {
          labelIds: [],
          projectId: 'default',
          reminders: [ON_DUE],
          userId: userProfile.id,
        }),
        source: 'starter',
      },
    }))
  }

  /** Resolves to whether at least one task was saved. */
  const saveTasks = async (hour, typedList = typed) => {
    if (!userProfile?.id) return false
    const results = new Map()
    try {
      await createImportTasks({
        tasks: buildTasks(hour, typedList),
        successful: new Set(),
        buildPayload: task => task.payload,
        create: payload => createChore.mutateAsync(payload),
        onResult: (key, result) => results.set(key, result),
      })
    } catch (error) {
      console.error('Starter tasks failed', error)
    }
    const savedCount = [...results.values()].filter(result => result.ok).length
    const isSaved = savedCount > 0
    if (isSaved) {
      track('starter_tasks_added', {
        task_source: onlyTodos ? 'typed' : 'suggested',
        task_count: savedCount,
        ...(household && { household }),
      })
    } else {
      showError({
        title: t('starterTasks.failedTitle'),
        message: t('starterTasks.failedBody'),
      })
    }
    return isSaved
  }

  // The reminder question needs a phone to remind on and something to remind
  // about. Otherwise the tasks are saved here, for the default time.
  const continueWithTasks = async (tasks, typedList) => {
    setIsAdding(true)
    haptic('medium')
    const isDated = tasks.some(task => task.dueAt(DEFAULT_REMINDER_HOUR))
    if (isNativeApp() && isDated) {
      const allowed = await hasNotificationPermission()
      if (!allowed || tasks.some(task => task.usesHour)) {
        setIsAllowed(allowed)
        setIsAdding(false)
        setStage('reminders')
        return
      }
    }
    const isSaved = await saveTasks(DEFAULT_REMINDER_HOUR, typedList)
    setIsAdding(false)
    if (isSaved) goNext()
  }

  const pickedPlan = picked.map(item => ({
    title: item.title,
    dueAt: hour => starterDueDate(item, new Date(), hour),
    usesHour: true,
  }))
  const typedPlan = list =>
    list.map(({ parsed }) => {
      const task = buildChorePayload(parsed, { userProfile })
      return {
        title: task.name,
        dueAt: hour => withReminderHour(task, hour).nextDueDate,
        usesHour: Boolean(task.nextDueDate) && !hasOwnTime(task),
      }
    })

  const dueLabel = item => {
    const now = new Date()
    // Today's task starts tomorrow once it is too late in the day.
    const days =
      item.due === 0 && starterDueDate(item, now).getDate() !== now.getDate()
        ? 1
        : item.due
    if (days === 0) return t('starterTasks.dueToday')
    if (days === 1) return t('starterTasks.dueTomorrow')
    return t('starterTasks.dueInDays', { count: days })
  }

  if (stage === 'typed') {
    return (
      <StarterTypedStage
        isSaving={isAdding}
        list={typed}
        userProfile={userProfile}
        onBack={() => setStage('questions')}
        onChange={setTyped}
        onContinue={list => {
          setTyped(list)
          continueWithTasks(typedPlan(list), list)
        }}
        onSkip={skip}
      />
    )
  }

  if (stage === 'reminders') {
    return (
      <StarterRemindersStage
        isAllowed={isAllowed}
        isTyped={onlyTodos}
        tasks={onlyTodos ? typedPlan(typed) : pickedPlan}
        onBack={() => setStage(onlyTodos ? 'typed' : 'review')}
        onDone={goNext}
        onSave={saveTasks}
        onSkip={skip}
      />
    )
  }

  if (stage === 'review') {
    return (
      <Shell progress={40}>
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
                    dueLabel(item),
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
            disabled={!picked.length || !userProfile?.id}
            onClick={() => continueWithTasks(pickedPlan)}
            sx={authButtonSx}
          >
            {t('starterTasks.addTasks', { count: picked.length })}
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
    <Shell progress={20}>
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
