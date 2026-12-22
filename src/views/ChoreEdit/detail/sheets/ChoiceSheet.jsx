import {
  ChevronRight,
  RadioButtonChecked,
  RadioButtonUnchecked,
} from '@mui/icons-material'
import {
  List,
  ListItem,
  ListItemButton,
  ListItemContent,
  ListItemDecorator,
  Typography,
} from '@mui/joy'

import AppModal from '../../../../components/common/AppModal'

/**
 * Rows to pick from. A row with `onClick` leads somewhere else instead of
 * being a choice, and shows a chevron to say so. `detail` sits at the end of a
 * row, in front of its mark.
 */
export const ChoiceList = ({ onSelect, options, sx, value }) => (
  <List sx={{ '--ListItem-radius': '8px', px: 1, ...sx }}>
    {options.map(option => {
      // Rows that only lead elsewhere have no value to match.
      const selected =
        option.selected ??
        (option.value !== undefined && option.value === value)
      return (
        <ListItem key={option.key ?? option.value}>
          <ListItemButton
            aria-pressed={option.onClick ? undefined : selected}
            disabled={option.disabled}
            selected={selected}
            onClick={() =>
              option.onClick ? option.onClick() : onSelect(option.value)
            }
            sx={{ minHeight: 48 }}
          >
            {option.icon && (
              <ListItemDecorator>{option.icon}</ListItemDecorator>
            )}
            <ListItemContent>
              {option.label}
              {option.description && (
                <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
                  {option.description}
                </Typography>
              )}
            </ListItemContent>
            {option.detail && (
              <Typography
                level='body-sm'
                noWrap
                sx={{ color: 'text.secondary', maxWidth: '60%' }}
              >
                {option.detail}
              </Typography>
            )}
            {option.onClick ? (
              <ChevronRight
                sx={{
                  color: 'text.tertiary',
                  '[dir="rtl"] &': { transform: 'scaleX(-1)' },
                }}
              />
            ) : selected ? (
              <RadioButtonChecked color='primary' fontSize='small' />
            ) : (
              <RadioButtonUnchecked
                fontSize='small'
                sx={{ color: 'text.tertiary' }}
              />
            )}
          </ListItemButton>
        </ListItem>
      )
    })}
  </List>
)

/**
 * Pick one. Tapping an option is the whole interaction: it saves and closes,
 * so there is no confirm button. `footer` is for a way back when this sheet
 * was reached from another.
 */
const ChoiceSheet = ({ footer, onClose, onSelect, options, title, value }) => (
  <AppModal
    open
    onClose={onClose}
    title={title}
    mobilePresentation='sheet'
    showHandle
    size='sm'
    footer={footer}
    contentSx={{ px: 0, pb: 1 }}
  >
    <ChoiceList
      options={options}
      value={value}
      onSelect={choice => {
        onClose()
        if (choice !== value) onSelect(choice)
      }}
    />
  </AppModal>
)

export default ChoiceSheet
