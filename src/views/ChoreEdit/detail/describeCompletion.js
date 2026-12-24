/** What finishing a task takes and gives, or null when nothing was set. */
export const describeCompletion = ({ points, requireApproval }, t) => {
  if (points > 0) {
    return t(
      requireApproval
        ? 'taskPage.completion.pointsOnceApproved'
        : 'taskPage.completion.worthPoints',
      { count: points },
    )
  }
  return requireApproval ? t('taskPage.completion.onceApproved') : null
}
