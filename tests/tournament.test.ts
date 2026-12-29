import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countVotes, meaningful, parseEntries, parseVote, type Entry } from '../shared/tournament.ts'

test('голос: номер и объяснение достаются из ответа с лишним текстом', () => {
  assert.deepEqual(parseVote('Sure!\n```json\n{"winner": 3, "reason": "The bell is \\"golden\\"."}\n```', 6), { winner: 3, reason: 'The bell is "golden".' })
  assert.deepEqual(parseVote({ winner: 2, reason: 'ok' }, 6), { winner: 2, reason: 'ok' })
  assert.equal(parseVote('{"winner": 7, "reason": "x"}', 6), null)
  assert.equal(parseVote('the third one', 6), null)
})

test('список картинок: без повторов и чужих веток', () => {
  const a = { versionId: '1', branch: 'a', round: 0 }
  const b = { versionId: '2', branch: 'b', round: 0, extra: true }
  assert.deepEqual(parseEntries([a, b]), [a, { versionId: '2', branch: 'b', round: 0 }])
  assert.equal(parseEntries([a, a]), null)
  assert.equal(parseEntries([a, { ...b, branch: 'c' }]), null)
  assert.equal(parseEntries([a]), null)
})

test('подсчёт: победитель, ничья и неответившая модель', () => {
  const entries = ['x', 'y', 'z'].map((versionId) => ({ versionId }) as Entry)
  const votes = (...winners: (string | null)[]) => winners.map((winner) => ({ model: 'm', winner, reason: '' }))
  const leaders = (...winners: (string | null)[]) => countVotes({ entries, votes: votes(...winners) }).leaders.map((entry) => entry.versionId)
  assert.deepEqual(leaders('x', 'y', 'y'), ['y'])
  assert.deepEqual(leaders('x', 'y', 'z'), ['x', 'y', 'z'])
  assert.deepEqual(leaders(null, null, null), [])
})

test('замечание модели: «нет» не дописывается в промпт', () => {
  assert.equal(meaningful('Нет.', 100), '')
  assert.equal(meaningful(undefined, 100), '')
  assert.equal(meaningful('нет красной ленты', 100), 'нет красной ленты')
})
