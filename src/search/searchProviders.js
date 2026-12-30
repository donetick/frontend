import { SETTINGS_SECTIONS } from '../constants/settingsSections'
import { stripHtml } from '../utils/Helpers'
import { formatIntl } from '../utils/IntlFormat'

const HISTORY_STATUS = {
  0: 'in progress',
  1: 'completed',
  2: 'skipped',
  3: 'pending approval',
  4: 'rejected',
  5: 'missed',
  6: 'rescheduled',
}

const providers = []

export const registerSearchProvider = provider => {
  if (!provider?.id || typeof provider.getDocuments !== 'function') {
    throw new Error('A search provider needs an id and getDocuments function')
  }
  const existing = providers.findIndex(item => item.id === provider.id)
  if (existing >= 0) providers.splice(existing, 1, provider)
  else providers.push(provider)
  return () => {
    const index = providers.indexOf(provider)
    if (index >= 0) providers.splice(index, 1)
  }
}

export const getSearchProviders = () => [...providers]

export const filterSearchDocuments = (documents, showArchived) =>
  showArchived ? documents : documents.filter(item => !item.isArchived)

export const getSearchGroup = item =>
  item.provider === 'tasks' && item.isArchived ? 'archivedTasks' : item.provider

export const resolveSearchRecents = (recents, visibleDocuments) => {
  const currentById = new Map(visibleDocuments.map(item => [item.id, item]))
  return recents.map(id => currentById.get(id)).filter(Boolean)
}

const document = (provider, item) => ({ provider, ...item })

registerSearchProvider({
  id: 'tasks',
  getDocuments: ({ chores, membersById, projectsById, t }) =>
    chores.map(chore => {
      const labels =
        chore.labelsV2?.map(label => label.name).filter(Boolean) || []
      const project = projectsById.get(String(chore.projectId))
      const memberName = id => {
        const member = membersById.get(String(id))
        return member?.displayName || member?.username
      }
      const assignedTo = memberName(chore.assignedTo)
      const assignees = (chore.assignees || [])
        .map(assignee => memberName(assignee.userId))
        .filter(Boolean)
      const description = stripHtml(chore.description)
      return document('tasks', {
        id: `task:${chore.id}`,
        entityId: chore.id,
        isArchived: chore.isActive === false,
        title: chore.name || t('common:search.untitled'),
        subtitle:
          [project?.name, assignedTo, ...labels].filter(Boolean).join(' · ') ||
          t('common:search.types.task'),
        body: description,
        assignees,
        labels,
        keywords: [...labels, project?.name, assignedTo, ...assignees]
          .filter(Boolean)
          .join(' '),
        route: `/chores/${chore.id}`,
        updatedAt: chore.updatedAt || chore.createdAt,
      })
    }),
})

registerSearchProvider({
  id: 'history',
  getDocuments: ({ choresById, history, membersById, t }) =>
    history.flatMap(entry => {
      const note = stripHtml(entry.notes).trim()
      if (!note) return []

      const chore = choresById.get(String(entry.choreId))
      const member = membersById.get(String(entry.completedBy))
      return [
        document('history', {
          id: `history:${entry.id}`,
          entityId: entry.id,
          isArchived: chore?.isActive === false,
          title:
            chore?.name || entry.choreName || t('common:search.types.note'),
          subtitle: [
            member?.displayName,
            entry.performedAt
              ? formatIntl(entry.performedAt, {
                  dateStyle: 'medium',
                })
              : null,
          ]
            .filter(Boolean)
            .join(' · '),
          body: note,
          keywords: `${HISTORY_STATUS[entry.status] || 'activity'} ${member?.displayName || ''}`,
          route: entry.choreId
            ? `/chores/${entry.choreId}/history`
            : '/activities',
          updatedAt: entry.performedAt || entry.updatedAt,
        }),
      ]
    }),
})

registerSearchProvider({
  id: 'projects',
  getDocuments: ({ projects, t }) =>
    projects.map(project =>
      document('projects', {
        id: `project:${project.id}`,
        entityId: project.id,
        title: project.name || t('common:search.untitled'),
        subtitle: t('common:search.types.project'),
        body: stripHtml(project.description),
        keywords: 'folder project',
        route: `/chores?project=${encodeURIComponent(project.id)}`,
        updatedAt: project.updatedAt,
      }),
    ),
})

registerSearchProvider({
  id: 'labels',
  getDocuments: ({ labels, t }) =>
    labels.map(label =>
      document('labels', {
        id: `label:${label.id}`,
        entityId: label.id,
        title: label.name || t('common:search.untitled'),
        subtitle: t('common:search.types.label'),
        keywords: 'tag label',
        route: `/labels/${label.id}`,
        color: label.color,
      }),
    ),
})

registerSearchProvider({
  id: 'people',
  getDocuments: ({ members, t }) =>
    members.map(member =>
      document('people', {
        id: `person:${member.userId}`,
        entityId: member.userId,
        title:
          member.displayName ||
          member.username ||
          t('common:search.types.person'),
        subtitle: t('common:search.assignedTasks', {
          name: member.displayName || member.username,
        }),
        keywords: `${member.username || ''} person member assignee tasks assigned`,
        route: `/chores?filterId=assignedTo:${member.userId}`,
      }),
    ),
})

registerSearchProvider({
  id: 'settings',
  getDocuments: ({ hasAway, isParent, t }) =>
    SETTINGS_SECTIONS.filter(
      ({ awayOnly, parentOnly }) =>
        (!parentOnly || isParent) && (!awayOnly || hasAway),
    ).map(({ awayOnly, contents = [], id, to }) =>
      document('settings', {
        id: `setting:${id}`,
        entityId: id,
        title: t(`overview.sections.${id}.title`),
        subtitle: t('common:search.groups.settings'),
        body: t(`overview.sections.${id}.description`),
        keywords: [
          'preferences configuration',
          id,
          awayOnly && t('overview.sections.away.keywords'),
          ...contents.map(key => t(key)),
        ]
          .filter(Boolean)
          .join(' '),
        route: to ?? `/settings/${id}`,
      }),
    ),
})
