import { Navigate } from 'react-router-dom'

import { getDefaultViewPath } from '../../utils/DefaultViewConfig'
import { getPendingRoutine, routinePath } from '../../utils/PendingRoutine'

/**
 * "/" is not a screen of its own — it forwards to whichever screen the user
 * picked as their default (Home or the task list). Both keep their own URL, so
 * a link to either one always lands where it says it does.
 *
 * Sign-in and onboarding both finish here, so this is also where a routine
 * chosen before signing in is picked back up.
 */
const DefaultViewRoute = () => {
  const routine = localStorage.getItem('token') && getPendingRoutine()
  if (routine)
    return (
      <Navigate
        to={routinePath(routine)}
        state={{ closeTo: getDefaultViewPath() }}
        replace
      />
    )
  return <Navigate to={getDefaultViewPath()} replace />
}

export default DefaultViewRoute
