import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useImpersonateUser } from '../contexts/ImpersonateUserContext'
import { networkManager } from '../hooks/NetworkManager'
import { currentAway, getAwayPeople, isAwayNow } from '../utils/Away'
import {
  CreateAway,
  EndAway,
  GetAway,
  PreviewAway,
  UpdateAway,
} from '../utils/Fetcher'
import { offlineDB } from '../utils/OfflineDB'
import { isParentUser } from '../utils/UserHelpers'
import { useChildUsers, useCircleMembers, useUserProfile } from './UserQueries'

const AWAY_KEY = ['away']
const NO_PERIODS = []

/**
 * Everyone's planned and current time away. `null` means this server doesn't
 * have it (404), and nothing about it should show.
 */
export const useAway = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: AWAY_KEY,
    // Falls back to the copy on this device, so it must not pause offline.
    networkMode: 'always',
    refetchOnWindowFocus: true,
    enabled: enabled && Boolean(localStorage.getItem('token')),
    queryFn: async () => {
      try {
        const response = await GetAway()
        if (response.status === 404) {
          offlineDB.saveKV('away', null).catch(() => {})
          return null
        }
        if (!response.ok) throw new Error('Failed to load time away')
        const periods = (await response.json()).res || NO_PERIODS
        offlineDB.saveKV('away', periods).catch(() => {})
        return periods
      } catch (error) {
        const cached = await offlineDB.getKV('away').catch(() => null)
        if (Array.isArray(cached)) return cached
        throw error
      }
    },
  })

/** The same list, ready to ask about one person. */
export const useAwayPeriods = () => {
  const { data } = useAway()
  const periods = currentAway(data)
  return {
    // Unknown counts as no: an entry point must not appear and then vanish.
    isSupported: Array.isArray(data),
    periods,
    /** The period someone is in right now, if any. */
    awayNow: userId =>
      periods.find(period => period.userId === userId && isAwayNow(period)) ??
      null,
  }
}

/** Who "me" is here, and whose time away they may set. */
export const useAwayPeople = () => {
  const { data: profile } = useUserProfile()
  const { data: membersData } = useCircleMembers()
  const { impersonatedUser } = useImpersonateUser()
  const { data: children } = useChildUsers({ enabled: isParentUser(profile) })
  const members = (membersData?.res || []).filter(
    member => member.isActive !== false,
  )
  const people = getAwayPeople({
    childIds: (children || []).map(child => child.id),
    members,
    userId: profile?.id,
  })
  return {
    canSet: userId => people.some(person => person.userId === userId),
    isAlone: members.length < 2,
    /** The signed-in person. Changes are always made as them. */
    meId: profile?.id,
    members,
    people,
    /** Whoever the app is being viewed as. */
    viewedId: impersonatedUser?.userId || profile?.id,
  }
}

// These changes move other people's tasks, so they can't wait in the queue.
const online = async request => {
  if (!networkManager.deviceOnline) throw offlineError()
  try {
    const response = await request()
    return (await response.json()).res
  } catch (error) {
    throw error instanceof TypeError || error?.name === 'AbortError'
      ? offlineError()
      : error
  }
}
const offlineError = () =>
  Object.assign(new Error('Offline'), { isOffline: true })

/** Which message explains a failure, as a key under `away.errors`. */
export const awayErrorKey = error => {
  if (error?.isOffline) return 'offline'
  return (
    { 400: 'dates', 403: 'permission', 404: 'gone', 409: 'exists' }[
      error?.status
    ] ?? 'unknown'
  )
}

export const useAwayPreview = (request, { enabled }) =>
  useQuery({
    queryKey: ['awayPreview', request],
    networkMode: 'always',
    enabled,
    gcTime: 0,
    staleTime: 0,
    // Only a hiccup is worth another try, not a refusal.
    retry: (count, error) => count < 1 && !error.status && !error.isOffline,
    queryFn: () => online(() => PreviewAway(request)),
  })

const useAwayMutation = mutationFn => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Fails at once with a clear message instead of pausing until reconnect.
    networkMode: 'always',
    onSettled: () =>
      Promise.all(
        [AWAY_KEY, ['chores'], ['chore']].map(queryKey =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  })
}

export const useSaveAway = () =>
  useAwayMutation(({ id, ...body }) =>
    online(() => (id ? UpdateAway(id, body) : CreateAway(body))),
  )

export const useEndAway = () => useAwayMutation(id => online(() => EndAway(id)))
