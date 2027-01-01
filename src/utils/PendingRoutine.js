// A marketing link (/templates?routine=<id>) is often opened signed out, so the
// choice has to survive login, signup, onboarding and OAuth's full page reload.
// Only catalog IDs are ever stored or returned. Nothing here creates tasks: it
// only decides which setup screen to open.
import { taskTemplates } from '../data/taskTemplates.js'

const KEY = 'pending_routine'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

export const isRoutineId = id => taskTemplates.some(item => item.id === id)

export const routinePath = id => `/templates?routine=${encodeURIComponent(id)}`

export const clearPendingRoutine = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Storage is unavailable, so nothing was saved either.
  }
}

// The latest link wins: an unknown ID also drops an older choice.
export const setPendingRoutine = (id, now = Date.now()) => {
  if (!isRoutineId(id)) return clearPendingRoutine()
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, savedAt: now }))
  } catch {
    // Without storage the visitor can open the link again after signing in.
  }
}

export const getPendingRoutine = (now = Date.now()) => {
  try {
    const { id, savedAt } = JSON.parse(localStorage.getItem(KEY)) ?? {}
    return now - savedAt < MAX_AGE_MS && isRoutineId(id) ? id : null
  } catch {
    return null
  }
}
