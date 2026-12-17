export const APPROVAL_MODE = {
  REVIEW: 'review',
  TRUSTED: 'trusted',
  AUTO: 'auto',
}

const APPROVAL_KEY = 'assistantApprovalMode'
const MAX_APPLY_ACTIONS = 50 // /assistant/apply request limit

export const loadApprovalMode = storage => {
  const saved = storage.getItem(APPROVAL_KEY)
  if (Object.values(APPROVAL_MODE).includes(saved)) return saved
  return storage.getItem('assistantTrusted') === 'true'
    ? APPROVAL_MODE.TRUSTED
    : APPROVAL_MODE.REVIEW
}

export const saveApprovalMode = (storage, mode) =>
  storage.setItem(APPROVAL_KEY, mode)

export const isPendingAction = action =>
  action.status === 'proposed' || action.status === 'failed'

// Walk `dependsOn` edges from `id`, in either direction, and return every
// pending action reached (not including `id` itself).
const walkPending = (actions, id, next) => {
  const byId = new Map(actions.map(action => [action.id, action]))
  const seen = new Set()
  const stack = [id]
  while (stack.length) {
    for (const nextId of next(stack.pop(), byId)) {
      if (seen.has(nextId) || nextId === id) continue
      const action = byId.get(nextId)
      if (!action || !isPendingAction(action)) continue
      seen.add(nextId)
      stack.push(nextId)
    }
  }
  return [...seen]
}

/** Pending actions that `id` needs, directly or through others. */
export const pendingPrerequisites = (actions, id) =>
  walkPending(
    actions,
    id,
    (current, byId) => byId.get(current)?.dependsOn ?? [],
  )

/** Pending actions that need `id`, directly or through others. */
export const pendingDependents = (actions, id) =>
  walkPending(actions, id, current =>
    actions
      .filter(action => action.dependsOn?.includes(current))
      .map(action => action.id),
  )

export const autoApprovalIds = (mode, actions) =>
  mode === APPROVAL_MODE.AUTO
    ? actions
        .filter(action => action.status === 'proposed')
        .map(action => action.id)
    : []

// Include only eligible actions and their prerequisites, in proposal order.
// Never bring back a skipped or undone prerequisite to apply another change.
export const withDependencies = (actions, ids) => {
  const byId = new Map(actions.map(action => [action.id, action]))
  const wanted = new Set()
  const visit = (id, branch, path = new Set()) => {
    const action = byId.get(id)
    if (action?.status === 'applied' || branch.has(id)) return true
    if (!action || !isPendingAction(action) || path.has(id)) return false
    path.add(id)
    const ready = (action.dependsOn ?? []).every(dep =>
      visit(dep, branch, path),
    )
    path.delete(id)
    if (ready) branch.add(id)
    return ready
  }
  for (const id of ids) {
    const branch = new Set()
    if (visit(id, branch)) branch.forEach(dep => wanted.add(dep))
  }
  return actions.filter(action => wanted.has(action.id))
}

// /assistant/apply resolves references within a request. Carry over created IDs
// so later requests can resolve prerequisites from earlier chunks or approvals.
export const applyActionBatches = async (actions, batch, apply, onResults) => {
  const refs = Object.fromEntries(
    actions
      .filter(action => action.status === 'applied' && action.createdId)
      .map(action => [action.id, action.createdId]),
  )
  for (let start = 0; start < batch.length; start += MAX_APPLY_ACTIONS) {
    const chunk = batch.slice(start, start + MAX_APPLY_ACTIONS)
    const data = await apply({
      actions: chunk.map(({ args, id, tool }) => ({ id, tool, args })),
      refs: { ...refs },
    })
    const response = new Map(
      (data?.res?.results ?? []).map(result => [result.id, result]),
    )
    const results = new Map(chunk.map(({ id }) => [id, response.get(id)]))
    for (const [id, result] of results) {
      if (result?.ok && result.createdId) refs[id] = result.createdId
    }
    onResults(results)
  }
}
