import { useQuery } from '@tanstack/react-query'

import { getAssistantStatus } from '../utils/Fetcher'
import { useUserProfile } from './UserQueries'

export const ASSISTANT_STATUS_KEY = ['assistantStatus']

/**
 * Whether Ask Donetick exists on this server and for this account. A failed
 * request means "not available": every entry point hides rather than offering
 * a feature that cannot answer.
 */
export const useAssistantStatus = () => {
  const { data: userProfile } = useUserProfile()
  return useQuery({
    queryKey: ASSISTANT_STATUS_KEY,
    queryFn: async () => {
      const data = await getAssistantStatus()
      return data?.res ?? data
    },
    enabled: Boolean(userProfile),
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
}
