import { AutoAwesomeMotion } from '@mui/icons-material'
import { Button, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { TEMPLATE_ENTRY_POINT } from '../../data/taskTemplates'

export default function BrowseTemplatesChip({ onLeave, sx }) {
  const { t } = useTranslation('chores')
  const navigate = useNavigate()
  return (
    <Button
      size='sm'
      variant='plain'
      color='neutral'
      onClick={() => {
        onLeave()
        navigate(`/templates?from=${TEMPLATE_ENTRY_POINT.ADD_TASK}`)
      }}
      sx={sx}
    >
      <AutoAwesomeMotion sx={{ fontSize: 20 }} />
      <Typography level='body-sm'>{t('addTask.templatesChip')}</Typography>
    </Button>
  )
}

BrowseTemplatesChip.propTypes = {
  onLeave: PropTypes.func.isRequired,
  sx: PropTypes.object,
}
