// Проверка нового фото по вопросам владельца: разбор файла вопросов и ответа модели.

export const MAX_QUESTIONS = 10

export type CheckAnswer = { question: string; answer: 'да' | 'нет'; reason: string }

export function parseQuestions(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .slice(0, MAX_QUESTIONS)
}

/** Возвращает ответы по порядку вопросов или null, если модель ответила не на все или не по форме. */
export function parseAnswers(content: unknown, questions: string[]): CheckAnswer[] | null {
  if (typeof content !== 'string') return null
  let items: unknown
  try {
    // Модель иногда оборачивает JSON в ```: берём всё от первой { до последней }.
    items = (JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1)) as { answers?: unknown }).answers
  } catch {
    return null
  }
  if (!Array.isArray(items) || items.length !== questions.length) return null
  const answers: CheckAnswer[] = []
  for (const [i, item] of items.entries()) {
    const { answer, reason } = (item ?? {}) as { answer?: unknown; reason?: unknown }
    const word = typeof answer === 'string' ? answer.trim().toLowerCase() : ''
    if ((word !== 'да' && word !== 'нет') || typeof reason !== 'string' || !reason.trim()) return null
    answers.push({ question: questions[i], answer: word, reason: reason.trim().slice(0, 300) })
  }
  return answers
}
