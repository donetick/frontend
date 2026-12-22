import { Avatar, List, ListItem, ListItemButton, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../components/common/ModalActions'
import { useResponsiveModal } from '../../../hooks/useResponsiveModal'
import { resolvePhotoURL } from '../../../utils/Helpers'

const UserModal = ({ isOpen, onClose, onSelect, performers = [] }) => {
  const { t } = useTranslation('common')
  const { ResponsiveModal } = useResponsiveModal()

  return (
    <ResponsiveModal
      open={isOpen}
      onClose={onClose}
      size='lg'
      fullWidth={true}
      title={t('selectUser')}
      footer={
        <ModalActions secondary={{ label: t('cancel'), onClick: onClose }} />
      }
    >
      <List sx={{ mb: 2 }}>
        {performers.map(user => (
          <ListItem key={user.userId}>
            <ListItemButton
              onClick={() => {
                onSelect(user)
                onClose()
              }}
              sx={{ borderRadius: 'md', gap: 1.5, minHeight: 52 }}
            >
              <Avatar
                alt=''
                src={resolvePhotoURL(user.image || user.avatar) || undefined}
              >
                {(user.displayName || user.name)?.[0]?.toUpperCase()}
              </Avatar>
              <Typography>{user.displayName || user.name}</Typography>
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </ResponsiveModal>
  )
}

export default UserModal
