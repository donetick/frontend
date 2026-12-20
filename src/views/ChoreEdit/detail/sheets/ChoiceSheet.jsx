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
 * Pick one. Tapping an option is the whole interaction: it saves and closes,
 * so there is no confirm button. Options with `onClick` lead somewhere else
 * instead, and show a chevron to say so.
 */
const ChoiceSheet = ({ onClose, onSelect, options, title, value }) => (
  <AppModal
    open
    onClose={onClose}
    title={title}
    mobilePresentation='sheet'
    showHandle
    size='sm'
    contentSx={{ px: 0, pb: 1 }}
  >
    <List sx={{ '--ListItem-radius': '8px', px: 1 }}>
      {options.map(option => {
        const selected = !option.onClick && option.value === value
        return (
          <ListItem key={option.value}>
            <ListItemButton
              aria-pressed={option.onClick ? undefined : selected}
              disabled={option.disabled}
              selected={selected}
              onClick={() => {
                if (option.onClick) {
                  option.onClick()
                  return
                }
                onClose()
                if (!selected) onSelect(option.value)
              }}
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
  </AppModal>
)

export default ChoiceSheet
