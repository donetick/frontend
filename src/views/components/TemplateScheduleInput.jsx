import { Input, Option, Select, Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../components/common/NumberInput'

const UNITS = ['day', 'week', 'month', 'year']
const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]
const INTERVAL = /^every (?:(\d+) )?(day|week|month|year)s?$/i
const WEEKDAY = new RegExp(`^every (${WEEKDAYS.join('|')})$`, 'i')

// Keep the portable recurrence phrase as the source of truth. Unsupported
// shapes retain a text editor rather than being silently rewritten.
export default function TemplateScheduleInput({ name, onChange, value }) {
  const { i18n, t } = useTranslation('chores')
  const interval = value.match(INTERVAL)
  const weekday = value.match(WEEKDAY)?.[1].toLowerCase()

  if (weekday) {
    const format = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      weekday: 'long',
      timeZone: 'UTC',
    })
    return (
      <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
        <Typography level='body-sm'>{t('templateLibrary.every')}</Typography>
        <Select
          aria-label={t('templateLibrary.weekdayFor', { name })}
          value={weekday}
          onChange={(_, next) => {
            if (next) onChange(`every ${next}`)
          }}
          sx={{ flex: 1, minWidth: 0 }}
        >
          {WEEKDAYS.map((day, index) => (
            <Option key={day} value={day}>
              {/* 1 January 2024 was a Monday. */}
              {format.format(Date.UTC(2024, 0, index + 1))}
            </Option>
          ))}
        </Select>
      </Stack>
    )
  }

  if (!interval)
    return (
      <Input
        aria-label={t('templateLibrary.scheduleLabel', { name })}
        value={value}
        onChange={event => onChange(event.target.value)}
      />
    )

  const count = Number(interval[1] || 1)
  const unit = interval[2].toLowerCase()
  const update = (nextCount, nextUnit) =>
    onChange(
      nextCount === 1 ? `every ${nextUnit}` : `every ${nextCount} ${nextUnit}s`,
    )
  return (
    <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
      <Typography level='body-sm'>{t('templateLibrary.every')}</Typography>
      <NumberInput
        value={count}
        min={1}
        onValueChange={next => {
          if (Number.isSafeInteger(next) && next >= 1) update(next, unit)
        }}
        slotProps={{
          input: { 'aria-label': t('templateLibrary.intervalFor', { name }) },
        }}
        sx={{ width: 80, flexShrink: 0 }}
      />
      <Select
        aria-label={t('templateLibrary.unitFor', { name })}
        value={unit}
        onChange={(_, next) => {
          if (next) update(count, next)
        }}
        sx={{ flex: 1, minWidth: 0 }}
      >
        {UNITS.map(option => (
          <Option key={option} value={option}>
            {t(`templateLibrary.units.${option}`, { count })}
          </Option>
        ))}
      </Select>
    </Stack>
  )
}

TemplateScheduleInput.propTypes = {
  name: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  value: PropTypes.string.isRequired,
}
