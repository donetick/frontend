import '../components/SmartTaskTitleInput.css'

import { ChecklistRounded, CloseRounded } from '@mui/icons-material'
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
import { highlightText } from '../components/quickAdd/highlightText'
import {
  buildChorePayload,
  parseVoiceTask,
} from '../components/VoiceToTask/parseVoiceTask'
import {
  enter,
  FooterLinks,
  IconHalo,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { cardSx, Stage, TaskCard } from './OnboardingVignettes'
import TaskSchedule from './TaskSchedule'

const PLAIN_EXAMPLES = ['dentist', 'rent', 'plants']
const TYPE_MS = 70
const HOLD_MS = 2800

// Types each example out in turn, then holds it. With reduced motion the
// first one simply stays.
const useTypedExample = (examples, isActive) => {
  const [{ index, length }, setPosition] = useState({
    index: 0,
    length: examples[0].length,
  })

  useEffect(() => {
    if (!isActive) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const isDone = length >= examples[index].length
    const timer = setTimeout(
      () =>
        setPosition(
          isDone
            ? { index: (index + 1) % examples.length, length: 1 }
            : { index, length: length + 1 },
        ),
      isDone ? HOLD_MS : TYPE_MS,
    )
    return () => clearTimeout(timer)
  }, [examples, index, isActive, length])

  return { full: examples[index], shown: examples[index].slice(0, length) }
}

/**
 * What was typed, then the task it makes. As on the "add it before you forget
 * it" slide, but with the real parser reading the person's own words.
 */
const Preview = ({ highlights, isExample, onUse, task, text }) => {
  const { t } = useTranslation()
  return (
    <Stage isLive sx={{ mb: 3.5, gap: 1, ...enter(0) }}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          minHeight: 44,
          px: 0.5,
        }}
      >
        <Typography
          level='body-sm'
          sx={{ fontWeight: 600, color: 'text.secondary' }}
        >
          {isExample
            ? t('starterTasks.typed.example')
            : t('starterTasks.typed.reading')}
        </Typography>
        {isExample && (
          <Button size='sm' variant='plain' onClick={onUse}>
            {t('starterTasks.typed.useExample')}
          </Button>
        )}
      </Box>
      <Box
        sx={{
          ...cardSx,
          minHeight: 52,
          px: 1.75,
          py: 1.25,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <Typography
          component='div'
          level='body-sm'
          textColor='text.primary'
          sx={{
            minWidth: 0,
            overflowWrap: 'anywhere',
            ...(isExample && {
              '&::after': {
                content: '""',
                display: 'inline-block',
                width: '2px',
                height: '1em',
                marginInlineStart: '2px',
                verticalAlign: '-0.15em',
                bgcolor: 'primary.500',
                animation: 'caretBlink 1s steps(1) infinite',
                '@keyframes caretBlink': { '50%': { opacity: 0 } },
              },
            }),
          }}
        >
          {highlightText(text, highlights, new Set()).parts}
        </Typography>
      </Box>
      <TaskCard
        meta={<TaskSchedule task={task} />}
        repeats={task.frequencyType !== 'once'}
        title={task.name}
      />
    </Stage>
  )
}

/**
 * For someone who only wants their own to-dos: they type, Quick Add's parser
 * reads it, and they see what it understood before it becomes a task. The
 * parser only knows English, so other languages get the field without the
 * demonstration, and keep exactly what they typed.
 */
const StarterTypedStage = ({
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
  const [draft, setDraft] = useState('')
  const isRead = language.split('-')[0] === 'en'
  const text = draft.trim()

  const [examples] = useState(() =>
    isRead
      ? TYPED_EXAMPLES
      : PLAIN_EXAMPLES.map(key => t(`starterTasks.typed.plainExamples.${key}`)),
  )
  const example = useTypedExample(examples, !draft)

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
  const withDraft = () =>
    text ? [...list, { key: generateUUID(), parsed: read(text) }] : list

  const add = () => {
    if (!text) return
    haptic()
    onChange(withDraft())
    setDraft('')
  }

  const shown = draft || example.shown
  const preview = isRead ? read(shown) : null

  return (
    <OnboardingShell
      progress={40}
      footer={
        <>
          <Button
            size='lg'
            fullWidth
            loading={isSaving}
            disabled={(!list.length && !text) || !userProfile?.id}
            onClick={() => {
              const next = withDraft()
              setDraft('')
              onContinue(next)
            }}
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
      {preview ? (
        <Preview
          highlights={preview.highlights}
          isExample={!draft}
          task={toTask(preview)}
          text={shown}
          onUse={() => {
            haptic()
            setDraft(example.full)
          }}
        />
      ) : (
        <IconHalo icon={<ChecklistRounded />} />
      )}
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
            placeholder={example.shown}
            autoComplete='off'
            disabled={isSaving}
            onChange={event => setDraft(event.target.value)}
            slotProps={{ input: { enterKeyHint: 'done' } }}
            endDecorator={
              text && (
                <Button type='submit' size='sm' variant='soft'>
                  {t('starterTasks.typed.add')}
                </Button>
              )
            }
            sx={authInputSx}
          />
        </FormControl>
      </Box>

      {list.length > 0 && (
        <Box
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
          {list.map(({ key, parsed }) => (
            <TaskCard
              key={key}
              component='li'
              meta={isRead && <TaskSchedule task={toTask(parsed)} />}
              repeats={toTask(parsed).frequencyType !== 'once'}
              title={parsed.title}
              action={
                <IconButton
                  variant='plain'
                  color='neutral'
                  disabled={isSaving}
                  aria-label={t('starterTasks.remove', { name: parsed.title })}
                  onClick={() =>
                    onChange(list.filter(item => item.key !== key))
                  }
                  sx={{ minWidth: 44, minHeight: 44, my: -0.5 }}
                >
                  <CloseRounded />
                </IconButton>
              }
            />
          ))}
        </Box>
      )}
    </OnboardingShell>
  )
}

export default StarterTypedStage
