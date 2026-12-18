import { MAX_QTY } from './order.ts'
import { CATEGORIES, PRODUCTS, findProduct, formatPrice, type Category, type Product } from './products.ts'

export const MODEL = '@cf/google/gemma-4-26b-a4b-it'
export const MAX_QUESTION = 500
export const MAX_ROUNDS = 3

/** Описание функции дано заказчиком дословно: не править. */
export const FIND_PRODUCTS_DESCRIPTION =
  'Ищет товары в каталоге магазина. Вызывай всегда, когда покупатель спрашивает о товарах, ценах, наличии или подарке. Не вызывай для приветствий. Оба фильтра необязательны: без них вернёт весь каталог'

/**
 * Описание второй функции. ЧЕРНОВИК: перепишите своими словами (что делает, когда вызывать, когда не вызывать).
 * Модель выбирает функцию по этому тексту, поэтому от формулировки зависит, как она себя ведёт.
 */
export const CALCULATE_TOTAL_DESCRIPTION =
  'Считает итоговую сумму заказа из товаров каталога по их id и количеству. Вызывай, когда покупатель просит посчитать сумму, итог или стоимость нескольких товаров вместе. Не вызывай, когда спрашивают цену одного товара или подбирают товары: для этого есть find_products. Не выдумывай id: сначала найди товары через find_products'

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
  {
    type: 'function' as const,
    function: {
      name: 'calculate_total',
      description: CALCULATE_TOTAL_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Товары заказа',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', description: 'id товара из результата find_products' },
                qty: { type: 'integer', description: 'Количество штук, от 1' },
              },
              required: ['id', 'qty'],
            },
          },
        },
        required: ['items'],
      },
    },
  },
]

export const SYSTEM_PROMPT = `Ты консультант интернет-магазина новогодних игрушек «Ёлочная лавка». Отвечай по-русски, коротко и дружелюбно.
Названия, цены и наличие товаров бери только из результата функции find_products, суммы заказов только из calculate_total. Ничего не выдумывай и не вспоминай по памяти. Цены называй в тенге (₸).
О доставке, режиме работы и других вещах, которых нет в результатах функций, ты ничего не знаешь: так и скажи, не придумывай.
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

export type CalcItem = { id: string; qty: number }

export type CalcArgsResult = { ok: true; args: { items: CalcItem[] } } | { ok: false; error: string }

/** Разбирает и проверяет аргументы calculate_total. */
export function parseCalcArgs(raw: unknown): CalcArgsResult {
  let data: unknown = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch {
      return { ok: false, error: 'Аргументы не читаются как JSON. Повтори вызов с корректным JSON-объектом.' }
    }
  }
  const list = (data as { items?: unknown } | null)?.items
  if (!Array.isArray(list) || list.length === 0 || list.length > 20) {
    return { ok: false, error: 'Нужен items: массив из 1–20 товаров вида {"id": "...", "qty": 1}.' }
  }
  const items: CalcItem[] = []
  for (const raw of list) {
    const { id, qty } = (raw ?? {}) as { id?: unknown; qty?: unknown }
    if (typeof id !== 'string' || !findProduct(id)) {
      return { ok: false, error: `Неизвестный id товара: ${JSON.stringify(id)}. Возьми id из результата find_products.` }
    }
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      return { ok: false, error: `qty должно быть целым числом от 1 до ${MAX_QTY}.` }
    }
    items.push({ id, qty })
  }
  return { ok: true, args: { items } }
}

/** Сумма по ценам каталога: цены от модели не принимаются, только id и количество. */
export function calculateTotal(items: CalcItem[]) {
  const lines = items.map(({ id, qty }) => {
    const product = findProduct(id)!
    return { id, name: product.name, price: product.price, qty, sum: product.price * qty }
  })
  const total = lines.reduce((sum, line) => sum + line.sum, 0)
  return { lines, total, total_formatted: formatPrice(total) }
}

/** Запись журнала: что запросила модель и что вернул код. */
export type CallLog = {
  name: string
  /** Аргументы так, как они были переданы обратно модели */
  arguments: string
  /** Короткое описание того, что вернул код; null, если вызов не удался */
  result: string | null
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
