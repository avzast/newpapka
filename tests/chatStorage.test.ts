import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHAT_KEY, MAX_STORED_TURNS, loadTurns, nextTurnId, saveTurns, type Turn } from '../src/chatStorage.ts'

function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

const turn = (id: number, extra: Partial<Turn> = {}): Turn => ({
  id,
  asked: `вопрос ${id}`,
  reply: { answer: `ответ ${id}`, log: [{ name: 'find_products', arguments: '{}', result: '12 товаров' }] },
  confirm: { status: 'idle' },
  ...extra,
})

test('a saved conversation comes back after a reload', () => {
  const store = fakeStore()
  saveTurns(store, [turn(1), turn(2)])
  assert.deepEqual(loadTurns(store), [turn(1), turn(2)])
})

test('an empty conversation erases the record ("New conversation")', () => {
  const store = fakeStore()
  saveTurns(store, [turn(1)])
  saveTurns(store, [])
  assert.equal(store.data.has(CHAT_KEY), false)
  assert.deepEqual(loadTurns(store), [])
})

test('broken or foreign data gives an empty conversation instead of a crash', () => {
  for (const raw of ['{not json', 'null', '[]', '{"turns": 5}', '""']) {
    assert.deepEqual(loadTurns(fakeStore({ [CHAT_KEY]: raw })), [], raw)
  }
  assert.deepEqual(loadTurns(null), [])
})

test('malformed turns are skipped, valid ones kept', () => {
  const bad = [{ id: 0 }, { id: 5, asked: '', reply: { answer: 'x', log: [] } }, { id: 6, asked: 'q', reply: { answer: 1, log: [] } }, { id: 7, asked: 'q', reply: { answer: 'a', log: [{ name: 1 }] } }]
  const store = fakeStore({ [CHAT_KEY]: JSON.stringify({ turns: [...bad, turn(2)] }) })
  assert.deepEqual(loadTurns(store), [turn(2)])
})

test('duplicate ids are dropped', () => {
  const store = fakeStore({ [CHAT_KEY]: JSON.stringify({ turns: [turn(1), turn(1)] }) })
  assert.equal(loadTurns(store).length, 1)
})

test('only the last turns are kept', () => {
  const store = fakeStore()
  const many = Array.from({ length: MAX_STORED_TURNS + 10 }, (_, i) => turn(i + 1))
  saveTurns(store, many)
  const loaded = loadTurns(store)
  assert.equal(loaded.length, MAX_STORED_TURNS)
  assert.equal(loaded[0].id, 11)
})

test('a callback card is not restored, a sending state becomes idle', () => {
  const withCallback = turn(1, {
    reply: { answer: 'a', log: [], callback: { name: 'Анна', phone: '+77011234567', callTime: 'завтра', topic: '' } },
    confirm: { status: 'sending' },
  })
  const [restored] = loadTurns(fakeStore({ [CHAT_KEY]: JSON.stringify({ turns: [withCallback] }) }))
  assert.equal(restored.reply.callback, undefined)
  assert.equal(restored.confirm.status, 'idle')
})

test('a draft and its "added to cart" state are restored', () => {
  const draft = { items: [{ id: 'candy', name: 'Карамельные трости', price: 1100, qty: 2, sum: 2200 }], subtotal: 2200, units: 2, discount: 0, delivery: 3000, total: 5200, review: false }
  const original = turn(1, { reply: { answer: 'a', log: [], draft }, confirm: { status: 'done' } })
  const store = fakeStore()
  saveTurns(store, [original])
  assert.deepEqual(loadTurns(store), [original])
  const broken = { ...original, reply: { answer: 'a', log: [], draft: { items: 'x' } } }
  assert.deepEqual(loadTurns(fakeStore({ [CHAT_KEY]: JSON.stringify({ turns: [broken] }) })), [])
})

test('a full storage does not break the page', () => {
  const store = { ...fakeStore(), setItem: () => { throw new Error('QuotaExceededError') } }
  assert.doesNotThrow(() => saveTurns(store, [turn(1)]))
})

test('new ids continue after the restored ones', () => {
  assert.equal(nextTurnId([]), 1)
  assert.equal(nextTurnId([turn(3), turn(7)]), 8)
})
