import { DescriptionOutlined, RedeemOutlined } from '@mui/icons-material'
import {
  Alert,
  Box,
  FormControl,
  FormLabel,
  Input,
  Stack,
  Switch,
  Textarea,
  Typography,
} from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../components/common/ModalActions'
import NumberInput from '../../../components/common/NumberInput'
import { useResponsiveModal } from '../../../hooks/useResponsiveModal.js'
import { useNotification } from '../../../service/NotificationProvider.jsx'
import { CreateReward, UpdateReward } from '../../../utils/Fetcher'
import EditorSection from '../../ChoreEdit/EditorSection'

function RewardModal({ isOpen, onClose, reward }) {
  const { t } = useTranslation('rewards')
  const { ResponsiveModal } = useResponsiveModal()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [pointsCost, setPointsCost] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [autoApprove, setAutoApprove] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const queryClient = useQueryClient()
  const { showError } = useNotification()

  useEffect(() => {
    if (!isOpen) return
    if (reward) {
      setName(reward.name)
      setDescription(reward.description || '')
      setPointsCost(String(reward.pointsCost))
      setIsActive(reward.isActive)
      setAutoApprove(Boolean(reward.autoApprove))
    } else {
      setName('')
      setDescription('')
      setPointsCost('')
      setIsActive(true)
      setAutoApprove(false)
    }
    setError('')
  }, [reward, isOpen])

  const validate = () => {
    if (!name.trim()) {
      setError(t('modal.errorEmptyName'))
      return false
    }
    const cost = Number(pointsCost)
    if (!Number.isFinite(cost) || cost <= 0) {
      setError(t('modal.errorInvalidCost'))
      return false
    }
    return true
  }

  const handleSubmit = e => {
    e.preventDefault()

    if (!validate()) return

    const payload = {
      name,
      description,
      pointsCost: Number(pointsCost),
      isActive,
      autoApprove,
    }

    setIsSubmitting(true)
    const save = reward?.id
      ? UpdateReward(reward.id, payload)
      : CreateReward(payload)

    save
      .then(res => {
        if (res?.error) {
          setError(res.error)
        } else {
          queryClient.invalidateQueries('rewards')
          onClose()
        }
      })
      .catch(() => {
        showError({
          title: t('modal.saveFailedTitle'),
          message: t('modal.saveFailedMessage'),
        })
      })
      .finally(() => setIsSubmitting(false))
  }

  const handleClose = () => {
    if (!isSubmitting) onClose()
  }

  return (
    <ResponsiveModal
      open={isOpen}
      onClose={handleClose}
      size='lg'
      fullWidth={true}
      title={reward ? t('modal.editTitle') : t('modal.addTitle')}
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
      footer={
        <ModalActions
          secondary={{
            label: t('common:cancel'),
            onClick: handleClose,
            disabled: isSubmitting,
          }}
          primary={{
            label: reward ? t('modal.saveChanges') : t('modal.addReward'),
            type: 'submit',
            form: 'reward-form',
            loading: isSubmitting,
            disabled: !name.trim() || isSubmitting,
          }}
        />
      }
    >
      <form onSubmit={handleSubmit} id='reward-form'>
        <Stack spacing={3}>
          <FormControl required>
            <FormLabel>{t('modal.name')}</FormLabel>
            <Input
              value={name}
              onChange={e => {
                setName(e.target.value)
                setError('')
              }}
              autoFocus
              disabled={isSubmitting}
              sx={{ minHeight: 48, borderRadius: 'md', fontSize: 'lg' }}
            />
          </FormControl>

          <Box>
            <EditorSection
              title={t('modal.description')}
              icon={DescriptionOutlined}
              section='reward-description'
              collapsible
              defaultOpen
              summary={description}
            >
              <FormControl>
                <Textarea
                  aria-label={t('modal.description')}
                  minRows={2}
                  maxRows={4}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  disabled={isSubmitting}
                />
              </FormControl>
            </EditorSection>
            <EditorSection
              title={t('modal.pointsCost')}
              icon={RedeemOutlined}
              section='reward-settings'
              collapsible
              defaultOpen
              summary={t('pointsCost', { count: Number(pointsCost) || 0 })}
              sx={{ borderBottom: 0 }}
            >
              <Stack spacing={2}>
                <FormControl required>
                  <FormLabel>{t('modal.pointsCost')}</FormLabel>
                  <NumberInput
                    value={pointsCost}
                    min={1}
                    integer={false}
                    onValueChange={value => {
                      setPointsCost(value)
                      setError('')
                    }}
                    disabled={isSubmitting}
                    sx={{ minHeight: 48, borderRadius: 'md', fontSize: 'lg' }}
                  />
                </FormControl>

                <FormControl
                  orientation='horizontal'
                  sx={{ justifyContent: 'space-between' }}
                >
                  <FormLabel>{t('modal.active')}</FormLabel>
                  <Switch
                    checked={isActive}
                    onChange={e => setIsActive(e.target.checked)}
                    disabled={isSubmitting}
                  />
                </FormControl>

                <FormControl
                  orientation='horizontal'
                  sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <Box sx={{ pr: 2 }}>
                    <FormLabel>{t('modal.autoApprove')}</FormLabel>
                    <Typography level='body-xs' sx={{ color: 'text.tertiary' }}>
                      {t('modal.autoApproveDescription')}
                    </Typography>
                  </Box>
                  <Switch
                    checked={autoApprove}
                    onChange={e => setAutoApprove(e.target.checked)}
                    disabled={isSubmitting}
                  />
                </FormControl>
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

export default RewardModal
