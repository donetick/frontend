import assert from 'node:assert/strict'
import { test } from 'node:test'

import { voiceInputService as service } from '../src/service/VoiceInputService.js'

function browser(t, available) {
  const starts = []
  class SpeechRecognition {
    static available = available
    get processLocally() {
      return this.local
    }
    set processLocally(value) {
      this.local = value
    }
    start() {
      starts.push(this)
    }
    stop() {
      this.onend()
    }
    emit(transcript, isFinal = true) {
      this.onresult({
        resultIndex: 0,
        results: [{ 0: { transcript }, isFinal }],
      })
    }
  }
  globalThis.window = { SpeechRecognition }
  t.after(async () => {
    await service.stop()
    delete globalThis.window
  })
  return starts
}

test('web never starts an unverified engine without a fresh opt-in', async t => {
  const starts = browser(t)
  assert.equal(await service.start({}), 'consent')
  assert.equal(starts.length, 0)
  assert.equal(
    await service.start({}, ['Sarah'], { allowSystem: true }),
    'system',
  )
  assert.deepEqual(service._startOptions().contextualStrings, [])
  await service.stop()
  assert.equal(await service.start({}), 'consent')
  assert.equal(starts.length, 1)
})

test('local web session waits for the final and ignores late events after stop', async t => {
  const starts = browser(t, async options => {
    assert.deepEqual(options, { langs: ['en-US'], processLocally: true })
    return 'available'
  })
  const tasks = []
  assert.equal(await service.start({ onSegment: s => tasks.push(s) }), 'local')
  const [rec] = starts
  assert.equal(rec.processLocally, true)
  rec.emit('call', false)
  rec.stop = () => {
    rec.emit('call Mom')
    rec.onend()
  }
  await service.stop()
  rec.emit('late duplicate')
  assert.deepEqual(tasks, ['call Mom'])
})

test('stopping while checking availability cannot resurrect the mic', async t => {
  let resolve
  const starts = browser(
    t,
    () =>
      new Promise(r => {
        resolve = r
      }),
  )
  const pending = service.start({})
  await service.stop()
  resolve('available')
  await pending
  assert.equal(starts.length, 0)
})

test('a local web failure offers consent instead of automatically restarting online', async t => {
  const starts = browser(t, () => 'available')
  let report
  const result = new Promise(resolve => {
    report = resolve
  })
  await service.start({ onError: report })
  starts[0].onerror({ error: 'language-not-supported' })
  assert.equal(await result, 'consent')
  assert.equal(starts.length, 1)
})

function native(t) {
  const starts = []
  const listeners = {}
  const plugin = {
    available: async () => ({ available: true, onDevice: true }),
    checkPermissions: async () => ({ speechRecognition: 'granted' }),
    removeAllListeners: async () => {},
    addListener: async (name, callback) => {
      listeners[name] = callback
    },
    start: async options => {
      starts.push(options)
    },
    stop: async () => {},
  }
  t.mock.getter(service, 'isNative', () => true)
  t.mock.method(service, '_nativePlugin', async () => plugin)
  t.after(() => service.stop())
  return { listeners, plugin, starts }
}

test('native restarts keep local mode and accept similar tasks and final-only results', async t => {
  const { listeners, starts } = native(t)
  const tasks = []
  await service.start({ onSegment: s => tasks.push(s) }, ['Sarah'])
  listeners.partialResults({ matches: ['call Mom'] })
  listeners.listeningState({ status: 'stopped' })
  listeners.partialResults({ matches: ['call Mom tomorrow'], isFinal: true })
  await service._restartPromise
  listeners.listeningState({ status: 'stopped' })
  listeners.partialResults({ matches: ['call Dad tomorrow'], isFinal: true })
  await service.stop()
  assert.deepEqual(tasks, ['call Mom tomorrow', 'call Dad tomorrow'])
  assert.equal(starts.length, 2)
  for (const options of starts) {
    assert.equal(options.requiresOnDeviceRecognition, true)
    assert.deepEqual(options.contextualStrings, ['Sarah'])
  }
})

test('legacy native plugin must not start without consent or receive private hints', async t => {
  const { listeners, plugin, starts } = native(t)
  plugin.available = async () => ({ available: true })
  assert.equal(await service.start({}, ['Home']), 'consent')
  assert.deepEqual(starts, [])
  await service.start({}, ['Home'], { allowSystem: true })
  assert.equal(starts[0].requiresOnDeviceRecognition, false)
  assert.deepEqual(starts[0].contextualStrings, [])
  listeners.partialResults({ matches: ['clean up'], isFinal: true })
  await service.stop()
})
