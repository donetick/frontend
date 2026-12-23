import { Sheet } from '@mui/joy'
import PropTypes from 'prop-types'

import ChoreListView from '../../Chores/ChoreListView'

/**
 * Home renders the same list the task screen renders. ChoreListView owns the
 * rows, swipe actions and action menu, so Home introduces no second task
 * visual and inherits every behaviour change made to the list. `selection` takes
 * ChoreListView's multi-select props; without it, rows can't be selected.
 */
const HomeChoreList = ({
  chores,
  onAction,
  performers,
  selection,
  userProfile,
}) => (
  <Sheet
    variant='outlined'
    sx={{ borderRadius: 'lg', overflow: 'hidden', p: 0 }}
  >
    <ChoreListView
      {...selection}
      chores={chores}
      handleChoreAction={onAction}
      membersData={{ res: performers }}
      showDividers
      userProfile={userProfile}
      viewMode='compact'
    />
  </Sheet>
)

HomeChoreList.propTypes = {
  chores: PropTypes.array.isRequired,
  onAction: PropTypes.func.isRequired,
  performers: PropTypes.array,
  selection: PropTypes.object,
  userProfile: PropTypes.object,
}

export default HomeChoreList
