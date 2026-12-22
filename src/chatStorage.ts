import type { AssistantReply, CallLog, DraftOrder } from '../shared/assistant.ts'

/** Состояние кнопок под черновиком заказа. */
export type Confirm = { status: 'idle' | 'sending' | 'done' | 'cancelled'; number?: number; error?: string }

/** Один обмен репликами: вопрос покупателя, ответ консультанта и состояние кнопки подтверждения черновика. */
export type Turn = { id: number; asked: string; reply: AssistantReply; confirm: Confirm }

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const CHAT_KEY = 'assistant-chat-v1'
/** Сколько последних обменов репликами хранится на устройстве. */
export const MAX_STORED_TURNS = 50
/** Предел размера записи: хранилище браузера ограничено (обычно 5 МБ на сайт). */
const MAX_BYTES = 300_000

const STATUSES = ['idle', 'sending', 'done', 'cancelled']

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

function isLog(value: unknown): value is CallLog {
  return (
    isObject(value) &&
    typeof value.name === 'string' &&
    typeof value.arguments === 'string' &&
    (value.result === null || typeof value.result === 'string') &&
    (value.error === undefined || typeof value.error === 'string')
  )
}

function isDraft(value: unknown): value is DraftOrder {
  return (
    isObject(value) &&
    Array.isArray(value.items) &&
    value.items.every((line) => isObject(line) && typeof line.id === 'string' && typeof line.name === 'string' && isNumber(line.price) && isNumber(line.qty) && isNumber(line.sum)) &&
    isNumber(value.subtotal) &&
    isNumber(value.units) &&
    isNumber(value.discount) &&
    isNumber(value.delivery) &&
    isNumber(value.total) &&
    typeof value.review === 'boolean'
  )
}

/**
 * Проверяет один сохранённый обмен репликами: запись в хранилище мог испортить кто угодно или старая версия сайта.
 * Заявку на звонок не восстанавливаем: после перезагрузки неизвестно, подтверждена ли она, а повторная отправка не нужна.
 */
function readTurn(value: unknown): Turn | null {
  if (!isObject(value) || !Number.isInteger(value.id) || (value.id as number) < 1) return null
  const { asked, reply, confirm } = value
  if (typeof asked !== 'string' || !asked.trim() || !isObject(reply) || typeof reply.answer !== 'string' || !Array.isArray(reply.log) || !reply.log.every(isLog)) return null
  if (reply.draft !== undefined && !isDraft(reply.draft)) return null

  const status = isObject(confirm) && typeof confirm.status === 'string' && STATUSES.includes(confirm.status) ? (confirm.status as Confirm['status']) : 'idle'
  const restored: Confirm = { status: status === 'sending' ? 'idle' : status }
  if (restored.status === 'done' && isObject(confirm) && isNumber(confirm.number)) restored.number = confirm.number

  return {
    id: value.id as number,
    asked,
    reply: { answer: reply.answer, log: reply.log, ...(reply.draft ? { draft: reply.draft } : {}) },
    confirm: restored,
  }
}

/** Достаёт сохранённый разговор. Любая ошибка (нет записи, битый JSON, закрытое хранилище): пустой разговор. */
export function loadTurns(store: Store | null): Turn[] {
  if (!store) return []
  try {
    const raw = store.getItem(CHAT_KEY)
    if (!raw) return []
    const data: unknown = JSON.parse(raw)
    if (!isObject(data) || !Array.isArray(data.turns)) return []
    const turns: Turn[] = []
    const seen = new Set<number>()
    for (const item of data.turns.slice(-MAX_STORED_TURNS)) {
      const turn = readTurn(item)
      if (turn && !seen.has(turn.id)) {
        seen.add(turn.id)
        turns.push(turn)
      }
    }
    return turns
  } catch {
    return []
  }
}

/** Сохраняет разговор на устройстве. Пустой разговор стирает запись. Если места нет, самые старые реплики отбрасываются. */
export function saveTurns(store: Store | null, turns: Turn[]): void {
  if (!store) return
  try {
    if (turns.length === 0) {
      store.removeItem(CHAT_KEY)
      return
    }
    let keep = turns.slice(-MAX_STORED_TURNS)
    let json = JSON.stringify({ turns: keep })
    while (json.length > MAX_BYTES && keep.length > 1) {
      keep = keep.slice(1)
      json = JSON.stringify({ turns: keep })
    }
    store.setItem(CHAT_KEY, json)
  } catch {
    // Хранилище запрещено или переполнено: разговор живёт до перезагрузки страницы.
  }
}

/** Следующий свободный номер обмена репликами. */
export function nextTurnId(turns: Turn[]): number {
  return turns.reduce((max, turn) => Math.max(max, turn.id), 0) + 1
}

/** localStorage, а если браузер его закрыл (режим инкогнито, запрет сайтов): null. */
export function browserStore(): Store | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
