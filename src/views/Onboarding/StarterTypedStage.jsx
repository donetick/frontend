import '../components/SmartTaskTitleInput.css'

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
import { highlightText } from '../components/quickAdd/highlightText'
import {
  buildChorePayload,
  parseVoiceTask,
} from '../components/VoiceToTask/parseVoiceTask'
import { QuietLink } from './OnboardingParts'
import { enter, Heading, Shell } from './StarterParts'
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

const Preview = ({ highlights, isExample, onUse, task, text }) => {
  const { t } = useTranslation()
  return (
    <Box
      sx={{
        mt: 1.75,
        px: 2,
        pt: 0.75,
        pb: 2,
        borderRadius: '16px',
        bgcolor: 'neutral.softBg',
      }}
    >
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
      <Typography
        level='body-md'
        textColor='text.primary'
        sx={{ minHeight: '1.5em', overflowWrap: 'anywhere' }}
      >
        {highlightText(text, highlights, new Set()).parts}
      </Typography>
      <Box
        sx={{
          mt: 1.25,
          px: 1.75,
          py: 1.25,
          borderRadius: '12px',
          bgcolor: 'background.surface',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography
          level='body-sm'
          textColor='text.primary'
          sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
        >
          {task.name}
        </Typography>
        <Typography
          level='body-xs'
          sx={{ mt: 0.25, color: 'primary.plainColor', fontWeight: 600 }}
        >
          <TaskSchedule task={task} />
        </Typography>
      </Box>
    </Box>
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
    <Shell progress={40}>
      <Heading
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
        sx={enter(60)}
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

      {preview && (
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
      )}

      {list.length > 0 && (
        <Box component='ul' sx={{ listStyle: 'none', m: 0, mt: 1.5, p: 0 }}>
          {list.map(({ key, parsed }) => (
            <Box
              key={key}
              component='li'
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                py: 0.75,
                pl: 0.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                  level='body-sm'
                  textColor='text.primary'
                  sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
                >
                  {parsed.title}
                </Typography>
                {isRead && (
                  <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
                    <TaskSchedule task={toTask(parsed)} />
                  </Typography>
                )}
              </Box>
              <IconButton
                variant='plain'
                color='neutral'
                disabled={isSaving}
                aria-label={t('starterTasks.remove', { name: parsed.title })}
                onClick={() => onChange(list.filter(item => item.key !== key))}
                sx={{ minWidth: 44, minHeight: 44 }}
              >
                <CloseRounded />
              </IconButton>
            </Box>
          ))}
        </Box>
      )}

      <Box sx={{ mt: 4, ...enter(120) }}>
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
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2.5, mt: 1 }}>
        <QuietLink disabled={isSaving} onClick={onBack}>
          {t('starterTasks.back')}
        </QuietLink>
        <QuietLink disabled={isSaving} onClick={onSkip}>
          {t('starterTasks.skip')}
        </QuietLink>
      </Box>
    </Shell>
  )
}

export default StarterTypedStage
