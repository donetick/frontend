import moment from 'moment'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDocumentScanner } from '../../../hooks/useDocumentScanner'
import { localAIService } from '../../../service/LocalAIService'

const SYSTEM_PROMPT = `You are helping create tasks for a household task management app.

Given OCR text extracted from a photo, identify the most useful task a person should add to their task list.

The task title should always start with an action verb when possible.

Examples:

Bill -> "Pay water bill"
Appointment -> "Attend eye doctor appointment"
Invitation -> "RSVP for wedding"
Renewal Notice -> "Renew vehicle registration"
Package Notice -> "Pick up package"
School Form -> "Complete school permission form"

Action Priority Rules:

1. Payments and bills
2. Deadlines and renewals
3. Appointments
4. Required forms
5. Informational actions (view, read, review)

Rules:

Generate at most one task.
Focus on the most important action.
Extract due dates and deadlines.
Use appointment dates as due dates when appropriate.
Write dueDate as YYYY-MM-DD. If the text gives no year, use the next time that date occurs after today.
Do not invent information.
If the content contains no actionable item, return null values.
Include any important ID or URL or instructions in the description.
Titles must be specific and useful at a glance.
Include the organization, provider, event, or subject when available.
Avoid generic document names.
Return valid JSON only.

Output:

{
  "taskName": string | null,
  "description": string | null,
  "dueDate": "YYYY-MM-DD" | null,
  "confidence": number
}`

async function runBrowserOCR(imageSource, onProgress) {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng', 1, {
    logger: m => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(m.progress * 100))
      }
    },
  })
  const { data } = await worker.recognize(imageSource)
  await worker.terminate()
  return data.text?.trim() || ''
}

async function extractTaskFromOCR(ocrText) {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Today is ${moment().locale('en').format('YYYY-MM-DD')}.\n\nOCR Text:\n${ocrText}`,
    },
  ]
  const result = await localAIService.plainChat(messages)
  if (!result) return null
  const jsonMatch = result.match(/\{[\s\S]*\}/)
  if (!jsonMatch) return null
  try {
    return JSON.parse(jsonMatch[0])
  } catch {
    return null
  }
}

/** Reads a photo's text and works out the task it asks for. */
export async function extractTaskFromImage(imageSource, { onProgress } = {}) {
  const text = await runBrowserOCR(imageSource, onProgress)

  if (!text) return { status: 'no-text', task: null }

  const task = await extractTaskFromOCR(text)
  if (!task?.taskName) return { status: 'no-task', task: null }

  return { status: 'found', task }
}

// phases: idle | capture | captured | error
export function useScanToTask() {
  const { t } = useTranslation('chores')
  const { isNativeScanner, scanDocument } = useDocumentScanner()
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const fileInputRef = useRef(null)

  const [phase, setPhase] = useState('idle')
  const [capturedImage, setCapturedImage] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [cameraAvailable, setCameraAvailable] = useState(true)

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      setCameraAvailable(true)
    } catch {
      setCameraAvailable(false)
    }
  }, [])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
  }, [])

  const capture = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return
    const video = videoRef.current
    const canvas = canvasRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
    setCapturedImage(dataUrl)
    stopCamera()
    setPhase('captured')
  }, [stopCamera])

  const handleFileSelect = useCallback(
    e => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = ev => {
        const dataUrl = ev.target.result
        setCapturedImage(dataUrl)
        stopCamera()
        setPhase('captured')
      }
      reader.readAsDataURL(file)
    },
    [stopCamera],
  )

  const handleNativeScan = useCallback(async () => {
    const { cancelled, error, image } = await scanDocument()
    if (cancelled) return
    if (error || !image) {
      setErrorMsg(
        error
          ? t('photoTask.scannerError', { error })
          : t('photoTask.scanFailed'),
      )
      setPhase('error')
      return
    }
    setCapturedImage(image)
    setPhase('captured')
  }, [scanDocument])

  const retake = useCallback(() => {
    setCapturedImage(null)
    setErrorMsg('')
    setPhase('capture')
  }, [])

  const activate = useCallback(() => {
    setCapturedImage(null)
    setErrorMsg('')

    setPhase('capture')
  }, [])

  const reset = useCallback(() => {
    stopCamera()
    setCapturedImage(null)
    setErrorMsg('')
    setPhase('idle')
  }, [stopCamera])

  return {
    isNativeScanner,
    phase,
    capturedImage,
    errorMsg,
    cameraAvailable,
    videoRef,
    canvasRef,
    fileInputRef,
    startCamera,
    stopCamera,
    capture,
    handleFileSelect,
    handleNativeScan,
    retake,
    activate,
    reset,
  }
}
