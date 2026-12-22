import { ChevronRight, SupervisorAccount } from '@mui/icons-material'
import { Avatar, Box, Button, Sheet, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useImpersonateUser } from '../../contexts/ImpersonateUserContext'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { resolvePhotoURL } from '../../utils/Helpers'
import UserModal from '../Modals/Inputs/UserModal'
import PanelRow from './components/PanelRow'

/** Lets admins and managers see the list as someone else in the circle. */
const UserSwitcher = () => {
  const { t } = useTranslation('chores')
  const {
    canImpersonate,
    impersonatedUser,
    isImpersonating,
    startImpersonation,
    stopImpersonation,
  } = useImpersonateUser()
  const { data: userProfile } = useUserProfile()
  const { data: membersData } = useCircleMembers()
  const [isModalOpen, setIsModalOpen] = useState(false)

  const members = membersData?.res || []
  const others = members.filter(member => member.userId !== userProfile?.id)
  if (!canImpersonate(userProfile, members)) return null
  if (others.length === 0 && !isImpersonating) return null

  const name = impersonatedUser?.displayName || impersonatedUser?.name || ''

  return (
    <Box component='section' sx={{ mt: 1 }}>
      {isImpersonating ? (
        <Sheet
          variant='soft'
          color='primary'
          role='status'
          sx={{ borderRadius: 'md', px: 1.5, py: 1.25 }}
        >
          <Box sx={{ alignItems: 'center', display: 'flex', gap: 1.25 }}>
            <Avatar
              alt=''
              size='sm'
              src={
                resolvePhotoURL(
                  impersonatedUser?.image || impersonatedUser?.avatar,
                ) || undefined
              }
            >
              {name[0]?.toUpperCase()}
            </Avatar>
            <Typography
              level='title-sm'
              sx={{
                color: 'text.primary',
                minWidth: 0,
                overflowWrap: 'anywhere',
              }}
            >
              {t('impersonate.viewingAs', { name })}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
            <Button size='sm' onClick={stopImpersonation}>
              {t('impersonate.stop')}
            </Button>
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              onClick={() => setIsModalOpen(true)}
            >
              {t('impersonate.changeUser')}
            </Button>
          </Box>
        </Sheet>
      ) : (
        <Box component='ul' sx={{ m: 0, p: 0 }}>
          <PanelRow
            leading={<SupervisorAccount />}
            primary={t('impersonate.switchTitle')}
            trailing={
              <ChevronRight
                aria-hidden
                sx={{
                  color: 'text.tertiary',
                  fontSize: 20,
                  '[dir="rtl"] &': { transform: 'scaleX(-1)' },
                }}
              />
            }
            onClick={() => setIsModalOpen(true)}
          />
        </Box>
      )}
      <UserModal
        isOpen={isModalOpen}
        performers={others}
        onSelect={user => startImpersonation(user, userProfile)}
        onClose={() => setIsModalOpen(false)}
      />
    </Box>
  )
}

export default UserSwitcher
