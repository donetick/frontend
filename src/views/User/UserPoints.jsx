import {
  ArrowBack,
  ChevronRight,
  CreditCard,
  RedeemOutlined,
  TrendingUp,
} from '@mui/icons-material'
import {
  Avatar,
  Box,
  Button,
  CircularProgress,
  Container,
  Option,
  Select,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'

import SectionHeader from '../../components/common/SectionHeader'
import PageActions, { PageActionsSlot } from '../../components/PageActions'
import PageHeader from '../../components/PageHeader'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { ChoreHistoryStatus } from '../../utils/Chores'
import { RedeemPoints } from '../../utils/Fetcher'
import { resolvePhotoURL } from '../../utils/Helpers'
import { getSafeBottomPadding } from '../../utils/SafeAreaUtils'
import LoadingComponent from '../components/Loading'
import ActivityBreakdown from '../History/ActivityBreakdown'
import { MemberSelect, PeriodSelect } from '../History/ActivityControls'
import ActivityList from '../History/ActivityList'
import { useActivity, useActivityScope } from '../History/useActivity'
import RedeemPointsModal from '../Modals/RedeemPointsModal'
import { useRedemptions } from '../Rewards/RewardQueries'
import RewardsView from '../Rewards/RewardsView'

const headingSx = {
  fontSize: 'clamp(1.5rem,6vw,1.75rem)',
  letterSpacing: '-0.028em',
  lineHeight: 1.15,
  overflowWrap: 'anywhere',
}

function CircleContributions({ days, entries, members, onSelect, selected }) {
  const { t } = useTranslation('points')
  const [mode, setMode] = useState('points')
  const rows = useMemo(() => {
    const stats = new Map(
      members.map(m => [m.userId, { ...m, earned: 0, tasks: 0 }]),
    )
    for (const entry of entries) {
      const row = stats.get(entry.completedBy)
      if (!row) continue
      if (entry.points > 0) row.earned += entry.points
      if (Number(entry.status) === ChoreHistoryStatus.COMPLETED) row.tasks++
    }
    const field = mode === 'points' ? 'earned' : 'tasks'
    return [...stats.values()].sort((a, b) => b[field] - a[field])
  }, [entries, members, mode])

  if (members.length < 2) return null
  return (
    <Box component='section' sx={{ mt: 2.25 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          mb: 1,
        }}
      >
        <Box>
          <Typography level='title-sm' component='h2' fontWeight={650}>
            {t('circle')}
          </Typography>
          <Typography level='body-xs' textColor='text.secondary'>
            {t('cards.period.lastDays', { count: days })}
          </Typography>
        </Box>
        <Select
          aria-label={t('compare')}
          value={mode}
          onChange={(_, value) => value && setMode(value)}
          size='sm'
          variant='plain'
          sx={{ minHeight: 44 }}
        >
          <Option value='points' sx={{ minHeight: 44 }}>
            {t('leaderboard.modePoints')}
          </Option>
          <Option value='tasks' sx={{ minHeight: 44 }}>
            {t('leaderboard.modeTasks')}
          </Option>
        </Select>
      </Box>
      {rows.map(row => (
        <Box
          component='button'
          key={row.userId}
          type='button'
          aria-pressed={selected === row.userId}
          onClick={() => onSelect(row.userId)}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            minHeight: 52,
            border: 0,
            bgcolor: 'transparent',
            textAlign: 'start',
            cursor: 'pointer',
            width: '100%',
            p: 0,
            borderRadius: 'sm',
            color: 'text.secondary',
            '&:hover': { bgcolor: 'background.level1' },
          }}
        >
          <Avatar size='sm' alt='' src={resolvePhotoURL(row.image)}>
            {row.displayName?.[0]}
          </Avatar>
          <Typography level='title-sm' noWrap sx={{ flex: 1, fontWeight: 600 }}>
            {row.displayName}
          </Typography>
          <Typography
            level='body-sm'
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {mode === 'points'
              ? t('history:detail.points', { count: row.earned })
              : t('tasks', { count: row.tasks })}
          </Typography>
          <ChevronRight className='rtl-flip' sx={{ fontSize: 18 }} />
        </Box>
      ))}
    </Box>
  )
}

function Overview({ canManage, current, members, refresh, user }) {
  const { t } = useTranslation('points')
  const { showError } = useNotification()
  const { days, member, setDays, update } = useActivityScope()
  const { entries, isLoading } = useActivity(days)
  const { data: requests = [] } = useRedemptions('pending')
  const [showTrend, setShowTrend] = useState(false)
  const [redeem, setRedeem] = useState(false)
  const [saving, setSaving] = useState(false)
  const selected = members.find(m => m.userId === member) || current
  const personal = selected.userId === user.id
  const earned = selected.points ?? 0
  const used = selected.pointsRedeemed ?? 0
  const available = Math.max(0, earned - used)
  const earnings = useMemo(
    () =>
      entries.filter(
        entry => entry.completedBy === selected.userId && entry.points > 0,
      ),
    [entries, selected.userId],
  )
  const total = earnings.reduce((sum, e) => sum + e.points, 0)
  const historyLink =
    '/activities?' +
    new URLSearchParams({ days, member: selected.userId, hasPoints: 1 })
  const selectMember = id => update({ member: id === user.id ? null : id })
  async function save({ points, userId }) {
    if (saving || current.role !== 'admin') return
    setSaving(true)
    try {
      const response = await RedeemPoints(userId, points, user.circleID)
      if (!response.ok) throw new Error()
      setRedeem(false)
      refresh()
    } catch {
      showError({ title: t('failed') })
    } finally {
      setSaving(false)
    }
  }

  const desktop = useResponsiveQuery('desktopNav')
  const picker = (
    <MemberSelect
      personal
      members={members}
      value={selected.userId}
      onChange={selectMember}
    />
  )
  return (
    <>
      {desktop ? <PageActionsSlot>{picker}</PageActionsSlot> : picker}
      <PageActions
        actions={[
          {
            key: 'trend',
            label: t('trend.title'),
            icon: <TrendingUp />,
            onClick: () => setShowTrend(true),
          },
          current.role === 'admin' && {
            key: 'manual',
            label: t('manual'),
            icon: <CreditCard />,
            disabled: !available,
            onClick: () => setRedeem(true),
          },
          canManage && {
            key: 'requests',
            label: t('rewards:tabs.requests'),
            icon: <RedeemOutlined />,
            onClick: () => update({ tab: 'requests' }),
          },
        ]}
      />
      <Box sx={{ mt: 1, mb: 3 }}>
        <Typography level='h2' sx={headingSx}>
          {t('redeemModal.pointsAvailable', { count: available })}
        </Typography>
        {(earned > 0 || used > 0) && (
          <Typography
            level='body-sm'
            textColor='text.secondary'
            sx={{ mt: 0.625 }}
          >
            {t('balance', { earned, used })}
          </Typography>
        )}
        <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
          {personal ? (
            <Button
              component={Link}
              to={`/points?tab=rewards&days=${days}`}
              startDecorator={<RedeemOutlined />}
              variant='soft'
              sx={{ minHeight: 44, width: { xs: '100%', sm: 'auto' } }}
            >
              {t('browse')}
            </Button>
          ) : (
            <>
              {current.role === 'admin' && available > 0 && (
                <Button
                  variant='soft'
                  onClick={() => setRedeem(true)}
                  sx={{ minHeight: 44 }}
                >
                  {t('manual')}
                </Button>
              )}
              <Button
                variant='plain'
                onClick={() => selectMember(user.id)}
                sx={{ minHeight: 44 }}
              >
                {t('back')}
              </Button>
            </>
          )}
        </Box>
        {canManage && requests.length > 0 && (
          <Button
            component={Link}
            to={`/points?tab=requests&days=${days}&member=${selected.userId}`}
            fullWidth
            variant='soft'
            color='warning'
            endDecorator={<ChevronRight className='rtl-flip' />}
            sx={{
              '[data-joy-color-scheme="light"] &': { color: '#80530d' },
              minHeight: 44,
              mt: 1.25,
              justifyContent: 'space-between',
              textAlign: 'start',
            }}
          >
            {t('requests', { count: requests.length })}
          </Button>
        )}
      </Box>
      <Box component='section'>
        <SectionHeader
          title={t('recent')}
          action={earnings.length ? t('chores:choreView.seeAll') : undefined}
          actionTo={historyLink}
        />
        <PeriodSelect
          days={days}
          onChange={setDays}
          summary={[
            total > 0 && t('periodEarned', { count: total }),
            t('cards.period.lastDays', { count: days }),
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        {isLoading ? (
          <CircularProgress
            size='sm'
            aria-label={t('common:loading')}
            sx={{ display: 'block', mx: 'auto', my: 4 }}
          />
        ) : earnings.length ? (
          <ActivityList
            entries={earnings.slice(0, 3)}
            members={members}
            earnings
          />
        ) : (
          <Typography level='body-sm' textColor='text.secondary' sx={{ mt: 1 }}>
            {t('empty')}
          </Typography>
        )}
      </Box>
      {!isLoading && (
        <CircleContributions
          members={members}
          entries={entries}
          days={days}
          selected={selected.userId}
          onSelect={id => {
            selectMember(id)
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}
      {showTrend && (
        <ActivityBreakdown
          points
          entries={earnings}
          members={members}
          person={selected}
          days={days}
          onClose={() => setShowTrend(false)}
        />
      )}
      {redeem && (
        <RedeemPointsModal
          key={selected.userId}
          config={{
            isOpen: true,
            available,
            user: selected,
            saving,
            onSave: save,
            onClose: () => !saving && setRedeem(false),
          }}
        />
      )}
    </>
  )
}

export default function UserPoints() {
  const { t } = useTranslation('points')
  const [params] = useSearchParams()
  const { data: circle, handleRefetch, isLoading } = useCircleMembers()
  const { data: user } = useUserProfile()
  const members = circle?.res || []
  const current = members.find(m => m.userId === user?.id)
  const canManage = current?.role === 'admin' || current?.role === 'manager'
  const tab = params.get('tab')
  const requests = tab === 'requests' && canManage
  const back = new URLSearchParams(params)
  back.delete('tab')

  if (isLoading || !user) return <LoadingComponent />
  return (
    <Container
      maxWidth='md'
      sx={{ px: { xs: 2, sm: 3 }, pt: 1, pb: getSafeBottomPadding(10) }}
    >
      <PageHeader />
      {tab === 'rewards' || tab === 'requests' ? (
        <>
          <Button
            component={Link}
            to={{ pathname: '/points', search: back.toString() }}
            replace
            variant='plain'
            color='neutral'
            startDecorator={<ArrowBack className='rtl-flip' />}
            sx={{ minHeight: 44, marginInlineStart: -1 }}
          >
            {t('common:navigation.points')}
          </Button>
          <Typography level='h2' sx={{ ...headingSx, mt: 1, mb: 2 }}>
            {requests
              ? t('rewards:tabs.requests')
              : t('common:navigation.rewards')}
          </Typography>
          <RewardsView embedded view={requests ? 'requests' : 'store'} />
        </>
      ) : current ? (
        <Overview
          members={members}
          current={current}
          user={user}
          refresh={handleRefetch}
          canManage={canManage}
        />
      ) : (
        <Typography>{t('unavailable')}</Typography>
      )}
    </Container>
  )
}

CircleContributions.propTypes = {
  members: PropTypes.array.isRequired,
  entries: PropTypes.array.isRequired,
  onSelect: PropTypes.func.isRequired,
  selected: PropTypes.number.isRequired,
  days: PropTypes.number.isRequired,
}
Overview.propTypes = {
  canManage: PropTypes.bool.isRequired,
  current: PropTypes.object.isRequired,
  members: PropTypes.array.isRequired,
  refresh: PropTypes.func.isRequired,
  user: PropTypes.object.isRequired,
}
