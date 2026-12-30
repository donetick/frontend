import { Box, Option, Select, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../../contexts/LocalizationContext'
import { ChoiceRow, Reveal, Row } from './FormParts'

const softField = { borderRadius: 'md', boxShadow: 'none', minHeight: 44 }

const pad = value => String(value).padStart(2, '0')
// Any leap year, so that 29 February can be picked.
const daysIn = month => moment(`2000-${pad(month)}-01`).daysInMonth()

/** A day of the year, without one: a month, and a day in it. */
const MonthDayRow = ({ label, onChange, value }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const labelId = useId()
  const [month, day] = value.split('-').map(Number)
  const set = (nextMonth, nextDay) =>
    onChange(`${pad(nextMonth)}-${pad(Math.min(nextDay, daysIn(nextMonth)))}`)
  const names = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat(language, { month: 'long' }).format(
      new Date(2000, index, 1),
    ),
  )
  return (
    <Row label={label} labelId={labelId}>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Select
          color='neutral'
          variant='soft'
          value={day}
          onChange={(_, next) => next && set(month, next)}
          slotProps={{
            button: { 'aria-label': `${label}: ${t('taskPage.bounds.day')}` },
          }}
          sx={{ ...softField, minWidth: 72 }}
        >
          {Array.from({ length: daysIn(month) }, (_, index) => (
            <Option key={index + 1} value={index + 1} sx={{ minHeight: 44 }}>
              {index + 1}
            </Option>
          ))}
        </Select>
        <Select
          color='neutral'
          variant='soft'
          value={month}
          onChange={(_, next) => next && set(next, day)}
          slotProps={{
            button: { 'aria-label': `${label}: ${t('taskPage.bounds.month')}` },
          }}
          sx={{ ...softField, minWidth: 128 }}
        >
          {names.map((name, index) => (
            <Option key={name} value={index + 1} sx={{ minHeight: 44 }}>
              {name}
            </Option>
          ))}
        </Select>
      </Box>
    </Row>
  )
}

MonthDayRow.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
}

export default function SeasonFields({ change, season, someOfYear }) {
  const { t } = useTranslation('chores')
  return (
    <>
      <ChoiceRow
        label={t('taskPage.bounds.timeOfYear')}
        value={someOfYear}
        options={[
          { label: t('taskPage.bounds.allYear'), value: false },
          { label: t('taskPage.bounds.someOfYear'), value: true },
        ]}
        onChange={value => change({ someOfYear: value })}
      />
      <Reveal open={someOfYear}>
        {['start', 'end'].map(edge => (
          <MonthDayRow
            key={edge}
            label={t(`taskPage.bounds.${edge === 'start' ? 'from' : 'to'}`)}
            value={season[edge]}
            onChange={value => change({ season: { ...season, [edge]: value } })}
          />
        ))}
        <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
          {t('taskPage.bounds.seasonHint')}
        </Typography>
      </Reveal>
    </>
  )
}

SeasonFields.propTypes = {
  change: PropTypes.func.isRequired,
  season: PropTypes.object.isRequired,
  someOfYear: PropTypes.bool.isRequired,
}
