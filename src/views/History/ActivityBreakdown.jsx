import { Box, Option, Select, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../components/common/AppModal'
import { useLocalization } from '../../contexts/LocalizationContext'
import { ChoreHistoryStatus } from '../../utils/Chores'
import { intlLocale } from '../../utils/IntlFormat'
import { completionTiming, historyStatus } from './historyStatus'

const categories = [
  'status',
  'assigneeBreakdown',
  'due',
  'timing',
  'priority',
  'labels',
  'labelsDuration',
  'tasksTime',
]

// Count only visible activity. Multi-label entries contribute to each label,
// so summing a label chart would overstate the number of tasks or hours.
function breakdown(entries, members, category, fmt, t, days) {
  const groups = new Map()
  const byMember = new Map(members.map(m => [m.userId, m.displayName]))
  function add(id, label, value = 1) {
    const group = groups.get(id) || { id, label, value: 0 }
    group.value += value
    groups.set(id, group)
  }
  for (const entry of entries) {
    const {
      choreId,
      completedBy,
      dueDate,
      duration = 0,
      labelsV2,
      priority,
    } = entry
    switch (category) {
      case 'status': {
        const { label } = historyStatus(entry)
        add(label, t(`status.${label}`))
        break
      }
      case 'assigneeBreakdown':
        add(completedBy, byMember.get(completedBy) || t('charts.unassigned'))
        break
      case 'priority':
        add(
          priority || 0,
          priority
            ? t('chores:group.priority', { level: priority })
            : t('chores:taskEditor.noPriority'),
        )
        break
      case 'due':
        add(
          dueDate ? moment(dueDate).format('YYYY-MM-DD') : 'none',
          dueDate ? fmt.date(dueDate) : t('chores:group.noDueDate'),
        )
        break
      case 'timing': {
        if (Number(entry.status) !== ChoreHistoryStatus.COMPLETED) break
        const timing = completionTiming(entry)
        const label = timing
          ? {
              onTime: 'badge.onTimeLabel',
              early: 'charts.early',
              late: 'charts.late',
            }[timing.status]
          : 'chores:group.noDueDate'
        add(label, t(label))
        break
      }
      case 'tasksTime':
        add(choreId, entry.choreName || t('charts.unknownTask'), duration)
        break
      case 'labelsDuration':
      case 'labels': {
        const value = category === 'labels' ? 1 : duration
        if (!labelsV2?.length) add('none', t('charts.noLabels'), value)
        else for (const label of labelsV2) add(label.id, label.name, value)
        break
      }
      case 'points': {
        const date = moment(entry.at)
        const monthly = days > 30
        add(
          date.format(monthly ? 'YYYY-MM' : 'YYYY-MM-DD'),
          monthly ? date.format('MMM YYYY') : fmt.date(entry.at),
          entry.points,
        )
        break
      }
    }
  }
  const data = [...groups.values()].filter(group => group.value > 0)
  return category === 'points'
    ? data.sort((a, b) => b.id.localeCompare(a.id))
    : data.sort((a, b) => b.value - a.value)
}

export default function ActivityBreakdown({
  days,
  entries,
  members,
  onClose,
  person,
  points = false,
}) {
  const { t } = useTranslation('history')
  const { fmt } = useLocalization()
  const [category, setCategory] = useState(points ? 'points' : 'status')
  const data = breakdown(entries, members, category, fmt, t, days)
  const max = data.reduce((n, item) => Math.max(n, item.value), 0)
  const duration = category === 'labelsDuration' || category === 'tasksTime'
  function display(value) {
    if (points) return t('detail.points', { count: value })
    if (!duration) return value
    const unit = value >= 3600 ? 'hour' : value >= 60 ? 'minute' : 'second'
    return new Intl.NumberFormat(intlLocale(), {
      style: 'unit',
      unit,
      maximumFractionDigits: 1,
    }).format(value / (unit === 'hour' ? 3600 : unit === 'minute' ? 60 : 1))
  }
  return (
    <AppModal
      open
      onClose={onClose}
      title={points ? t('points:trend.title') : t('charts.title')}
    >
      <Typography level='body-sm' textColor='text.secondary' sx={{ mb: 1.5 }}>
        {[
          person?.displayName,
          days === 1
            ? t('common:calendar.today')
            : t('points:cards.period.lastDays', { count: days }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Typography>
      {!points && (
        <Select
          aria-label={t('charts.title')}
          value={category}
          onChange={(_, key) => key && setCategory(key)}
          sx={{ minHeight: 44 }}
        >
          {categories.map(key => (
            <Option key={key} value={key} sx={{ minHeight: 44 }}>
              {t(`charts.${key}.title`)}
            </Option>
          ))}
        </Select>
      )}
      {!data.length && (
        <Typography sx={{ my: 3 }}>{t('charts.noData')}</Typography>
      )}
      {data.map(item => (
        <Box key={item.id} sx={{ mt: 2 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 2,
              mb: 0.75,
            }}
          >
            <Typography level='body-sm' sx={{ overflowWrap: 'anywhere' }}>
              {item.label}
            </Typography>
            <Typography level='title-sm' sx={{ flexShrink: 0 }}>
              {display(item.value)}
            </Typography>
          </Box>
          <Box
            sx={{ height: 6, borderRadius: 'sm', bgcolor: 'background.level1' }}
          >
            <Box
              sx={{
                height: '100%',
                width: `${(100 * item.value) / max}%`,
                minWidth: 3,
                borderRadius: 'inherit',
                bgcolor: 'neutral.500',
              }}
            />
          </Box>
        </Box>
      ))}
    </AppModal>
  )
}

ActivityBreakdown.propTypes = {
  days: PropTypes.number.isRequired,
  entries: PropTypes.array.isRequired,
  members: PropTypes.array.isRequired,
  onClose: PropTypes.func.isRequired,
  person: PropTypes.object,
  points: PropTypes.bool,
}
