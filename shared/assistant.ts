import { CATEGORIES, PRODUCTS, type Category, type Product } from './products.ts'

export const MODEL = '@cf/google/gemma-4-26b-a4b-it'
export const MAX_QUESTION = 500
export const MAX_ROUNDS = 3

/** Описание функции дано заказчиком дословно: не править. */
export const FIND_PRODUCTS_DESCRIPTION =
  'Ищет товары в каталоге магазина. Вызывай всегда, когда покупатель спрашивает о товарах, ценах, наличии или подарке. Не вызывай для приветствий. Оба фильтра необязательны: без них вернёт весь каталог'

export const TOOLS = [
  {
    type: 'function' as const,
    function: {
      name: 'find_products',
      description: FIND_PRODUCTS_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: [...CATEGORIES], description: 'Категория товара' },
          max_price: { type: 'number', description: 'Максимальная цена в тенге' },
        },
      },
    },
  },
]

export const SYSTEM_PROMPT = `Ты консультант интернет-магазина новогодних игрушек «Ёлочная лавка». Отвечай по-русски, коротко и дружелюбно.
Названия, цены и наличие товаров бери только из результата функции find_products, ничего не выдумывай и не вспоминай по памяти. Цены называй в тенге (₸).
Если функция ничего не нашла, так и скажи и предложи изменить условия поиска.
На приветствия отвечай без вызова функции. Оформление заказа происходит через корзину на сайте.`

export type FindArgs = { category?: Category; max_price?: number }

export type ArgsResult = { ok: true; args: FindArgs } | { ok: false; error: string }

/** Разбирает и проверяет аргументы find_products, пришедшие от модели. Им доверять нельзя. */
export function parseFindArgs(raw: unknown): ArgsResult {
  let data: unknown = raw
  if (typeof raw === 'string') {
    try {
      data = raw.trim() === '' ? {} : JSON.parse(raw)
    } catch {
      return { ok: false, error: 'Аргументы не читаются как JSON. Повтори вызов с корректным JSON-объектом.' }
    }
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'Аргументы должны быть JSON-объектом.' }
  }

  const { category, max_price } = data as Record<string, unknown>
  const args: FindArgs = {}

  if (category !== undefined && category !== null) {
    if (typeof category !== 'string' || !(CATEGORIES as readonly string[]).includes(category)) {
      return { ok: false, error: `Неизвестная категория. Допустимые значения: ${CATEGORIES.join(', ')}.` }
    }
    args.category = category as Category
  }
  if (max_price !== undefined && max_price !== null) {
    if (typeof max_price !== 'number' || !Number.isFinite(max_price) || max_price <= 0) {
      return { ok: false, error: 'max_price должен быть положительным числом (тенге).' }
    }
    args.max_price = max_price
  }
  return { ok: true, args }
}

export type FoundProduct = Pick<Product, 'id' | 'name' | 'category' | 'price' | 'description'>

/** Поиск по каталогу: обе фильтра необязательны. */
export function findProducts({ category, max_price }: FindArgs): FoundProduct[] {
  return PRODUCTS.filter(
    (product) => (!category || product.category === category) && (max_price === undefined || product.price <= max_price),
  ).map(({ id, name, category: cat, price, description }) => ({ id, name, category: cat, price, description }))
}

/** Запись журнала: что запросила модель и что вернул код. */
export type CallLog = {
  name: string
  /** Аргументы так, как они были переданы обратно модели */
  arguments: string
  /** Сколько товаров вернул код; null, если вызов не удался */
  found: number | null
  error?: string
}

export type AssistantReply = { answer: string; log: CallLog[] }

export function validateQuestion(input: unknown): { ok: true; question: string } | { ok: false; error: string } {
  const value = (input ?? {}) as { question?: unknown }
  const question = typeof value.question === 'string' ? value.question.trim() : ''
  if (!question) return { ok: false, error: 'Напишите вопрос.' }
  if (question.length > MAX_QUESTION) return { ok: false, error: `Вопрос длиннее ${MAX_QUESTION} символов.` }
  return { ok: true, question }
}
