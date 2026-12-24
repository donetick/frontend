import { CloseRounded } from '@mui/icons-material'
import {
  Box,
  Button,
  FormControl,
  FormLabel,
  IconButton,
  Input,
  Typography,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { haptic } from '../../utils/Onboarding'
import { TYPED_EXAMPLES } from '../../utils/StarterTyped'
import { generateUUID } from '../../utils/UUID'
import { authButtonSx, authInputSx } from '../Authorization/authStyles'
import {
  buildChorePayload,
  parseVoiceTask,
} from '../components/VoiceToTask/parseVoiceTask'
import {
  EASE,
  enter,
  FooterLinks,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { TaskCard } from './OnboardingVignettes'
import { BlankCard } from './StarterDeck'
import TaskSchedule from './TaskSchedule'
import { useListMotion } from './useListMotion'

const PLAIN_EXAMPLES = ['dentist', 'rent', 'plants']
const TYPE_MS = 70
const BEFORE_PRESS_MS = 450
const PRESS_MS = 260
const HOLD_MS = 3200

/**
 * Plays adding an example: it is typed out, Add is pressed, and its card
 * appears, then the next one starts. With reduced motion the first one simply
 * stays, already added.
 */
const useExampleDemo = (examples, isActive) => {
  const [{ index, length, step }, setDemo] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? { index: 0, length: examples[0].length, step: 'still' }
      : { index: 0, length: 0, step: 'typing' },
  )

  useEffect(() => {
    if (!isActive || step === 'still') return
    const isTyped = length >= examples[index].length
    const [next, delay] = {
      typing: isTyped
        ? [{ index, length, step: 'pressing' }, BEFORE_PRESS_MS]
        : [{ index, length: length + 1, step }, TYPE_MS],
      pressing: [{ index, length, step: 'added' }, PRESS_MS],
      added: [
        { index: (index + 1) % examples.length, length: 0, step: 'typing' },
        HOLD_MS,
      ],
    }[step]
    const timer = setTimeout(() => setDemo(next), delay)
    return () => clearTimeout(timer)
  }, [examples, index, isActive, length, step])

  return {
    full: examples[index],
    isAdded: step === 'added' || step === 'still',
    isPressing: step === 'pressing',
    shown: examples[index].slice(0, length),
  }
}

/**
 * For someone who only wants their own to-dos. The field first plays an example
 * being added. Once they type, that makes way for a card of their own, showing
 * what Quick Add's parser understood before it becomes a task. The parser only
 * knows English, so other languages keep exactly what they typed.
 */
const StarterTypedStage = ({
  canSwipeOn,
  isSaving,
  list,
  onBack,
  onChange,
  onContinue,
  onSkip,
  userProfile,
}) => {
  const { t } = useTranslation()
  const { language } = useLocalization()
  const listRef = useListMotion()
  const [draft, setDraft] = useState('')
  // The draft's card keeps its key once added, so it stays put.
  const [draftKey, setDraftKey] = useState(generateUUID)
  const isRead = language.split('-')[0] === 'en'
  const text = draft.trim()

  const [examples] = useState(() =>
    isRead
      ? TYPED_EXAMPLES
      : PLAIN_EXAMPLES.map(key => t(`starterTasks.typed.plainExamples.${key}`)),
  )
  const isDemo = !text && !list.length
  const example = useExampleDemo(examples, isDemo)

  const read = value => {
    const parsed = parseVoiceTask(value, { currentUserId: userProfile?.id })
    return isRead
      ? // Only a date and no task: keep the words rather than save it unnamed.
        { ...parsed, title: parsed.title || value }
      : {
          ...parsed,
          dueDate: null,
          frequency: null,
          highlights: [],
          points: null,
          priority: 0,
          title: value,
        }
  }
  const toTask = parsed => buildChorePayload(parsed, { userProfile })
  const withDraft = text
    ? [...list, { key: draftKey, parsed: read(text) }]
    : list
  const clearDraft = () => {
    setDraft('')
    setDraftKey(generateUUID())
  }

  const add = () => {
    if (!text) return
    haptic()
    onChange(withDraft)
    clearDraft()
  }

  const goOn = () => {
    clearDraft()
    onContinue(withDraft)
  }
  const isReady = withDraft.length > 0 && Boolean(userProfile?.id) && !isSaving

  const cardProps = parsed => {
    const task = toTask(parsed)
    return {
      meta: isRead && <TaskSchedule task={task} />,
      repeats: task.frequencyType !== 'once',
      title: parsed.title,
    }
  }

  return (
    <OnboardingShell
      isTopAligned
      progress={40}
      // Not with something half typed, which going back would lose.
      onSwipeBack={isSaving || text ? undefined : onBack}
      onSwipeForward={isReady && canSwipeOn(withDraft) ? goOn : undefined}
      footer={
        <>
          <Button
            size='lg'
            fullWidth
            loading={isSaving}
            disabled={!withDraft.length || !userProfile?.id}
            onClick={goOn}
            sx={authButtonSx}
          >
            {t('starterTasks.continue')}
          </Button>
          <FooterLinks>
            <QuietLink disabled={isSaving} onClick={onBack}>
              {t('starterTasks.back')}
            </QuietLink>
            <QuietLink disabled={isSaving} onClick={onSkip}>
              {t('starterTasks.skip')}
            </QuietLink>
          </FooterLinks>
        </>
      }
    >
      <OnboardingHeading
        mb={3}
        title={t('starterTasks.typed.title')}
        subtitle={
          isRead
            ? t('starterTasks.typed.subtitle')
            : t('starterTasks.typed.subtitlePlain')
        }
      />

      <Box
        component='form'
        onSubmit={event => {
          event.preventDefault()
          add()
        }}
        sx={enter(120)}
      >
        <FormControl>
          <FormLabel>{t('starterTasks.typed.label')}</FormLabel>
          <Input
            value={draft}
            placeholder={
              isDemo ? example.shown : t('starterTasks.typed.another')
            }
            autoComplete='off'
            disabled={isSaving}
            onChange={event => setDraft(event.target.value)}
            slotProps={{ input: { enterKeyHint: 'done' } }}
            endDecorator={
              <Button
                type='submit'
                size='sm'
                variant={isDemo && example.isPressing ? 'solid' : 'soft'}
                disabled={!text || isSaving}
                sx={{
                  transition: `transform 160ms ${EASE}`,
                  ...(isDemo && {
                    '&.Mui-disabled': {
                      bgcolor: example.isPressing
                        ? 'primary.solidBg'
                        : 'primary.softBg',
                      color: example.isPressing
                        ? 'primary.solidColor'
                        : 'primary.softColor',
                    },
                    transform: example.isPressing ? 'scale(0.92)' : 'none',
                  }),
                }}
              >
                {t('starterTasks.typed.add')}
              </Button>
            }
            sx={authInputSx}
          />
        </FormControl>
      </Box>

      {isDemo ? (
        <Box sx={{ mt: 1.5, ...enter(180) }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              minHeight: 44,
            }}
          >
            <Typography
              level='body-sm'
              sx={{ fontWeight: 600, color: 'text.secondary' }}
            >
              {t('starterTasks.typed.example')}
            </Typography>
            <Button
              size='sm'
              variant='plain'
              disabled={isSaving}
              onClick={() => {
                haptic()
                setDraft(example.full)
              }}
              sx={{ marginInlineEnd: -1.5 }}
            >
              {t('starterTasks.typed.useExample')}
            </Button>
          </Box>
          {/* As tall as a card with a schedule, so nothing moves. */}
          <Box aria-hidden='true' sx={{ minHeight: 58 }}>
            {example.isAdded ? (
              <TaskCard
                {...cardProps(read(example.full))}
                enterFrom='0px, -14px, 0deg'
              />
            ) : (
              <BlankCard />
            )}
          </Box>
        </Box>
      ) : (
        <Box
          ref={listRef}
          component='ul'
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            listStyle: 'none',
            m: 0,
            mt: 2,
            p: 0,
          }}
        >
          {/* Newest first: next to the field, and above the keyboard. */}
          {[...withDraft].reverse().map(({ key, parsed }) => {
            const isDraft = key === draftKey
            return (
              <TaskCard
                key={key}
                {...cardProps(parsed)}
                component='li'
                enterFrom='0px, -14px, 0deg'
                isMuted={isDraft}
                action={
                  !isDraft && (
                    <IconButton
                      variant='plain'
                      color='neutral'
                      disabled={isSaving}
                      aria-label={t('starterTasks.remove', {
                        name: parsed.title,
                      })}
                      onClick={() =>
                        onChange(list.filter(item => item.key !== key))
                      }
                      sx={{ minWidth: 44, minHeight: 44, my: -0.5 }}
                    >
                      <CloseRounded />
                    </IconButton>
                  )
                }
              />
            )
          })}
        </Box>
      )}
    </OnboardingShell>
  )
}

export default StarterTypedStage
