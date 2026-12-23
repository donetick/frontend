import { Modal, ModalClose, ModalDialog } from '@mui/joy'
import { useEffect, useState } from 'react'

import { track } from '../../analytics'
import { getFeedbackState } from '../../service/FeedbackService'
import {
  clearAcquisitionSurveyPending,
  isAcquisitionSurveyPending,
  TASK_COMPLETED_EVENT,
} from '../../utils/Onboarding'
import { AcquisitionSurvey } from '../Onboarding/HeardAboutView'

// Long enough for the completion's own feedback (animation, toast) to land
// before a question covers it.
const OPEN_DELAY_MS = 1500

/**
 * Asks a new signup where they heard about Donetick once they have completed a
 * task, not between signup and their first task. Mount next to the main task
 * list. Shown at most once: answering, skipping and closing all clear it.
 */
const AcquisitionSurveyPrompt = () => {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!isAcquisitionSurveyPending()) return undefined

    let timer = null
    let cancelled = false
    const show = () => {
      if (cancelled || timer || !isAcquisitionSurveyPending()) return
      timer = setTimeout(() => {
        if (cancelled) return
        track('onboarding_step_viewed', { step: 'heard_about' })
        setOpen(true)
      }, OPEN_DELAY_MS)
    }

    // A completion made elsewhere (task page, widget, an earlier session).
    getFeedbackState()
      .then(state => {
        if (state?.completions > 0) show()
      })
      .catch(() => {})

    window.addEventListener(TASK_COMPLETED_EVENT, show)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      window.removeEventListener(TASK_COMPLETED_EVENT, show)
    }
  }, [])

  const close = () => {
    clearAcquisitionSurveyPending()
    setOpen(false)
  }

  if (!open) return null

  return (
    <Modal open onClose={close}>
      <ModalDialog
        layout='center'
        sx={{ width: 'min(440px, calc(100vw - 32px))', p: 3, pt: 4 }}
      >
        <ModalClose />
        <AcquisitionSurvey onDone={close} />
      </ModalDialog>
    </Modal>
  )
}

export default AcquisitionSurveyPrompt
