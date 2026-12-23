import {
  NotificationsActiveOutlined,
  PauseCircleOutline,
  PersonOutline,
} from '@mui/icons-material'

import { AWAY_ACTION } from '../../utils/Away'

const ICONS = {
  [AWAY_ACTION.COVER]: PersonOutline,
  [AWAY_ACTION.KEEP]: NotificationsActiveOutlined,
  [AWAY_ACTION.WAIT]: PauseCircleOutline,
}

const OutcomeIcon = ({ action }) => {
  const Icon = ICONS[action]
  return <Icon />
}

export default OutcomeIcon
