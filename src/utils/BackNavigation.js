// React Router's index counts entries within the app. history.length also
// includes other sites and forward entries, and a replace can change the key
// even when we're still on the first entry.
export const hasAppHistory = () => window.history.state?.idx > 0

export const navigateBack = (navigate, fallback = '/chores') => {
  if (hasAppHistory()) navigate(-1)
  else navigate(fallback, { replace: true })
}

const roots = ['/', '/home', '/today', '/upcoming', '/chores', '/more']

// A null parent means this is an entry point. On desktop the settings index
// redirects to profile, so it can't serve as a Back destination there.
export const backParent = ({ pathname, search, state }, desktop) => {
  const path = pathname.replace(/\/$/, '') || '/'
  if (path === '/chores') {
    const params = new URLSearchParams(search)
    if (params.get('project')) return '/projects'
    if (params.get('filterId') || params.get('filter_id')) return '/'
  }
  if (roots.includes(path) && !state?.fromSearch) return null
  if (!desktop && path.startsWith('/settings/')) return '/settings'
  if (path.startsWith('/things/')) return '/things'
  if (path.startsWith('/labels/')) return '/labels'
  const task = path.match(/^(\/chores\/\d+)\/(edit|history|timer)$/)
  return task?.[1] ?? '/chores'
}
