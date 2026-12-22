import { Add, Remove } from '@mui/icons-material'
import { Box, IconButton, Typography } from '@mui/joy'

import NumberInput from '../../../../components/common/NumberInput'
import { MOTION } from '../../../../constants/motion'

/** Opens and closes in place, so the sheet doesn't jump under your finger. */
export const Reveal = ({ children, open }) => (
  <Box
    sx={{
      display: 'grid',
      gridTemplateRows: open ? '1fr' : '0fr',
      opacity: open ? 1 : 0,
      transition: ['grid-template-rows', 'opacity']
        .map(name => `${name} ${MOTION.modal}ms ${MOTION.easeOut}`)
        .join(', '),
      // Inherited, as visible would show through a closed one around it.
      visibility: open ? 'inherit' : 'hidden',
      '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
    }}
  >
    <Box sx={{ minHeight: 0, minWidth: 0, overflow: 'hidden' }}>{children}</Box>
  </Box>
)

/** What the choices come to in words, or what is still missing from them. */
export const SheetSummary = ({
  children,
  isAlert = false,
  isMissing = false,
}) => (
  <Box
    component='span'
    // Remounted so that it is read out when Done is refused.
    key={isAlert ? 'alert' : 'status'}
    role={isAlert ? 'alert' : 'status'}
    sx={{
      color: isAlert
        ? 'danger.plainColor'
        : isMissing
          ? 'text.secondary'
          : 'text.primary',
      display: 'block',
      fontSize: 'md',
      fontWeight: 'md',
    }}
  >
    {children}
  </Box>
)

/** A setting on one line: what it is, and its value at the end. */
export const Row = ({ children, hint, label, labelId }) => (
  <Box
    sx={{
      alignItems: 'center',
      display: 'flex',
      gap: 1.5,
      justifyContent: 'space-between',
      minHeight: 52,
    }}
  >
    <Box sx={{ minWidth: 0 }}>
      <Typography id={labelId} level='body-md' sx={{ color: 'text.primary' }}>
        {label}
      </Typography>
      {hint && (
        <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
          {hint}
        </Typography>
      )}
    </Box>
    {children}
  </Box>
)

const stepButton = { borderRadius: 'inherit', minHeight: 44, minWidth: 44 }

/** A number to type, or to nudge from either side. */
export const Stepper = ({
  inputWidth = 36,
  labelId,
  lessLabel,
  max,
  min,
  moreLabel,
  onChange,
  value,
}) => {
  const current = Number(value) || 0
  const step = by => onChange(Math.min(max, Math.max(min, current + by)))
  return (
    <Box
      sx={{
        alignItems: 'center',
        bgcolor: 'neutral.softBg',
        borderRadius: 'md',
        display: 'flex',
        flexShrink: 0,
      }}
    >
      <IconButton
        aria-label={lessLabel}
        color='neutral'
        disabled={current <= min}
        size='sm'
        variant='plain'
        onClick={() => step(-1)}
        sx={stepButton}
      >
        <Remove />
      </IconButton>
      <NumberInput
        max={max}
        min={min}
        selectOnFocus
        value={value}
        variant='plain'
        onValueChange={onChange}
        slotProps={{
          input: {
            'aria-labelledby': labelId,
            inputMode: 'numeric',
            sx: {
              appearance: 'textfield',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 'lg',
              textAlign: 'center',
              '&::-webkit-inner-spin-button, &::-webkit-outer-spin-button': {
                appearance: 'none',
                m: 0,
              },
            },
          },
        }}
        sx={{
          bgcolor: 'transparent',
          minHeight: 44,
          px: 0,
          width: inputWidth,
        }}
      />
      <IconButton
        aria-label={moreLabel}
        color='neutral'
        disabled={current >= max}
        size='sm'
        variant='plain'
        onClick={() => step(1)}
        sx={stepButton}
      >
        <Add />
      </IconButton>
    </Box>
  )
}
