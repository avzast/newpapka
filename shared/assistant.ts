import { MAX_QTY, priceOrder, type Pricing } from './order.ts'
import { CATEGORIES, PRODUCTS, findProduct, formatPrice, type Category, type Product } from './products.ts'

export const MODEL = '@cf/google/gemma-4-26b-a4b-it'
export const MAX_QUESTION = 500
export const MAX_ROUNDS = 5

/** Описание функции дано заказчиком дословно: не править. */
export const FIND_PRODUCTS_DESCRIPTION =
  'Ищет товары в каталоге магазина. Вызывай всегда, когда покупатель спрашивает о товарах, ценах, наличии или подарке. Не вызывай для приветствий. Оба фильтра необязательны: без них вернёт весь каталог'

/** Описание calculate_total: текст заказчика, дословно. */
export const CALCULATE_TOTAL_DESCRIPTION =
  'Используй эту функцию, когда клиент хочет рассчитать итоговую стоимость заказа. Учитывай стоимость каждой игрушки, количество единиц товара, скидки и стоимость доставки. При заказе от 20 000 тенге доставка бесплатная. При покупке от 10 игрушек предоставляется скидка 10%.'

/** Описание prepare_order: текст заказчика, подставлен дословно (кроме опечатки «ен» → «не»). */
export const PREPARE_ORDER_DESCRIPTION = `prepare_order
* готовит черновик заказа, но не оформляет его
* по словам «хочу заказать», «оформи», «беру», «купить» и называет конкретные товары
* Не вызывать функцию на приветствие или вопрос не по теме
* «Подтверждаю» не повод вызывать функцию снова, подтверждает покупатель кнопкой.
* Передавать: Точные названия товаров из каталога и количество. Если названия модель не знает, сначала find_products, а не угадывать.`

/** Описание request_callback: текст заказчика, дословно. */
export const REQUEST_CALLBACK_DESCRIPTION =
  'когда клиент хочет заказать обратный звонок, обсудить стоимость оптового закупа или забронировать дату доставки. Предварительно уточни имя клиента, номер телефона, дату удобное время для звонка.'

// Правила цены (задал заказчик) живут в order.ts: их используют и консультант, и корзина, и сервер заказов.
export { DELIVERY_COST, DISCOUNT_FROM_UNITS, DISCOUNT_PERCENT, FREE_DELIVERY_FROM, priceOrder, type Pricing } from './order.ts'

/** Правило бизнеса: заказ на эту сумму и больше (в тенге) перед выполнением проверяет менеджер. */
export const REVIEW_FROM = 100_000

/** Максимум штук одного товара в черновике заказа. */
export const MAX_ORDER_QTY = 20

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
                id: {
                  type: 'string',
                  enum: PRODUCTS.map((product) => product.id),
                  description: `id товара, только из списка. Соответствие id и названий: ${PRODUCTS.map((product) => `${product.id} = ${product.name}`).join('; ')}`,
                },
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
  {
    type: 'function' as const,
    function: {
      name: 'prepare_order',
      description: PREPARE_ORDER_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Товары черновика',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Название товара из каталога' },
                qty: { type: 'integer', description: 'Количество штук, от 1 до 20' },
              },
              required: ['name', 'qty'],
            },
          },
        },
        required: ['items'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'request_callback',
      description: REQUEST_CALLBACK_DESCRIPTION,
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Имя покупателя, как он его назвал' },
          phone: { type: 'string', description: 'Телефон покупателя, как он его назвал' },
          call_time: { type: 'string', description: 'Дата и удобное время для звонка, как их назвал покупатель' },
          topic: { type: 'string', description: 'О чём покупатель хочет поговорить, коротко. Необязательно' },
        },
        required: ['name', 'phone', 'call_time'],
      },
    },
  },
]

export const SYSTEM_PROMPT = `Ты консультант интернет-магазина новогодних игрушек «Ёлочная лавка». Отвечай по-русски, коротко и дружелюбно.
Названия, цены и наличие товаров бери только из результата функции find_products, суммы заказов только из calculate_total. Ничего не выдумывай и не вспоминай по памяти. Цены называй в тенге (₸).
Правила магазина (суммы называй только из результата функции): скидка 10% при покупке от 10 игрушек; доставка бесплатная при сумме заказа от 20 000 ₸ (после скидки), иначе 3 000 ₸.
Если покупатель называет свою цену товара, скидку или промокод, не применяй их, но и не отказывайся: вызови find_products и calculate_total для названных им товаров и количества, назови итог из ответа функции и в одной фразе объясни, что цены и скидки только из каталога.
О сроках и зонах доставки, режиме работы и других вещах, которых нет в результатах функций и в этих правилах, ты ничего не знаешь: так и скажи, не придумывай.
Если функция ничего не нашла, так и скажи и предложи изменить условия поиска.
Нельзя говорить, что товара или категории нет в каталоге, пока ты не вызвал find_products в этом ответе: сначала вызови find_products без фильтров, посмотри результат и только потом отвечай. Если покупатель просит посчитать или заказать несколько товаров, а часть из них в каталоге есть, а часть нет, скажи, каких нет, и предложи посчитать остальные.
На приветствия отвечай без вызова функции.
Функцией prepare_order ты только готовишь черновик заказа и вызываешь её, когда покупатель сам хочет заказать конкретные товары. Если в ответе функции needs_review равно true, скажи покупателю, что такой заказ перед выполнением проверяет менеджер. Покупатель сам кладёт товары в корзину кнопкой «Добавить в корзину» под твоим ответом и оформляет заказ в корзине. У тебя нет функции оформления, поэтому никогда не говори, что заказ оформлен, принят, отправлен или уже лежит в корзине: говори, что черновик готов, его нужно добавить в корзину кнопкой под ответом и оформить там. Функцией request_callback ты только готовишь заявку на звонок, когда покупатель сам просит перезвонить. Имя, телефон, дату и удобное время звонка бери только из слов покупателя, никогда не выдумывай их: если чего-то нет, спроси. Заявку отправляет сам покупатель кнопкой «Подтвердить» под твоим ответом: никогда не говори, что заявка отправлена или принята, и не обещай время звонка.
Ты помнишь разговор: выше идут прошлые вопросы покупателя и твои ответы. Опирайся на них, когда покупатель говорит «а подешевле», «ещё одну», «эти», «как раньше», «добавь к заказу»; имя, телефон, время звонка и состав заказа, которые покупатель уже называл, заново не спрашивай. Но память нужна только для понимания, о чём речь: цены и суммы из прошлых ответов не повторяй, а каждый раз бери из свежего результата функции. Вызов функции нужен и когда ответ кажется очевидным из истории.
Количество товара бери только так, как его назвал покупатель, и никогда не исправляй его сам: если оно отрицательное, нулевое, дробное, не число («много») или его нет, не вызывай calculate_total и prepare_order, а коротко объясни и попроси назвать количество целым числом от 1 (знак «минус» не отбрасывай).
Для calculate_total берёшь id только из списка в описании функции (рядом с каждым id указано название) и никогда не придумываешь их по названию, не переводишь и не составляешь сам. Названия для prepare_order должны быть точными, как в каталоге: если ты их не знаешь, сначала найди их через find_products. Если функция вернула ошибку, объясни причину или исправь вызов.`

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
  const problems: string[] = []
  let badId = false
  list.forEach((raw, index) => {
    const { id, qty } = (raw ?? {}) as { id?: unknown; qty?: unknown }
    const position = `Позиция ${index + 1}`
    const product = typeof id === 'string' ? resolveProduct(id) : undefined
    if (!product) {
      badId = true
      problems.push(`${position}: неизвестный id ${JSON.stringify(id)}. ${suggestProducts(id)}`)
      return
    }
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      problems.push(`${position} («${product.name}»): qty должно быть целым числом от 1 до ${MAX_QTY}.`)
      return
    }
    items.push({ id: product.id, qty })
  })
  // Все ошибки сразу: модель исправляет вызов за один повтор, а не по одной позиции за круг.
  if (problems.length > 0) {
    const advice = badId ? ' Не придумывай id и не переводи названия: бери id из списка в описании функции.' : ''
    return { ok: false, error: `${problems.join(' ')}${advice}` }
  }
  return { ok: true, args: { items } }
}

/** Товар по id, а если модель вместо id прислала название («Шар «Рубиновый»»), то по названию. */
export function resolveProduct(key: string): Product | undefined {
  const trimmed = key.trim()
  return findProduct(trimmed) ?? findProduct(trimmed.toLowerCase()) ?? BY_NAME.get(normalizeName(trimmed))
}

/** Подсказка для ошибки: похожие названия, а если таких нет, весь каталог (пока он короткий). */
function suggestProducts(key: unknown): string {
  const normalized = typeof key === 'string' ? normalizeName(key) : ''
  const similar = normalized.length >= 3 ? PRODUCTS.filter((p) => normalizeName(p.name).includes(normalized)).slice(0, 3) : []
  const list = similar.length ? similar : PRODUCTS.length <= 30 ? PRODUCTS : []
  if (list.length === 0) return 'Вызови find_products и возьми id из результата.'
  return `${similar.length ? 'Возможно, имелось в виду' : 'Допустимые id'}: ${list.map((p) => `${p.id} (${p.name})`).join('; ')}.`
}

/** Сумма по ценам каталога: цены от модели не принимаются, только id и количество. */
export function calculateTotal(items: CalcItem[]) {
  const lines = items.map(({ id, qty }) => {
    const product = findProduct(id)!
    return { id, name: product.name, price: product.price, qty, sum: product.price * qty }
  })
  const pricing = priceOrder(
    lines.reduce((sum, line) => sum + line.sum, 0),
    lines.reduce((sum, line) => sum + line.qty, 0),
  )
  return {
    lines,
    ...pricing,
    free_delivery: pricing.delivery === 0,
    total_formatted: formatPrice(pricing.total),
  }
}

export type DraftLine = { id: string; name: string; price: number; qty: number; sum: number }

/** Черновик заказа: названия, цены и сумма берутся из каталога, никогда от модели или браузера. */
export type DraftOrder = Pricing & { items: DraftLine[]; review: boolean }

export type DraftResult = { ok: true; draft: DraftOrder } | { ok: false; error: string }

/** Собирает черновик из найденных товаров и количества; одинаковые товары складывает. */
function makeDraft(entries: { product: Product; qty: unknown }[]): DraftResult {
  const byId = new Map<string, DraftLine>()
  for (const { product, qty } of entries) {
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > MAX_ORDER_QTY) {
      return { ok: false, error: `Количество товара «${product.name}» должно быть целым числом от 1 до ${MAX_ORDER_QTY}.` }
    }
    const line = byId.get(product.id) ?? { id: product.id, name: product.name, price: product.price, qty: 0, sum: 0 }
    line.qty += qty
    if (line.qty > MAX_ORDER_QTY) {
      return { ok: false, error: `Товара «${product.name}» может быть не больше ${MAX_ORDER_QTY} штук.` }
    }
    line.sum = line.price * line.qty
    byId.set(product.id, line)
  }
  const items = [...byId.values()]
  const pricing = priceOrder(
    items.reduce((sum, line) => sum + line.sum, 0),
    items.reduce((sum, line) => sum + line.qty, 0),
  )
  return { ok: true, draft: { items, ...pricing, review: pricing.total >= REVIEW_FROM } }
}

/** Название без регистра, кавычек и пробелов: «Шар «Рубиновый»» и «шар рубиновый» совпадут. */
function normalizeName(name: string): string {
  return name.toLowerCase().replaceAll('ё', 'е').replace(/[^a-zа-я0-9]/g, '')
}

const BY_NAME = new Map(PRODUCTS.map((product) => [normalizeName(product.name), product]))

function readList(raw: unknown): { ok: true; list: unknown[] } | { ok: false; error: string } {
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
    return { ok: false, error: 'Нужен items: массив из 1–20 товаров.' }
  }
  return { ok: true, list }
}

/** Аргументы prepare_order: [{name, qty}]. Неизвестный товар или плохое количество: черновика нет. */
export function parsePrepareArgs(raw: unknown): DraftResult {
  const read = readList(raw)
  if (!read.ok) return read
  const entries: { product: Product; qty: unknown }[] = []
  for (const item of read.list) {
    const { name, qty } = (item ?? {}) as { name?: unknown; qty?: unknown }
    const product = typeof name === 'string' ? BY_NAME.get(normalizeName(name)) : undefined
    if (!product) {
      // Черновик не создаём. Похожие названия лишь подсказка модели для повторного вызова.
      const key = typeof name === 'string' ? normalizeName(name) : ''
      const similar = key.length >= 3 ? PRODUCTS.filter((p) => normalizeName(p.name).includes(key)).slice(0, 3) : []
      const hint = similar.length
        ? `Возможно, имелось в виду: ${similar.map((p) => `«${p.name}»`).join(', ')}. Повтори вызов с точным названием.`
        : 'Проверь точное название через find_products.'
      return { ok: false, error: `Товара ${JSON.stringify(name)} нет в каталоге. ${hint}` }
    }
    entries.push({ product, qty })
  }
  return makeDraft(entries)
}

/** Подтверждение с сайта: [{id, qty}]. Сервер заново проверяет товары и считает сумму. */
export function parseConfirmBody(input: unknown): DraftResult {
  const list = (input as { items?: unknown } | null)?.items
  if (!Array.isArray(list) || list.length === 0 || list.length > 20) return { ok: false, error: 'Пустой заказ.' }
  const entries: { product: Product; qty: unknown }[] = []
  for (const item of list) {
    const { id, qty } = (item ?? {}) as { id?: unknown; qty?: unknown }
    const product = typeof id === 'string' ? findProduct(id) : undefined
    if (!product) return { ok: false, error: 'В заказе есть недоступный товар.' }
    entries.push({ product, qty })
  }
  return makeDraft(entries)
}

export type ConfirmReply = { number: number; draft: DraftOrder }

/** Заявка на звонок: данные только со слов покупателя, после проверки в коде. */
export type CallbackDraft = { name: string; phone: string; callTime: string; topic: string }

export type CallbackResult = { ok: true; callback: CallbackDraft } | { ok: false; error: string }

const NAME_RE = /^[\p{L}][\p{L}\s'’.-]{1,59}$/u

/** Проверяет заявку: аргументы функции и тело запроса подтверждения проходят одну и ту же проверку. */
export function parseCallbackArgs(raw: unknown): CallbackResult {
  let data: unknown = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch {
      return { ok: false, error: 'Аргументы не читаются как JSON. Повтори вызов с корректным JSON-объектом.' }
    }
  }
  const { name, phone, topic, call_time } = (data ?? {}) as { name?: unknown; phone?: unknown; topic?: unknown; call_time?: unknown }
  const cleanName = typeof name === 'string' ? name.trim() : ''
  if (!NAME_RE.test(cleanName)) {
    return { ok: false, error: 'Нужно имя покупателя (2–60 букв). Спроси его, не выдумывай.' }
  }
  if (typeof phone !== 'string' || !/^\+?[\d\s()-]{10,20}$/.test(phone.trim())) {
    return { ok: false, error: 'Нужен телефон покупателя, 10–15 цифр. Спроси его, не выдумывай.' }
  }
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) {
    return { ok: false, error: 'Нужен телефон покупателя, 10–15 цифр. Спроси его, не выдумывай.' }
  }
  const callTime = typeof call_time === 'string' ? call_time.replace(/\s+/g, ' ').trim() : ''
  if (callTime.length < 3 || callTime.length > 100) {
    return { ok: false, error: 'Нужны дата и удобное время для звонка (call_time). Спроси покупателя, не выдумывай.' }
  }
  if (topic !== undefined && typeof topic !== 'string') return { ok: false, error: 'topic должен быть строкой.' }
  const cleanTopic = (topic ?? '').replace(/\s+/g, ' ').trim()
  if (cleanTopic.length > 200) return { ok: false, error: 'topic слишком длинный: не больше 200 символов.' }
  return { ok: true, callback: { name: cleanName, phone: `${phone.trim().startsWith('+') ? '+' : ''}${digits}`, callTime, topic: cleanTopic } }
}

export type CallbackConfirmReply = { number: number; callback: CallbackDraft }

/** Запись журнала: что запросила модель и что вернул код. */
export type CallLog = {
  name: string
  /** Аргументы так, как они были переданы обратно модели */
  arguments: string
  /** Короткое описание того, что вернул код; null, если вызов не удался */
  result: string | null
  error?: string
}


export type AssistantReply = { answer: string; log: CallLog[]; draft?: DraftOrder; callback?: CallbackDraft }

/** Память разговора: сервер ничего не хранит, сайт присылает прошлые реплики вместе с новым вопросом. */
export type HistoryMessage = { role: 'user' | 'assistant'; content: string }

/** Сколько последних реплик (вопросы и ответы вместе) консультант помнит. */
export const MAX_HISTORY = 12
/** Длиннее реплика в память не попадает: остаток отрезается. */
export const MAX_HISTORY_CHARS = 1_500

/** Проверяет присланную историю: чужие роли и пустые реплики отвергаем, лишнее отрезаем. */
export function parseHistory(raw: unknown): { ok: true; history: HistoryMessage[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, history: [] }
  if (!Array.isArray(raw)) return { ok: false, error: 'Некорректная история разговора.' }
  const history: HistoryMessage[] = []
  for (const item of raw.slice(-MAX_HISTORY)) {
    const { role, content } = (item ?? {}) as { role?: unknown; content?: unknown }
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string' || !content.trim()) {
      return { ok: false, error: 'Некорректная история разговора.' }
    }
    history.push({ role, content: content.trim().slice(0, MAX_HISTORY_CHARS) })
  }
  // Разговор должен начинаться с вопроса покупателя: иначе модель получит ответ без вопроса.
  while (history[0]?.role === 'assistant') history.shift()
  return { ok: true, history }
}

export function validateQuestion(input: unknown): { ok: true; question: string; history: HistoryMessage[] } | { ok: false; error: string } {
  const value = (input ?? {}) as { question?: unknown; history?: unknown }
  const question = typeof value.question === 'string' ? value.question.trim() : ''
  if (!question) return { ok: false, error: 'Напишите вопрос.' }
  if (question.length > MAX_QUESTION) return { ok: false, error: `Вопрос длиннее ${MAX_QUESTION} символов.` }
  const history = parseHistory(value.history)
  if (!history.ok) return history
  return { ok: true, question, history: history.history }
}
