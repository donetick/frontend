import { Add, Remove } from '@mui/icons-material'
import { Box, Divider, IconButton, Option, Select, Typography } from '@mui/joy'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../../../components/common/NumberInput'
import { MOTION } from '../../../../constants/motion'
import { useLocalization } from '../../../../contexts/LocalizationContext'
import {
  MONTHS,
  OCCURRENCES,
  picksDays,
  UNITS,
} from '../../../../utils/CustomRepeat'
import { DAYS } from '../../../../utils/WeekdayUtils'
import {
  normalizeWeekStart,
  weekdayNames,
} from '../../../Chores/components/calendarUtils'
import ToggleGrid from './ToggleGrid'

const MAX_EVERY = 999
const DATES = Array.from({ length: 31 }, (_, index) => ({
  label: index + 1,
  value: index + 1,
}))

const toggled = (list, value) =>
  list.includes(value) ? list.filter(item => item !== value) : [...list, value]

/** Opens and closes in place, so the sheet doesn't jump under your finger. */
const Reveal = ({ children, open }) => (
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

/** A setting on one line: what it is, and its value at the end. */
const Row = ({ children, label, labelId }) => (
  <Box
    sx={{
      alignItems: 'center',
      display: 'flex',
      gap: 1.5,
      justifyContent: 'space-between',
      minHeight: 52,
    }}
  >
    <Typography id={labelId} level='body-md' sx={{ color: 'text.primary' }}>
      {label}
    </Typography>
    {children}
  </Box>
)

/** A row whose value is picked from a short menu. */
const ChoiceRow = ({ label, onChange, options, value }) => {
  const labelId = useId()
  return (
    <Row label={label} labelId={labelId}>
      <Select
        color='neutral'
        value={value}
        variant='plain'
        onChange={(_, next) => next !== null && onChange(next)}
        renderValue={selected => selected?.label}
        slotProps={{
          button: { 'aria-labelledby': labelId },
          listbox: { placement: 'bottom-end', sx: { maxWidth: 320 } },
        }}
        sx={{
          bgcolor: 'transparent',
          color: 'text.secondary',
          fontSize: 'sm',
          minHeight: 44,
          minWidth: 0,
          // Lines its arrow up with the edge of the rows.
          mr: -1,
          px: 1,
        }}
      >
        {options.map(option => (
          <Option
            key={String(option.value)}
            label={option.label}
            value={option.value}
            sx={{ minHeight: 44 }}
          >
            <Box>
              {option.label}
              {option.hint && (
                <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
                  {option.hint}
                </Typography>
              )}
            </Box>
          </Option>
        ))}
      </Select>
    </Row>
  )
}

const HowOften = ({ change, form }) => {
  const { t } = useTranslation('chores')
  const labelId = useId()
  const every = Number(form.every) || 0
  const step = by =>
    change({ every: Math.min(MAX_EVERY, Math.max(1, every + by)) })
  const stepButton = { borderRadius: 'inherit', minHeight: 44, minWidth: 44 }

  return (
    <Row label={t('taskPage.repeat.form.every')} labelId={labelId}>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Box
          sx={{
            alignItems: 'center',
            bgcolor: 'neutral.softBg',
            borderRadius: 'md',
            display: 'flex',
          }}
        >
          <IconButton
            aria-label={t('taskPage.repeat.form.less')}
            color='neutral'
            disabled={every <= 1}
            size='sm'
            variant='plain'
            onClick={() => step(-1)}
            sx={stepButton}
          >
            <Remove />
          </IconButton>
          <NumberInput
            max={MAX_EVERY}
            min={1}
            selectOnFocus
            value={form.every}
            variant='plain'
            onValueChange={value => change({ every: value })}
            slotProps={{
              input: {
                'aria-labelledby': labelId,
                inputMode: 'numeric',
                sx: {
                  appearance: 'textfield',
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: 'lg',
                  textAlign: 'center',
                  '&::-webkit-inner-spin-button, &::-webkit-outer-spin-button':
                    { appearance: 'none', m: 0 },
                },
              },
            }}
            sx={{ bgcolor: 'transparent', minHeight: 44, px: 0, width: 36 }}
          />
          <IconButton
            aria-label={t('taskPage.repeat.form.more')}
            color='neutral'
            disabled={every >= MAX_EVERY}
            size='sm'
            variant='plain'
            onClick={() => step(1)}
            sx={stepButton}
          >
            <Add />
          </IconButton>
        </Box>
        <Select
          color='neutral'
          value={form.unit}
          variant='soft'
          onChange={(_, unit) => unit && change({ unit })}
          slotProps={{
            button: { 'aria-label': t('repeat.unitPlaceholder') },
          }}
          sx={{
            borderRadius: 'md',
            boxShadow: 'none',
            minHeight: 44,
            minWidth: 112,
          }}
        >
          {UNITS.map(unit => (
            <Option key={unit} value={unit} sx={{ minHeight: 44 }}>
              {t(`taskPage.repeat.form.units.${unit}`, { count: every })}
            </Option>
          ))}
        </Select>
      </Box>
    </Row>
  )
}

const Weekdays = ({ change, form }) => {
  const { t } = useTranslation('chores')
  const { firstDayOfWeek } = useLocalization()
  const weekStart = normalizeWeekStart(firstDayOfWeek)
  return (
    <ToggleGrid
      aria-label={t('repeat.picker.days')}
      options={weekdayNames(weekStart).map(({ long, short }, index) => ({
        label: short,
        name: long,
        // DAYS starts on Monday, week starts count from Sunday.
        value: DAYS[(weekStart + index + 6) % 7],
      }))}
      selected={form.days}
      onToggle={day => change({ days: toggled(form.days, day) })}
    />
  )
}

const MonthDays = ({ change, form }) => {
  const { t } = useTranslation('chores')
  const byDate = form.monthBy === 'date'
  return (
    <>
      <ChoiceRow
        label={t('taskPage.repeat.form.on')}
        value={form.monthBy}
        options={['date', 'weekday'].map(value => ({
          label: t(`taskPage.repeat.form.monthBy.${value}`),
          value,
        }))}
        onChange={monthBy => change({ monthBy })}
      />
      <Reveal open={!byDate}>
        <Box sx={{ pb: 1 }}>
          <ToggleGrid
            aria-label={t('repeat.picker.occurrences')}
            options={OCCURRENCES.map(value => ({
              label: t(
                `repeat.occurrenceShort.${value === -1 ? 'last' : value}`,
              ),
              value,
            }))}
            selected={form.occurrences}
            onToggle={value =>
              change({ occurrences: toggled(form.occurrences, value) })
            }
          />
          <Weekdays change={change} form={form} />
        </Box>
      </Reveal>
      <Reveal open={byDate}>
        <ToggleGrid
          aria-label={t('repeat.picker.dayOfMonth')}
          options={DATES}
          selected={[form.date]}
          soft={false}
          onToggle={date => change({ date })}
        />
        <Reveal open={form.date > 28}>
          <Typography level='body-xs' sx={{ color: 'text.secondary', pt: 0.5 }}>
            {t('taskPage.repeat.form.shortMonths')}
          </Typography>
        </Reveal>
        <ChoiceRow
          label={t('repeat.picker.months')}
          value={form.someMonths}
          options={[
            { label: t('taskPage.repeat.form.everyMonth'), value: false },
            { label: t('taskPage.repeat.form.someMonths'), value: true },
          ]}
          onChange={someMonths => change({ someMonths })}
        />
        <Reveal open={form.someMonths}>
          <Box sx={{ pb: 1 }}>
            <ToggleGrid
              aria-label={t('repeat.picker.months')}
              columns={6}
              options={MONTHS.map(month => ({
                label: t(`repeat.monthsShort.${month}`),
                name: t(`repeat.months.${month}`),
                value: month,
              }))}
              selected={form.months}
              onToggle={month =>
                change({ months: toggled(form.months, month) })
              }
            />
          </Box>
        </Reveal>
      </Reveal>
    </>
  )
}

/**
 * How a task repeats, asked the way you would say it: every so many weeks, on
 * these days. Only questions the answers so far lead to are shown. `form` is
 * from `toRepeatForm`; `onChange` gets the whole next one.
 */
const RepeatForm = ({ form, onChange }) => {
  const { t } = useTranslation('chores')
  const change = fields => onChange({ ...form, ...fields })
  const canPickDays = picksDays(form)
  // Only picked days can be missed; an interval has just the one next date.
  const canSkip = picksDays({ ...form, afterDone: false })
  const nextFrom = form.afterDone
    ? 'done'
    : canSkip && form.skipMissed
      ? 'skip'
      : 'schedule'

  return (
    <Box>
      <HowOften change={change} form={form} />
      <Reveal open={canPickDays && form.unit === 'weeks'}>
        <Box sx={{ pt: 1 }}>
          <Weekdays change={change} form={form} />
        </Box>
      </Reveal>
      <Reveal open={canPickDays && form.unit === 'months'}>
        <MonthDays change={change} form={form} />
      </Reveal>

      <Divider sx={{ mb: 0.5, mt: 1 }} />

      <ChoiceRow
        label={t('taskPage.repeat.form.nextDate')}
        value={nextFrom}
        options={['schedule', canSkip && 'skip', 'done']
          .filter(Boolean)
          .map(value => ({
            hint: t(`taskPage.repeat.form.nextFromHint.${value}`),
            label: t(`taskPage.repeat.form.nextFrom.${value}`),
            value,
          }))}
        onChange={value =>
          change({ afterDone: value === 'done', skipMissed: value === 'skip' })
        }
      />
    </Box>
  )
}

export default RepeatForm
