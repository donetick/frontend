import { Add, Search } from '@mui/icons-material'
import { Box, Button, Checkbox, Input, List, ListItem } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { filterLabels, sortLabels } from '../../../../utils/LabelPickerOptions'
import { isSystemLabel } from '../../../../utils/Labels'
import HiddenLabelIndicator from '../../../components/HiddenLabelIndicator'
import { useLabels } from '../../../Labels/LabelQueries'
import LabelModal from '../../../Modals/Inputs/LabelModal'
import FormSheet from './FormSheet'

const SEARCH_FROM = 9

const LabelsSheet = ({ onClose, onSave, task }) => {
  const { i18n, t } = useTranslation(['labels', 'chores'])
  const { data: labels = [] } = useLabels()
  const [selected, setSelected] = useState(
    () => new Set((task.labelsV2 || []).map(label => label.id)),
  )
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)

  // Labels shared by someone else can be on the task without being in the list.
  const known = new Map(
    [...(task.labelsV2 || []), ...labels].map(label => [label.id, label]),
  )
  const options = filterLabels(
    sortLabels([...known.values()], i18n.resolvedLanguage),
    query,
  )

  const toggle = id =>
    setSelected(previous => {
      const next = new Set(previous)
      if (!next.delete(id)) next.add(id)
      return next
    })

  return (
    <>
      <FormSheet
        title={t('chores:choreEdit.labels')}
        onClose={onClose}
        onDone={() => {
          onClose()
          onSave({
            labelsV2: [...known.values()].filter(({ id }) => selected.has(id)),
          })
        }}
      >
        {known.size >= SEARCH_FROM && (
          <Input
            placeholder={t('search.placeholder')}
            startDecorator={<Search />}
            value={query}
            onChange={event => setQuery(event.target.value)}
            slotProps={{ input: { 'aria-label': t('search.placeholder') } }}
            sx={{ mb: 1 }}
          />
        )}
        <List sx={{ p: 0 }}>
          {options.map(label => (
            <ListItem key={label.id} sx={{ minHeight: 44, px: 0 }}>
              <Checkbox
                overlay
                checked={selected.has(label.id)}
                onChange={() => toggle(label.id)}
                label={
                  <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
                    <Box
                      sx={{
                        bgcolor: label.color || 'text.tertiary',
                        borderRadius: '50%',
                        height: 12,
                        width: 12,
                      }}
                    />
                    {label.name}
                    {isSystemLabel(label) && <HiddenLabelIndicator />}
                  </Box>
                }
              />
            </ListItem>
          ))}
        </List>
        <Button
          variant='plain'
          color='neutral'
          startDecorator={<Add />}
          onClick={() => setCreating(true)}
          sx={{ mt: 0.5, mx: -1, px: 1 }}
        >
          {t('picker.createLabel')}
        </Button>
      </FormSheet>
      {creating && (
        <LabelModal isOpen label={null} onClose={() => setCreating(false)} />
      )}
    </>
  )
}

export default LabelsSheet
