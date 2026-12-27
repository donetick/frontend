import {
  ChecklistRounded,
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
import { Box, Button, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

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
import { INTEREST_COLORS } from './interestColors'
import {
  ChoiceTile,
  EASE,
  enter,
  FooterLinks,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { Stage, TaskCard } from './OnboardingVignettes'
import { moveScreen, useScreenNavigate } from './screenMotion'
import StarterDeck from './StarterDeck'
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

const InterestPill = ({ active, children, color, icon, onClick }) => (
  <Box
    component='button'
    type='button'
    role='checkbox'
    aria-checked={active}
    onClick={onClick}
    sx={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 0.75,
      minHeight: 44,
      px: 1.25,
      borderRadius: '999px',
      border: '1px solid',
      borderColor: active ? 'primary.500' : 'divider',
      bgcolor: active ? 'primary.softBg' : 'background.surface',
      boxShadow: active ? 'none' : 'xs',
      color: 'text.primary',
      font: 'inherit',
      fontWeight: 600,
      fontSize: '0.8125rem',
      cursor: 'pointer',
      transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}, transform 200ms ${EASE}`,
      '&:active': { transform: 'scale(0.97)' },
      '@media (prefers-reduced-motion: reduce)': {
        '&:active': { transform: 'none' },
        transition: 'none',
      },
      '& svg': { fontSize: '1.15rem', color },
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
 * reminded. Tasks are saved at the end. Whoever passes on the questions is
 * offered the field first, and can skip from there.
 *
 * `startAt` opens it part-way through, for the onboarding preview.
 */
const StarterTasksView = ({ startAt }) => {
  const { t } = useTranslation()
  const navigate = useScreenNavigate()
  const { showError } = useNotification()
  const { data: userProfile } = useUserProfile()
  const { data: resource } = useResource()
  const createChore = useCreateChore()

  const [stage, setStage] = useState(startAt?.stage ?? 'questions')
  const [household, setHousehold] = useState(startAt?.household ?? null)
  const [interests, setInterests] = useState(startAt?.interests ?? [])
  const [suggestions, setSuggestions] = useState(() =>
    startAt ? buildStarterSuggestions(startAt) : [],
  )
  const [typed, setTyped] = useState([])
  // Which list gets saved: the typed one or the ticked suggestions.
  const [isTyping, setIsTyping] = useState(startAt?.stage === 'typed')
  const [isAdding, setIsAdding] = useState(false)
  const [isAllowed, setIsAllowed] = useState(false)
  // Keys of tasks that made it when others didn't, so trying again adds only
  // the rest.
  const [savedKeys, setSavedKeys] = useState(() => new Set())
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    track('onboarding_step_viewed', { step: STAGE_STEPS[stage] })
  }, [stage])

  // A solo household has nobody to invite, and a single-circle server has no
  // invites: skip that screen. An unanswered question keeps it.
  const nextPath =
    household === 'solo' || resource?.single_circle_instance
      ? '/bridge-intro'
      : '/circle-invite'
  const goNext = () => navigate(nextPath, { replace: true })

  const showStage = next => moveScreen(() => setStage(next))
  const goBackTo = previous =>
    moveScreen(() => setStage(previous), { back: true })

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

  const typeOwn = () => {
    haptic('medium')
    recordAnswers()
    setIsTyping(true)
    showStage('typed')
  }

  const showSuggestions = () => {
    haptic('medium')
    recordAnswers()
    setIsTyping(false)
    const next = buildStarterSuggestions({ household, interests })
    if (!next.length) {
      goNext()
      return
    }
    setSuggestions(next)
    showStage('review')
  }

  const skip = () => {
    track('onboarding_skipped', { step: STAGE_STEPS[stage] })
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

  const isUnsaved = item => !savedKeys.has(item.key)
  const offered = suggestions.filter(isUnsaved)
  const picked = offered.filter(item => item.selected)

  /** The payloads to save, once it is known when to remind them. */
  const buildTasks = (hour, typedList) => {
    if (isTyping) {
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
    // One at a time: the importer's own keys are only positions, which shift
    // once part of the list is saved.
    return picked.flatMap(item => {
      const document = parseTaskImportDocument(
        starterImportText([item], new Date(), hour),
      )
      const { errors, tasks } = resolveTaskImport(document)
      if (errors.length) console.error('Starter task did not resolve', errors)
      return tasks.map(task => ({
        key: item.key,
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
    })
  }

  /** Resolves to whether every task is saved. Says so when one isn't. */
  const saveTasks = async (hour, typedList = typed) => {
    const wanted = (isTyping ? typedList : picked).filter(isUnsaved)
    const successful = new Set(savedKeys)
    if (userProfile?.id) {
      try {
        await createImportTasks({
          tasks: buildTasks(hour, typedList),
          successful,
          buildPayload: task => task.payload,
          create: payload => createChore.mutateAsync(payload),
          onResult: (key, { message, ok }) => {
            if (!ok) console.error('Starter task failed', message)
          },
        })
      } catch (error) {
        console.error('Starter tasks failed', error)
      }
    }
    const savedCount = successful.size - savedKeys.size
    const failedCount = wanted.length - savedCount
    if (savedCount > 0) {
      track('starter_tasks_added', {
        task_source: isTyping ? 'typed' : 'suggested',
        task_count: savedCount,
        ...(household && { household }),
      })
    }
    if (failedCount === 0) return true

    setHasFailed(true)
    setSavedKeys(successful)
    showError(
      successful.size > 0
        ? {
            title: t('starterTasks.partlyFailedTitle', { count: failedCount }),
            message: t('starterTasks.partlyFailedBody'),
          }
        : {
            title: t('starterTasks.failedTitle'),
            message: t('starterTasks.failedBody'),
          },
    )
    return false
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
        showStage('reminders')
        return
      }
    }
    const isSaved = await saveTasks(DEFAULT_REMINDER_HOUR, typedList)
    setIsAdding(false)
    if (isSaved) goNext()
  }

  const planPicked = list =>
    list.map(item => ({
      title: item.title,
      dueAt: hour => starterDueDate(item, new Date(), hour),
      usesHour: true,
    }))
  const pickedPlan = planPicked(picked)
  const typedPlan = list =>
    list.map(({ parsed }) => {
      const task = buildChorePayload(parsed, { userProfile })
      return {
        title: task.name,
        dueAt: hour => withReminderHour(task, hour).nextDueDate,
        usesHour: Boolean(task.nextDueDate) && !hasOwnTime(task),
      }
    })

  // Whether going on is sure to only show the reminder question. Otherwise it
  // may save the tasks, which takes a tap rather than a swipe.
  const leadsToReminders = tasks =>
    isNativeApp() && tasks.some(task => task.usesHour)

  const isPickedReady =
    picked.length > 0 && Boolean(userProfile?.id) && !isAdding
  const answerQuestions = onlyTodos ? typeOwn : showSuggestions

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
        canSwipeOn={list => leadsToReminders(typedPlan(list))}
        isSaving={isAdding}
        list={typed.filter(isUnsaved)}
        userProfile={userProfile}
        onBack={() => goBackTo('questions')}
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
        isTyped={isTyping}
        // Saved ones too: what is left may have no date to show here.
        tasks={
          isTyping
            ? typedPlan(typed)
            : planPicked(suggestions.filter(item => item.selected))
        }
        onBack={() => goBackTo(isTyping ? 'typed' : 'review')}
        onDone={goNext}
        onSave={saveTasks}
        // "Not now" already moves on, and saves. Skipping loses the tasks, so
        // it is only the way out when they can't be saved.
        onSkip={hasFailed ? skip : undefined}
      />
    )
  }

  if (stage === 'review') {
    return (
      <OnboardingShell
        key='review'
        progress={40}
        onSwipeBack={isAdding ? undefined : () => goBackTo('questions')}
        onSwipeForward={
          isPickedReady && leadsToReminders(pickedPlan)
            ? () => continueWithTasks(pickedPlan)
            : undefined
        }
        footer={
          <>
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
            <FooterLinks>
              <QuietLink
                disabled={isAdding}
                onClick={() => goBackTo('questions')}
              >
                {t('starterTasks.back')}
              </QuietLink>
              <QuietLink disabled={isAdding} onClick={skip}>
                {t('starterTasks.skip')}
              </QuietLink>
            </FooterLinks>
          </>
        }
      >
        <OnboardingHeading
          title={t('starterTasks.reviewTitle')}
          subtitle={t('starterTasks.reviewSubtitle')}
        />

        <Stage isLive sx={{ maxWidth: 'none' }}>
          <Box
            role='group'
            aria-label={t('starterTasks.reviewTitle')}
            sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
          >
            {offered.map((item, index) => (
              <TaskCard
                key={item.key}
                color={INTEREST_COLORS[item.interest]}
                enterDelay={120 + index * 70}
                enterFrom={
                  index % 2 ? '26px, 22px, 4deg' : '-26px, 22px, -4deg'
                }
                isMuted={!item.selected}
                isTicked={item.selected}
                label={t(`starterTasks.interests.${item.interest}`)}
                meta={[
                  item.repeat ? capitalize(item.repeat) : null,
                  dueLabel(item),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                repeats={Boolean(item.repeat)}
                title={item.title}
                onToggle={() => toggleSuggestion(item.key)}
              />
            ))}
          </Box>
        </Stage>
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell
      key='questions'
      progress={20}
      // A server with one circle never asked that question.
      onSwipeBack={
        resource?.single_circle_instance
          ? undefined
          : () => navigate('/circle-setup', { back: true, replace: true })
      }
      onSwipeForward={interests.length ? answerQuestions : undefined}
      footer={
        <>
          <Button
            size='lg'
            fullWidth
            disabled={!interests.length}
            onClick={answerQuestions}
            sx={authButtonSx}
          >
            {onlyTodos
              ? t('starterTasks.continue')
              : t('starterTasks.showSuggestions')}
          </Button>
          <FooterLinks>
            <QuietLink onClick={typeOwn}>{t('starterTasks.typeOwn')}</QuietLink>
          </FooterLinks>
        </>
      }
    >
      <StarterDeck household={household} interests={interests} />
      <OnboardingHeading
        mb={3}
        title={t('starterTasks.title')}
        subtitle={t('starterTasks.subtitle')}
      />

      <Box sx={{ mb: 3, ...enter(120) }}>
        <SectionLabel>{t('starterTasks.householdLabel')}</SectionLabel>
        <Box
          role='radiogroup'
          aria-label={t('starterTasks.householdLabel')}
          sx={{ display: 'flex', gap: 1 }}
        >
          {HOUSEHOLD_TYPES.map(type => (
            <ChoiceTile
              key={type}
              isActive={household === type}
              icon={HOUSEHOLD_ICONS[type]}
              onClick={() => {
                haptic()
                setHousehold(current => (current === type ? null : type))
              }}
            >
              {t(`starterTasks.household.${type}`)}
            </ChoiceTile>
          ))}
        </Box>
      </Box>

      <Box sx={{ ...enter(180) }}>
        <SectionLabel>{t('starterTasks.interestsLabel')}</SectionLabel>
        <Box
          role='group'
          aria-label={t('starterTasks.interestsLabel')}
          sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}
        >
          {STARTER_INTERESTS.map(interest => (
            <InterestPill
              key={interest}
              active={interests.includes(interest)}
              color={INTEREST_COLORS[interest]}
              icon={INTEREST_ICONS[interest]}
              onClick={() => toggleInterest(interest)}
            >
              {t(`starterTasks.interests.${interest}`)}
            </InterestPill>
          ))}
        </Box>
      </Box>
    </OnboardingShell>
  )
}

export default StarterTasksView
