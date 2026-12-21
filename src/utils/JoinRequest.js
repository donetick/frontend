// The invite code of a circle this new user has asked to join and is waiting
// to be let into. Approval can take hours, so it has to outlive the app being
// closed: useOnboardingGate brings the user back to the waiting screen.
const JOIN_REQUEST_KEY = 'pending_join_request'

export const JOIN_STATUS = {
  APPROVED: 'approved',
  DECLINED: 'declined',
  PENDING: 'pending',
}

export const setJoinRequest = code => {
  try {
    localStorage.setItem(JOIN_REQUEST_KEY, code)
  } catch {
    // The waiting screen also gets the code through router state.
  }
}

export const getJoinRequest = () => {
  try {
    return localStorage.getItem(JOIN_REQUEST_KEY)
  } catch {
    return null
  }
}

export const clearJoinRequest = () => {
  try {
    localStorage.removeItem(JOIN_REQUEST_KEY)
  } catch {
    // Ignore unavailable storage during cleanup.
  }
}

/**
 * Accepts what people actually paste: the bare code, or the whole invite link.
 */
export const parseInviteCode = input => {
  const text = String(input ?? '').trim()
  const match = text.match(/[?&]code=([^&#\s]+)/)
  if (!match) return text
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

/**
 * `GET /circles/` lists circles the user has only asked to join next to the
 * ones they belong to, without telling them apart. The profile's `circleID`
 * moves only once an admin approves, and declining deletes the request.
 */
export const resolveJoinRequest = ({ circles, code, profile }) => {
  const circle = (circles ?? []).find(item => item.invite_code === code)
  if (!circle) return { circleName: null, status: JOIN_STATUS.DECLINED }
  return {
    circleName: circle.name || null,
    status:
      circle.id === profile?.circleID
        ? JOIN_STATUS.APPROVED
        : JOIN_STATUS.PENDING,
  }
}

/** The circle the user is in now, never one they are still waiting on. */
export const findOwnCircle = (circles, profile) =>
  (circles ?? []).find(item => item.id === profile?.circleID) ?? null
