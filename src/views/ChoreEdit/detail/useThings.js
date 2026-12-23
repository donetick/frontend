import { useQuery } from '@tanstack/react-query'

import { GetThings } from '../../../utils/Fetcher'

/**
 * `fresh` is for picking one: it has to show Things made a moment ago, and
 * their values as they are now.
 */
export const useThings = ({ enabled = true, fresh = false } = {}) =>
  useQuery({
    queryKey: ['things', 'triggerNames'],
    enabled,
    ...(fresh && { refetchOnMount: 'always' }),
    queryFn: async () => {
      const response = await GetThings()
      if (!response?.ok) throw new Error('Failed to fetch things')
      return (await response.json()).res || []
    },
  })
