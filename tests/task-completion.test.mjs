import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const completion = (send, invalidated = []) => {
  const source = readFileSync(
    new URL('../src/hooks/useCompleteVisibleTask.js', import.meta.url),
    'utf8',
  )
    .replace(/^import .*$/gm, '')
    .replace(
      'export const useCompleteVisibleTask',
      'globalThis.useCompleteVisibleTask',
    )
  const context = vm.createContext({
    useQueryClient: () => ({
      invalidateQueries: ({ queryKey }) => invalidated.push(queryKey.join('/')),
    }),
    useTranslation: () => ({ t: key => key }),
    useCallback: fn => fn,
    MarkChoreComplete: send,
  })
  vm.runInContext(source, context)
  return context.useCompleteVisibleTask()
}

test('a completion carries the displayed task revision and preserves the note', async () => {
  const complete = completion(async (id, body) => JSON.stringify(body))
  assert.deepEqual(
    JSON.parse(await complete({ id: 9, syncVersion: 4 }, { note: 'done' })),
    { note: 'done', actionOptions: { syncVersion: 4 } },
  )
  assert.equal(await complete({ id: 9, syncVersion: 0 }, null), 'null')
})

test('a conflict refreshes both views and asks for review without retrying', async () => {
  const invalidated = []
  let attempts = 0
  const complete = completion(async () => {
    attempts++
    throw Object.assign(new Error(), { status: 409 })
  }, invalidated)
  await assert.rejects(
    complete({ id: 7, syncVersion: 4 }, null),
    /actions.taskChanged/,
  )
  assert.equal(attempts, 1)
  assert.deepEqual(invalidated, ['chores', 'chore/7', 'choreHistory/7'])
})
