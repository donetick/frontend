import {
  CloseRounded,
  ContentCopyRounded,
  DeleteOutlineRounded,
  GroupAddRounded,
  GroupRounded,
  IosShareRounded,
  LoginRounded,
  RefreshRounded,
} from '@mui/icons-material'
import {
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Input,
  Option,
  Select,
  Sheet,
  Typography,
} from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { useLocalization } from '../../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { useCircleLimits } from '../../hooks/useCircleLimits'
import { useShareInvite } from '../../hooks/useShareInvite'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { activeCircleMembers } from '../../utils/CircleMembers'
import { copyText } from '../../utils/Clipboard'
import { canAddCircleMember } from '../../utils/entitlements'
import {
  AcceptCircleMemberRequest,
  DeclineCircleMemberRequest,
  DeleteCircleMember,
  GetAllCircleMembers,
  GetCircleMemberRequests,
  GetUserCircle,
  JoinCircle,
  LeaveCircle,
  UpdateMemberRole,
} from '../../utils/Fetcher'
import { resolvePhotoURL } from '../../utils/Helpers'
import { findOwnCircle } from '../../utils/JoinRequest'
import AwayChip from '../Away/AwayChip'
import LoadingComponent from '../components/Loading'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import NewMemberTasks from './NewMemberTasks'
import SettingsLayout from './SettingsLayout'
import { SettingsSubpages } from './SettingsLinks'
import { surfaceSx } from './settingsStyles'

const sectionTitleSx = {
  fontWeight: 650,
  letterSpacing: '-0.01em',
}

// Transient ring drawn on the join-requests card when the screen is opened
// from a join-request notification, so the tap lands somewhere obvious.
const highlightSx = {
  borderColor: 'primary.outlinedBorder',
  boxShadow: theme => `0 0 0 3px ${theme.vars.palette.primary.softBg}`,
  transition: 'box-shadow 200ms ease, border-color 200ms ease',
}

const CircleSettings = () => {
  const { t } = useTranslation('settings')
  const { data: userProfile } = useUserProfile()
  const queryClient = useQueryClient()
  const { showNotification } = useNotification()
  const navigate = useNavigate()
  const { fmt } = useLocalization()
  const { isPlus, showPaywall } = usePaywall()
  const [searchParams, setSearchParams] = useSearchParams()

  const [userCircles, setUserCircles] = useState([])
  const [newMember, setNewMember] = useState(null)
  const [circleMemberRequests, setCircleMemberRequests] = useState([])
  const [circleInviteCode, setCircleInviteCode] = useState('')
  const [circleMembers, setCircleMembers] = useState([])
  const [lastRefresh, setLastRefresh] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isJoining, setIsJoining] = useState(false)
  const [acceptingRequest, setAcceptingRequest] = useState(null)
  const [decliningRequest, setDecliningRequest] = useState(null)
  const [confirmModalConfig, setConfirmModalConfig] = useState({})
  const [requestsHighlighted, setRequestsHighlighted] = useState(false)
  const requestsSectionRef = useRef(null)

  const showConfirmation = (
    message,
    title,
    onConfirm,
    confirmText = t('common.confirm'),
    cancelText = t('common.cancel'),
    color = 'primary',
  ) => {
    setConfirmModalConfig({
      isOpen: true,
      message,
      title,
      confirmText,
      cancelText,
      color,
      onClose: isConfirmed => {
        if (isConfirmed) onConfirm()
        setConfirmModalConfig({})
      },
    })
  }

  const roleOptions = [
    {
      value: 'member',
      label: t('circleSettings.roles.member'),
      description: t('circleSettings.roles.memberDescription'),
    },
    {
      value: 'manager',
      label: t('circleSettings.roles.manager'),
      description: t('circleSettings.roles.managerDescription'),
    },
    {
      value: 'admin',
      label: t('circleSettings.roles.admin'),
      description: t('circleSettings.roles.adminDescription'),
    },
  ]

  const roleLabel = role =>
    roleOptions.find(option => option.value === role)?.label ?? role

  const loadMembers = async () => {
    const data = await GetAllCircleMembers()
    setCircleMembers(data.res || [])
  }

  const refreshMemberRequests = async () => {
    setIsRefreshing(true)
    try {
      const resp = await GetCircleMemberRequests()
      const data = await resp.json()
      setCircleMemberRequests(data.res || [])
      setLastRefresh(new Date())
    } catch (error) {
      showNotification({
        type: 'error',
        message: t('circleSettings.refreshFailed'),
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    GetUserCircle()
      .then(resp => resp.json())
      .then(data => setUserCircles(data.res || []))
    GetCircleMemberRequests()
      .then(resp => resp.json())
      .then(data => {
        setCircleMemberRequests(data.res || [])
        setLastRefresh(new Date())
      })
    GetAllCircleMembers().then(data => setCircleMembers(data.res || []))
  }, [])

  const isAdmin = circleMembers.some(
    member => member.userId === userProfile?.id && member.role === 'admin',
  )
  const activeMembers = activeCircleMembers(circleMembers)
  const activeMemberCount = activeMembers.length
  const limits = useCircleLimits()
  const canAcceptMoreMembers = canAddCircleMember(
    activeMemberCount,
    isPlus,
    limits,
  )
  const limit = isPlus ? limits?.plus : limits?.free

  // Arriving from a "someone wants to join your Circle" push tap
  // (/settings/circle?focus=requests). The section only exists once members
  // have loaded and we know this user is an admin, so wait for that before
  // scrolling, then drop the param so a reload/back doesn't re-trigger it.
  const focusRequests = searchParams.get('focus') === 'requests'
  useEffect(() => {
    if (!focusRequests || !isAdmin || !requestsSectionRef.current) return

    requestsSectionRef.current.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
    setRequestsHighlighted(true)
    const params = new URLSearchParams(searchParams)
    params.delete('focus')
    setSearchParams(params, { replace: true })

    const timer = setTimeout(() => setRequestsHighlighted(false), 2600)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequests, isAdmin])
  const circle = findOwnCircle(userCircles, userProfile)
  const myMembership = circleMembers.find(
    member => member.userId === userProfile?.id,
  )
  const isPendingApproval =
    circle?.userRole === 'member' && myMembership && !myMembership.isActive
  const inviteCode = circle?.invite_code || ''
  const { shareInvite } = useShareInvite(
    circle,
    'circle_settings',
    showNotification,
  )

  const copyInviteCode = async () => {
    if (!inviteCode) return
    if (!(await copyText(inviteCode))) return
    showNotification({
      type: 'success',
      message: t('circleSettings.codeCopied'),
    })
  }

  const acceptRequest = request => {
    if (!canAcceptMoreMembers) {
      if (!isPlus) showPaywall(PAYWALL_REASON.CIRCLE_MEMBER_LIMIT)
      return
    }
    showConfirmation(
      t('circleSettings.acceptRequestMessage', {
        name: request.displayName,
        username: request.username,
      }),
      t('circleSettings.acceptRequestTitle'),
      async () => {
        setAcceptingRequest(request.id)
        try {
          const resp = await AcceptCircleMemberRequest(request.id)
          if (!resp.ok) {
            showNotification({
              type: 'error',
              message: t('circleSettings.acceptFailed'),
            })
            await loadMembers()
            return
          }
          setNewMember(request)
          queryClient.invalidateQueries({ queryKey: ['allCircleMembers'] })
          queryClient.invalidateQueries({ queryKey: ['circleMemberRequests'] })
          queryClient.invalidateQueries({ queryKey: ['userCircle'] })
          await Promise.all([refreshMemberRequests(), loadMembers()])
        } finally {
          setAcceptingRequest(null)
        }
      },
      t('circleSettings.accept'),
      t('common.cancel'),
    )
  }

  const declineRequest = request => {
    showConfirmation(
      t('circleSettings.declineRequestMessage', {
        name: request.displayName,
        username: request.username,
      }),
      t('circleSettings.declineRequestTitle'),
      async () => {
        setDecliningRequest(request.id)
        try {
          const resp = await DeclineCircleMemberRequest(request.id)
          if (!resp.ok) {
            showNotification({
              type: 'error',
              message: t('circleSettings.declineRequestFailed'),
            })
            return
          }
          showNotification({
            type: 'success',
            message: t('circleSettings.requestDeclined'),
          })
          queryClient.invalidateQueries({ queryKey: ['allCircleMembers'] })
          setCircleMemberRequests(requests =>
            requests.filter(item => item.id !== request.id),
          )
          queryClient.invalidateQueries({ queryKey: ['circleMemberRequests'] })
        } finally {
          setDecliningRequest(null)
        }
      },
      t('circleSettings.declineRequestButton'),
      t('common.cancel'),
      'danger',
    )
  }

  const cancelJoinRequest = () => {
    showConfirmation(
      t('circleSettings.cancelRequestMessage'),
      t('circleSettings.cancelRequestTitle'),
      async () => {
        const resp = await LeaveCircle(circle.id)
        if (resp.ok) {
          showNotification({
            type: 'success',
            message: t('circleSettings.requestCancelled'),
          })
          queryClient.invalidateQueries({ queryKey: ['userCircle'] })
          setUserCircles([])
        } else {
          showNotification({
            type: 'error',
            message: t('circleSettings.cancelRequestFailed'),
          })
        }
      },
      t('circleSettings.cancelRequestButton'),
      t('common.cancel'),
      'danger',
    )
  }

  const joinCircle = async () => {
    const code = circleInviteCode.trim()
    if (!code) return
    setIsJoining(true)
    try {
      const resp = await JoinCircle(code)
      showNotification({
        type: resp.ok ? 'success' : 'error',
        message: resp.ok
          ? t('circleSettings.joinedPending')
          : resp.status === 409
            ? t('circleSettings.alreadyMember')
            : t('circleSettings.joinFailed'),
      })
      if (resp.ok) setCircleInviteCode('')
      setTimeout(() => navigate('/'), 3000)
    } finally {
      setIsJoining(false)
    }
  }

  if (!userProfile) return <LoadingComponent />

  return (
    <SettingsLayout title={t('circleSettings.title')}>
      <Box sx={{ pb: 4 }}>
        <Sheet
          sx={{
            ...surfaceSx,
            overflow: 'hidden',
            p: { xs: 2, sm: 2.5 },
          }}
        >
          <Box
            sx={{
              alignItems: 'center',
              display: 'flex',
              gap: 1.5,
              mb: 2.25,
            }}
          >
            <Box
              sx={{
                bgcolor: 'primary.softBg',
                borderRadius: '50%',
                color: 'primary.plainColor',
                display: 'grid',
                flex: '0 0 auto',
                height: 44,
                placeItems: 'center',
                width: 44,
              }}
            >
              <GroupRounded />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography level='title-lg' sx={sectionTitleSx} noWrap>
                {circle?.name || t('circleSettings.myCircle')}
              </Typography>
              <Typography level='body-sm' textColor='text.secondary'>
                {isPendingApproval
                  ? t('circleSettings.pendingApprovalMessage', {
                      name: circle?.name,
                    })
                  : circle?.userRole === 'member'
                    ? t('circleSettings.memberOf', { name: circle?.name })
                    : t('circleSettings.yourCircleCode')}
              </Typography>
            </Box>
          </Box>

          {limits && activeMemberCount > 0 && !isPendingApproval && (
            <Typography level='body-sm'>
              {t('circleSettings.capacity', { used: activeMemberCount, limit })}{' '}
              {!canAcceptMoreMembers &&
                t(
                  isPlus
                    ? 'circleSettings.plusFull'
                    : 'circleSettings.freeFull',
                  { plus: limits.plus },
                )}
            </Typography>
          )}
          {isPendingApproval ? (
            <Button
              color='danger'
              variant='soft'
              startDecorator={<CloseRounded />}
              onClick={cancelJoinRequest}
            >
              {t('circleSettings.cancelRequest')}
            </Button>
          ) : (
            <Box
              sx={{
                alignItems: { xs: 'stretch', sm: 'center' },
                bgcolor: 'background.level1',
                borderRadius: 'lg',
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                gap: 1.5,
                justifyContent: 'space-between',
                p: 1.5,
              }}
            >
              <Typography
                className='select-text'
                sx={{
                  fontFamily:
                    'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                  fontSize: 'clamp(1.25rem, 5vw, 1.5rem)',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  minWidth: 0,
                  overflowWrap: 'anywhere',
                }}
              >
                {inviteCode}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant='soft'
                  disabled={!inviteCode}
                  startDecorator={<ContentCopyRounded />}
                  onClick={copyInviteCode}
                  sx={{ flex: { xs: 1, sm: 'none' } }}
                >
                  {t('circleSettings.copyCode')}
                </Button>
                <Button
                  variant='solid'
                  disabled={!inviteCode}
                  startDecorator={<IosShareRounded />}
                  onClick={shareInvite}
                  sx={{ flex: { xs: 1, sm: 'none' } }}
                >
                  {t('circleSettings.shareInvite')}
                </Button>
              </Box>
            </Box>
          )}
        </Sheet>
        <Box sx={{ mt: 2 }}>
          <SettingsSubpages parent='circle' />
        </Box>

        {isAdmin && (
          <Box
            component='section'
            ref={requestsSectionRef}
            sx={{ mt: 2.5, scrollMarginTop: 16 }}
          >
            <Box
              sx={{
                alignItems: { xs: 'flex-start', sm: 'center' },
                display: 'flex',
                gap: 1,
                justifyContent: 'space-between',
                mb: 1.25,
              }}
            >
              <Box>
                <Typography level='title-md' sx={sectionTitleSx}>
                  {t('circleSettings.circleMemberRequests')}
                  <Chip size='sm' variant='soft' sx={{ ml: 1 }}>
                    {circleMemberRequests.length}
                  </Chip>
                </Typography>
                {lastRefresh && (
                  <Typography level='body-xs' textColor='text.tertiary'>
                    {t('circleSettings.lastUpdated', {
                      time: fmt.dateTime(lastRefresh),
                    })}
                  </Typography>
                )}
              </Box>
              <IconButton
                size='sm'
                variant='plain'
                color='neutral'
                onClick={refreshMemberRequests}
                disabled={isRefreshing}
                aria-label={t('common.refresh')}
              >
                {isRefreshing ? (
                  <CircularProgress size='sm' />
                ) : (
                  <RefreshRounded />
                )}
              </IconButton>
            </Box>

            {!canAcceptMoreMembers && circleMemberRequests.length > 0 && (
              <Sheet
                color='warning'
                variant='soft'
                sx={{
                  ...surfaceSx,
                  borderColor: 'warning.outlinedBorder',
                  mb: 1.25,
                  p: 1.5,
                }}
              >
                <Typography level='body-sm' sx={{ fontWeight: 600 }}>
                  {t('circleSettings.memberLimitReachedTitle')}
                </Typography>
                <Typography level='body-xs' textColor='text.secondary'>
                  {t('circleSettings.requestPending')}
                </Typography>
              </Sheet>
            )}

            {circleMemberRequests.length === 0 ? (
              <Sheet
                sx={{
                  ...surfaceSx,
                  p: 1.75,
                  ...(requestsHighlighted ? highlightSx : {}),
                }}
              >
                <Typography level='body-sm' textColor='text.secondary'>
                  {t('circleSettings.noPendingRequests')}
                </Typography>
              </Sheet>
            ) : (
              <Sheet
                sx={{
                  ...surfaceSx,
                  overflow: 'hidden',
                  ...(requestsHighlighted ? highlightSx : {}),
                }}
              >
                {circleMemberRequests.map((request, index) => (
                  <Box key={request.id}>
                    {index > 0 && <Divider />}
                    <Box
                      sx={{
                        alignItems: 'center',
                        display: 'flex',
                        gap: 1.5,
                        p: 1.5,
                        flexWrap: 'wrap',
                      }}
                    >
                      <Avatar size='sm'>
                        {request.displayName?.charAt(0).toUpperCase()}
                      </Avatar>
                      <Box sx={{ flex: 1, minWidth: 112 }}>
                        <Typography level='title-sm' noWrap>
                          {request.displayName}
                        </Typography>
                        <Typography level='body-xs' textColor='text.secondary'>
                          {t('circleSettings.wantsToJoin', {
                            name: request.displayName,
                          })}
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          display: 'flex',
                          gap: 0.75,
                          '& button': { minHeight: 44 },
                        }}
                      >
                        <Button
                          size='sm'
                          color={canAcceptMoreMembers ? 'success' : 'primary'}
                          disabled={!canAcceptMoreMembers && Boolean(isPlus)}
                          variant='soft'
                          loading={acceptingRequest === request.id}
                          onClick={() => acceptRequest(request)}
                        >
                          {t(
                            canAcceptMoreMembers
                              ? 'circleSettings.accept'
                              : isPlus
                                ? 'circleSettings.full'
                                : 'circleSettings.upgrade',
                          )}
                        </Button>
                        <Button
                          size='sm'
                          color='danger'
                          variant='soft'
                          loading={decliningRequest === request.id}
                          onClick={() => declineRequest(request)}
                        >
                          {t('circleSettings.decline')}
                        </Button>
                      </Box>
                    </Box>
                  </Box>
                ))}
              </Sheet>
            )}
          </Box>
        )}

        <Box component='section' sx={{ mt: 2.5 }}>
          <Typography level='title-md' sx={{ ...sectionTitleSx, mb: 1.25 }}>
            {t('circleSettings.circleMembers')}
            <Chip size='sm' variant='soft' sx={{ ml: 1 }}>
              {activeMemberCount}
            </Chip>
          </Typography>
          <Sheet sx={{ ...surfaceSx, overflow: 'hidden' }}>
            {activeMembers.map((member, index) => {
              const isCurrentUser = member.userId === userProfile.id
              return (
                <Box key={member.id || member.userId}>
                  {index > 0 && <Divider />}
                  <Box
                    sx={{
                      alignItems: { xs: 'flex-start', sm: 'center' },
                      display: 'flex',
                      flexWrap: { xs: 'wrap', sm: 'nowrap' },
                      gap: 1.5,
                      p: 1.5,
                    }}
                  >
                    <Avatar
                      size='sm'
                      src={resolvePhotoURL(member.image)}
                      sx={{ bgcolor: 'background.level2' }}
                    >
                      {member.displayName?.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 150 }}>
                      <Box
                        sx={{
                          alignItems: 'center',
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 0.75,
                        }}
                      >
                        <Typography level='title-sm'>
                          {member.displayName}
                          {isCurrentUser ? ` ${t('circleSettings.you')}` : ''}
                        </Typography>
                        <Chip size='sm' variant='soft' color='neutral'>
                          {roleLabel(member.role)}
                        </Chip>
                        <AwayChip userId={member.userId} />
                      </Box>
                      <Typography level='body-xs' textColor='text.tertiary'>
                        {t('circleSettings.joinedOn', {
                          date: fmt.date(member.createdAt),
                        })}
                      </Typography>
                    </Box>

                    {!isCurrentUser && isAdmin && (
                      <Box
                        sx={{
                          display: 'flex',
                          gap: 0.75,
                          ml: { xs: 5.5, sm: 0 },
                          width: { xs: 'calc(100% - 44px)', sm: 'auto' },
                        }}
                      >
                        <Select
                          size='sm'
                          value={member.role}
                          aria-label={roleLabel(member.role)}
                          renderValue={() => roleLabel(member.role)}
                          onChange={(event, value) => {
                            if (!value) return
                            UpdateMemberRole(member.userId, value).then(
                              resp => {
                                if (resp.ok) {
                                  setCircleMembers(members =>
                                    members.map(item =>
                                      item.userId === member.userId
                                        ? { ...item, role: value }
                                        : item,
                                    ),
                                  )
                                } else {
                                  showNotification({
                                    type: 'error',
                                    message: t(
                                      'circleSettings.roleUpdateFailed',
                                    ),
                                  })
                                }
                              },
                            )
                          }}
                          sx={{ flex: { xs: 1, sm: 'none' }, minWidth: 120 }}
                        >
                          {roleOptions.map(option => (
                            <Option value={option.value} key={option.value}>
                              <Box>
                                <Typography level='title-sm'>
                                  {option.label}
                                </Typography>
                                <Typography
                                  level='body-xs'
                                  textColor='text.secondary'
                                >
                                  {option.description}
                                </Typography>
                              </Box>
                            </Option>
                          ))}
                        </Select>
                        <IconButton
                          variant='plain'
                          color='danger'
                          size='sm'
                          aria-label={t('common.remove')}
                          onClick={() => {
                            showConfirmation(
                              t('circleSettings.removeMemberMessage', {
                                name: member.displayName,
                              }),
                              t('circleSettings.removeMemberTitle'),
                              async () => {
                                const resp = await DeleteCircleMember(
                                  member.circleId,
                                  member.userId,
                                )
                                if (!resp.ok) return
                                showNotification({
                                  type: 'success',
                                  message: t('circleSettings.memberRemoved'),
                                })
                                queryClient.invalidateQueries({
                                  queryKey: ['allCircleMembers'],
                                })
                                queryClient.invalidateQueries({
                                  queryKey: ['userCircle'],
                                })
                                setCircleMembers(members =>
                                  members.filter(
                                    item => item.userId !== member.userId,
                                  ),
                                )
                              },
                              t('common.remove'),
                              t('common.cancel'),
                              'danger',
                            )
                          }}
                        >
                          <DeleteOutlineRounded />
                        </IconButton>
                      </Box>
                    )}
                  </Box>
                </Box>
              )
            })}
          </Sheet>
        </Box>

        <Box component='section' sx={{ mt: 2.5 }}>
          <Sheet
            variant='soft'
            sx={{ borderRadius: 'xl', p: { xs: 2, sm: 2.5 } }}
          >
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <GroupAddRounded
                color='primary'
                sx={{ display: { xs: 'none', sm: 'block' }, mt: 0.25 }}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography level='title-md' sx={sectionTitleSx}>
                  {t('circleSettings.enterCircleCode')}
                </Typography>
                <Typography
                  level='body-sm'
                  textColor='text.secondary'
                  sx={{ mb: 1.5, mt: 0.25 }}
                >
                  {t('circleSettings.joinOtherDescription')}
                </Typography>
                <Box
                  sx={{
                    alignItems: 'stretch',
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    gap: 1,
                  }}
                >
                  <Input
                    placeholder={t('circleSettings.enterCodePlaceholder')}
                    value={circleInviteCode}
                    onChange={event => setCircleInviteCode(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Enter') joinCircle()
                    }}
                    startDecorator={<LoginRounded />}
                    sx={{ flex: 1 }}
                  />
                  <Button
                    loading={isJoining}
                    disabled={!circleInviteCode.trim()}
                    onClick={joinCircle}
                  >
                    {t('circleSettings.joinCircle')}
                  </Button>
                </Box>
              </Box>
            </Box>
          </Sheet>
        </Box>

        {circle && circle.userRole === 'member' && !isPendingApproval && (
          <Box
            sx={{
              mt: 2.5,
              pt: 2.5,
              borderTop: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Button
              color='danger'
              variant='plain'
              onClick={() => {
                showConfirmation(
                  t('circleSettings.leaveConfirmMessage'),
                  t('circleSettings.leaveConfirmTitle'),
                  async () => {
                    const resp = await LeaveCircle(circle.id)
                    if (resp.ok) {
                      showNotification({
                        type: 'success',
                        message: t('circleSettings.leftCircle'),
                      })
                      queryClient.invalidateQueries({
                        queryKey: ['userCircle'],
                      })
                      navigate('/')
                    } else {
                      showNotification({
                        type: 'error',
                        message: t('circleSettings.leaveFailed'),
                      })
                    }
                  },
                  t('circleSettings.leaveConfirmButton'),
                  t('common.cancel'),
                  'danger',
                )
              }}
            >
              {t('circleSettings.leave')}
            </Button>
          </Box>
        )}
      </Box>

      {newMember && (
        <NewMemberTasks member={newMember} onClose={() => setNewMember(null)} />
      )}
      {confirmModalConfig?.isOpen && (
        <ConfirmationModal config={confirmModalConfig} />
      )}
    </SettingsLayout>
  )
}

export default CircleSettings
