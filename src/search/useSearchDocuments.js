import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { apiClient } from '../utils/ApiClient'
import { activeCircleMembers } from '../utils/CircleMembers'
import { offlineDB } from '../utils/OfflineDB'
import { isParentUser } from '../utils/UserHelpers'
import { getSearchProviders } from './searchProviders'
import { readRecents, searchScope } from './searchRecents'

const unwrap = value => (Array.isArray(value) ? value : value?.res || [])
const uniqueBy = (items, getId) => [
  ...new Map(
    items.filter(Boolean).map(item => [String(getId(item)), item]),
  ).values(),
]

export const getSearchScope = profile =>
  searchScope(
    apiClient.getApiURL(),
    profile,
    localStorage.getItem('impersonatedUserId'),
  )

const loadDocuments = async (queryClient, t, token) => {
  const cachedChores = queryClient
    .getQueriesData({ queryKey: ['chores'] })
    .flatMap(([, data]) => unwrap(data))
  const cachedHistory = [
    ...queryClient.getQueriesData({ queryKey: ['choresHistory'] }),
    ...queryClient.getQueriesData({ queryKey: ['choreHistory'] }),
  ].flatMap(([, data]) => unwrap(data))

  const [
    offlineChores,
    offlineHistory,
    offlineProjects,
    offlineLabels,
    offlineMembers,
    offlineProfile,
  ] = await Promise.all([
    offlineDB.getChores(true).catch(() => []),
    offlineDB.getHistoryByDays(365).catch(() => []),
    offlineDB.getKV('projects').catch(() => []),
    offlineDB.getKV('labels').catch(() => []),
    offlineDB.getKV('circle_members').catch(() => []),
    offlineDB.getKV('user_profile').catch(() => null),
  ])

  const projects = uniqueBy(
    unwrap(queryClient.getQueryData(['projects']) ?? offlineProjects),
    item => item.id,
  )
  const labels = uniqueBy(
    unwrap(queryClient.getQueryData(['labels']) ?? offlineLabels),
    item => item.id,
  )
  const members = uniqueBy(
    activeCircleMembers(
      unwrap(queryClient.getQueryData(['allCircleMembers']) ?? offlineMembers),
    ),
    item => item.userId,
  )
  const chores = uniqueBy(
    [
      ...unwrap(queryClient.getQueryData(['archivedChores'])),
      ...cachedChores,
      ...unwrap(offlineChores),
    ],
    item => item.id,
  )
  const history = uniqueBy(
    [...cachedHistory, ...unwrap(offlineHistory)],
    item => item.id,
  )
  const profile =
    queryClient.getQueryData(['userProfile', token]) || offlineProfile
  const scope = getSearchScope(profile)
  const sources = {
    chores,
    history,
    projects,
    labels,
    members,
    isParent: isParentUser(profile),
    hasAway: Array.isArray(queryClient.getQueryData(['away'])),
    t,
    choresById: new Map(chores.map(item => [String(item.id), item])),
    projectsById: new Map(projects.map(item => [String(item.id), item])),
    membersById: new Map(members.map(item => [String(item.userId), item])),
  }

  const nextDocuments = getSearchProviders().flatMap(provider => {
    try {
      return provider.getDocuments(sources) || []
    } catch (error) {
      console.warn(`Search provider ${provider.id} failed`, error)
      return []
    }
  })
  return { documents: nextDocuments, scope, recents: readRecents(scope) }
}

const empty = { documents: [], scope: null, recents: [] }

// Both presentations own one snapshot for their lifetime. A late read from
// an unmounted search must never overwrite a subsequent search.
export const useSearchDocuments = () => {
  const queryClient = useQueryClient()
  const { t } = useTranslation('settings')
  const [snapshot, setSnapshot] = useState(null)
  const token = localStorage.getItem('token')
  useEffect(() => {
    let cancelled = false
    // Let a mount that React immediately cleans up in Strict Mode cancel
    // before starting any database reads.
    queueMicrotask(async () => {
      if (cancelled) return
      try {
        const data = token ? await loadDocuments(queryClient, t, token) : empty
        if (!cancelled && localStorage.getItem('token') === token)
          setSnapshot({ token, data })
      } catch (error) {
        console.warn('Could not load search documents', error)
        if (!cancelled) setSnapshot({ token, data: empty })
      }
    })
    return () => {
      cancelled = true
    }
  }, [queryClient, t, token])
  const data = snapshot?.token === token ? snapshot.data : null
  return { ...(data || empty), isLoading: !data }
}
