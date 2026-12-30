import {
  CalendarMonth,
  KeyboardRounded,
  MicNoneRounded,
  PersonRounded,
  PhoneIphoneRounded,
  PhotoCameraOutlined,
  Repeat,
  ScheduleRounded,
} from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import { Fragment, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isRtl, prefersReducedMotion } from '../Chores/components/calendarUtils'
import { EASE } from './OnboardingParts'
import { cardSx, Chip, Stage } from './OnboardingVignettes'

/**
 * Three ways in, one task out. The input stays where it is while the task
 * under it fills in, so it is plain which word (or which line of the photo)
 * became what.
 *
 * Each way is one pass of CSS animations, all timed from the moment it is
 * shown. As in the other vignettes the base style is the finished state, so
 * with reduced motion it reads as a filled-in example.
 */

const INPUT_HEIGHT = 122
const RESULT_HEIGHT = 76
const START_MS = 450

/** Appears at `at`, and is simply there without motion. */
const appear = (at, duration = 320, from = 'translateY(6px)') => ({
  animation: `captureAppear ${duration}ms ${EASE} ${at}ms backwards`,
  '--capture-from': from,
  '@keyframes captureAppear': {
    from: { opacity: 0, transform: 'var(--capture-from)' },
  },
})

/** Splits what is said or typed into pieces, each with its moment. */
const schedule = (parts, { isTyped, pieceMs }) => {
  // Letters of a joined script can't be drawn one by one.
  const splitter = isTyped && !isRtl() ? '' : /(?<=\s)/
  let at = START_MS
  return parts.map(part => {
    const pieces = part.text.split(splitter).map(text => {
      const piece = { at, text }
      at += pieceMs
      return piece
    })
    const readAt = at
    // The space after it.
    at += pieceMs
    return { ...part, pieces, readAt }
  })
}

/** Text arriving piece by piece; what Donetick understands lights up. */
const LiveText = ({ hasCaret = false, parts, pieceMs }) => (
  <Typography
    level='body-md'
    textColor='text.primary'
    sx={{ fontWeight: 500, lineHeight: 1.65 }}
  >
    {parts.map((part, partIndex) => (
      <Fragment key={part.key}>
        {partIndex > 0 && ' '}
        <Box
          component='span'
          sx={
            part.tone && {
              // Drawn outside the text, so lighting up moves nothing.
              borderRadius: '5px',
              bgcolor: `${part.tone}.softBg`,
              whiteSpace: 'nowrap',
              boxShadow: `0 0 0 3px var(--joy-palette-${part.tone}-softBg)`,
              animation: `captureLight 260ms ease ${part.readAt}ms backwards`,
              '@keyframes captureLight': {
                from: {
                  backgroundColor: 'transparent',
                  boxShadow: '0 0 0 3px transparent',
                },
              },
            }
          }
        >
          {part.pieces.map((piece, index) => {
            const isLast =
              partIndex === parts.length - 1 && index === part.pieces.length - 1
            return (
              <Box
                key={index}
                component='span'
                sx={{
                  position: 'relative',
                  animation: `captureLetter 1ms linear ${piece.at}ms backwards`,
                  '@keyframes captureLetter': { from: { opacity: 0 } },
                  // The caret waits behind the last letter typed.
                  ...(hasCaret && {
                    '&::after': {
                      content: '""',
                      position: 'absolute',
                      insetInlineEnd: -2,
                      top: '0.1em',
                      width: '2px',
                      height: '1.1em',
                      bgcolor: 'primary.500',
                      opacity: isLast ? 1 : 0,
                      animation: isLast
                        ? 'captureCaret 900ms step-end infinite'
                        : `captureCaretPass ${pieceMs}ms step-end ${piece.at}ms`,
                      '@keyframes captureCaret': { '50%': { opacity: 0 } },
                      '@keyframes captureCaretPass': {
                        '0%': { opacity: 1 },
                        '100%': { opacity: 0 },
                      },
                    },
                  }),
                }}
              >
                {piece.text}
              </Box>
            )
          })}
        </Box>
      </Fragment>
    ))}
  </Typography>
)

const WAVE_BARS = [9, 15, 20, 12, 18, 10, 16, 8, 14, 19, 11, 6]

const Speaking = ({ parts, pieceMs }) => {
  const { t } = useTranslation()
  return (
    <Box sx={{ p: 1.75 }}>
      <Box
        sx={{
          height: 22,
          mb: 0.75,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
        }}
      >
        <Box
          sx={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            bgcolor: 'danger.500',
          }}
        />
        <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
          {t('onboarding.voiceWave.listening')}
        </Typography>
        <Box
          sx={{
            ml: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
          }}
        >
          {WAVE_BARS.map((height, index) => (
            <Box
              key={index}
              sx={{
                width: 3,
                height,
                borderRadius: '2px',
                bgcolor: 'primary.500',
                animation: `captureWave 900ms ease-in-out ${index * -170}ms infinite`,
                '@keyframes captureWave': {
                  '0%, 100%': { transform: 'scaleY(0.35)' },
                  '50%': { transform: 'scaleY(1)' },
                },
              }}
            />
          ))}
        </Box>
      </Box>
      <LiveText parts={parts} pieceMs={pieceMs} />
    </Box>
  )
}

const Typing = ({ parts, pieceMs }) => (
  <Box sx={{ p: 1.75, display: 'flex', alignItems: 'center', height: '100%' }}>
    <LiveText hasCaret parts={parts} pieceMs={pieceMs} />
  </Box>
)

const PHOTO = {
  flash: 600,
  scan: 850,
  scanLength: 1500,
  title: 1350,
  due: 1900,
}

const CORNERS = [
  { top: 8, left: 8, borderWidth: '2px 0 0 2px' },
  { top: 8, right: 8, borderWidth: '2px 2px 0 0' },
  { bottom: 8, left: 8, borderWidth: '0 0 2px 2px' },
  { bottom: 8, right: 8, borderWidth: '0 2px 2px 0' },
]

// Paper is white and its ink dark in either theme.
const PAPER_INK = '#1f2937'

const Found = ({ at, children, sx }) => (
  <Box
    sx={{
      alignSelf: 'flex-start',
      maxWidth: '100%',
      mx: '-4px',
      px: '4px',
      borderRadius: '4px',
      color: PAPER_INK,
      bgcolor: '#a5f3fc',
      boxShadow: '0 0 0 1.5px #06b6d4',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      animation: `captureFound 260ms ease ${at}ms backwards`,
      '@keyframes captureFound': {
        from: { backgroundColor: 'transparent', boxShadow: '0 0 0 0 #06b6d4' },
      },
      ...sx,
    }}
  >
    {children}
  </Box>
)

const Ink = ({ width }) => (
  <Box
    sx={{
      width,
      height: 4,
      borderRadius: '2px',
      bgcolor: 'rgba(31,41,55,.18)',
    }}
  />
)

/** A letter on the table, seen through the camera and then read. */
const Snapping = () => {
  const { t } = useTranslation()
  return (
    <Box
      sx={{
        position: 'relative',
        height: '100%',
        overflow: 'hidden',
        // A table top, dark enough for the paper to stand out.
        background: 'linear-gradient(160deg, #64748b, #334155)',
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          top: 12,
          insetInlineStart: '17%',
          width: '66%',
          height: 130,
          px: 1.75,
          py: 1.25,
          display: 'flex',
          flexDirection: 'column',
          gap: '7px',
          borderRadius: '4px',
          bgcolor: '#fff',
          boxShadow: '0 6px 16px rgba(0,0,0,.35)',
          transform: 'rotate(-2deg)',
          // Moves into focus before the shutter goes.
          animation: `capturePaper ${PHOTO.flash}ms ${EASE} backwards`,
          '@keyframes capturePaper': {
            from: { transform: 'translateY(14px) rotate(-6deg) scale(0.94)' },
          },
        }}
      >
        <Found at={PHOTO.title} sx={{ fontSize: '0.75rem', fontWeight: 700 }}>
          {t('onboarding.capture.letterTitle')}
        </Found>
        <Ink width='92%' />
        <Found at={PHOTO.due} sx={{ fontSize: '0.6875rem', fontWeight: 600 }}>
          {t('onboarding.capture.letterDate')}
        </Found>
        <Ink width='84%' />
        <Ink width='74%' />
      </Box>

      {CORNERS.map((corner, index) => (
        <Box
          key={index}
          sx={{
            position: 'absolute',
            width: 16,
            height: 16,
            borderStyle: 'solid',
            borderColor: '#fff',
            ...corner,
          }}
        />
      ))}

      <Box
        sx={{
          position: 'absolute',
          insetInline: 0,
          top: 0,
          height: 36,
          opacity: 0,
          background:
            'linear-gradient(to bottom, transparent, rgba(34,211,238,.45))',
          borderBottom: '2px solid #22d3ee',
          animation: `captureScan ${PHOTO.scanLength}ms ease-in-out ${PHOTO.scan}ms`,
          '@keyframes captureScan': {
            '0%': { opacity: 0, transform: 'translateY(-36px)' },
            '12%, 85%': { opacity: 1 },
            '100%': { opacity: 0, transform: `translateY(${INPUT_HEIGHT}px)` },
          },
        }}
      />
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          bgcolor: '#fff',
          opacity: 0,
          animation: `captureFlash 300ms ease-out ${PHOTO.flash}ms`,
          '@keyframes captureFlash': { from: { opacity: 0.85 } },
        }}
      />
      <Chip
        icon={<PhoneIphoneRounded />}
        sx={{
          position: 'absolute',
          bottom: 8,
          left: '50%',
          transform: 'translateX(-50%)',
          bgcolor: 'rgba(15,23,42,.82)',
          color: '#fff',
          '--Icon-color': 'currentColor',
        }}
      >
        {t('onboarding.capture.deviceCaption')}
      </Chip>
    </Box>
  )
}

/** The task: outlines first, then each detail as it is understood. */
const Result = ({ details, emoji, title, titleAt }) => (
  <Box
    sx={{
      ...cardSx,
      height: RESULT_HEIGHT,
      px: 1.75,
      display: 'flex',
      alignItems: 'center',
      gap: 1.25,
    }}
  >
    <Box
      sx={{
        flex: '0 0 auto',
        width: 38,
        height: 38,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'neutral.softBg',
        fontSize: '1.125rem',
      }}
    >
      <Box sx={appear(titleAt, 380, 'scale(0.5)')}>{emoji}</Box>
    </Box>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Blank at={titleAt} height={20} width='70%'>
        <Typography level='title-sm' noWrap sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
      </Blank>
      <Box sx={{ mt: 0.625, display: 'flex', gap: 0.5 }}>
        {details.map(({ at, key, ...chip }) => (
          <Blank key={key} at={at} height={20} width='100%'>
            {/* The tint is the link to the word; ink keeps it legible. */}
            <Chip {...chip} sx={{ color: 'text.primary' }} />
          </Blank>
        ))}
      </Box>
    </Box>
  </Box>
)

/** An empty space for something still to come. */
const Blank = ({ at, children, height, width }) => (
  <Box sx={{ position: 'relative', height, minWidth: 0, display: 'flex' }}>
    <Box
      sx={{
        position: 'absolute',
        insetInlineStart: 0,
        top: 4,
        bottom: 4,
        width,
        maxWidth: '100%',
        borderRadius: '999px',
        bgcolor: 'neutral.softBg',
        opacity: 0,
        animation: `captureBlank 200ms ease ${at}ms backwards`,
        '@keyframes captureBlank': { from: { opacity: 1 } },
      }}
    />
    <Box sx={{ minWidth: 0, display: 'flex', ...appear(at) }}>{children}</Box>
  </Box>
)

/** What went in, over what came out. */
const Pass = ({ children, ...result }) => (
  <>
    <Box sx={{ ...cardSx, height: INPUT_HEIGHT, overflow: 'hidden' }}>
      <Box sx={{ height: '100%', ...appear(0, 240, 'none') }}>{children}</Box>
    </Box>
    <Result {...result} />
  </>
)

const SPEAK_MS = 230
const TYPE_MS = 48

// A word and the detail it turns into share a colour, like in the app's own
// task field. The parser really does read both sentences this way.
const Speak = () => {
  const { t } = useTranslation()
  const [title, repeat, time] = schedule(
    [
      { key: 'title', text: t('onboarding.capture.trashSaid') },
      {
        key: 'repeat',
        text: t('onboarding.capture.trashSaidRepeat'),
        tone: 'success',
      },
      {
        key: 'time',
        text: t('onboarding.capture.trashSaidTime'),
        tone: 'warning',
      },
    ],
    { pieceMs: SPEAK_MS },
  )
  return (
    <Pass
      emoji='♻️'
      title={title.text}
      titleAt={title.readAt}
      details={[
        {
          at: repeat.readAt,
          children: t('onboarding.capture.trashRepeat'),
          color: repeat.tone,
          icon: <Repeat />,
          key: repeat.key,
        },
        {
          at: time.readAt,
          children: t('onboarding.capture.trashTime'),
          color: time.tone,
          icon: <ScheduleRounded />,
          key: time.key,
        },
      ]}
    >
      <Speaking parts={[title, repeat, time]} pieceMs={SPEAK_MS} />
    </Pass>
  )
}

const Snap = () => {
  const { t } = useTranslation()
  return (
    <Pass
      emoji='🚗'
      title={t('onboarding.capture.renewTitle')}
      titleAt={PHOTO.title + 200}
      details={[
        {
          at: PHOTO.due + 200,
          children: t('onboarding.capture.vehicleDue'),
          color: 'warning',
          icon: <CalendarMonth />,
          key: 'due',
        },
      ]}
    >
      <Snapping />
    </Pass>
  )
}

const Type = () => {
  const { t } = useTranslation()
  const [title, repeat, label, person] = schedule(
    [
      { key: 'title', text: t('onboarding.capture.filterTyped') },
      {
        key: 'repeat',
        text: t('onboarding.capture.filterTypedRepeat'),
        tone: 'success',
      },
      {
        key: 'label',
        text: `#${t('onboarding.capture.homeLabel').toLowerCase()}`,
        tone: 'primary',
      },
      { key: 'person', text: '@Ryan', tone: 'neutral' },
    ],
    { isTyped: true, pieceMs: TYPE_MS },
  )
  return (
    <Pass
      emoji='💨'
      title={title.text}
      titleAt={title.readAt}
      details={[
        {
          at: repeat.readAt,
          children: t('onboarding.capture.acRepeat'),
          color: repeat.tone,
          icon: <Repeat />,
          key: repeat.key,
        },
        {
          at: label.readAt,
          children: t('onboarding.capture.homeLabel'),
          color: label.tone,
          key: label.key,
        },
        {
          at: person.readAt,
          children: 'Ryan',
          color: person.tone,
          icon: <PersonRounded />,
          key: person.key,
        },
      ]}
    >
      <Typing parts={[title, repeat, label, person]} pieceMs={TYPE_MS} />
    </Pass>
  )
}

// `ms` is how long each is shown: its own animation, and a moment to read it.
const WAYS = [
  { key: 'speak', Icon: MicNoneRounded, Way: Speak, ms: 4800 },
  { key: 'snap', Icon: PhotoCameraOutlined, Way: Snap, ms: 4600 },
  { key: 'type', Icon: KeyboardRounded, Way: Type, ms: 5000 },
]

const WayPill = ({ Icon, children, isShown }) => (
  <Box
    sx={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 0.75,
      minWidth: 0,
      height: 40,
      px: 1,
      borderRadius: '999px',
      border: '1px solid',
      borderColor: isShown ? 'primary.500' : 'divider',
      bgcolor: isShown ? 'primary.softBg' : 'background.surface',
      color: isShown ? 'primary.softColor' : 'text.secondary',
      fontSize: '0.8125rem',
      fontWeight: 600,
      whiteSpace: 'nowrap',
      '--Icon-color': 'currentColor',
      '& svg': { fontSize: '1.125rem', flexShrink: 0 },
      transition:
        'background-color 240ms ease, border-color 240ms ease, color 240ms ease',
      '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
    }}
  >
    <Icon />
    {children}
  </Box>
)

/** Goes round the three only while its slide is the one on screen. */
export const CaptureVignette = ({ isActive }) => {
  const { t } = useTranslation()
  const [shownIndex, setShownIndex] = useState(0)

  useEffect(() => {
    if (!isActive || prefersReducedMotion()) return undefined
    const timer = setTimeout(
      () => setShownIndex((shownIndex + 1) % WAYS.length),
      WAYS[shownIndex].ms,
    )
    return () => clearTimeout(timer)
  }, [isActive, shownIndex])

  const { Way } = WAYS[shownIndex]
  return (
    <Stage
      sx={{
        // Leaves room for the copy and the buttons on a small phone.
        '@media (max-height: 700px)': { zoom: 0.88 },
        '@media (max-height: 600px)': { zoom: 0.75 },
      }}
    >
      <Box sx={{ display: 'flex', gap: 1 }}>
        {WAYS.map(({ Icon, key }, index) => (
          <WayPill key={key} Icon={Icon} isShown={index === shownIndex}>
            {t(`onboarding.sources.${key}`)}
          </WayPill>
        ))}
      </Box>
      <Way />
    </Stage>
  )
}
