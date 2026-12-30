import { Box, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useUserProfile } from '../../queries/UserQueries'
import { canEditChoreHistory } from '../../utils/ChoreAccess'
import EditHistoryModal from '../Modals/EditHistoryModal'
import HistoryDetailModal from '../Modals/HistoryDetailModal'
import ActivityRow from './ActivityRow'

export default function ActivityList({
  earnings = false,
  entries,
  groupByDay = false,
  members,
}) {
  const { t } = useTranslation('history')
  const { fmt } = useLocalization()
  const { data: user } = useUserProfile()
  const [entry, setEntry] = useState(null)
  const [edit, setEdit] = useState(null)
  const people = new Map(members.map(m => [m.userId, m]))
  const today = moment()
  const yesterday = today.clone().subtract(1, 'day')
  const groups = new Map()
  // Only group chronological lists. Grouping a points sort by day loses its order.
  for (const item of entries) {
    const key =
      groupByDay && item.timestamp ? moment(item.at).format('YYYY-MM-DD') : ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  function heading(at) {
    if (today.isSame(at, 'day')) return t('common:calendar.today')
    if (yesterday.isSame(at, 'day')) return t('common:calendar.yesterday')
    return fmt.date(at)
  }
  return (
    <>
      {[...groups].map(([key, items]) => (
        <Box key={key}>
          {key && (
            <Typography
              level='title-sm'
              component='h2'
              sx={{ mt: 2.25, mb: 0.5, fontWeight: 650 }}
            >
              {heading(items[0].at)}
            </Typography>
          )}
          <Box
            component='ol'
            sx={{
              m: 0,
              p: 0,
              '& > li + li': { borderTop: '1px solid', borderColor: 'divider' },
            }}
          >
            {items.map(item => (
              <ActivityRow
                key={item.id}
                entry={item}
                person={people.get(item.completedBy)}
                onOpen={setEntry}
                variant={earnings ? 'earnings' : 'history'}
                showDate={!groupByDay}
              />
            ))}
          </Box>
        </Box>
      ))}
      <HistoryDetailModal
        config={{
          isOpen: !!entry,
          entry,
          performers: members,
          onClose: () => setEntry(null),
          onEdit: canEditChoreHistory(entry, user?.id, members, user?.circleID)
            ? record => {
                setEntry(null)
                setEdit(record)
              }
            : undefined,
        }}
      />
      {edit && (
        <EditHistoryModal
          choreId={edit.choreId}
          choreName={edit.choreName}
          historyRecord={edit}
          onClose={() => setEdit(null)}
        />
      )}
    </>
  )
}

ActivityList.propTypes = {
  earnings: PropTypes.bool,
  entries: PropTypes.array.isRequired,
  groupByDay: PropTypes.bool,
  members: PropTypes.array.isRequired,
}
