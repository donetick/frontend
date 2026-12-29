import { Close, Search } from '@mui/icons-material'
import { Box, IconButton } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import KeyboardShortcutHint from '../../../components/common/KeyboardShortcutHint'
import SearchInput from '../../../components/common/SearchInput'
import { useGlobalSearch } from '../../../search/GlobalSearchContext'

const SearchBar = ({
  inputRef,
  onChange,
  onClose,
  onFocus,
  showKeyboardShortcuts,
  value,
}) => {
  const { t } = useTranslation('chores')
  const { openSearch } = useGlobalSearch()
  const handleOpen = () => {
    onFocus?.()
    openSearch(value)
  }

  return (
    <SearchInput
      slotProps={{ input: { ref: inputRef, readOnly: true } }}
      placeholder={t('searchBar.placeholder')}
      value={value}
      onFocus={handleOpen}
      onMouseDown={event => {
        event.preventDefault()
        handleOpen()
      }}
      fullWidth
      sx={{
        mt: 1,
        mb: 1,
        cursor: 'pointer',
        '& input': { cursor: 'pointer' },
      }}
      onChange={onChange}
      startDecorator={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Search />
          <KeyboardShortcutHint
            corner
            shortcut='K'
            show={showKeyboardShortcuts}
            // The other corner is for clearing the search.
            sx={{ insetInlineEnd: 'auto', insetInlineStart: -6 }}
          />
        </Box>
      }
      endDecorator={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {value && (
            <>
              <KeyboardShortcutHint
                corner
                shortcut='Esc'
                show={showKeyboardShortcuts}
              />
              <IconButton
                variant='plain'
                size='sm'
                aria-label={t('searchBar.clearAria')}
                onMouseDown={event => event.stopPropagation()}
                onClick={event => {
                  event.stopPropagation()
                  onClose()
                }}
              >
                <Close />
              </IconButton>
            </>
          )}
        </Box>
      }
    />
  )
}

export default SearchBar
