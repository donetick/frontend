import {
  Close,
  Feedback,
  Logout,
  ReportProblem,
  SearchRounded,
  Star,
  SystemUpdateAlt,
} from '@mui/icons-material'
import { Box, IconButton, Input, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

import { version } from '../../../package.json'
import { SETTINGS_GROUPS } from '../../constants/settingsSections'
import { useAppUpdate } from '../../contexts/AppUpdateContext'
import { useResource } from '../../queries/ResourceQueries'
import { useUserProfile } from '../../queries/UserQueries'
import { apiClient } from '../../utils/ApiClient'
import { isPlusAccount } from '../../utils/Helpers'
import { isParentUser } from '../../utils/UserHelpers'
import ErrorReportModal from '../Modals/ErrorReportModal'
import FeedbackModal from '../Modals/FeedbackModal'
import SettingsLinks, { SettingsList, SettingsListItem } from './SettingsLinks'
import { searchSettings } from './settingsSearch'
import { useVisibleSettings } from './useVisibleSettings'

// The whole settings area in one list: a page of its own on phones, a
// persistent sidebar on desktop.
const SettingsNav = ({ sidebar = false }) => {
  const { t } = useTranslation('settings')
  const { t: tCommon } = useTranslation('common')
  const { pathname } = useLocation()
  const { data: resource } = useResource()
  const { data: userProfile } = useUserProfile()
  const sections = useVisibleSettings()
  const { applyUpdate, isUpdating, updateAvailable } = useAppUpdate()
  const [query, setQuery] = useState('')
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [bugReportOpen, setBugReportOpen] = useState(false)

  const current = sections.find(
    section => section.id === pathname.split('/').filter(Boolean).at(-1),
  )
  const activeId = current?.parent ?? current?.id
  const searching = query.trim().length > 0
  const results = searching ? searchSettings(sections, query, t) : []
  const canUpgrade =
    userProfile && isParentUser(userProfile) && !isPlusAccount(userProfile)

  return (
    <Box
      component='nav'
      aria-label={t('overview.title')}
      sx={{
        display: 'grid',
        gap: sidebar ? 2 : 2.5,
        gridTemplateColumns: 'minmax(0, 1fr)',
        py: sidebar ? 2 : 0,
      }}
    >
      <Typography
        component={sidebar ? 'p' : 'h1'}
        level='h3'
        sx={{ px: sidebar ? 1 : 0 }}
      >
        {t('overview.title')}
      </Typography>
      <Input
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') setQuery('')
        }}
        placeholder={t('overview.search')}
        startDecorator={<SearchRounded />}
        endDecorator={
          searching && (
            <IconButton
              size='sm'
              variant='plain'
              aria-label={t('overview.clearSearch')}
              onClick={() => setQuery('')}
            >
              <Close />
            </IconButton>
          )
        }
        slotProps={{
          input: {
            'aria-label': t('overview.search'),
            enterKeyHint: 'search',
          },
        }}
        sx={{ minHeight: sidebar ? 36 : 44 }}
      />

      {searching ? (
        <Box role='status'>
          {results.length ? (
            <SettingsList sidebar={sidebar}>
              {results.map(({ key, section, title, trail }) => (
                <SettingsListItem
                  key={key}
                  icon={section.icon}
                  sidebar={sidebar}
                  subtitle={trail}
                  title={title}
                  to={section.to ?? `/settings/${section.id}`}
                />
              ))}
            </SettingsList>
          ) : (
            <Typography
              level='body-sm'
              textColor='text.secondary'
              sx={{ overflowWrap: 'anywhere', px: 1 }}
            >
              {t('overview.noResults', { query: query.trim() })}
            </Typography>
          )}
        </Box>
      ) : (
        <>
          {(updateAvailable || canUpgrade) && (
            <SettingsList sidebar={sidebar}>
              {updateAvailable && (
                <SettingsListItem
                  accent
                  disabled={isUpdating}
                  icon={SystemUpdateAlt}
                  onClick={applyUpdate}
                  sidebar={sidebar}
                  title={t('overview.updateAvailable')}
                />
              )}
              {canUpgrade && (
                <SettingsListItem
                  accent
                  icon={Star}
                  sidebar={sidebar}
                  title={t('overview.upgrade.title')}
                  to='/settings/account'
                />
              )}
            </SettingsList>
          )}
          {SETTINGS_GROUPS.map(group => (
            <SettingsLinks
              key={group}
              activeId={activeId}
              ids={sections
                .filter(section => section.group === group)
                .map(section => section.id)}
              label={t(`overview.groups.${group}`)}
              sidebar={sidebar}
            />
          ))}
          <SettingsList label={t('overview.support')} sidebar={sidebar}>
            <SettingsListItem
              icon={Feedback}
              onClick={() => setFeedbackOpen(true)}
              sidebar={sidebar}
              title={t('overview.sections.feedback.title')}
            />
            <SettingsListItem
              icon={ReportProblem}
              onClick={() => setBugReportOpen(true)}
              sidebar={sidebar}
              title={t('overview.sections.bugReport.title')}
            />
          </SettingsList>
          <SettingsList sidebar={sidebar}>
            <SettingsListItem
              icon={Logout}
              onClick={() => apiClient.handleLogout()}
              sidebar={sidebar}
              title={tCommon('logout')}
            />
          </SettingsList>
          <Typography
            level='body-xs'
            textColor='text.tertiary'
            sx={{ px: sidebar ? 1 : 0 }}
          >
            {tCommon('versionInfo', {
              version,
              apiVersion:
                resource?.api_version || tCommon('apiVersionUnavailable'),
            })}
          </Typography>
        </>
      )}
      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />
      <ErrorReportModal
        open={bugReportOpen}
        onClose={() => setBugReportOpen(false)}
      />
    </Box>
  )
}
SettingsNav.propTypes = { sidebar: PropTypes.bool }
export default SettingsNav
