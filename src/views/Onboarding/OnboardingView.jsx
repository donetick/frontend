import { ArrowBackRounded, ArrowForwardRounded } from '@mui/icons-material'
import { Box, Button, Typography, useTheme } from '@mui/joy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import Logo from '../../Logo'
import { haptic, markOnboardingSeen } from '../../utils/Onboarding'
import { readSwipe } from '../../utils/screenSwipe'
import { authButtonSx } from '../Authorization/authStyles'
import { CaptureVignette } from './CaptureVignette'
import { EASE } from './OnboardingParts'
import { ProblemVignette, ScheduleVignette } from './OnboardingVignettes'
import { clearTravel, useScreenNavigate } from './screenMotion'
import { TakesTurnsVignette } from './TakesTurnsVignette'
import { ViewsVignette } from './ViewsVignette'

/**
 * In the order that sells: the problem first, then the things Donetick does
 * better than a reminders app. Every title is an outcome — nobody buys "reschedule from completion
 * date", they buy never arguing about trash day again.
 */
// Copy lives in `common:onboarding.slides.*` — this array is module-level and
// cannot call t(), so each slide carries its key and is translated at render.
const SLIDES = [
  { key: 'problem', Visual: ProblemVignette },
  { key: 'capture', Visual: CaptureVignette },
  // { key: 'schedule', Visual: ScheduleVignette },
  { key: 'views', Visual: ViewsVignette },
  { key: 'circle', Visual: TakesTurnsVignette },
  // No reminders slide: StarterRemindersStage shows the same thing after
  // signup, with one of the person's own tasks.
]

const Dots = ({ activeIndex, count, onSelect }) => {
  const { t } = useTranslation()
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1 }}>
      {Array.from({ length: count }, (_, index) => {
        const active = index === activeIndex
        return (
          <Box
            key={index}
            component='button'
            type='button'
            aria-label={t('onboarding.carousel.goToStep', {
              number: index + 1,
            })}
            aria-current={active ? 'step' : undefined}
            onClick={() => onSelect(index)}
            sx={{
              border: 'none',
              p: 0,
              cursor: 'pointer',
              height: 6,
              width: active ? 22 : 6,
              borderRadius: '999px',
              bgcolor: active ? 'primary.500' : 'neutral.softBg',
              transition: `width 280ms ${EASE}, background-color 280ms ease`,
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.500',
                outlineOffset: '3px',
              },
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
          />
        )
      })}
    </Box>
  )
}

const OnboardingView = () => {
  const { t } = useTranslation()
  const { direction } = useTheme()
  const navigate = useNavigate()
  const moveTo = useScreenNavigate()
  // Swiped back to from the screen after the slides.
  const isReturning = Boolean(useLocation().state?.atLastSlide)
  const [activeIndex, setActiveIndex] = useState(
    isReturning ? SLIDES.length - 1 : 0,
  )
  const [drag, setDrag] = useState(0)
  const pointerRef = useRef(null)
  const viewportRef = useRef(null)
  // How often each slide was arrived at. Remounting on that replays the
  // entrance of the one coming in and leaves alone the one sliding out.
  const [played, setPlayed] = useState({
    index: activeIndex,
    times: SLIDES.map((_, index) => (index === activeIndex ? 1 : 0)),
  })
  if (played.index !== activeIndex) {
    setPlayed({
      index: activeIndex,
      times: played.times.map((count, index) =>
        index === activeIndex ? count + 1 : count,
      ),
    })
  }

  const isFirst = activeIndex === 0
  const isLast = activeIndex === SLIDES.length - 1

  useEffect(() => {
    if (!isReturning) track('onboarding_started')
  }, [isReturning])

  useEffect(() => {
    track('onboarding_step_viewed', {
      step: `slide_${SLIDES[activeIndex].key}`,
    })
  }, [activeIndex])

  const skip = () => {
    track('onboarding_skipped', { step: `slide_${SLIDES[activeIndex].key}` })
    finish()
  }

  const finish = useCallback(() => {
    markOnboardingSeen()
    moveTo('/get-started', { replace: true })
  }, [moveTo])

  // The two ways past the slides for someone who isn't starting from scratch.
  // Pushed, not replaced, so Back returns here.
  const leaveFor = (option, path, state) => {
    haptic()
    track('onboarding_option_selected', {
      step: `slide_${SLIDES[activeIndex].key}`,
      option,
    })
    markOnboardingSeen()
    clearTravel()
    navigate(path, { state })
  }

  const goTo = useCallback(index => {
    setActiveIndex(current => {
      const next = Math.min(Math.max(index, 0), SLIDES.length - 1)
      if (next !== current) haptic()
      return next
    })
  }, [])

  const handleNext = () => {
    if (isLast) {
      haptic('medium')
      finish()
      return
    }
    goTo(activeIndex + 1)
  }

  // In right-to-left languages the next slide waits on the left.
  const forward = direction === 'rtl' ? -1 : 1

  // Arrow keys for keyboard/desktop parity with swiping.
  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'ArrowRight') goTo(activeIndex + forward)
      if (event.key === 'ArrowLeft') goTo(activeIndex - forward)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeIndex, forward, goTo])

  const onPointerDown = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    pointerRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startedAt: event.timeStamp,
    }
  }

  const onPointerMove = event => {
    const pointer = pointerRef.current
    if (!pointer || pointer.id !== event.pointerId) return

    const delta = event.clientX - pointer.startX
    const atEdge =
      (isFirst && delta * forward > 0) || (isLast && delta * forward < 0)
    // Rubber-band past the first and last slide instead of hard-stopping.
    setDrag(atEdge ? delta * 0.35 : delta)
  }

  const endDrag = event => {
    const pointer = pointerRef.current
    if (!pointer || pointer.id !== event.pointerId) return

    pointerRef.current = null
    setDrag(0)
    // The browser took the touch over, to scroll: not an answer.
    if (event.type === 'pointercancel') return

    const swipe = readSwipe({
      dx: event.clientX - pointer.startX,
      elapsed: event.timeStamp - pointer.startedAt,
      isRtl: forward === -1,
    })
    // Past the last slide it carries on into setup, like the button.
    if (swipe === 'forward') handleNext()
    else if (swipe === 'back') goTo(activeIndex - 1)
  }

  const width = viewportRef.current?.offsetWidth || 1
  const dragPercent = (drag / width) * 100

  return (
    <Box
      component='main'
      sx={{
        minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.body',
        overflow: 'hidden',
      }}
    >
      <Box
        data-screen-part='header'
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Logo size='26px' />
          <Typography
            level='title-md'
            sx={{ fontWeight: 700, letterSpacing: '-0.02em' }}
          >
            Done
            <Box component='span' sx={{ color: 'primary.500' }}>
              tick
            </Box>
          </Typography>
        </Box>

        <Button
          variant='plain'
          color={isFirst ? 'primary' : 'neutral'}
          size='sm'
          onClick={
            isFirst
              ? () =>
                  leaveFor('join_circle', '/circle/join', {
                    fromOnboarding: true,
                  })
              : skip
          }
          sx={{ fontWeight: 600, borderRadius: '999px', minHeight: 44 }}
        >
          {isFirst ? t('circleSetup.joinTitle') : t('onboarding.carousel.skip')}
        </Button>
      </Box>

      <Box
        ref={viewportRef}
        data-screen-part='content'
        role='group'
        aria-roledescription={t('onboarding.carousel.role')}
        aria-label={t('onboarding.carousel.ariaLabel')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          overflow: 'hidden',
          touchAction: 'pan-y',
          userSelect: 'none',
        }}
      >
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            // Without an explicit min-width the track would size to
            // its content and push the slides past the viewport.
            minWidth: 0,
            minHeight: 0,
            transform: `translate3d(calc(${-activeIndex * 100 * forward}% + ${dragPercent}%), 0, 0)`,
            transition: pointerRef.current ? 'none' : `transform 360ms ${EASE}`,
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          }}
        >
          {SLIDES.map((slide, index) => {
            const active = index === activeIndex
            const { Visual } = slide
            return (
              <Box
                key={slide.key}
                role='group'
                aria-roledescription={t('onboarding.carousel.slideRole')}
                aria-label={t('onboarding.carousel.slidePosition', {
                  index: index + 1,
                  total: SLIDES.length,
                })}
                aria-hidden={!active}
                sx={{
                  flex: '0 0 100%',
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  // Visual and copy travel together as one centred group;
                  // pinning the copy to the bottom leaves them disconnected.
                  justifyContent: 'center',
                  gap: 4,
                  px: 3,
                  py: 2,
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Visual key={played.times[index]} isActive={active} />
                </Box>

                <Box
                  key={`copy-${played.times[index]}`}
                  sx={{
                    textAlign: 'center',
                    '@media (prefers-reduced-motion: reduce)': {
                      '& > *': { animation: 'none' },
                    },
                  }}
                >
                  <Typography
                    level='h2'
                    sx={{
                      fontSize: '1.75rem',
                      fontWeight: 700,
                      letterSpacing: '-0.02em',
                      textWrap: 'balance',
                      animation: `slideCopyIn 460ms ${EASE} 60ms both`,
                      '@keyframes slideCopyIn': {
                        from: { opacity: 0, transform: 'translateY(10px)' },
                        to: { opacity: 1, transform: 'none' },
                      },
                    }}
                  >
                    {t(`onboarding.slides.${slide.key}Title`)}
                  </Typography>
                  <Typography
                    level='body-md'
                    sx={{
                      mt: 1,
                      mx: 'auto',
                      maxWidth: '34ch',
                      color: 'text.secondary',
                      textWrap: 'pretty',
                      animation: `slideCopyIn 460ms ${EASE} 140ms both`,
                    }}
                  >
                    {t(`onboarding.slides.${slide.key}Body`)}
                  </Typography>
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>

      <Box
        data-screen-part='footer'
        sx={{
          px: 3,
          pt: 1,
          pb: isFirst ? 1.5 : 3,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Dots count={SLIDES.length} activeIndex={activeIndex} onSelect={goTo} />

        <Button
          size='lg'
          fullWidth
          onClick={handleNext}
          endDecorator={
            isFirst || isLast ? null : forward === -1 ? (
              <ArrowBackRounded />
            ) : (
              <ArrowForwardRounded />
            )
          }
          sx={{ ...authButtonSx, mt: 2.5 }}
        >
          {isFirst
            ? t('getStarted')
            : isLast
              ? t('circleSetup.continue')
              : t('onboarding.carousel.next')}
        </Button>
        {isFirst && (
          <Button
            size='lg'
            fullWidth
            variant='plain'
            color='neutral'
            onClick={() => leaveFor('have_account', '/login')}
            sx={{ ...authButtonSx, mt: 0.5 }}
          >
            {t('onboarding.getStarted.alreadyHaveAccount')}
          </Button>
        )}
      </Box>
    </Box>
  )
}

export default OnboardingView
