import { RadioButtonUnchecked } from '@mui/icons-material'
import {
  Avatar,
  List,
  ListItem,
  ListItemButton,
  ListItemContent,
  ListItemDecorator,
  Typography,
} from '@mui/joy'
import { useTranslation } from 'react-i18next'

import AppModal from '../../../components/common/AppModal'
import { useAwayPeriods } from '../../../queries/AwayQueries'
import { resolvePhotoURL } from '../../../utils/Helpers'
import { useAwayText } from '../../Away/useAwayText'
import InvitePeople from '../../components/InvitePeople'

function AssigneeModal({
  assignedTo,
  canEdit = false,
  isOpen,
  members = [],
  onClose,
  onSave,
  title,
}) {
  const { t } = useTranslation('chores')
  const alternatives = members.filter(member => member.userId !== assignedTo)
  const { awayNow } = useAwayPeriods()
  const { status } = useAwayText()
  const handleSelect = member => {
    onSave(member.userId)
    onClose()
  }

  return (
    <AppModal
      open={isOpen}
      onClose={onClose}
      title={alternatives.length ? title : t('modals.noSubstitute')}
      description={
        alternatives.length
          ? undefined
          : t(canEdit ? 'modals.inviteSubstitute' : 'modals.askCreator')
      }
      mobilePresentation='sheet'
      showHandle
      footer={canEdit && <InvitePeople />}
      size='sm'
      contentSx={{ px: 0, pb: 1 }}
    >
      <List sx={{ '--ListItem-radius': '8px', px: 1 }}>
        {alternatives.map(member => {
          const away = awayNow(member.userId)
          return (
            <ListItem key={member.userId}>
              <ListItemButton
                sx={{ minHeight: 44 }}
                onClick={() => handleSelect(member)}
              >
                <ListItemDecorator>
                  <Avatar size='sm' src={resolvePhotoURL(member.image)}>
                    {member.displayName?.[0]}
                  </Avatar>
                </ListItemDecorator>
                <ListItemContent>
                  {member.displayName}
                  {away && (
                    <Typography
                      level='body-sm'
                      sx={{ color: 'text.secondary' }}
                    >
                      {status(away)}
                    </Typography>
                  )}
                </ListItemContent>
                <RadioButtonUnchecked sx={{ color: 'text.tertiary' }} />
              </ListItemButton>
            </ListItem>
          )
        })}
      </List>
    </AppModal>
  )
}

export default AssigneeModal
