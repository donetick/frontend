const LEGACY_KEY = 'donetick.globalSearch.recents'

export const searchScope = (server, profile, impersonatedId) =>
  profile?.id === undefined || profile.id === null
    ? null
    : JSON.stringify([
        server,
        profile.id,
        profile.circleID ?? profile.circleId,
        impersonatedId,
      ])

// Never use a saved title or route. Resolve IDs against the current account's
// visible documents, including the active archive and permission filters.
export const readRecents = scope => {
  try {
    localStorage.removeItem(LEGACY_KEY)
    if (!scope) return []
    const ids = JSON.parse(localStorage.getItem(`${LEGACY_KEY}:${scope}`))
    return Array.isArray(ids)
      ? ids.filter(id => typeof id === 'string').slice(0, 6)
      : []
  } catch {
    return []
  }
}

export const writeRecents = (scope, ids) => {
  if (!scope) return
  try {
    const key = `${LEGACY_KEY}:${scope}`
    if (ids.length) localStorage.setItem(key, JSON.stringify(ids.slice(0, 6)))
    else localStorage.removeItem(key)
  } catch {
    // Storage may be unavailable. Opening a result must still work.
  }
}
