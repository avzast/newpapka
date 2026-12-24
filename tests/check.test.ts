import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseAnswers, parseQuestions } from '../shared/check.ts'

test('вопросы: пропускаются комментарии и пустые строки', () => {
  assert.deepEqual(parseQuestions('# заголовок\r\n\r\n Цвет тот же? \r\nФорма та же?\r\n'), ['Цвет тот же?', 'Форма та же?'])
})

test('ответы: только «да» и «нет» на каждый вопрос', () => {
  const questions = ['Цвет тот же?']
  const json = (answers: unknown) => JSON.stringify({ answers })
  assert.deepEqual(parseAnswers('```json\n' + json([{ answer: 'Да', reason: 'Золотой.' }]) + '\n```', questions), [
    { question: 'Цвет тот же?', answer: 'да', reason: 'Золотой.' },
  ])
  assert.equal(parseAnswers(json([{ answer: 'возможно', reason: 'Не видно.' }]), questions), null)
  assert.equal(parseAnswers(json([]), questions), null)
  assert.equal(parseAnswers('не JSON', questions), null)
})
