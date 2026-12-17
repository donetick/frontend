import {
  ArrowDownward,
  ArrowUpward,
  Check,
  Sort,
  Tune,
} from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import PageActions from '../PageActions'

/** Shared header actions for searchable resource lists. */
export default function SortAndFilterPageActions({
  count,
  extraActions = [],
  filterOptions = [],
  filterTitle,
  isActive,
  onFilterChange,
  onSortChange,
  onSortDirectionChange,
  selectedFilter,
  selectedSort,
  sortDirection = 'asc',
  sortOptions = [],
}) {
  const { t } = useTranslation('common')
  const isDesktop = useResponsiveQuery('desktopNav')
  const sortTitle = t('sortAndFilter.sortBy')
  const orderTitle = t('chores:sort.orderBy')
  const showTitle = filterTitle || t('sortAndFilter.filter')
  const directionOptions = [
    {
      value: 'asc',
      label: t('sortAndFilter.ascending'),
      icon: <ArrowUpward />,
    },
    {
      value: 'desc',
      label: t('sortAndFilter.descending'),
      icon: <ArrowDownward />,
    },
  ]

  return (
    <PageActions
      inline={isDesktop}
      count={count ?? (isActive ? 1 : 0)}
      actions={[
        ...extraActions,
        { key: 'sortBy', label: sortTitle, icon: <Sort />, panel: 'sortBy' },
        onSortDirectionChange && {
          key: 'orderBy',
          label: orderTitle,
          icon: sortDirection === 'desc' ? <ArrowDownward /> : <ArrowUpward />,
          panel: 'orderBy',
        },
        filterOptions.length > 0 && {
          key: 'show',
          label: showTitle,
          icon: <Tune />,
          panel: 'show',
        },
      ]}
      panels={{
        sortBy: {
          title: sortTitle,
          items: sortOptions.map(option => ({
            key: option.value,
            label: option.name,
            selected: selectedSort === option.value,
            icon: selectedSort === option.value ? <Check /> : null,
            onClick: () => onSortChange(option.value),
          })),
        },
        orderBy: {
          title: orderTitle,
          items: directionOptions.map(option => ({
            key: option.value,
            label: option.label,
            icon: option.icon,
            selected: sortDirection === option.value,
            onClick: () => onSortDirectionChange(option.value),
          })),
        },
        show: {
          title: showTitle,
          items: filterOptions.map(option => ({
            key: option.value,
            label: option.name,
            selected: selectedFilter === option.value,
            icon: selectedFilter === option.value ? <Check /> : null,
            onClick: () => onFilterChange(option.value),
          })),
        },
      }}
    />
  )
}
