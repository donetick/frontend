import { Box, FormHelperText, Textarea, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// The heading is the edit target: tap it, type, Enter or tap away to save,
// Esc to cancel. `value` is the raw name (it can contain a link the heading
// itself hides), `children` is what the heading shows.
const EditableTitle = ({ children, level, onSave, value }) => {
  const { t } = useTranslation('chores')
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const editing = draft !== null
  const empty = editing && draft.trim() === ''

  const finish = async () => {
    if (!editing || saving) return
    const next = draft.trim()
    if (next === '') return
    if (next === value) {
      setDraft(null)
      return
    }
    setSaving(true)
    const saved = await onSave(next)
    setSaving(false)
    if (saved) setDraft(null)
  }

  if (!editing) {
    return (
      <Typography
        level={level}
        component='h1'
        sx={{ minWidth: 0, overflowWrap: 'anywhere', textWrap: 'balance' }}
      >
        {onSave ? (
          <Box
            component='button'
            type='button'
            aria-label={t('choreView.editTitle')}
            title={t('choreView.editTitle')}
            onClick={() => setDraft(value)}
            sx={{
              background: 'none',
              border: 0,
              borderRadius: 'sm',
              color: 'inherit',
              cursor: 'text',
              font: 'inherit',
              letterSpacing: 'inherit',
              m: 0,
              p: 0,
              textAlign: 'start',
              textWrap: 'inherit',
              width: '100%',
              '&:hover': { bgcolor: 'background.level1' },
            }}
          >
            {children}
          </Box>
        ) : (
          children
        )}
      </Typography>
    )
  }

  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Textarea
        autoFocus
        error={empty}
        minRows={1}
        maxRows={6}
        disabled={saving}
        value={draft}
        placeholder={t('choreView.titlePlaceholder')}
        slotProps={{ textarea: { 'aria-label': t('choreView.editTitle') } }}
        onChange={event => setDraft(event.target.value.replace(/\n/g, ' '))}
        onFocus={event => event.target.select()}
        onBlur={() => (empty ? setDraft(null) : finish())}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            finish()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            setDraft(null)
          }
        }}
        sx={{ fontSize: 'xl', fontWeight: 'lg' }}
      />
      {empty && (
        <FormHelperText sx={{ color: 'danger.plainColor' }}>
          {t('choreView.titleRequired')}
        </FormHelperText>
      )}
    </Box>
  )
}

export default EditableTitle
