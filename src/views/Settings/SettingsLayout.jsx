import { ChevronLeft } from '@mui/icons-material'
import { Box, Chip, Container, Link, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useLocation } from 'react-router-dom'

import { SETTINGS_SECTIONS } from '../../constants/settingsSections'
import SettingsLinks from './SettingsLinks'

const SettingsLayout = ({ children, title }) => {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const id = pathname.split('/').filter(Boolean).at(-1)
  const section = SETTINGS_SECTIONS.find(section => section.id === id)
  const related = SETTINGS_SECTIONS.filter(item => item.parent === id).map(
    item => item.id,
  )

  return (
    <Container maxWidth={false} sx={{ maxWidth: 760, mx: 'auto' }}>
      <Box sx={{ py: 2 }}>
        {/* Only nested pages need a way up: the app bar and, on desktop, the
            settings sidebar already cover the top level. */}
        {section?.parent && (
          <Link
            component={RouterLink}
            level='body-sm'
            startDecorator={
              <ChevronLeft className='rtl-flip' sx={{ fontSize: 18 }} />
            }
            to={`/settings/${section.parent}`}
            sx={{ minHeight: 32, ml: -0.5 }}
          >
            {t(`overview.sections.${section.parent}.title`)}
          </Link>
        )}
        <Box
          sx={{
            alignItems: 'center',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            mb: 2,
          }}
        >
          <Typography component='h1' level='h3'>
            {section ? t(`overview.sections.${id}.title`) : title}
          </Typography>
          {section?.isBeta && (
            <Chip color='warning' size='sm' variant='soft'>
              {t('common.earlyAccess')}
            </Chip>
          )}
        </Box>
        {related.length > 0 && (
          <Box sx={{ mb: 2 }}>
            <SettingsLinks ids={related} />
          </Box>
        )}
        {children}
      </Box>
    </Container>
  )
}
SettingsLayout.propTypes = {
  children: PropTypes.node,
  title: PropTypes.string.isRequired,
}
export default SettingsLayout
