import { useMemo } from 'react'

import { NAV_GROUPS } from '../utils/BottomNavConfig'
import { useThings } from '../views/ChoreEdit/detail/useThings'

// Things only matter once a circle tracks something, so the menu lists them
// only then. Before that, the task editor and Settings are the way in.
export const useNavGroups = ({ enabled = true } = {}) => {
  const { data: things } = useThings({
    enabled: enabled && Boolean(localStorage.getItem('token')),
  })
  const hasThings = things?.length > 0

  return useMemo(
    () =>
      NAV_GROUPS.map(group =>
        group.filter(item => item.id !== 'things' || hasThings),
      ),
    [hasThings],
  )
}
