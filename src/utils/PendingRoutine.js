// A marketing link (/templates?routine=<id>) is often opened signed out, so the
// choice has to survive login, signup, onboarding and OAuth's full page reload.
// Only catalog IDs are ever stored or returned. Nothing here creates tasks: it
// only decides which setup screen to open.
import { taskTemplates } from '../data/taskTemplates.js'

const KEY = 'pending_routine'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

const isRoutineId = id => taskTemplates.some(item => item.id === id)

export const clearPendingRoutine = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Storage is unavailable, so nothing was saved either.
  }
}

// An empty ID restores the unavailable-routine notice without persisting
// arbitrary link text. TemplateSetup checks project access after sign-in.
export const setPendingRoutine = (params, now = Date.now()) => {
  const routine = params.get('routine')
  if (routine === null) return
  const id = isRoutineId(routine) ? routine : ''
  const project = params.get('project')
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, project, savedAt: now }))
  } catch {
    // Without storage the visitor can open the link again after signing in.
  }
}

export const getPendingRoutinePath = (now = Date.now()) => {
  try {
    const { id, project, savedAt } = JSON.parse(localStorage.getItem(KEY)) ?? {}
    if (
      !Number.isFinite(savedAt) ||
      now < savedAt ||
      now - savedAt >= MAX_AGE_MS
    )
      return null
    if (id !== '' && !isRoutineId(id)) return null
    const params = new URLSearchParams({ routine: id })
    if (typeof project === 'string' && project) params.set('project', project)
    return `/templates?${params}`
  } catch {
    return null
  }
}
