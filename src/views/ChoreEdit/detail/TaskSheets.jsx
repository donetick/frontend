import { FolderOpen, OutlinedFlag } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import { usePaywall } from '../../../contexts/PaywallContext'
import Priorities from '../../../utils/Priorities'
import {
  filterMembersForProject,
  getProjectAudienceIds,
} from '../../../utils/ProjectAccess'
import { getIconComponent } from '../../../utils/ProjectIcons'
import { withDefaultReminders } from '../../../utils/ReminderDefaults'
import { getTaskKind, TASK_KIND } from '../../../utils/TaskDetail'
import { dueDateFields } from '../../../utils/TaskDraft'
import DueDatePickerModal, {
  combineDueDate,
  splitDueDate,
} from '../../components/DueDatePickerModal'
import { ProjectAccessIcon } from '../../Projects/ProjectVisibilityField'
import AvailabilitySheet from './sheets/AvailabilitySheet'
import ChoiceSheet from './sheets/ChoiceSheet'
import CompletionSheet from './sheets/CompletionSheet'
import LabelsSheet from './sheets/LabelsSheet'
import RemindersSheet from './sheets/RemindersSheet'
import RepeatSheet from './sheets/RepeatSheet'
import WhoSheet from './sheets/WhoSheet'

export const SHEET = Object.freeze({
  AVAILABILITY: 'availability',
  COMPLETION: 'completion',
  LABELS: 'labels',
  PRIORITY: 'priority',
  PROJECT: 'project',
  REMINDERS: 'reminders',
  REPEAT: 'repeat',
  VISIBILITY: 'visibility',
  WHEN: 'when',
  WHO: 'who',
})

/** What moving a task to a project takes along with it. */
export const projectFields = (task, project) => {
  const audience = getProjectAudienceIds(project)
  const assignees = audience
    ? (task.assignees || []).filter(({ userId }) => audience.includes(userId))
    : task.assignees || []
  const lostEveryone = task.assignees?.length > 0 && assignees.length === 0
  const lostHolder = audience && !audience.includes(task.assignedTo)
  return {
    assignees,
    ...(lostEveryone && { assignStrategy: 'no_assignee' }),
    ...(lostHolder && { assignedTo: null }),
    ...(project?.isPrivate && { isPrivate: true }),
    project: project || null,
    // A new task's board column belongs to the project it was started in.
    ...(!task.id &&
      (project?.id ?? null) !== task.projectId && { sectionId: null }),
    projectId: project?.id ?? null,
  }
}

/**
 * The editor for each part of a task. `sheet` names the open one; every change
 * goes out through `onSave(fields, { undo })`, whether that writes to the
 * server or to a draft.
 */
const TaskSheets = ({
  currentUserId,
  onClose,
  onSave,
  performers,
  projects,
  sheet,
  task,
}) => {
  const { t } = useTranslation('chores')
  const { isPlanKnown, isPlus } = usePaywall()
  const project = projects.find(item => item.id === task.projectId)
  const common = { onClose, task }
  // Others act on when and who, so those changes can be taken back.
  const saveWithUndo = fields => onSave(fields, { undo: true })
  const saveSchedule = fields =>
    saveWithUndo(
      withDefaultReminders(task, fields, { isPlus: isPlus || !isPlanKnown }),
    )

  switch (sheet) {
    case SHEET.WHEN:
      return (
        <DueDatePickerModal
          open
          title={t('taskPage.when.title')}
          applyLabel={t('common:done')}
          {...splitDueDate(task.nextDueDate)}
          onClose={onClose}
          onApply={parts => {
            onClose()
            saveSchedule(dueDateFields(task, combineDueDate(parts)))
          }}
          // A repeating task needs a date to repeat from.
          onRemove={
            getTaskKind(task) === TASK_KIND.REPEATING
              ? undefined
              : () => {
                  onClose()
                  saveWithUndo({ nextDueDate: null })
                }
          }
        />
      )
    case SHEET.REPEAT:
      return <RepeatSheet {...common} onSave={saveSchedule} />
    case SHEET.WHO:
      return (
        <WhoSheet
          {...common}
          currentUserId={currentUserId}
          people={filterMembersForProject(performers, project)}
          projectIsPrivate={Boolean(project?.isPrivate)}
          onSave={saveWithUndo}
        />
      )
    case SHEET.REMINDERS:
      return <RemindersSheet {...common} onSave={onSave} />
    case SHEET.COMPLETION:
      return <CompletionSheet {...common} onSave={onSave} />
    case SHEET.AVAILABILITY:
      return <AvailabilitySheet {...common} onSave={onSave} />
    case SHEET.LABELS:
      return <LabelsSheet {...common} onSave={onSave} />
    case SHEET.PRIORITY:
      return (
        <ChoiceSheet
          title={t('priority')}
          value={task.priority || 0}
          onClose={onClose}
          onSelect={priority => onSave({ priority })}
          options={[
            ...Priorities.map(item => ({
              icon: item.icon,
              label: item.name.trim(),
              value: item.value,
            })),
            {
              icon: <OutlinedFlag />,
              label: t('taskEditor.noPriority'),
              value: 0,
            },
          ]}
        />
      )
    case SHEET.PROJECT:
      return (
        <ChoiceSheet
          title={t('choreEdit.project')}
          value={task.projectId ?? null}
          onClose={onClose}
          onSelect={id =>
            onSave(
              latest =>
                projectFields(
                  latest,
                  projects.find(item => item.id === id),
                ),
              { undo: true },
            )
          }
          options={[
            {
              icon: <FolderOpen />,
              label: t('choreEdit.defaultProject'),
              value: null,
            },
            ...projects.map(item => {
              const Icon = getIconComponent(item.icon || 'FolderOpen')
              return {
                icon: <Icon />,
                label: (
                  <>
                    {item.name}{' '}
                    <ProjectAccessIcon
                      project={item}
                      sx={{ fontSize: 14, verticalAlign: 'text-bottom' }}
                    />
                  </>
                ),
                value: item.id,
              }
            }),
          ]}
        />
      )
    case SHEET.VISIBILITY:
      return (
        <ChoiceSheet
          title={t('taskPage.visibility.title')}
          value={Boolean(task.isPrivate)}
          onClose={onClose}
          onSelect={isPrivate => onSave({ isPrivate })}
          options={[
            {
              label: t('taskPage.visibility.everyone'),
              value: false,
            },
            {
              description: t(
                task.assignees?.length
                  ? 'taskPage.visibility.limitedHint'
                  : 'taskPage.visibility.limitedNeedsPerson',
              ),
              disabled: !task.assignees?.length,
              label: t('taskPage.visibility.limited'),
              value: true,
            },
          ]}
        />
      )
    default:
      return null
  }
}

export default TaskSheets
