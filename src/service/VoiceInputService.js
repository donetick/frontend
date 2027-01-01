import { Capacitor } from '@capacitor/core'

// Platform-abstracted speech-to-text for voice task capture.
// Native: @capacitor-community/speech-recognition — uses the OS recognizer
//         (on-device where the platform supports it, e.g. iOS dictation models).
// Web:    Web Speech API (Chrome/Safari) — mainly for development.
//
// Callbacks:
//  onPartial(text)     — live transcript of the utterance in progress
//  onSegment(text)     — a finalized utterance (silence/pause boundary)
//  onStateChange(bool) — listening started/stopped
//  onError(code)       — 'denied' | 'consent' | 'error'
//
// Neither OS gives unlimited continuous listening: Android's recognizer ends on
// silence and iOS sessions have a practical duration limit. This service runs a
// restart loop — each recognizer stop commits the buffered utterance as a
// segment and immediately starts a new session while active.

const LANGUAGE = 'en-US'

const SILENCE_COMMIT_MS = 2200
const RESTART_DELAY_MS = 250
// Defense-in-depth: some Android OEM recognizers can die (e.g. after a speech
// timeout error) without emitting any event at all, which would otherwise
// leave the mic looking "still listening" forever with nothing restarting it.
// If no native event of any kind has arrived in this long, assume the session
// is dead and force a restart even with no pending partial text.
const HEARTBEAT_TIMEOUT_MS = 6000
// Native recognizers accept a limited vocabulary hint list; keep it small so
// the common names/labels actually get weighted rather than diluted.
const MAX_CONTEXTUAL_STRINGS = 100
// A known Android build of the plugin never resolved stop()'s promise on
// success — any `await`ed native call here hanging silently would otherwise
// wedge the whole restart loop (and the mic would look stuck "listening"
// forever). Cap every native await so a broken plugin promise can't do that.
const NATIVE_CALL_TIMEOUT_MS = 1500
// Android may deliver its only result *after* reporting "stopped".
const FINAL_RESULT_GRACE_MS = 450
const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))])

class VoiceInputService {
  constructor() {
    this._active = false
    this._callbacks = null
    this._partial = ''
    this._lastSpeechAt = 0
    this._lastNativeEventAt = 0
    this._silenceTimer = null
    this._restarting = false
    this._restartPromise = null
    this._webRecognition = null
    this._contextualStrings = []
    this._local = true
    this._run = 0
    this._stopping = null
    this._acceptingResults = false
    this._resolveAwaitingFinal = null
  }

  _startOptions() {
    return {
      language: LANGUAGE,
      requiresOnDeviceRecognition: this._local,
      maxResults: 1,
      partialResults: true,
      popup: false,
      contextualStrings: this._contextualStrings,
    }
  }

  get isNative() {
    return Capacitor.isNativePlatform()
  }

  async _nativePlugin() {
    const { SpeechRecognition } =
      await import('@capacitor-community/speech-recognition')
    return SpeechRecognition
  }

  async isSupported() {
    if (this.isNative) {
      try {
        const SpeechRecognition = await this._nativePlugin()
        const { available } = await SpeechRecognition.available({
          language: LANGUAGE,
        })
        return !!available
      } catch {
        return false
      }
    }
    return (
      typeof window !== 'undefined' &&
      !!(window.SpeechRecognition || window.webkitSpeechRecognition)
    )
  }

  async requestPermission() {
    if (!this.isNative) {
      // Web prompts for the microphone on first start()
      return 'granted'
    }
    try {
      const SpeechRecognition = await this._nativePlugin()
      const current = await SpeechRecognition.checkPermissions()
      if (current.speechRecognition === 'granted') return 'granted'
      const res = await SpeechRecognition.requestPermissions()
      return res.speechRecognition === 'granted' ? 'granted' : 'denied'
    } catch {
      return 'denied'
    }
  }

  async _localAvailable() {
    try {
      if (this.isNative) {
        const SpeechRecognition = await this._nativePlugin()
        const result = await SpeechRecognition.available({ language: LANGUAGE })
        // An older native binary doesn't promise local recognition.
        return result.onDevice === true
      }
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition
      if (!SR?.available || !('processLocally' in SR.prototype)) return false
      return (
        (await SR.available({ langs: [LANGUAGE], processLocally: true })) ===
        'available'
      )
    } catch {
      return false
    }
  }

  // Consent only covers this capture (including its automatic restarts).
  // Never pass private member/label vocabulary to a network-capable engine.
  async start(callbacks, vocabulary = [], { allowSystem = false } = {}) {
    if (this._active) return
    const run = ++this._run
    if (this._stopping) await this._stopping
    if (run !== this._run) return
    if (!allowSystem && !(await this._localAvailable())) return 'consent'
    if (run !== this._run) return
    if ((await this.requestPermission()) !== 'granted') return 'denied'
    if (run !== this._run) return
    this._local = !allowSystem
    this._callbacks = callbacks
    this._active = true
    this._partial = ''
    this._lastSpeechAt = Date.now()
    this._lastNativeEventAt = Date.now()
    this._contextualStrings = this._local
      ? [...new Set(vocabulary.filter(Boolean))].slice(
          0,
          MAX_CONTEXTUAL_STRINGS,
        )
      : []

    try {
      if (this.isNative) {
        this._starting = this._startNative()
        await this._starting
        if (!this._active) return
        this._silenceTimer = setInterval(() => this._checkSilence(), 500)
      } else {
        this._startWeb()
      }
      this._callbacks?.onStateChange?.(true)
      return this._local ? 'local' : 'system'
    } catch (error) {
      await this.stop()
      return this._startError(error)
    }
  }

  _startError(error) {
    if (
      error?.name === 'NotAllowedError' ||
      /permission|denied/i.test(error?.message)
    )
      return 'denied'
    return this._local ? 'consent' : 'error'
  }

  _fail(code) {
    if (!this._active) return
    const callbacks = this._callbacks
    this.stop().then(() => callbacks?.onError?.(code))
  }

  async stop() {
    ++this._run
    if (!this._active) return this._stopping
    this._active = false
    this._stopping = this._teardown().finally(() => {
      this._stopping = null
      this._callbacks = null
      this._contextualStrings = []
    })
    return this._stopping
  }

  async _teardown() {
    if (this._starting) {
      await this._starting.catch(() => {})
      this._starting = null
    }
    if (this._silenceTimer) {
      clearInterval(this._silenceTimer)
      this._silenceTimer = null
    }
    // Let any in-flight restart (triggered by a native "stopped" event or the
    // heartbeat) finish tearing down first, so it doesn't resurrect a session
    // right after the user asked to stop.
    if (this._restartPromise) {
      await this._restartPromise
    }
    if (this.isNative) {
      let SpeechRecognition
      try {
        SpeechRecognition = await this._nativePlugin()
        await withTimeout(SpeechRecognition.stop(), NATIVE_CALL_TIMEOUT_MS)
      } catch {
        // recognizer may already be stopped
      }
      // Wait for a possible late-arriving final result while listeners are
      // still attached — removing them first would mean it's never heard.
      // Always runs, even if the native stop() call above failed, so we
      // never skip committing whatever was captured.
      await this._finalizeSegment()
      try {
        await withTimeout(
          SpeechRecognition?.removeAllListeners(),
          NATIVE_CALL_TIMEOUT_MS,
        )
      } catch {
        // non-fatal
      }
    } else if (this._webRecognition) {
      const rec = this._webRecognition
      // stop() can still produce a final result. Accept it until onend,
      // then detach so stale events cannot mutate the next capture.
      const ended = new Promise(resolve => {
        rec.onend = resolve
      })
      try {
        rec.stop()
        await withTimeout(ended, FINAL_RESULT_GRACE_MS)
      } catch {
        // already stopped
      }
      this._webRecognition = null
      this._commitPartial()
    } else {
      this._commitPartial()
    }
    this._callbacks?.onStateChange?.(false)
  }

  // Accept events during stop(), including final-only recognizers. Close
  // this window *before* committing so the same event can't add two cards.
  async _finalizeSegment() {
    if (!this._acceptingResults) return
    if (!this._finalReceived) {
      await new Promise(resolve => {
        this._resolveAwaitingFinal = resolve
        setTimeout(resolve, FINAL_RESULT_GRACE_MS)
      })
      this._resolveAwaitingFinal = null
    }
    this._acceptingResults = false
    this._commitPartial()
  }

  _commitPartial() {
    const text = this._partial.trim()
    this._partial = ''
    this._callbacks?.onPartial?.('')
    if (text) this._callbacks?.onSegment?.(text)
  }

  _checkSilence() {
    if (!this._active || this._restarting) return
    const now = Date.now()
    if (this._partial.trim() && now - this._lastSpeechAt > SILENCE_COMMIT_MS) {
      // A pause means the utterance (= task) is complete: cycle the recognizer
      // so the buffer commits and a fresh session begins.
      this._restartNative()
      return
    }
    if (now - this._lastNativeEventAt > HEARTBEAT_TIMEOUT_MS) {
      // No native event of any kind for too long — the recognizer likely
      // died silently (seen on some Android devices/OEMs). Force a restart
      // so the mic doesn't sit "listening" forever with nothing happening.
      this._restartNative()
    }
  }

  async _startNative() {
    const SpeechRecognition = await this._nativePlugin()
    await SpeechRecognition.removeAllListeners()

    await SpeechRecognition.addListener(
      'partialResults',
      ({ isFinal, matches }) => {
        this._lastNativeEventAt = Date.now()
        const text = matches?.[0] || ''
        // Never filter by word similarity: "call Mom tomorrow" and
        // "call Dad tomorrow" are distinct.
        if (!this._acceptingResults || this._finalReceived || !text) return
        this._partial = text
        this._lastSpeechAt = Date.now()
        this._callbacks?.onPartial?.(text)
        if (isFinal) {
          this._finalReceived = true
          this._resolveAwaitingFinal?.()
        }
      },
    )

    await SpeechRecognition.addListener('listeningState', ({ status }) => {
      this._lastNativeEventAt = Date.now()
      if (status === 'unavailable')
        this._fail(this._local ? 'consent' : 'error')
      if (status === 'stopped' && this._active && !this._restarting) {
        // OS ended the session on its own (silence on Android, session limit
        // on iOS) — commit and start over.
        this._restartNative()
      }
    })

    if (this._active) await this._beginNative(SpeechRecognition)
  }

  async _beginNative(plugin) {
    this._acceptingResults = true
    this._finalReceived = false
    try {
      await plugin.start(this._startOptions())
    } catch (error) {
      this._acceptingResults = false
      throw error
    }
  }

  _restartNative() {
    if (this._restarting) return this._restartPromise
    this._restarting = true
    this._restartPromise = this._doRestartNative()
      .catch(error => this._fail(this._startError(error)))
      .finally(() => {
        this._restarting = false
        this._restartPromise = null
      })
    return this._restartPromise
  }

  async _doRestartNative() {
    const SpeechRecognition = await this._nativePlugin()
    try {
      await withTimeout(SpeechRecognition.stop(), NATIVE_CALL_TIMEOUT_MS)
    } catch {
      // already stopped
    }
    await this._finalizeSegment()
    // Let the OS recognizer tear down before starting a new session
    await new Promise(r => setTimeout(r, RESTART_DELAY_MS))
    if (this._active) {
      await this._beginNative(SpeechRecognition)
      this._lastSpeechAt = Date.now()
      this._lastNativeEventAt = Date.now()
    }
  }

  _startWeb() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    const rec = new SR()
    rec.continuous = true
    rec.interimResults = true
    rec.lang = LANGUAGE
    if (this._local) {
      if (!('processLocally' in rec))
        throw new Error('Local recognition unavailable')
      rec.processLocally = true
      if (!rec.processLocally) throw new Error('Local recognition unavailable')
    }

    rec.onresult = event => {
      if (this._webRecognition !== rec) return
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        if (res.isFinal) {
          this._partial = ''
          this._callbacks?.onPartial?.('')
          const text = res[0].transcript.trim()
          if (text) this._callbacks?.onSegment?.(text)
        } else {
          interim += res[0].transcript
        }
      }
      if (interim) {
        this._partial = interim
        this._lastSpeechAt = Date.now()
        this._callbacks?.onPartial?.(interim)
      }
    }

    rec.onend = () => {
      if (this._active && this._webRecognition === rec) {
        try {
          rec.start()
        } catch (error) {
          this._fail(this._startError(error))
        }
      }
    }

    rec.onerror = e => {
      if (
        this._webRecognition !== rec ||
        ['no-speech', 'aborted'].includes(e.error)
      )
        return
      if (e.error === 'not-allowed') this._fail('denied')
      else if (
        this._local &&
        ['language-not-supported', 'service-not-allowed'].includes(e.error)
      )
        this._fail('consent')
      else this._fail('error')
    }

    this._webRecognition = rec
    rec.start()
  }
}

export const voiceInputService = new VoiceInputService()
