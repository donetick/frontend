import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { describeTask } from './describeDue'

/** "Tomorrow at 10:00 AM", "Sunday · Every Sunday" or "No date". */
const TaskSchedule = ({ task }) => {
  const { t } = useTranslation('chores')
  const { fmt } = useLocalization()
  return describeTask(task, { fmt, t })
}

export default TaskSchedule
