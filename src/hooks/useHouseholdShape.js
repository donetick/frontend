import { useCircleMembers } from '../queries/UserQueries'

/**
 * Whether the user is sharing their circle with anyone.
 *
 * Drives which benefits the paywall leads with: a shared household is sold on
 * taking turns and everyone seeing the same list, a solo user on reminders
 * and history. Returns 'unknown' until the members query lands so neither
 * pitch is shown against the wrong setup — callers should treat 'unknown' as
 * "use the neutral copy", not as "solo".
 */
const useHouseholdShape = () => {
  const { data: circleMembers, isLoading } = useCircleMembers()

  if (isLoading || !circleMembers) return 'unknown'
  // The user themselves is always a member, so sharing starts at two.
  return (circleMembers.res?.length ?? 0) > 1 ? 'shared' : 'solo'
}

export default useHouseholdShape
