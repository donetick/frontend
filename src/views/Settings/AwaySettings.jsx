import { Box, Button, Skeleton, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useSearchParams } from 'react-router-dom'

import {
  useAway,
  useAwayPeople,
  useAwayPeriods,
} from '../../queries/AwayQueries'
import { findAway, isAwayNow } from '../../utils/Away'
import AwaySheet from '../Away/AwaySheet'
import { useAwayText } from '../Away/useAwayText'
import { useEndAwayDialog } from '../Away/useEndAwayDialog'
import SettingsLayout from './SettingsLayout'
import SettingsRow, { SettingsRows } from './SettingsRow'

const actionSx = { minHeight: 44 }

/** Who is away or will be, and setting it. */
const AwaySettings = () => {
  const { t } = useTranslation('common')
  const [searchParams, setSearchParams] = useSearchParams()
  const { data, isError, refetch } = useAway()
  const { periods } = useAwayPeriods()
  const {
    canSet,
    isAlone,
    isLoading: isPeopleLoading,
    meId,
    members,
    people,
    refetch: refetchPeople,
  } = useAwayPeople()
  const { status } = useAwayText()
  const { askToEnd, dialog, isEnding } = useEndAwayDialog()
  // The open form: a period to change, or true for a new one.
  const [editing, setEditing] = useState(null)

  const isReady = Array.isArray(data) && people.length > 0
  // You are always one of the people, so none means they didn't load.
  const hasNoPeople = !isPeopleLoading && people.length === 0
  const hasFailed = (isError && !data) || hasNoPeople
  const retry = () => {
    refetch()
    if (hasNoPeople) refetchPeople()
  }
  const canAdd = people.some(person => !findAway(periods, person.userId))

  // "Going away?" in the menu comes straight to the form.
  const wantsSetUp = searchParams.get('set') === '1'
  useEffect(() => {
    if (!wantsSetUp || !isReady) return
    if (!findAway(periods, meId)) setEditing(true)
    setSearchParams({}, { replace: true })
  }, [wantsSetUp, isReady, periods, meId, setSearchParams])

  // This server doesn't have it.
  if (data === null) return <Navigate to='/settings' replace />

  const nameOf = id =>
    members.find(member => member.userId === id)?.displayName ?? ''
  const endLabel = (isActive, isMe, name) => {
    if (!isActive) return t('cancel')
    return isMe ? t('away.imBack') : t('away.nameIsBack', { name })
  }
  // Yours first, then in the order people leave.
  const shown = periods
    .filter(period => members.some(member => member.userId === period.userId))
    .sort(
      (a, b) =>
        (b.userId === meId) - (a.userId === meId) ||
        a.startDate.localeCompare(b.startDate),
    )

  return (
    <SettingsLayout title={t('away.title')}>
      {/* The wording depends on whether anyone else is here. */}
      {people.length > 0 && (
        <Typography
          level='body-sm'
          sx={{ color: 'text.secondary', maxWidth: '60ch', mb: 2 }}
        >
          {isAlone ? t('away.effect.alone') : t('away.effect.you')}
        </Typography>
      )}

      {hasFailed ? (
        <Box sx={{ display: 'grid', gap: 1.5, justifyItems: 'start' }}>
          <Typography level='body-md'>
            {t('away.settings.loadFailed')}
          </Typography>
          <Button color='neutral' variant='soft' onClick={retry} sx={actionSx}>
            {t('away.settings.retry')}
          </Button>
        </Box>
      ) : !isReady ? (
        <Skeleton
          variant='rectangular'
          height={64}
          sx={{ borderRadius: 'lg' }}
        />
      ) : (
        <Box sx={{ display: 'grid', gap: 2 }}>
          {shown.length > 0 && (
            <SettingsRows>
              {shown.map(period => {
                const isMe = period.userId === meId
                const name = nameOf(period.userId)
                const isActive = isAwayNow(period)
                return (
                  <SettingsRow
                    key={period.id}
                    hint={status(period)}
                    title={isMe ? t('away.you') : name}
                  >
                    {canSet(period.userId) && (
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button
                          aria-label={
                            isMe ? undefined : `${t('edit')}: ${name}`
                          }
                          color='neutral'
                          size='sm'
                          variant='plain'
                          onClick={() => setEditing(period)}
                          sx={actionSx}
                        >
                          {t('edit')}
                        </Button>
                        <Button
                          aria-label={
                            isMe || isActive
                              ? undefined
                              : `${t('cancel')}: ${name}`
                          }
                          color={isActive ? 'primary' : 'neutral'}
                          disabled={isEnding}
                          size='sm'
                          variant='soft'
                          onClick={() =>
                            askToEnd(period, isMe ? undefined : name)
                          }
                          sx={actionSx}
                        >
                          {endLabel(isActive, isMe, name)}
                        </Button>
                      </Box>
                    )}
                  </SettingsRow>
                )
              })}
            </SettingsRows>
          )}
          {canAdd && (
            <Button
              variant={shown.length > 0 ? 'soft' : 'solid'}
              onClick={() => setEditing(true)}
              sx={{ ...actionSx, justifySelf: 'start' }}
            >
              {findAway(periods, meId)
                ? t('away.settings.addOther')
                : t('away.settings.add')}
            </Button>
          )}
        </Box>
      )}

      {editing && (
        <AwaySheet
          period={editing === true ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {dialog}
    </SettingsLayout>
  )
}

export default AwaySettings
