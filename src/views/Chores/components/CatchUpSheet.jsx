import {
  CalendarMonth,
  Check,
  DateRange,
  EventNote,
  ExpandMore,
  NextWeek,
  Search,
  Today,
  ViewWeek,
  WbSunny,
  Weekend,
} from '@mui/icons-material'
import {
  Avatar,
  Box,
  Button,
  Checkbox,
  Input,
  List,
  ListItem,
  ListItemContent,
  Typography,
} from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../../components/common/AppModal'
import ModalActions from '../../../components/common/ModalActions'
import { planTasks } from '../../../queries/PlanTasks'
import { useNotification } from '../../../service/NotificationProvider'
import {
  dayOf,
  planDays,
  planTimestamp,
  quickDays,
  spreadTasks,
} from '../../../utils/CatchUp'
import {
  formatIntl,
  MONTH_DAY,
  WEEKDAY_MONTH_DAY,
} from '../../../utils/IntlFormat'
import DueCalendar from '../../components/DueCalendar'

function dateRange(days) {
  if (!days.length) return ''
  const first = days[0]
  const last = days[days.length - 1]
  const format = day => formatIntl(planTimestamp(day), MONTH_DAY)
  return first === last ? format(first) : `${format(first)} – ${format(last)}`
}

const CatchUpSheet = ({ onClose, tasks, workload = [] }) => {
  const { t } = useTranslation(['chores', 'settings', 'common'])
  const client = useQueryClient()
  const { showSuccess, showWarning } = useNotification()
  const single = tasks.length === 1
  const quick = quickDays()
  const { today, tomorrow } = quick
  const [mode, setMode] = useState(single ? 1 : 7)
  const [day, setDay] = useState(() =>
    tasks[0].plannedFor && dayOf(tasks[0].plannedFor) >= today
      ? dayOf(tasks[0].plannedFor)
      : tomorrow,
  )
  const [dates, setDates] = useState(() =>
    single ? { [tasks[0].id]: day } : spreadTasks(tasks, workload, 7),
  )
  const [excluded, setExcluded] = useState({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null)
  const [query, setQuery] = useState('')
  const [picker, setPicker] = useState(null)
  const search = query.trim().toLocaleLowerCase()
  const visible = tasks.filter(task =>
    task.name.toLocaleLowerCase().includes(search),
  )
  const selected = tasks.filter(task => !excluded[task.id])
  const valid =
    selected.length &&
    selected.every(
      task => dates[task.id] >= today && planTimestamp(dates[task.id]),
    )

  const range =
    mode === 1 || mode === null
      ? selected.map(task => dates[task.id]).sort()
      : planDays(mode, today)
  const choose = (days, target) => {
    setMode(days)
    setDay(target)
    setDates(
      days === 1
        ? Object.fromEntries(tasks.map(task => [task.id, target]))
        : spreadTasks(
            [...selected, ...tasks.filter(task => excluded[task.id])],
            workload,
            days,
            today,
          ),
    )
  }
  const apply = async clear => {
    setBusy(true)
    try {
      const result = await planTasks(
        client,
        selected.map(task => ({
          task,
          plannedFor: clear ? null : planTimestamp(dates[task.id]),
        })),
      )
      if (result.queued) showWarning({ message: t('actions.offlineQueued') })
      if (result.failed.length) {
        setFailed(result.failed)
        return
      }
      if (!result.queued)
        showSuccess({
          message: clear
            ? t('catchUp.removed')
            : t('catchUp.saved', { count: selected.length }),
        })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const cancel = {
    label: t('common:cancel'),
    variant: 'plain',
    onClick: onClose,
    disabled: busy,
  }
  const actions = { '& > button': { minHeight: 44 } }
  const renderTask = task => {
    const checked = !excluded[task.id]
    const date = formatIntl(planTimestamp(dates[task.id]), WEEKDAY_MONTH_DAY)
    const label = t('catchUp.dateFor', { name: task.name })
    return (
      <ListItem
        key={task.id}
        sx={{
          p: 0,
          gap: 0,
          minHeight: 62,
          borderRadius: 0,
          bgcolor: checked
            ? 'rgba(var(--joy-palette-primary-mainChannel) / 0.08)'
            : 'background.surface',
          '&:not(:last-child)': {
            borderBottom: '1px solid',
            borderColor: 'divider',
          },
        }}
      >
        <Box
          sx={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            flex: 1,
            minWidth: 0,
            py: 1.25,
            paddingInlineStart: 1.5,
            paddingInlineEnd: 0.5,
          }}
        >
          {!single && (
            <Checkbox
              overlay
              checked={checked}
              disabled={busy}
              slotProps={{
                input: {
                  'aria-label': task.name,
                  'aria-describedby': `plan-meta-${task.id}`,
                },
              }}
              onChange={() => setExcluded({ ...excluded, [task.id]: checked })}
            />
          )}
          <ListItemContent sx={{ overflowWrap: 'anywhere' }}>
            <Typography level='title-sm' sx={{ fontWeight: 600 }}>
              {task.name}
            </Typography>
            <Typography
              id={`plan-meta-${task.id}`}
              level='body-xs'
              textColor='text.secondary'
              sx={{ mt: 0.25 }}
            >
              {t('catchUp.original', {
                date: formatIntl(task.nextDueDate, WEEKDAY_MONTH_DAY),
              })}
            </Typography>
          </ListItemContent>
        </Box>
        {checked && !single && (
          <Button
            variant='plain'
            size='sm'
            disabled={busy}
            aria-label={`${label}, ${date}`}
            aria-haspopup='dialog'
            endDecorator={<ExpandMore />}
            sx={{
              color: 'text.primary',
              minHeight: 44,
              mx: 0.5,
              '--Button-gap': '2px',
            }}
            onClick={() =>
              setPicker({ id: task.id, title: label, value: dates[task.id] })
            }
          >
            {date}
          </Button>
        )}
      </ListItem>
    )
  }

  const shortcuts = (options, current, select) => (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
      {options.map(([key, label, Icon]) => {
        const active = current === key
        return (
          <Button
            key={key}
            size='sm'
            variant='soft'
            disabled={busy}
            startDecorator={
              active ? (
                <Check sx={{ fontSize: 16 }} />
              ) : (
                <Icon sx={{ fontSize: 16 }} />
              )
            }
            color={active ? 'primary' : 'neutral'}
            aria-pressed={active}
            sx={{
              borderRadius: 20,
              minHeight: 44,
              px: 1.5,
              '--Button-gap': '5px',
              color: 'text.primary',
              ...(active && {
                boxShadow: 'inset 0 0 0 1px var(--joy-palette-primary-500)',
              }),
            }}
            onClick={() => select(key)}
          >
            {label}
          </Button>
        )
      })}
    </Box>
  )
  const dayShortcuts = (value, onChange) =>
    shortcuts(
      [
        [quick.today, t('duePicker.today'), Today],
        [quick.tomorrow, t('duePicker.tomorrow'), WbSunny],
        [quick.nextWeek, t('duePicker.nextWeek'), NextWeek],
        [quick.nextMonth, t('duePicker.nextMonth'), EventNote],
      ].filter(
        ([date], i, options) =>
          options.findIndex(([other]) => other === date) === i,
      ),
      value,
      onChange,
    )

  const confirmDate = () => {
    if (picker.id === undefined) choose(1, picker.value)
    else if (dates[picker.id] !== picker.value) {
      setMode(null)
      setDates({ ...dates, [picker.id]: picker.value })
    }
    setPicker(null)
  }

  return (
    <>
      <AppModal
        open
        showHandle
        size={single ? 'sm' : 'md'}
        onClose={busy ? undefined : onClose}
        showCloseButton={!busy}
        contentSx={{ pb: 1 }}
        title={
          <Box
            component='span'
            sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}
          >
            <Avatar component='span' color='primary' aria-hidden='true'>
              <CalendarMonth />
            </Avatar>
            <Box component='span'>
              {single ? t('catchUp.plan') : t('catchUp.title')}
              {!failed && (
                <Typography
                  component='span'
                  level='body-sm'
                  sx={{
                    display: 'block',
                    color: 'text.secondary',
                    fontWeight: 400,
                    mt: 0.25,
                  }}
                >
                  {t('catchUp.hint')}
                </Typography>
              )}
            </Box>
          </Box>
        }
        footer={
          failed ? (
            <Button fullWidth onClick={onClose}>
              {t('common:close')}
            </Button>
          ) : (
            <ModalActions
              sx={actions}
              secondary={
                single && tasks[0].plannedFor
                  ? {
                      ...cancel,
                      label: t('catchUp.remove'),
                      onClick: () => apply(true),
                    }
                  : cancel
              }
              primary={{
                label: single
                  ? t('catchUp.save')
                  : t('catchUp.apply', { count: selected.length }),
                loading: busy,
                disabled: !valid,
                onClick: () => apply(false),
                sx: { flex: { xs: 1, sm: 'none' } },
              }}
            />
          )
        }
      >
        {failed ? (
          <>
            <Typography role='alert' level='body-sm' sx={{ mb: 1 }}>
              {t('catchUp.failed', { count: failed.length })}
            </Typography>
            {failed.map(task => (
              <Typography key={task.id}>{task.name}</Typography>
            ))}
          </>
        ) : (
          <>
            {!single && (
              <>
                {shortcuts(
                  [
                    [3, t('catchUp.spread', { count: 3 }), DateRange],
                    [7, t('catchUp.spread', { count: 7 }), ViewWeek],
                    ['weekend', t('duePicker.weekend'), Weekend],
                    ['next-week', t('duePicker.nextWeek'), NextWeek],
                    [1, t('catchUp.oneDay'), CalendarMonth],
                  ],
                  mode,
                  key =>
                    key === 1
                      ? setPicker({ title: t('catchUp.allOn'), value: day })
                      : choose(key, day),
                )}
                {selected.length > 0 && (
                  <Typography role='status' level='body-sm' sx={{ mb: 1.25 }}>
                    {t('catchUp.summary', {
                      range: dateRange(range),
                      count: selected.length,
                    })}
                  </Typography>
                )}
                {tasks.length >= 9 && (
                  <Input
                    type='search'
                    startDecorator={<Search />}
                    disabled={busy}
                    value={query}
                    placeholder={t('settings:circleSettings.searchTasks')}
                    slotProps={{
                      input: {
                        'aria-label': t('settings:circleSettings.searchTasks'),
                      },
                    }}
                    onChange={event => setQuery(event.target.value)}
                    sx={{ mb: 1.5, minHeight: 44 }}
                  />
                )}
              </>
            )}
            {visible.length ? (
              <List
                variant='outlined'
                sx={{ borderRadius: 'lg', overflow: 'hidden', p: 0 }}
              >
                {visible.map(renderTask)}
              </List>
            ) : (
              <Typography
                role='status'
                level='body-sm'
                sx={{ textAlign: 'center', py: 2 }}
              >
                {t('empty.noMatchTitle')}
              </Typography>
            )}
            {single && (
              <Box sx={{ mt: 1.5 }}>
                {dayShortcuts(day, value => choose(1, value))}
              </Box>
            )}
            {single && (
              <DueCalendar
                min={today}
                value={dates[tasks[0].id]}
                onChange={value => {
                  if (!busy) choose(1, value)
                }}
              />
            )}
            <Typography level='body-xs' sx={{ mt: 1.5 }}>
              {t('catchUp.shared')}
            </Typography>
          </>
        )}
      </AppModal>
      {picker && (
        <AppModal
          open
          title={picker.title}
          size='sm'
          showHandle
          onClose={() => setPicker(null)}
          footer={
            <ModalActions
              sx={actions}
              secondary={{ ...cancel, onClick: () => setPicker(null) }}
              primary={{ label: t('common:done'), onClick: confirmDate }}
            />
          }
        >
          {dayShortcuts(picker.value, value => setPicker({ ...picker, value }))}
          <DueCalendar
            min={today}
            value={picker.value}
            onChange={value => setPicker({ ...picker, value })}
          />
        </AppModal>
      )}
    </>
  )
}
CatchUpSheet.propTypes = {
  onClose: PropTypes.func.isRequired,
  tasks: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      name: PropTypes.string.isRequired,
      nextDueDate: PropTypes.string.isRequired,
      plannedFor: PropTypes.string,
    }),
  ).isRequired,
  workload: PropTypes.array,
}

export default CatchUpSheet
