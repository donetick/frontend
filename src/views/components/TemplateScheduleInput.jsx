import { Button, Input, Option, Select, Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../components/common/NumberInput'
import { useLocalization } from '../../contexts/LocalizationContext'
import {
  templateInterval,
  templateWeekdays,
} from '../../utils/taskImport/templateRepeat'
import { DAYS, sortWeekdays } from '../../utils/WeekdayUtils'
import { ChoiceRow } from '../ChoreEdit/detail/sheets/FormParts'
import ToggleGrid from '../ChoreEdit/detail/sheets/ToggleGrid'
import {
  normalizeWeekStart,
  weekdayNames,
} from '../Chores/components/calendarUtils'

const UNITS = ['day', 'week', 'month', 'year']

export function TemplateDays({ days, label, onChange }) {
  const { firstDayOfWeek } = useLocalization()
  const weekStart = normalizeWeekStart(firstDayOfWeek)
  return (
    <ToggleGrid
      aria-label={label}
      options={weekdayNames(weekStart).map(({ long, short }, index) => ({
        label: short,
        name: long,
        value: DAYS[(weekStart + index + 6) % 7],
      }))}
      selected={days}
      onToggle={day => {
        const next = days.includes(day)
          ? days.filter(value => value !== day)
          : sortWeekdays([...days, day])
        if (next.length) onChange(next)
      }}
    />
  )
}
TemplateDays.propTypes = {
  label: PropTypes.string.isRequired,
  days: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
}

export default function TemplateScheduleInput({
  name,
  onChange,
  onTimeChange,
  onTimingChange,
  time,
  timing,
  value,
}) {
  const { t } = useTranslation('chores')
  const edge = timing === 'start' || timing === 'end'
  const interval = templateInterval(value)
  const days = templateWeekdays(value)
  const count = Number(interval?.[1] || 1)
  const update = (number, unit) =>
    onChange(number === 1 ? `every ${unit}` : `every ${number} ${unit}s`)

  return (
    <Stack spacing={1}>
      {timing && (
        <ChoiceRow
          label={t('taskPage.bounds.timeOfYear')}
          value={timing}
          onChange={onTimingChange}
          options={['during', 'start', 'end', 'always'].map(value => ({
            value,
            label: t(`templateLibrary.timing.${value}`),
          }))}
        />
      )}
      {!edge &&
        (interval ? (
          <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
            <Typography level='body-sm'>
              {t('templateLibrary.every')}
            </Typography>
            <NumberInput
              value={count}
              min={1}
              max={999}
              onValueChange={next => {
                if (next >= 1 && next <= 999) update(next, interval[2])
              }}
              slotProps={{
                input: {
                  'aria-label': t('templateLibrary.intervalFor', { name }),
                },
              }}
              sx={{ width: 80, minHeight: 44, flexShrink: 0 }}
            />
            <Select
              slotProps={{
                button: {
                  'aria-label': t('templateLibrary.unitFor', { name }),
                },
              }}
              value={interval[2]}
              onChange={(_, next) => {
                if (next) update(count, next)
              }}
              sx={{ flex: 1, minWidth: 0, minHeight: 44 }}
            >
              {UNITS.map(option => (
                <Option key={option} value={option} sx={{ minHeight: 44 }}>
                  {t(`templateLibrary.units.${option}`, { count })}
                </Option>
              ))}
            </Select>
          </Stack>
        ) : (
          <TemplateDays
            label={t('templateLibrary.weekdayFor', { name })}
            days={days}
            onChange={next => onChange('every ' + next.join(', '))}
          />
        ))}
      <Stack
        direction='row'
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        {edge ? (
          <Typography level='body-sm'>{t('taskPage.when.time')}</Typography>
        ) : (
          <Button
            size='sm'
            variant='plain'
            sx={{ minHeight: 44 }}
            onClick={() =>
              onChange(
                interval
                  ? 'every monday, tuesday, wednesday, thursday, friday'
                  : 'every week',
              )
            }
          >
            {t(
              interval
                ? 'templateLibrary.chooseDays'
                : 'templateLibrary.useInterval',
            )}
          </Button>
        )}
        <Input
          type='time'
          size='sm'
          value={time.slice(0, 5)}
          slotProps={{
            input: { 'aria-label': t('templateLibrary.timeFor', { name }) },
          }}
          onChange={event => {
            if (event.target.value) onTimeChange(event.target.value)
          }}
          sx={{ minHeight: 44 }}
        />
      </Stack>
    </Stack>
  )
}

TemplateScheduleInput.propTypes = {
  name: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  onTimeChange: PropTypes.func.isRequired,
  timing: PropTypes.string,
  onTimingChange: PropTypes.func.isRequired,
  time: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
}
