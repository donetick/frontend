import { Close, Search } from '@mui/icons-material'
import { IconButton, Input } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

export const searchInputSx = { minHeight: 44, minWidth: 0, borderRadius: 'lg' }

export default function SearchInput({
  clearLabel,
  onClear,
  placeholder,
  slotProps,
  sx,
  value,
  ...props
}) {
  const { t } = useTranslation('history')
  return (
    <Input
      variant='soft'
      placeholder={placeholder}
      value={value}
      slotProps={{
        ...slotProps,
        input: { 'aria-label': placeholder, ...slotProps?.input },
      }}
      sx={{ ...searchInputSx, ...sx }}
      startDecorator={<Search />}
      endDecorator={
        value &&
        onClear && (
          <IconButton
            size='sm'
            variant='plain'
            aria-label={clearLabel ?? t('search.clear')}
            onClick={onClear}
          >
            <Close />
          </IconButton>
        )
      }
      {...props}
    />
  )
}

SearchInput.propTypes = {
  clearLabel: PropTypes.string,
  onClear: PropTypes.func,
  placeholder: PropTypes.string,
  slotProps: PropTypes.object,
  sx: PropTypes.object,
  value: PropTypes.string,
}
