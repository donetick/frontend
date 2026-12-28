import { Box } from '@mui/joy'
import PropTypes from 'prop-types'

import ActivityRow from '../../History/ActivityRow'

/** The last few things that happened, with the notes people left. */
const TaskActivity = ({ entries, performers }) => (
  <Box component='ol' sx={{ m: 0, p: 0 }}>
    {entries.map(entry => (
      <ActivityRow
        key={entry.id}
        entry={entry}
        variant='task'
        person={performers.find(p => p.userId === entry.completedBy)}
      />
    ))}
  </Box>
)
TaskActivity.propTypes = {
  entries: PropTypes.array.isRequired,
  performers: PropTypes.array.isRequired,
}

export default TaskActivity
