import * as chrono from 'chrono-node'

import { endWords, findLimits } from './limits.js'
import { findRepeat } from './repeat.js'

/**
 * Everything the parser needs to know about a language. To add one, write a
 * file like this and its repeat rules; the rest of the parser stays the same.
 */
export default {
  // Words that lead into the end of a repeat.
  endWords,
  findLimits,
  findRepeat,
  parseDates: (text, now) => chrono.parse(text, now, { forwardDate: true }),
  pointsWord: 'points?',
  priorityWords: {
    1: ['priority 1', 'high priority', 'urgent', 'asap', 'important'],
    2: ['priority 2', 'medium priority'],
    3: ['priority 3', 'low priority'],
    4: ['priority 4'],
  },
  // Words that lead into a date and leave the title along with it.
  startWords:
    '(?:starting|beginning|begin|commencing|commence)(?:\\s+(?:from|on|in))?|from',
}
