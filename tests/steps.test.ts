import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tick, type Saved, type Step } from '../shared/steps.ts'

/** Крутит программу, как будильник Durable Object, и считает шаги, выполненные в каждом вызове. */
async function drive(program: (step: Step) => Promise<void>, executed: () => number) {
  const saved = new Map<string, Saved>()
  const failures = new Map<string, number>()
  const perTick: number[] = []
  for (let i = 0; i < 30; i++) {
    const before = executed()
    const result = await tick(saved, failures, program)
    perTick.push(executed() - before)
    if (result.done) return perTick
    if (result.saved) saved.set(result.name, result.saved)
    else failures.set(result.name, result.failures!)
  }
  throw new Error('программа не закончилась')
}

test('за вызов выполняется один шаг, параллельные — по очереди', async () => {
  let calls = 0
  let total = 0
  const work = (value: number) => async () => (calls++, value)
  const perTick = await drive(async (step) => {
    const [a, b] = await Promise.all([step.do('a', work(1)), step.do('b', work(2))])
    total = await step.do('sum', work(a + b))
  }, () => calls)
  assert.deepEqual(perTick, [1, 1, 1, 0])
  assert.equal(total, 3)
})

test('шаг пробуется три раза, потом программа получает ошибку', async () => {
  let calls = 0
  let caught = ''
  const perTick = await drive(async (step) => {
    try {
      await step.do('bad', async () => {
        calls++
        throw new Error('нет связи')
      })
    } catch (error) {
      caught = (error as Error).message
    }
  }, () => calls)
  assert.deepEqual(perTick, [1, 1, 1, 0])
  assert.equal(caught, 'нет связи')
})
