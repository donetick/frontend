import { useCallback, useEffect, useRef, useState } from 'react'

import { voiceInputService } from '../../../service/VoiceInputService'
import { applyVoiceUtterance } from './voiceIntake'

// Mic gesture: hold = push-to-talk (release stops), quick tap = hands-free
// lock (tap again to stop). In hands-free mode, sustained silence auto-stops
// into review so the user is never stuck watching a live mic.

const TAP_THRESHOLD_MS = 400
const HANDS_FREE_SILENCE_STOP_MS = 8000
const HANDS_FREE_EMPTY_STOP_MS = 20000

const haptic = async kind => {
  try {
    const { Haptics, ImpactStyle, NotificationType } =
      await import('@capacitor/haptics')
    if (kind === 'notification') {
      await Haptics.notification({ type: NotificationType.Success })
    } else if (kind === 'medium') {
      await Haptics.impact({ style: ImpactStyle.Medium })
    } else {
      await Haptics.impact({ style: ImpactStyle.Light })
    }
  } catch {
    // no haptics on this platform
  }
}

// Vocabulary fed to the native recognizer as a biasing hint so unfamiliar
// names/labels aren't auto-corrected to a dictionary word (e.g. "Moutaz" →
// "Models"). Best-effort only — unsupported on iOS <13-without-on-device and
// Android <13, which is why the normalizer also does fuzzy post-matching.
const buildVocabulary = (members, userLabels) => [
  ...members.flatMap(m =>
    [m.displayName, m.displayName?.split(/\s+/)[0], m.username].filter(Boolean),
  ),
  ...userLabels.map(l => l.name).filter(Boolean),
]

// phases: idle | starting | listening | review | consent | denied | error
export function useVoiceToTask({ members = [], userLabels = [] } = {}) {
  const [phase, setPhase] = useState('idle')
  const [isLocked, setIsLocked] = useState(false)
  const [preview, setPreview] = useState([])
  const [mode, setMode] = useState(null)
  const [segments, setSegments] = useState([])

  // Kept in sync manually (not via render) so segment commits that happen
  // inside voiceInputService.stop() are visible immediately afterwards.
  const segmentsRef = useRef([])
  const membersRef = useRef(members)
  const userLabelsRef = useRef(userLabels)
  const vocabularyRef = useRef(buildVocabulary(members, userLabels))
  const phaseRef = useRef(phase)
  const lockedRef = useRef(isLocked)

  useEffect(() => {
    membersRef.current = members
    userLabelsRef.current = userLabels
    vocabularyRef.current = buildVocabulary(members, userLabels)
  }, [members, userLabels])

  const changePhase = useCallback(value => {
    phaseRef.current = value
    setPhase(value)
  }, [])

  const lock = useCallback(value => {
    lockedRef.current = value
    setIsLocked(value)
  }, [])

  const pressStartedAtRef = useRef(0)
  const pressStartedListeningRef = useRef(false)
  const lastActivityRef = useRef(0)
  const watchdogRef = useRef(null)
  const activeIdRef = useRef(null)
  const runRef = useRef(null)

  const applySegments = useCallback(next => {
    segmentsRef.current = next
    setSegments(next)
  }, [])

  const read = useCallback(
    (raw, interim = false) => {
      const current = segmentsRef.current
      let index = 0
      const result = applyVoiceUtterance(current, raw, {
        members: membersRef.current,
        userLabels: userLabelsRef.current,
        activeId: activeIdRef.current,
        held: !lockedRef.current,
        makeId: interim ? () => `preview-${index++}` : undefined,
      })
      if (interim) {
        // Only show new or changed lines. An interim "scratch that" must
        // never remove a card if the recognizer revises its guess.
        setPreview(result.segments.filter((s, i) => s !== current[i]))
        return
      }
      activeIdRef.current = result.activeId
      applySegments(result.segments)
      haptic(result.dropped ? 'medium' : 'light')
    },
    [applySegments],
  )

  const finish = useCallback(
    nextPhase => {
      clearInterval(watchdogRef.current)
      watchdogRef.current = null
      activeIdRef.current = null
      setPreview([])
      lock(false)
      changePhase(nextPhase)
    },
    [changePhase, lock],
  )

  const stopListening = useCallback(async () => {
    const run = runRef.current
    clearInterval(watchdogRef.current)
    await voiceInputService.stop()
    if (run !== runRef.current) return
    finish(segmentsRef.current.length > 0 ? 'review' : 'idle')
    haptic('light')
  }, [finish])

  const startListening = useCallback(
    async ({ allowSystem = false, handsFree = false } = {}) => {
      if (['listening', 'starting'].includes(phaseRef.current)) return
      const run = Symbol()
      runRef.current = run
      changePhase('starting')
      lock(handsFree)
      const status = await voiceInputService.start(
        {
          onPartial: text => {
            if (run !== runRef.current) return
            if (text) {
              lastActivityRef.current = Date.now()
              read(text, true)
            } else setPreview([])
          },
          onSegment: text => {
            if (run !== runRef.current) return
            lastActivityRef.current = Date.now()
            read(text)
          },
          onError: code => {
            if (run === runRef.current) finish(code)
          },
        },
        vocabularyRef.current,
        { allowSystem },
      )
      if (run !== runRef.current || phaseRef.current !== 'starting') return
      if (status !== 'local' && status !== 'system') {
        finish(status || 'error')
        return
      }
      setMode(status)
      changePhase('listening')
      lastActivityRef.current = Date.now()
      haptic('medium')
      watchdogRef.current = setInterval(() => {
        if (!lockedRef.current) return
        const limit =
          segmentsRef.current.length > 0
            ? HANDS_FREE_SILENCE_STOP_MS
            : HANDS_FREE_EMPTY_STOP_MS
        if (Date.now() - lastActivityRef.current > limit) stopListening()
      }, 1000)
    },
    [changePhase, finish, lock, read, stopListening],
  )

  const startHandsFree = useCallback(
    () => startListening({ handsFree: true }),
    [startListening],
  )
  const startSystem = useCallback(
    () => startListening({ handsFree: true, allowSystem: true }),
    [startListening],
  )

  const micPressDown = useCallback(() => {
    pressStartedAtRef.current = Date.now()
    if (['listening', 'starting'].includes(phaseRef.current)) {
      pressStartedListeningRef.current = false
      return
    }
    pressStartedListeningRef.current = true
    startListening()
  }, [startListening])

  const micPressUp = useCallback(() => {
    const held = Date.now() - pressStartedAtRef.current
    if (pressStartedListeningRef.current) {
      if (held < TAP_THRESHOLD_MS) {
        if (['starting', 'listening'].includes(phaseRef.current)) lock(true)
      } else {
        // Hold-to-talk → release ends the capture
        stopListening()
      }
    } else if (['listening', 'starting'].includes(phaseRef.current)) {
      // Tap while already listening (locked mode) → stop
      stopListening()
    }
    pressStartedListeningRef.current = false
  }, [lock, stopListening])

  const removeSegment = useCallback(
    id => {
      applySegments(segmentsRef.current.filter(s => s.id !== id))
    },
    [applySegments],
  )

  const updateSegment = useCallback(
    (id, text) => {
      applySegments(
        segmentsRef.current
          .map(s => (s.id === id ? { ...s, text: text.trim() } : s))
          .filter(s => s.text),
      )
    },
    [applySegments],
  )

  // Picker edits on a card are stored as overrides that win over whatever a
  // re-parse of the spoken text would produce
  const patchSegment = useCallback(
    (id, patch) => {
      applySegments(
        segmentsRef.current.map(s =>
          s.id === id
            ? { ...s, overrides: { ...(s.overrides || {}), ...patch } }
            : s,
        ),
      )
    },
    [applySegments],
  )

  const reset = useCallback(() => {
    runRef.current = null
    voiceInputService.stop()
    applySegments([])
    finish('idle')
  }, [applySegments, finish])

  // Stop the recognizer if the panel unmounts mid-capture
  useEffect(() => {
    return () => {
      runRef.current = null
      phaseRef.current = 'idle'
      voiceInputService.stop()
      if (watchdogRef.current) clearInterval(watchdogRef.current)
    }
  }, [])

  return {
    phase,
    isLocked,
    preview,
    mode,
    startSystem,
    segments,
    micPressDown,
    micPressUp,
    startListening,
    startHandsFree,
    stopListening,
    removeSegment,
    updateSegment,
    patchSegment,
    reset,
  }
}
