import {
  ChevronRight,
  ContentCopyRounded,
  EmailOutlined,
  IosShareRounded,
  PersonAddOutlined,
} from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../components/common/AppModal'
import { useShareInvite } from '../../hooks/useShareInvite'
import { useResource } from '../../queries/ResourceQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { GetUserCircle } from '../../utils/Fetcher'
import { findOwnCircle } from '../../utils/JoinRequest'
import CircleCapacity from './CircleCapacity'

const InvitePeople = ({ source = 'assignee' }) => {
  const { t } = useTranslation(['common', 'settings'])
  const { data: profile } = useUserProfile()
  const { data: members } = useCircleMembers()
  const solo = members?.res?.length <= 1
  const { data: resource } = useResource()
  const hintId = useId()
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const circleID = profile?.circleID
  const enabled = Boolean(circleID && !resource?.single_circle_instance)
  const { data: circle, isLoading } = useQuery({
    queryKey: ['userCircle', circleID],
    enabled: enabled && open,
    queryFn: async () => {
      const response = await GetUserCircle()
      return findOwnCircle((await response.json()).res, { circleID })
    },
  })
  const { copyLink, emailHref, shareInvite } = useShareInvite(
    circle,
    source,
    setFeedback,
  )
  if (!enabled) return null

  return (
    <>
      <Button
        fullWidth
        variant={solo ? 'soft' : 'plain'}
        color='neutral'
        aria-haspopup='dialog'
        aria-label={t('userMenu.invitePeople')}
        aria-describedby={solo ? hintId : undefined}
        startDecorator={<PersonAddOutlined />}
        endDecorator={<ChevronRight className='rtl-flip' />}
        onClick={() => {
          setFeedback(null)
          setOpen(true)
        }}
        sx={{ minHeight: 44, textAlign: 'start', fontSize: 'md', py: 1 }}
      >
        <Box component='span' sx={{ flex: 1 }}>
          {t('userMenu.invitePeople')}
          {solo && (
            <Typography
              id={hintId}
              component='span'
              level='body-sm'
              sx={{
                display: 'block',
                color: 'text.secondary',
                fontWeight: 400,
              }}
            >
              {t('userMenu.addMembers')}
            </Typography>
          )}
        </Box>
      </Button>
      <AppModal
        open={open}
        onClose={() => setOpen(false)}
        size='sm'
        showHandle
        title={t('userMenu.invitePeople')}
        style={{ zIndex: 'calc(var(--joy-zIndex-modal) + 2)' }}
      >
        {circle?.invite_code ? (
          <>
            <Typography level='body-sm'>
              {t('settings:circleSettings.inviteHint', {
                name: circle.name || t('settings:circleSettings.myCircle'),
              })}
            </Typography>
            <CircleCapacity />
            <Box sx={{ display: 'flex', gap: 1, my: 1.5 }}>
              <Button
                variant='soft'
                startDecorator={<ContentCopyRounded />}
                onClick={copyLink}
                sx={{ flex: 1, minHeight: 44 }}
              >
                {t('settings:circleSettings.copyLink')}
              </Button>
              <Button
                startDecorator={<IosShareRounded />}
                onClick={shareInvite}
                sx={{ flex: 1, minHeight: 44 }}
              >
                {t('settings:circleSettings.shareInvite')}
              </Button>
            </Box>
            <Button
              component='a'
              href={emailHref}
              variant='plain'
              color='neutral'
              fullWidth
              startDecorator={<EmailOutlined />}
              sx={{ minHeight: 44 }}
            >
              {t('settings:circleSettings.openEmailDraft')}
            </Button>
            {feedback && (
              <Typography
                role='status'
                level='body-sm'
                color={feedback.type === 'error' ? 'danger' : 'neutral'}
                sx={{ textAlign: 'center', mt: 1 }}
              >
                {feedback.message}
              </Typography>
            )}
          </>
        ) : (
          <Typography level='body-sm' role='status'>
            {isLoading ? t('loading') : t('circleSetup.codeUnavailable')}
          </Typography>
        )}
      </AppModal>
    </>
  )
}

export default InvitePeople
