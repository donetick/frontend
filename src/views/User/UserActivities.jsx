import {
  BarChartRounded,
  Checklist,
  Close,
  EventBusy,
  EventNote,
  Search,
  Sort,
  Style,
  Toll,
  Tune,
} from '@mui/icons-material'
import {
  Box,
  CircularProgress,
  Container,
  IconButton,
  Input,
  Typography,
} from '@mui/joy'
import Fuse from 'fuse.js'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ActionMenu from '../../components/common/ActionMenu'
import EmptyState from '../../components/common/EmptyState'
import FilterBar from '../../components/common/FilterBar'
import { useSortPanelItems } from '../../components/common/useSortPanelItems'
import { PageActionsSlot } from '../../components/PageActions'
import PageHeader from '../../components/PageHeader'
import { useFilter } from '../../hooks/useFilter'
import { useCircleMembers } from '../../queries/UserQueries'
import { getSafeBottomPadding } from '../../utils/SafeAreaUtils'
import ActivityBreakdown from '../History/ActivityBreakdown'
import { MemberSelect, PeriodSelect } from '../History/ActivityControls'
import ActivityList from '../History/ActivityList'
import { HISTORY_STATUS } from '../History/historyStatus'
import { useActivity, useActivityScope } from '../History/useActivity'
import { useLabels } from '../Labels/LabelQueries'

export default function UserActivities() {
  const { t } = useTranslation('history')
  const { days, hasPoints, member, setDays, update } = useActivityScope()
  const { entries, isLoading } = useActivity(days)
  const { data: circle } = useCircleMembers()
  const members = circle?.res || []
  const person = members.find(m => m.userId === member)
  const { data: userLabels } = useLabels()
  const [searchTerm, setSearchTerm] = useState('')
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [sortBy, setSortBy] = useState(
    () => localStorage.getItem('activitiesSortBy') || 'date',
  )
  const [sortDirection, setSortDirection] = useState(
    () => localStorage.getItem('activitiesSortDirection') || 'desc',
  )
  const [filterBarOpen, setFilterBarOpen] = useState(false)

  useEffect(() => {
    localStorage.setItem('activitiesSortBy', sortBy)
    localStorage.setItem('activitiesSortDirection', sortDirection)
  }, [sortBy, sortDirection])

  const sortItems = useSortPanelItems({
    value: sortBy,
    direction: sortDirection,
    onChange: setSortBy,
    onDirectionChange: setSortDirection,
    options: ['date', 'name', 'status', 'points'].map(value => ({
      value,
      name: t(`activities.sort.${value}`),
    })),
  })
  const filterDefs = useMemo(
    () => [
      {
        id: 'status',
        label: t('filter.status'),
        type: 'multi-select',
        icon: <Checklist />,
        options: Object.entries(HISTORY_STATUS).map(
          ([value, { color, icon: Icon, label }]) => ({
            value: Number(value),
            label: t(`status.${label}`),
            color,
            icon: <Icon sx={{ fontSize: 14 }} />,
          }),
        ),
        filterFn: (item, values) => values.includes(Number(item.status)),
      },
      ...(userLabels?.length > 0
        ? [
            {
              id: 'label',
              label: t('filter.labels'),
              type: 'multi-select',
              icon: <Style />,
              options: userLabels.map(l => ({
                value: l.id,
                label: l.name,
                icon: (
                  <Box
                    component='span'
                    sx={{
                      display: 'inline-block',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      bgcolor: l.color || '#90a4ae',
                      flexShrink: 0,
                    }}
                  />
                ),
              })),
              filterFn: (item, values) =>
                item.labelsV2?.some(l => values.includes(l.id)) ?? false,
            },
          ]
        : []),
      {
        id: 'hasNotes',
        label: t('filter.hasNotes'),
        type: 'boolean',
        icon: <EventNote />,
        filterFn: item => !!item.notes,
      },
    ],
    [userLabels, t],
  )
  const selected = useMemo(
    () => (member ? entries.filter(e => e.completedBy === member) : entries),
    [entries, member],
  )
  const scoped = useMemo(
    () => (hasPoints ? selected.filter(e => e.points > 0) : selected),
    [selected, hasPoints],
  )
  const { activeFilters, clearAll, filteredData, setFilter } = useFilter(
    scoped,
    filterDefs,
  )
  const filters = { ...activeFilters, ...(hasPoints && { hasPoints: true }) }
  const hasFilters = Object.keys(filters).length > 0
  const clearFilters = () => {
    clearAll()
    update({ member: null, days: null, hasPoints: null })
  }
  const fuse = useMemo(
    () =>
      new Fuse(filteredData, {
        keys: ['choreName', 'notes'],
        threshold: 0.35,
        ignoreLocation: true,
      }),
    [filteredData],
  )
  const rows = useMemo(() => {
    const matched = searchTerm.trim()
      ? fuse.search(searchTerm.trim()).map(hit => hit.item)
      : filteredData
    const direction = sortDirection === 'desc' ? -1 : 1
    return [...matched].sort((a, b) => {
      if (sortBy === 'name')
        return direction * (a.choreName || '').localeCompare(b.choreName || '')
      if (sortBy === 'status' || sortBy === 'points')
        return direction * ((a[sortBy] || 0) - (b[sortBy] || 0))
      return direction * (a.timestamp - b.timestamp)
    })
  }, [searchTerm, fuse, filteredData, sortBy, sortDirection])
  const noMatches = hasFilters || !!searchTerm.trim() || !!member
  return (
    <Container
      maxWidth='md'
      sx={{ px: { xs: 2, sm: 3 }, pt: 1, pb: getSafeBottomPadding(10) }}
    >
      <PageHeader />
      <PageActionsSlot>
        <IconButton
          aria-label={t('charts.title')}
          variant='plain'
          color='neutral'
          onClick={() => setShowBreakdown(true)}
        >
          <BarChartRounded />
        </IconButton>
      </PageActionsSlot>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.25 }}>
        <Input
          sx={{ minHeight: 44, flex: 1, minWidth: 0, borderRadius: 'lg' }}
          variant='soft'
          placeholder={t('activities.searchPlaceholder')}
          slotProps={{
            input: { 'aria-label': t('activities.searchPlaceholder') },
          }}
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          startDecorator={<Search />}
          endDecorator={
            searchTerm && (
              <IconButton
                size='sm'
                variant='plain'
                aria-label={t('search.clear')}
                onClick={() => setSearchTerm('')}
              >
                <Close />
              </IconButton>
            )
          }
        />
        <ActionMenu
          title={t('common:sortAndFilter.sortBy')}
          items={sortItems}
          trigger={
            <IconButton
              variant='plain'
              color={
                sortBy === 'date' && sortDirection === 'desc'
                  ? 'neutral'
                  : 'primary'
              }
              aria-label={t('common:sortAndFilter.sortBy')}
            >
              <Sort />
            </IconButton>
          }
        />
      </Box>
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          alignItems: 'center',
          mb: 1.25,
          flexWrap: 'wrap',
        }}
      >
        <MemberSelect
          members={members}
          value={member}
          onChange={value => update({ member: value })}
        />
        <PeriodSelect days={days} onChange={setDays} />
        <IconButton
          sx={{ marginInlineStart: 'auto' }}
          aria-label={t('common:filterBar.filtersButton')}
          color={hasFilters ? 'primary' : 'neutral'}
          variant='soft'
          onClick={() => setFilterBarOpen(true)}
        >
          <Tune />
        </IconButton>
      </Box>
      <FilterBar
        filterDefs={[
          ...filterDefs,
          {
            id: 'hasPoints',
            label: t('filter.hasPoints'),
            type: 'boolean',
            icon: <Toll />,
          },
        ]}
        activeFilters={filters}
        onSetFilter={(key, value) =>
          key === 'hasPoints'
            ? update({ hasPoints: value ? 1 : null })
            : setFilter(key, value)
        }
        onClearAll={clearFilters}
        resultCount={rows.length}
        totalCount={selected.length}
        showTrigger={false}
        open={filterBarOpen}
        onOpenChange={setFilterBarOpen}
      />
      {isLoading ? (
        <CircularProgress
          size='sm'
          aria-label={t('common:loading')}
          sx={{ display: 'block', mx: 'auto', my: 4 }}
        />
      ) : rows.length ? (
        <>
          {hasPoints && (
            <Typography level='body-sm' textColor='text.secondary'>
              {t('points:periodEarned', {
                count: rows.reduce((sum, e) => sum + e.points, 0),
              })}
            </Typography>
          )}
          <ActivityList
            entries={rows}
            members={members}
            groupByDay={sortBy === 'date'}
          />
        </>
      ) : (
        <EmptyState
          variant='no-results'
          icon={<EventBusy />}
          title={t(
            noMatches ? 'empty.noResultsTitle' : 'activities.emptyTitle',
          )}
          description={
            noMatches
              ? t('empty.noResultsDescription')
              : t('activities.emptyDescriptionEveryone', {
                  period: t('activities.periodLastDays', { count: days }),
                })
          }
          primaryAction={
            noMatches
              ? {
                  label: t('noResults.clear'),
                  onClick: () => {
                    clearFilters()
                    setSearchTerm('')
                  },
                }
              : { label: t('empty.backToTasks'), to: '/chores' }
          }
        />
      )}
      {showBreakdown && (
        <ActivityBreakdown
          days={days}
          person={person}
          members={members}
          entries={rows}
          onClose={() => setShowBreakdown(false)}
        />
      )}
    </Container>
  )
}
