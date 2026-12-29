import { useQuery, useQueryClient } from '@tanstack/react-query'

import { memberSummary } from '../utils/CircleMembers'
import {
  GetAllCircleMembers,
  GetAllUsers,
  GetChildUsers,
  GetDeviceTokens,
  GetNotificationPreferences,
  GetUserProfile,
} from '../utils/Fetcher'
import { offlineDB } from '../utils/OfflineDB'
import { cacheEventPreferences } from '../views/Chores/LocalNotificationScheduler'

// Helper to check if we have a valid token
const isTokenValid = () => {
  const token = localStorage.getItem('token')
  if (!token) return false

  const expiry = localStorage.getItem('token_expiry')
  if (!expiry) return true // No expiry set, assume valid

  return new Date() < new Date(expiry)
}

export const useAllUsers = () => {
  return useQuery({
    queryKey: ['allUsers'],
    queryFn: GetAllUsers,
  })
}

export const useCircleMembers = ({ watchAdminId } = {}) => {
  const queryClient = useQueryClient()
  const token = localStorage.getItem('token')

  const { data, error, isLoading } = useQuery({
    queryKey: ['allCircleMembers'],
    select: memberSummary,
    refetchOnWindowFocus: Boolean(watchAdminId),
    ...(watchAdminId && {
      staleTime: 15000,
      refetchInterval: query =>
        query.state.data?.res?.some(
          member => member.userId === watchAdminId && member.role === 'admin',
        )
          ? 60000
          : false,
    }),
    queryFn: async () => {
      try {
        const result = await GetAllCircleMembers()
        // Cache for offline use
        if (result?.res) {
          offlineDB.saveKV('circle_members', result.res).catch(() => {})
        }
        return result
      } catch {
        const cached = await offlineDB.getKV('circle_members')
        if (cached) return { res: cached }
        return { res: [] }
      }
    },
    // NavBar's avatar mounts this on every route, including the signed-out
    // ones. Without the gate the 401 tips ApiClient into a forced logout that
    // hard-navigates to /login — which is what used to eat circle invites.
    enabled: !!token,
  })

  const handleRefetch = () => {
    queryClient.invalidateQueries({ queryKey: ['allCircleMembers'] })
  }

  return { data, error, isLoading, handleRefetch }
}

export const useUserProfile = ({ enabled = true } = {}) => {
  const queryClient = useQueryClient()
  const token = localStorage.getItem('token')

  const { data, error, isLoading } = useQuery({
    queryKey: ['userProfile', token],
    networkMode: 'always',
    queryFn: async () => {
      if (!token) {
        return null
      }

      try {
        const resp = await GetUserProfile()
        const result = await resp.json()
        // if we got 403 then user probably deleted their account and token is still valid. navigate to login
        if (result?.res) {
          await offlineDB.saveKV('user_profile', result.res)
        }
        return result.res || null
      } catch {
        // API unreachable — only serve cached profile for authenticated sessions.
        const cached = await offlineDB.getKV('user_profile')
        if (cached) return cached
        throw new Error(
          'Unable to load your profile. Connect to the server and retry.',
        )
      }
    },
    staleTime: 30 * 60 * 1000,
    enabled: enabled && !!token,
  })
  return {
    data,
    error,
    isLoading,
    refetch: () => queryClient.invalidateQueries({ queryKey: ['userProfile'] }),
  }
}

export const useDeviceTokens = ({ enabled = true, staleTime = 0 } = {}) => {
  const queryClient = useQueryClient()

  const { data, error, isLoading } = useQuery({
    queryKey: ['deviceTokens'],
    enabled,
    queryFn: async () => {
      if (!isTokenValid()) {
        return null
      }
      const resp = await GetDeviceTokens(true) // Only get active devices
      if (!resp.ok) throw new Error('Could not load registered devices')
      const result = await resp.json()
      return result.res || []
    },
    staleTime,
    gcTime: 10 * 60 * 1000, // 10 minutes
  })

  return {
    data,
    error,
    isLoading,
    refetch: () =>
      queryClient.invalidateQueries({ queryKey: ['deviceTokens'] }),
  }
}

export const useNotificationPreferences = ({ enabled = true } = {}) => {
  const queryClient = useQueryClient()

  const { data, error, isLoading } = useQuery({
    queryKey: ['notificationPreferences'],
    enabled,
    queryFn: async () => {
      if (!isTokenValid()) {
        return null
      }
      const resp = await GetNotificationPreferences()
      const preference = await resp.json()
      // Mirror the resolved event map for the local notification scheduler,
      // which runs outside React and has to work on a cold, offline launch.
      await cacheEventPreferences(preference?.effective)
      return preference
    },
  })

  return {
    data,
    error,
    isLoading,
    refetch: () =>
      queryClient.invalidateQueries({ queryKey: ['notificationPreferences'] }),
  }
}

export const useChildUsers = ({ enabled = true } = {}) => {
  const queryClient = useQueryClient()

  const { data, error, isLoading } = useQuery({
    queryKey: ['childUsers'],
    enabled,
    queryFn: async () => {
      if (!isTokenValid()) {
        return null
      }
      const resp = await GetChildUsers()
      const result = await resp.json()
      return result.res || []
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  })

  return {
    data,
    error,
    isLoading,
    refetch: () => queryClient.invalidateQueries({ queryKey: ['childUsers'] }),
  }
}
