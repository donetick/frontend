import { Box, Divider, Input, Typography } from '@mui/joy'
import moment from 'moment'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../../contexts/LocalizationContext'
import {
  boundedDates,
  boundsFields,
  boundsOf,
  defaultSeason,
  ENDS,
  firstInSeason,
  getBoundsError,
  supportsSeason,
  timesLeft,
} from '../../../../utils/RepeatBounds'
import { describeBounds } from '../describeBounds'
import { describeRepeat } from '../describeRepeat'
import DateTile from './DateTile'
import { Reveal, Row, SheetSummary, Stepper } from './FormParts'
import FormSheet from './FormSheet'
import Pills from './Pills'
import SeasonFields from './SeasonFields'

const DAY_ONLY = 'YYYY-MM-DD'
const MAX_TIMES = 999
const DEFAULT_TIMES = 10
const SHOWN = 4

const softField = { borderRadius: 'md', boxShadow: 'none', minHeight: 44 }

const formatDay = (date, language) =>
  new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
    ...(!date.isSame(moment(), 'year') && { year: 'numeric' }),
  }).format(date.toDate())

/** The form for a task's limits, with a sensible start for the unset ones. */
const toForm = task => {
  const { season, stop } = boundsOf(task)
  const due = moment(task.nextDueDate || undefined)
  return {
    date: stop?.date || moment(due).add(3, 'months').format(DAY_ONLY),
    ends: stop?.date ? ENDS.DATE : stop?.limit ? ENDS.TIMES : ENDS.NEVER,
    season: season || defaultSeason(due),
    someOfYear: Boolean(season),
    times: Math.max(1, timesLeft(task) ?? DEFAULT_TIMES),
  }
}

const Dates = ({ dates, label, marked }) => (
  <Box>
    <Typography
      level='body-sm'
      sx={{ color: marked ? 'text.primary' : 'text.secondary', mb: 1 }}
    >
      {label}
    </Typography>
    <Box sx={{ display: 'flex', gap: 1 }}>
      {dates.map(date => (
        <DateTile key={date.valueOf()} date={date} marked={marked} />
      ))}
    </Box>
  </Box>
)

/** The dates the limits leave, up to the last one when that can be known. */
const Preview = ({ bounds, task }) => {
  const { t } = useTranslation('chores')
  const { dates, last } = boundedDates(task, task.nextDueDate, bounds, SHOWN)
  if (dates.length === 0) return null
  const isShort = last && dates[dates.length - 1].valueOf() === last.valueOf()
  const coming = last ? dates.slice(0, isShort ? -1 : SHOWN - 1) : dates
  return (
    <Box sx={{ alignItems: 'flex-end', display: 'flex', gap: 1, pt: 1.5 }}>
      {coming.length > 0 && (
        <Dates dates={coming} label={t('taskPage.repeat.form.comingUp')} />
      )}
      {last && !isShort && (
        <Typography aria-hidden sx={{ color: 'text.tertiary', pb: 2.5 }}>
          …
        </Typography>
      )}
      {last && (
        <Dates dates={[last]} label={t('taskPage.bounds.last')} marked />
      )}
    </Box>
  )
}

/**
 * When a repeat starts and ends, and whether it keeps to a part of the year.
 * It starts on the due date, which is set in When. The number of times is how
 * many are still to do; the server counts from the very first one.
 */
const RepeatBoundsSheet = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const [start] = useState(() => toForm(task))
  const [form, setForm] = useState(start)
  const [showError, setShowError] = useState(false)
  const dateId = useId()
  const timesId = useId()
  const change = fields => setForm(current => ({ ...current, ...fields }))

  const { date, ends, season, someOfYear, times } = form
  const done = task.completedCount || 0
  const isStarted = done > 0
  const isCountKnown = !task.id || task.completedCount != null
  const bounds = {
    season: someOfYear ? season : null,
    stop: ends === ENDS.DATE ? { date } : null,
    times: ends === ENDS.TIMES ? Number(times) : null,
  }
  const error = getBoundsError(task, bounds)
  const first =
    task.nextDueDate && firstInSeason(task, task.nextDueDate, bounds.season)
  const toSave = () =>
    boundsFields(task, {
      season: bounds.season,
      stop: ends === ENDS.TIMES ? { limit: done + Number(times) } : bounds.stop,
    })
  const describe = () => {
    const limits = describeBounds({ ...task, ...toSave() }, t, language)
    return [describeRepeat(task, t), limits].filter(Boolean).join(' · ')
  }

  return (
    <FormSheet
      title={t('taskPage.bounds.title')}
      description={
        <SheetSummary
          isAlert={Boolean(error) && showError}
          isMissing={Boolean(error)}
        >
          {error
            ? t(`taskPage.bounds.${error}`, {
                date: first && formatDay(first, language),
              })
            : describe()}
        </SheetSummary>
      }
      onBack={onBack}
      onClose={onClose}
      onDone={() => {
        if (error) {
          setShowError(true)
          return
        }
        onClose()
        if (JSON.stringify(form) !== JSON.stringify(start)) onSave(toSave())
      }}
    >
      {first && (
        <Row
          label={t(`taskPage.bounds.${isStarted ? 'next' : 'starts'}`)}
          hint={t(
            `taskPage.bounds.${
              first.isSame(task.nextDueDate, 'day')
                ? 'dueDate'
                : 'firstInSeason'
            }`,
          )}
        >
          <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
            {formatDay(first, language)}
          </Typography>
        </Row>
      )}

      <Typography level='body-md' sx={{ color: 'text.primary', py: 1 }}>
        {t('taskPage.bounds.ends')}
      </Typography>
      <Pills
        aria-label={t('taskPage.bounds.ends')}
        value={ends}
        onChange={value => change({ ends: value })}
        options={[ENDS.NEVER, ENDS.DATE, ENDS.TIMES].map(value => ({
          // How many are left can't be told without knowing how many were done.
          disabled: value === ENDS.TIMES && !isCountKnown,
          label: t(`taskPage.bounds.endsOn.${value}`),
          value,
        }))}
      />
      <Reveal open={ends === ENDS.DATE}>
        <Box sx={{ pt: 1 }}>
          <Row label={t('taskPage.bounds.lastDay')} labelId={dateId}>
            <Input
              type='date'
              variant='soft'
              value={date}
              onChange={({ target }) => change({ date: target.value })}
              slotProps={{
                input: {
                  'aria-labelledby': dateId,
                  min: first ? first.format(DAY_ONLY) : undefined,
                  style: { fontFamily: 'inherit' },
                },
              }}
              sx={softField}
            />
          </Row>
        </Box>
      </Reveal>
      <Reveal open={ends === ENDS.TIMES}>
        <Box sx={{ pt: 1 }}>
          <Row
            label={t(`taskPage.bounds.${isStarted ? 'moreToDo' : 'toDo'}`)}
            labelId={timesId}
          >
            <Stepper
              inputWidth={44}
              labelId={timesId}
              lessLabel={t('taskPage.repeat.form.less')}
              max={MAX_TIMES}
              min={1}
              moreLabel={t('taskPage.repeat.form.more')}
              value={times}
              onChange={value => change({ times: value })}
            />
          </Row>
          <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
            {t('taskPage.bounds.timesHint')}
          </Typography>
        </Box>
      </Reveal>

      {supportsSeason(task) && (
        <>
          <Divider sx={{ mb: 0.5, mt: 1.5 }} />
          <SeasonFields
            someOfYear={someOfYear}
            season={season}
            change={change}
          />
        </>
      )}

      {!error &&
        task.nextDueDate &&
        // Within a day, dates say nothing.
        task.frequencyMetadata?.unit !== 'hours' && (
          <Preview bounds={bounds} task={task} />
        )}
    </FormSheet>
  )
}

export default RepeatBoundsSheet
