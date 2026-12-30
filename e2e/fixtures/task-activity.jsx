import '../../src/i18n/config'
import '../../src/index.css'
import '../../src/utils/textSelection'

import { Container } from '@mui/joy'
import React from 'react'
import { createRoot } from 'react-dom/client'

import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import Section from '../../src/views/ChoreEdit/detail/Section'
import TaskActivity from '../../src/views/ChoreEdit/detail/TaskActivity'

const notes = [
  '<p>Left the <strong>spare key</strong> by the door.</p>',
  '<p>Watered the herbs.</p><p>Trimmed the basil.</p><p>Repotted the mint.</p><p>Next week, check the <a href="#guide">watering guide</a>.</p>',
  'The filter is clean. I put the spare filters on the top shelf in the laundry room, next to the basket. We have enough for another two months.',
  '<p><br></p>',
  '<p><img alt="Receipt" src="/android-chrome-192x192.png"></p>',
]
const entries = notes.map((note, i) => ({
  completedBy: 1,
  id: i + 1,
  notes: note,
  performedAt: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
  status: 1,
}))

createRoot(document.getElementById('root')).render(
  <LocalizationProvider>
    <ThemeContext>
      <Container maxWidth='sm'>
        <Section title='History'>
          <TaskActivity
            entries={entries}
            performers={[{ displayName: 'Alex', userId: 1 }]}
          />
        </Section>
      </Container>
    </ThemeContext>
  </LocalizationProvider>,
)
