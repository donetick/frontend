// Older servers may omit isActive. Only an explicit false is a pending request.
export const activeCircleMembers = members =>
  members.filter(member => member.isActive !== false)

export const memberSummary = data => {
  const members = data.res || []
  const res = activeCircleMembers(members)
  return { ...data, res, pendingCount: members.length - res.length }
}
