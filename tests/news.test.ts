import assert from 'node:assert/strict'
import { test } from 'node:test'
import { articleText, parseFeed, parsePicks, pickWinner, rankCandidates, sameStory, unknownNumbers } from '../shared/news.ts'
import { branchDone } from '../shared/tournament.ts'

test('лента: только свежие записи со ссылкой', () => {
  const item = (date: string, link = 'https://a.kz/1') => `<item><title><![CDATA[Ёлка &laquo;мира&raquo;]]></title><link>${link}</link><pubDate>${date}</pubDate></item>`
  const list = parseFeed(item('Tue, 29 Dec 2026 10:00:00 +0500') + item('Tue, 01 Dec 2026 10:00:00 +0500') + item('Tue, 29 Dec 2026 10:00:00 +0500', ''), 'A', Date.parse('2026-12-29T12:00:00Z'))
  assert.equal(list.length, 1)
  assert.equal(list[0].title, 'Ёлка «мира»')
})

test('статья: берутся абзацы, скрипты и меню отбрасываются', () => {
  const long = 'Достаточно длинный абзац статьи о новогодних украшениях города.'
  assert.equal(articleText(`<nav><p>${long} меню</p></nav><article><p>${long}</p><p>коротко</p></article>`), long)
})

test('выборы судьи: номера по списку, без повторов', () => {
  const reply = '{"picks":[{"n":2,"reason":"a"},{"n":2,"reason":"b"},{"n":99,"reason":"c"},{"n":1,"reason":"d"}]}'
  assert.deepEqual(parsePicks(reply, 5), [{ n: 2, reason: 'a' }, { n: 1, reason: 'd' }])
})

test('отбор: голоса важнее мест, места решают ничью', () => {
  const vote = (...ns: number[]) => ({ model: 'm', picks: ns.map((n) => ({ n, reason: '' })) })
  assert.deepEqual(rankCandidates([vote(1, 2, 3), vote(2, 3, 4), vote(5, 2, 1)]).map((row) => row.n), [2, 1, 3, 5, 4])
})

test('одна и та же новость из двух источников', () => {
  assert.ok(sameStory('Поезда ЛРТ в Астане продлят работу в новогоднюю ночь', 'ЛРТ Астаны продлит работу в новогоднюю ночь'))
  assert.ok(!sameStory('В Алматы открыли главную ёлку', 'Сколько стоит новогодний стол'))
})

test('числа в пересказе должны быть из источника', () => {
  assert.deepEqual(unknownNumbers('Ёлка стоит 25 000 тенге, высота 3 метра', 'цена 25000 тенге'), ['3'])
})

test('картинки: голоса, потом сумма оценок', () => {
  const { choices, winner } = pickWinner(['x', 'y'], [{ x: 9, y: 5 }, { x: 4, y: 8 }, { x: 6, y: 7 }])
  assert.deepEqual(choices, ['x', 'y', 'y'])
  assert.equal(winner, 'y')
})

test('ветка: минимум два варианта, максимум четыре', () => {
  assert.equal(branchDone(1, true), false)
  assert.equal(branchDone(2, true), true)
  assert.equal(branchDone(3, false), false)
  assert.equal(branchDone(4, false), true)
})
