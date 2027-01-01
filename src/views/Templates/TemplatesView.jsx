import PropTypes from 'prop-types'
import { useEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { TEMPLATE_ENTRY_POINT } from '../../data/taskTemplates'
import { navigateBack } from '../../utils/BackNavigation'
import {
  clearPendingRoutine,
  setPendingRoutine,
} from '../../utils/PendingRoutine'
import TemplateLibraryModal from '../components/TemplateLibraryModal'

const ENTRY_POINTS = Object.values(TEMPLATE_ENTRY_POINT)

// Saves the choice before leaving, in that order.
const SignInFirst = ({ routine }) => {
  const navigate = useNavigate()
  useEffect(() => {
    setPendingRoutine(routine)
    navigate('/login', { replace: true })
  }, [routine, navigate])
  return null
}

SignInFirst.propTypes = { routine: PropTypes.string.isRequired }

/**
 * The library's addressable home.
 *
 * It renders the same modal the in-app surfaces open rather than a separate
 * page layout, so there is one implementation of the flow to maintain. The
 * route exists for what a route gives that modal state cannot: a link that
 * survives a refresh, can be sent in a support reply or release note, and can
 * carry a pre-filtered view.
 *
 * Query parameters:
 *   q        seeds the search box
 *   category seeds the category filter (ignored unless it names a real one)
 *   project  preselects the project tasks are added to
 *   from     which surface linked here, for entry-point attribution
 *   routine  opens that routine's setup; nothing is created until confirmed
 *
 * A signed-out visitor with `routine` signs in first and is brought back by
 * DefaultViewRoute.
 */
const TemplatesView = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const routine = searchParams.get('routine')
  const isSignedOut = routine !== null && !localStorage.getItem('token')
  // Arriving signed in settles any earlier saved choice.
  useEffect(() => {
    if (!isSignedOut) clearPendingRoutine()
  }, [isSignedOut])

  const from = searchParams.get('from')
  const entryPoint = ENTRY_POINTS.includes(from)
    ? from
    : TEMPLATE_ENTRY_POINT.DIRECT_LINK

  // Screens that replace themselves on the way here name a `closeTo` instead.
  const close = () => {
    if (location.state?.closeTo)
      navigate(location.state.closeTo, { replace: true })
    else navigateBack(navigate)
  }

  if (isSignedOut) return <SignInFirst routine={routine} />

  return (
    <TemplateLibraryModal
      key={routine}
      initialRoutineId={routine}
      onClose={close}
      onViewTasks={projectId =>
        navigate(`/chores?project=${encodeURIComponent(projectId)}`, {
          replace: true,
        })
      }
      entryPoint={entryPoint}
      initialProjectId={searchParams.get('project') ?? undefined}
      initialQuery={searchParams.get('q') ?? ''}
      initialCategory={searchParams.get('category') ?? 'all'}
    />
  )
}

export default TemplatesView
