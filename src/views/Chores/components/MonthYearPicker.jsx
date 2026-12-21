import { ChevronLeft, ChevronRight, ExpandMore } from '@mui/icons-material'
import { Box, Button, IconButton, Sheet, Typography } from '@mui/joy'
import { ClickAwayListener, Popper } from '@mui/material'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../../components/common/AppModal'
import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'
import { popupMotionStyles } from '../../../utils/motionStyles'

const MONTH_KEY = 'YYYY-MM'

/**
 * The calendar's title doubles as a jump: it opens a year stepper over the
 * twelve months, so a date far away is two taps, not a dozen arrow presses.
 * A dot marks months that have something due.
 */
const MonthYearPicker = ({
  asModal = false,
  busyMonths,
  label,
  onPick,
  shown,
  today,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  // Inside another modal a popup would open behind it.
  const inModal = useResponsiveQuery('mobile') || asModal
  const triggerRef = useRef(null)
  const gridId = useId()
  const [open, setOpen] = useState(false)
  const [anchorEl, setAnchorEl] = useState(null)
  const [year, setYear] = useState(shown.year())

  const toggle = event => {
    setAnchorEl(event.currentTarget)
    if (!open) setYear(shown.year())
    setOpen(!open)
  }
  const close = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }
  const pick = month => {
    setOpen(false)
    onPick(moment({ year, month, day: 1 }))
  }

  const months = moment.monthsShort()
  const longMonths = moment.months()

  const content = (
    <Box
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          close()
        }
      }}
      sx={{ width: inModal ? '100%' : 280 }}
    >
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          justifyContent: 'space-between',
          mb: 1,
        }}
      >
        <IconButton
          variant='plain'
          color='neutral'
          aria-label={t('calendarView.previousYear')}
          onClick={() => setYear(y => y - 1)}
        >
          <ChevronLeft className='rtl-flip' />
        </IconButton>
        <Typography
          level='title-md'
          aria-live='polite'
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {year}
        </Typography>
        <IconButton
          variant='plain'
          color='neutral'
          aria-label={t('calendarView.nextYear')}
          onClick={() => setYear(y => y + 1)}
        >
          <ChevronRight className='rtl-flip' />
        </IconButton>
      </Box>

      <Box
        id={gridId}
        role='group'
        aria-label={String(year)}
        sx={{
          display: 'grid',
          gap: 0.5,
          gridTemplateColumns: 'repeat(3, 1fr)',
        }}
      >
        {months.map((name, month) => {
          const key = moment({ year, month, day: 1 }).format(MONTH_KEY)
          const isShown = shown.year() === year && shown.month() === month
          const isCurrent = today.year() === year && today.month() === month
          const hasTasks = busyMonths.has(key)
          return (
            <Button
              key={key}
              // Lands keyboard focus on the month being looked at.
              autoFocus={isShown}
              variant={isShown ? 'solid' : 'plain'}
              color={isShown ? 'primary' : 'neutral'}
              aria-current={isShown ? 'date' : undefined}
              aria-label={[
                `${longMonths[month]} ${year}`,
                hasTasks ? t('calendarView.hasTasks') : null,
              ]
                .filter(Boolean)
                .join(', ')}
              onClick={() => pick(month)}
              sx={{
                flexDirection: 'column',
                fontWeight: isShown || isCurrent ? 'lg' : 'md',
                gap: '3px',
                minHeight: 52,
                textTransform: 'capitalize',
                ...(!isShown &&
                  isCurrent && {
                    boxShadow: 'inset 0 0 0 1.5px currentColor',
                    color: 'primary.plainColor',
                  }),
              }}
            >
              {name}
              <Box
                component='span'
                aria-hidden
                sx={{
                  bgcolor: hasTasks ? 'currentColor' : 'transparent',
                  borderRadius: '50%',
                  height: 4,
                  opacity: isShown ? 0.9 : 0.45,
                  width: 4,
                }}
              />
            </Button>
          )
        })}
      </Box>
    </Box>
  )

  return (
    <>
      <Button
        ref={triggerRef}
        variant='plain'
        color='neutral'
        aria-haspopup='dialog'
        aria-expanded={open}
        aria-label={t('calendarView.jumpTo', { label })}
        endDecorator={
          <ExpandMore
            sx={{
              fontSize: 20,
              transform: open ? 'rotate(180deg)' : 'none',
              transition: 'transform 160ms ease-out',
              '@media (prefers-reduced-motion: reduce)': {
                transition: 'none',
              },
            }}
          />
        }
        onClick={toggle}
        sx={{
          color: 'text.primary',
          fontSize: 'lg',
          fontWeight: 'lg',
          minWidth: 0,
          mx: -1,
          px: 1,
          textTransform: 'capitalize',
        }}
      >
        <Box
          component='span'
          sx={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </Box>
      </Button>

      {inModal ? (
        <AppModal
          open={open}
          onClose={() => setOpen(false)}
          size='sm'
          title={t('calendarView.jumpTitle')}
        >
          {content}
        </AppModal>
      ) : (
        open && (
          <Popper
            open
            anchorEl={anchorEl}
            placement='bottom-start'
            modifiers={[{ name: 'offset', options: { offset: [0, 6] } }]}
            style={{ zIndex: 'var(--joy-zIndex-popup)' }}
          >
            <ClickAwayListener
              onClickAway={event => {
                if (!triggerRef.current?.contains(event.target)) setOpen(false)
              }}
            >
              <Sheet
                variant='outlined'
                role='dialog'
                aria-label={t('calendarView.jumpTitle')}
                sx={{
                  ...popupMotionStyles,
                  borderRadius: 'md',
                  boxShadow: 'md',
                  p: 1.5,
                }}
              >
                {content}
              </Sheet>
            </ClickAwayListener>
          </Popper>
        )
      )}
    </>
  )
}

MonthYearPicker.propTypes = {
  asModal: PropTypes.bool,
  busyMonths: PropTypes.instanceOf(Set).isRequired,
  label: PropTypes.string.isRequired,
  onPick: PropTypes.func.isRequired,
  shown: PropTypes.object.isRequired,
  today: PropTypes.object.isRequired,
}

export default MonthYearPicker
