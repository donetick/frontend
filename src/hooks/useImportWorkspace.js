import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCircleMembers, useUserProfile } from '../queries/UserQueries'
import { filterMembersForProject } from '../utils/ProjectAccess'
import { useLabels } from '../views/Labels/LabelQueries'
import {
  useProjects,
  useProjectSections,
} from '../views/Projects/ProjectQueries'

// Everything an import needs to know about the account: where tasks can go,
// who can take them, and which labels exist.
export function useImportWorkspace({ initialProjectId } = {}) {
  const { t } = useTranslation('chores')
  const profileQuery = useUserProfile()
  const membersQuery = useCircleMembers()
  const labelsQuery = useLabels()
  const projectsQuery = useProjects()
  const [chosenProjectId, setChosenProjectId] = useState(null)
  const [sectionId, setSectionId] = useState(null)
  const projects = projectsQuery.data ?? []
  // The initial project can come from a URL, so it only counts once it
  // matches a project this account can see.
  const projectId =
    chosenProjectId ??
    projects.find(({ id }) => String(id) === String(initialProjectId))?.id ??
    'default'
  const project = projects.find(({ id }) => id === projectId)
  const sectionsQuery = useProjectSections(projectId)
  const sections = sectionsQuery.data ?? []
  const loading =
    profileQuery.isLoading ||
    membersQuery.isLoading ||
    labelsQuery.isLoading ||
    projectsQuery.isLoading
  const failed = Boolean(
    profileQuery.error ||
    membersQuery.error ||
    labelsQuery.isError ||
    projectsQuery.isError ||
    (!loading && !profileQuery.data?.id),
  )
  return {
    loading,
    failed,
    retry: () => {
      profileQuery.refetch()
      membersQuery.handleRefetch()
      labelsQuery.refetch()
      projectsQuery.refetch()
    },
    labels: labelsQuery.data ?? [],
    members: filterMembersForProject(membersQuery.data?.res ?? [], project),
    userProfile: profileQuery.data,
    projectId,
    sectionId,
    projects,
    sections,
    sectionsLoading: sectionsQuery.isLoading,
    sectionsFailed: sectionsQuery.isError,
    retrySections: () => sectionsQuery.refetch(),
    setProjectId: value => {
      setChosenProjectId(value)
      setSectionId(null)
    },
    setSectionId,
    destinationSummary: [
      project?.name ?? t('addTask.defaultProject'),
      sections.find(section => section.id === sectionId)?.name,
    ]
      .filter(Boolean)
      .join(' / '),
  }
}
