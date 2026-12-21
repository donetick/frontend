import { TuneOutlined } from '@mui/icons-material'
import {
  Alert,
  Box,
  FormControl,
  FormLabel,
  Input,
  Option,
  Select,
  Stack,
  Textarea,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../components/common/ModalActions'
import NumberInput from '../../../components/common/NumberInput'
import { useResponsiveModal } from '../../../hooks/useResponsiveModal'
import EditorSection from '../../ChoreEdit/EditorSection'

function CreateThingModal({ currentThing, isOpen, onClose, onSave }) {
  const { t } = useTranslation('things')
  const { ResponsiveModal } = useResponsiveModal()

  const [name, setName] = useState('')
  const [type, setType] = useState('number')
  const [state, setState] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    if (currentThing) {
      setName(currentThing.name || '')
      setType(currentThing.type || 'number')
      setState(currentThing.state ?? '')
    } else {
      setName('')
      setType('number')
      setState('')
    }
    setError('')
  }, [currentThing, isOpen])

  useEffect(() => {
    if (type === 'boolean') {
      if (state !== 'true' && state !== 'false') {
        setState('false')
      }
    } else if (type === 'number') {
      if (isNaN(state)) {
        setState(0)
      }
    }
  }, [type, state])

  const isValid = () => {
    if (!name || name.trim() === '') {
      setError(t('errName'))
      return false
    }

    if (type === 'number' && isNaN(state)) {
      setError(t('errStateNumber'))
      return false
    }
    if (type === 'boolean' && !['true', 'false'].includes(state)) {
      setError(t('errStateBool'))
      return false
    }
    if ((type === 'text' && !state) || String(state ?? '').trim() === '') {
      setError(t('errStateRequired'))
      return false
    }

    return true
  }

  const handleSubmit = e => {
    e.preventDefault()

    if (!isValid()) return

    onSave({
      name,
      type,
      id: currentThing?.id,
      state: state === '' ? null : String(state),
    })
    onClose()
  }

  return (
    <ResponsiveModal
      open={isOpen}
      onClose={onClose}
      size='md'
      fullWidth={true}
      title={currentThing?.id ? t('editThingTitle') : t('createThingTitle')}
      footer={
        <ModalActions
          secondary={{ label: t('common:cancel'), onClick: onClose }}
          primary={{
            label: currentThing?.id ? t('update') : t('create'),
            type: 'submit',
            form: 'thing-form',
            disabled: !name.trim(),
          }}
        />
      }
    >
      <form onSubmit={handleSubmit} id='thing-form'>
        <Stack spacing={3}>
          <FormControl required>
            <FormLabel>{t('name')}</FormLabel>
            <Input
              placeholder={t('namePlaceholder')}
              value={name}
              onChange={e => {
                setName(e.target.value)
                setError('')
              }}
              autoFocus
              sx={{ minHeight: 48, borderRadius: 'md', fontSize: 'lg' }}
            />
          </FormControl>

          <Box>
            <EditorSection
              title={t('type')}
              icon={TuneOutlined}
              section='thing-type'
              collapsible
              defaultOpen
              summary={t(`types.${type}`)}
              sx={{ borderBottom: 0 }}
            >
              <Stack spacing={2}>
                <FormControl>
                  <FormLabel>{t('type')}</FormLabel>
                  <Select value={type} onChange={(_, value) => setType(value)}>
                    {['text', 'number', 'boolean'].map(type => (
                      <Option value={type} key={type}>
                        {t(`types.${type}`)}
                      </Option>
                    ))}
                  </Select>
                </FormControl>

                {type === 'text' && (
                  <FormControl>
                    <FormLabel>{t('value')}</FormLabel>
                    <Input
                      placeholder={t('valuePlaceholder')}
                      value={state || ''}
                      onChange={e => {
                        setState(e.target.value)
                        setError('')
                      }}
                      sx={{ minHeight: 48, borderRadius: 'md', fontSize: 'lg' }}
                    />
                  </FormControl>
                )}
                {type === 'number' && (
                  <FormControl>
                    <FormLabel>{t('value')}</FormLabel>
                    <NumberInput
                      placeholder={t('valuePlaceholder')}
                      value={state ?? ''}
                      allowEmpty
                      emptyValue=''
                      integer={false}
                      onValueChange={value => {
                        setState(value)
                        setError('')
                      }}
                      sx={{ minHeight: 48, borderRadius: 'md', fontSize: 'lg' }}
                    />
                  </FormControl>
                )}
                {type === 'boolean' && (
                  <FormControl>
                    <FormLabel>{t('value')}</FormLabel>
                    <Select
                      value={state}
                      onChange={(_, value) => {
                        setState(value)
                        setError('')
                      }}
                    >
                      <Option value='true'>{t('boolTrue')}</Option>
                      <Option value='false'>{t('boolFalse')}</Option>
                    </Select>
                  </FormControl>
                )}
              </Stack>
            </EditorSection>
          </Box>

          {error && (
            <Alert color='danger' size='sm'>
              {error}
            </Alert>
          )}
        </Stack>
      </form>
    </ResponsiveModal>
  )
}
export default CreateThingModal
