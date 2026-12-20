import { useQuery } from '@tanstack/react-query'

import { GetThings } from '../../../utils/Fetcher'

export const useThings = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: ['things', 'triggerNames'],
    enabled,
    queryFn: async () => {
      const response = await GetThings()
      if (!response?.ok) throw new Error('Failed to fetch things')
      return (await response.json()).res || []
    },
  })
