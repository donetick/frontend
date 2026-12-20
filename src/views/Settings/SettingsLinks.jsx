import { ChevronRight } from '@mui/icons-material'
import {
  Box,
  Chip,
  List,
  ListItem,
  ListItemButton,
  ListItemContent,
  ListItemDecorator,
  Typography,
  useColorScheme,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useUserProfile } from '../../queries/UserQueries'
import { isPlusAccount } from '../../utils/Helpers'
import { useVisibleSettings } from './useVisibleSettings'

// `label` is shown as the heading of the group it names.
export const SettingsList = ({ children, label, sidebar = false }) => {
  const headingId = useId()
  const list = (
    <List
      aria-labelledby={label ? headingId : undefined}
      sx={{
        '--List-gap': sidebar ? '2px' : '0px',
        '--ListItem-paddingLeft': '0px',
        '--ListItem-paddingRight': '0px',
        '--ListItem-paddingY': '0px',
        '--ListItem-radius': '0px',
        minWidth: 0,
        p: 0,
        ...(!sidebar && {
          bgcolor: 'background.surface',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 'lg',
          overflow: 'hidden',
          '& > li + li': { borderTop: '1px solid', borderColor: 'divider' },
        }),
      }}
    >
      {children}
    </List>
  )
  if (!label) return list
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        id={headingId}
        component='h2'
        level={sidebar ? 'body-xs' : 'title-sm'}
        textColor='text.secondary'
        sx={{ fontWeight: 600, mb: sidebar ? 0.5 : 1, px: 1 }}
      >
        {label}
      </Typography>
      {list}
    </Box>
  )
}
SettingsList.propTypes = {
  children: PropTypes.node,
  label: PropTypes.string,
  sidebar: PropTypes.bool,
}

export const SettingsListItem = ({
  accent = false,
  badge,
  disabled,
  icon: Icon,
  onClick,
  selected = false,
  sidebar = false,
  subtitle,
  title,
  to,
  value,
}) => (
  <ListItem
    sx={{
      '--ListItemButton-marginBlock': '0px',
      '--ListItemButton-marginInline': '0px',
      minWidth: 0,
      p: 0,
    }}
  >
    <ListItemButton
      {...(to ? { component: Link, to } : { component: 'button', onClick })}
      aria-current={selected ? 'page' : undefined}
      color={accent ? 'primary' : 'neutral'}
      disabled={disabled}
      selected={selected}
      sx={{
        borderRadius: sidebar ? 'md' : 0,
        gap: 1.5,
        m: 0,
        minHeight: sidebar ? 38 : 44,
        minWidth: 0,
        px: sidebar ? 1 : 2,
        py: 0.5,
        textAlign: 'start',
        width: '100%',
      }}
    >
      <ListItemDecorator
        sx={{
          color: selected
            ? 'primary.plainColor'
            : accent
              ? 'inherit'
              : 'text.tertiary',
          marginInlineEnd: 0,
          minInlineSize: 24,
        }}
      >
        <Icon sx={{ fontSize: sidebar ? 20 : 22 }} />
      </ListItemDecorator>
      <ListItemContent sx={{ minWidth: 0 }}>
        <Typography
          level='title-sm'
          textColor={accent ? 'inherit' : 'text.primary'}
          sx={{ overflowWrap: 'anywhere' }}
        >
          {title}
        </Typography>
        {subtitle && (
          <Typography level='body-xs' textColor='text.secondary'>
            {subtitle}
          </Typography>
        )}
      </ListItemContent>
      {badge}
      {value && !sidebar && (
        <Typography
          level='body-sm'
          noWrap
          textColor='text.secondary'
          sx={{ flexShrink: 0, maxWidth: '45%' }}
        >
          {value}
        </Typography>
      )}
      {to && !sidebar && (
        <ChevronRight
          className='rtl-flip'
          sx={{ color: 'text.tertiary', flexShrink: 0, fontSize: 20 }}
        />
      )}
    </ListItemButton>
  </ListItem>
)
SettingsListItem.propTypes = {
  accent: PropTypes.bool,
  badge: PropTypes.node,
  disabled: PropTypes.bool,
  icon: PropTypes.elementType.isRequired,
  onClick: PropTypes.func,
  selected: PropTypes.bool,
  sidebar: PropTypes.bool,
  subtitle: PropTypes.string,
  title: PropTypes.string.isRequired,
  to: PropTypes.string,
  value: PropTypes.string,
}

const NOTIFICATION_SERVICES = {
  1: 'targetTelegram',
  2: 'targetPushover',
  3: 'targetWebhooks',
}

// Settings pages by name, with what each is currently set to where one word
// says it.
const SettingsLinks = ({ activeId, ids, label, sidebar = false }) => {
  const { t } = useTranslation('settings')
  const { mode } = useColorScheme()
  const { availableLanguages, language } = useLocalization()
  const { data: userProfile } = useUserProfile()
  const service =
    NOTIFICATION_SERVICES[String(userProfile?.notification_target?.type ?? 0)]
  const values = {
    account:
      userProfile &&
      t(`accountSettings.${isPlusAccount(userProfile) ? 'plus' : 'free'}`),
    theme: ['light', 'dark', 'system'].includes(mode) && t(`theme.${mode}`),
    localization: availableLanguages.find(({ code }) => code === language)
      ?.nativeName,
    'notification-integrations': service && t(`notifications.${service}`),
  }
  const sections = useVisibleSettings().filter(section =>
    ids.includes(section.id),
  )
  if (!sections.length) return null
  return (
    <SettingsList label={label} sidebar={sidebar}>
      {sections.map(({ icon, id, isBeta, to }) => (
        <SettingsListItem
          key={id}
          // Settings pages show this beside their own title; pages elsewhere in
          // the app have nowhere to.
          badge={
            isBeta &&
            to && (
              <Chip color='neutral' size='sm' variant='soft'>
                {t('common.earlyAccess')}
              </Chip>
            )
          }
          icon={icon}
          selected={id === activeId}
          sidebar={sidebar}
          title={t(`overview.sections.${id}.title`)}
          // Most rows are settings pages; a section may override `to` to
          // point somewhere else in the app.
          to={to ?? `/settings/${id}`}
          value={values[id] || undefined}
        />
      ))}
    </SettingsList>
  )
}
SettingsLinks.propTypes = {
  activeId: PropTypes.string,
  ids: PropTypes.arrayOf(PropTypes.string).isRequired,
  label: PropTypes.string,
  sidebar: PropTypes.bool,
}
export default SettingsLinks
