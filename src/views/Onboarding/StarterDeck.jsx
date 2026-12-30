import { Box } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { buildStarterSuggestions } from '../../data/starterTasks'
import { INTEREST_COLORS } from './interestColors'
import { EASE } from './OnboardingParts'
import { cardSx, Stage, TaskCard } from './OnboardingVignettes'

const MAX_BEHIND = 2

// A card with nothing on it yet, so the deck has a shape before any answer.
export const BlankCard = () => (
  <Box
    sx={{
      ...cardSx,
      display: 'flex',
      alignItems: 'center',
      gap: 1.25,
      minHeight: 52,
      px: 1.75,
    }}
  >
    <Box
      sx={{
        width: 22,
        height: 22,
        borderRadius: '50%',
        border: '2px solid',
        borderColor: 'neutral.outlinedBorder',
      }}
    />
    <Box sx={{ display: 'grid', gap: 0.75 }}>
      <Box
        sx={{ width: 128, height: 8, borderRadius: 4, bgcolor: 'divider' }}
      />
      <Box sx={{ width: 72, height: 6, borderRadius: 4, bgcolor: 'divider' }} />
    </Box>
  </Box>
)

/**
 * The first task each picked topic would bring, landing on a small pile as it
 * is picked. Taking one back only uncovers the card that was under it.
 */
const StarterDeck = ({ household, interests }) => {
  const { t } = useTranslation()
  const latest = interests.at(-1)
  const [{ count, isGrowing }, setPile] = useState({
    count: interests.length,
    isGrowing: true,
  })
  if (count !== interests.length) {
    setPile({
      count: interests.length,
      isGrowing: interests.length > count,
    })
  }
  const task = latest
    ? buildStarterSuggestions({ household, interests: [latest] }, t)[0]
    : null
  const behind = latest
    ? Math.min(interests.length - 1, MAX_BEHIND)
    : MAX_BEHIND

  let enterFrom = '0px, -8px, 0deg'
  if (isGrowing) {
    enterFrom =
      interests.length % 2 ? '-24px, -18px, -5deg' : '24px, -18px, 5deg'
  }

  return (
    <Stage sx={{ mb: 3, pt: 2 }}>
      <Box sx={{ position: 'relative' }}>
        {/* Always there, so the pile grows and shrinks instead of blinking. */}
        {Array.from(
          { length: MAX_BEHIND },
          (_, index) => MAX_BEHIND - index,
        ).map(depth => (
          <Box
            key={depth}
            sx={{
              ...cardSx,
              position: 'absolute',
              inset: 0,
              opacity: depth <= behind ? 1 : 0,
              transform:
                depth <= behind
                  ? `translateY(${depth * -8}px) scale(${1 - depth * 0.06})`
                  : 'none',
              transition: `opacity 200ms ${EASE}, transform 300ms ${EASE}`,
              '@media (prefers-reduced-motion: reduce)': {
                transition: 'none',
              },
            }}
          />
        ))}
        <Box sx={{ position: 'relative' }}>
          {latest ? (
            <TaskCard
              key={latest}
              color={INTEREST_COLORS[latest]}
              enterFrom={enterFrom}
              label={t(`starterTasks.interests.${latest}`)}
              title={
                task?.title ?? t('starterTasks.typed.plainExamples.dentist')
              }
            />
          ) : (
            <BlankCard />
          )}
        </Box>
      </Box>
    </Stage>
  )
}

export default StarterDeck
