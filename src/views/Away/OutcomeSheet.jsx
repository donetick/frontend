import { Avatar } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { AWAY_ACTION } from '../../utils/Away'
import { resolvePhotoURL } from '../../utils/Helpers'
import ChoiceSheet from '../ChoreEdit/detail/sheets/ChoiceSheet'
import OutcomeIcon from './OutcomeIcon'

const coverValue = userId => `${AWAY_ACTION.COVER}:${userId}`

/** What happens to one task: it waits, stays theirs, or someone else does it. */
const OutcomeSheet = ({ meId, members, onClose, onSelect, task }) => {
  const { t } = useTranslation('common')
  const findMember = id => members.find(member => member.userId === id)
  const isMine = task.userId === meId
  const covers = (task.coverOptions || []).map(findMember).filter(Boolean)

  return (
    <ChoiceSheet
      title={task.name}
      value={
        task.action === AWAY_ACTION.COVER
          ? coverValue(task.coverUserId)
          : task.action
      }
      onClose={onClose}
      onSelect={value => {
        const [action, coverUserId] = value.split(':')
        onSelect({
          action,
          coverUserId: coverUserId ? Number(coverUserId) : null,
        })
      }}
      options={[
        {
          description: t('away.choice.waitHint'),
          icon: <OutcomeIcon action={AWAY_ACTION.WAIT} />,
          label: t('away.choice.wait'),
          value: AWAY_ACTION.WAIT,
        },
        {
          description: t('away.choice.keepHint'),
          icon: <OutcomeIcon action={AWAY_ACTION.KEEP} />,
          label: isMine
            ? t('away.choice.keep')
            : t('away.choice.nameKeep', {
                name: findMember(task.userId)?.displayName ?? '',
              }),
          value: AWAY_ACTION.KEEP,
        },
        ...covers.map(person => ({
          icon: (
            <Avatar
              alt=''
              size='sm'
              src={resolvePhotoURL(person.image) || undefined}
            >
              {person.displayName?.[0]?.toUpperCase()}
            </Avatar>
          ),
          label:
            person.userId === meId
              ? t('away.choice.coverMe')
              : t('away.choice.cover', { name: person.displayName }),
          value: coverValue(person.userId),
        })),
      ]}
    />
  )
}

export default OutcomeSheet
