import { RadioButtonChecked, RadioButtonUnchecked } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

/**
 * The selection indicator an ActionMenu row carries: a filled circle for the
 * chosen option in a set, an outlined circle for the rest.
 */
export const useSelectionMark = () => {
  function selectionMark(isSelected) {
    return isSelected ? (
      <RadioButtonChecked
        fontSize='small'
        sx={{ color: 'var(--joy-palette-primary-500)' }}
      />
    ) : (
      <RadioButtonUnchecked fontSize='small' sx={{ color: 'text.tertiary' }} />
    )
  }
  return selectionMark
}

/**
 * Sort-by and direction as ActionMenu items, for the pages whose only sort
 * controls are a choice of field and a direction. As a panel they drill down
 * inside the actions surface instead of stacking a second modal on it.
 *
 * `keepOpen` so picking a field and then its direction takes one visit.
 *
 * `options` may carry their own identifying `icon` (a calendar for a due-date
 * sort, say); when present it stays on the left and the selection radio
 * moves to the row's end instead of displacing it.
 */
export const useSortPanelItems = ({
  direction,
  onChange,
  onDirectionChange,
  options,
  value,
}) => {
  const { t } = useTranslation('common')
  const mark = useSelectionMark()

  return [
    ...options.map(option => ({
      key: `sort-${option.value}`,
      label: option.name,
      icon: option.icon ?? mark(value === option.value),
      endDecorator: option.icon ? mark(value === option.value) : null,
      keepOpen: true,
      onClick: () => onChange(option.value),
      selected: value === option.value,
    })),
    { key: 'sort-direction-divider', type: 'divider' },
    ...['asc', 'desc'].map(item => ({
      key: `sort-${item}`,
      label: t(
        item === 'asc' ? 'sortAndFilter.ascending' : 'sortAndFilter.descending',
      ),
      icon: mark(direction === item),
      keepOpen: true,
      onClick: () => onDirectionChange(item),
      selected: direction === item,
    })),
  ]
}

export default useSortPanelItems
