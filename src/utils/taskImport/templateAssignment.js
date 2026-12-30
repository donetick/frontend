import {
  reconcileRotationOrder,
  rotateToCurrent,
} from '../AssignmentRotation.js'

// All copies of the same row start with the person shown in the preview.
// The order stays the same for every task. Only the first holder changes.
export function templateAssignments(rows, target, spread) {
  const { assignStrategy, assignedTo, assignees, assignmentRotation } = target
  const takingTurns = assignStrategy === 'round_robin' && assignees.length > 1
  const order = takingTurns
    ? rotateToCurrent(
        reconcileRotationOrder(assignmentRotation?.order, assignees),
        assignedTo,
      )
    : []
  const rotation = takingTurns
    ? { mode: 'default', ...assignmentRotation, order }
    : assignmentRotation
  return new Map(
    rows
      .filter(row => row.checked)
      .map(({ id }, index) => [
        id,
        {
          assignees,
          assignedTo:
            takingTurns && spread ? order[index % order.length] : assignedTo,
          assignmentRotation: rotation,
          assignStrategy,
        },
      ]),
  )
}
