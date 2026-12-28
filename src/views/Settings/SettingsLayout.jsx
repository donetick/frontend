import { ChevronLeft } from '@mui/icons-material'
import { Box, Chip, Container, Link, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useLocation } from 'react-router-dom'

import { viewportMedia } from '../../constants/responsive'
import { SETTINGS_SECTIONS } from '../../constants/settingsSections'

const SettingsLayout = ({ children, title }) => {
  const { t } = useTranslation('settings')
  const { pathname } = useLocation()
  const id = pathname.split('/').filter(Boolean).at(-1)
  const section = SETTINGS_SECTIONS.find(section => section.id === id)

  return (
    <Container
      maxWidth={false}
      sx={{
        maxWidth: 768,
        mx: 'auto',
        [viewportMedia.desktopNav]: { mx: 0, px: 4 },
      }}
    >
      <Box sx={{ pt: 2, pb: 3, [viewportMedia.desktopNav]: { pt: 3 } }}>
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
            sx={{ minHeight: 44, ml: -0.5 }}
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
