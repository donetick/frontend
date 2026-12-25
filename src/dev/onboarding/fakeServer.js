/**
 * Stands in for the backend inside the onboarding preview. Tasks live in
 * memory, so what is added on one screen shows up on the next, and all of it
 * is gone when the preview reloads.
 */

const USER = {
  id: 1,
  circleID: 1,
  displayName: 'Mo',
  username: 'preview',
  created_at: new Date().toISOString(),
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const dueIn = (days, hour = 18) => {
  const due = new Date()
  due.setDate(due.getDate() + days)
  due.setHours(hour, 0, 0, 0)
  return due.toISOString()
}

const SAMPLE_TASKS = [
  { name: 'Ten-minute tidy-up', frequencyType: 'daily', days: 0 },
  {
    name: 'Take out the trash and recycling',
    frequencyType: 'weekly',
    days: 1,
  },
  { name: 'Vacuum the floors', frequencyType: 'weekly', days: 3 },
  { name: 'Clean the dishwasher filter', frequencyType: 'monthly', days: 12 },
].map(({ days, ...task }, index) => ({
  ...task,
  id: index + 1,
  assignees: [{ userId: USER.id }],
  assignedTo: USER.id,
  createdBy: USER.id,
  frequency: 1,
  frequencyMetadata: {},
  isActive: true,
  nextDueDate: dueIn(days),
}))

export const createFakeServer = ({ account, server }) => {
  const isOfficial = server === 'official'
  let tasks = account?.hasTasks ? [...SAMPLE_TASKS] : []
  const circles = [
    { id: 1, name: "Mo's circle", invite_code: 'MO1234', userRole: 'admin' },
  ]
  const requestJoin = code =>
    circles.push({ id: 2, name: 'Maple Street', invite_code: code })
  if (account?.joinRequest === 'pending') requestJoin('PREVIEW')

  const session = () => ({
    token: 'preview',
    access_token: 'preview',
    expire: dueIn(30),
    access_token_expiry: dueIn(30),
    refresh_token: 'preview',
    refresh_token_expiry: dueIn(60),
  })

  return (url, { body, method = 'GET' } = {}) => {
    const { pathname, searchParams } = new URL(url, window.location.origin)
    const path = pathname.replace(/^.*\/api\/v1/, '').replace(/\/$/, '')

    if (path === '/resource') {
      return json({
        api_version: 'preview',
        ...(!isOfficial && { bridge_enabled: false }),
      })
    }
    if (path === '/auth' && method === 'POST') return json({}, 201)
    if (path.startsWith('/auth')) return json(session())
    if (path === '/users/profile') return json({ res: USER })
    if (path === '/circles') return json({ res: circles })
    if (path === '/circles/members') {
      return json({ res: [{ userId: USER.id, role: 'admin', ...USER }] })
    }
    if (path === '/circles/join') {
      requestJoin(searchParams.get('invite_code'))
      return json({ res: 'ok' })
    }
    if (path === '/chores' && method === 'POST') {
      const id = tasks.length + 100
      tasks.push({ ...JSON.parse(body), id, createdBy: USER.id })
      return json({ res: id })
    }
    if (path === '/chores') return json({ res: tasks })
    return json({ res: [] })
  }
}
