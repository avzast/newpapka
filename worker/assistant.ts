import { pluralGoods, formatPrice } from '../shared/products.ts'
import {
  MAX_ROUNDS,
  MODEL,
  SYSTEM_PROMPT,
  TOOLS,
  calculateTotal,
  findProducts,
  parseCallbackArgs,
  parseCalcArgs,
  parseConfirmBody,
  parseFindArgs,
  parsePrepareArgs,
  validateQuestion,
  type AssistantReply,
  type CallLog,
  type CallbackConfirmReply,
  type CallbackDraft,
  type ConfirmReply,
  type DraftOrder,
} from '../shared/assistant.ts'

type ToolCall = { id?: string; type?: string; function?: { name?: string; arguments?: unknown } }

type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string }

function fail(status: number, error: string) {
  return Response.json({ error }, { status })
}

/** Достаёт ответ модели из формата chat completions. */
function readChoice(output: unknown): { content: string; toolCalls: ToolCall[] } {
  const message = (output as { choices?: { message?: { content?: unknown; tool_calls?: unknown } }[] })?.choices?.[0]?.message
  return {
    content: typeof message?.content === 'string' ? message.content.trim() : '',
    toolCalls: Array.isArray(message?.tool_calls) ? (message.tool_calls as ToolCall[]) : [],
  }
}

type ToolRun = { ok: true; content: unknown; summary: string; draft?: DraftOrder; callback?: CallbackDraft } | { ok: false; error: string }

/** Проверяет аргументы от модели и выполняет функцию. Здесь код, а не модель, берёт цены и суммы. */
function runTool(name: string, raw: unknown): ToolRun {
  if (name === 'find_products') {
    const parsed = parseFindArgs(raw)
    if (!parsed.ok) return parsed
    const products = findProducts(parsed.args)
    return { ok: true, content: { count: products.length, products }, summary: pluralGoods(products.length) }
  }
  if (name === 'calculate_total') {
    const parsed = parseCalcArgs(raw)
    if (!parsed.ok) return parsed
    const result = calculateTotal(parsed.args.items)
    return { ok: true, content: result, summary: `сумма ${formatPrice(result.total)}, позиций: ${result.lines.length}${result.discount ? ', скидка' : ''}${result.delivery ? '' : ', доставка бесплатно'}` }
  }
  if (name === 'request_callback') {
    const result = parseCallbackArgs(raw)
    if (!result.ok) return result
    const { callback } = result
    return {
      ok: true,
      callback,
      summary: 'заявка на звонок подготовлена',
      content: {
        status: 'draft_only',
        note: 'Это только черновик заявки. Она НЕ отправлена: её подтверждает покупатель кнопкой на сайте.',
        name: callback.name,
        phone: callback.phone,
        call_time: callback.callTime,
        topic: callback.topic,
      },
    }
  }
  if (name === 'prepare_order') {
    const result = parsePrepareArgs(raw)
    if (!result.ok) return result
    const { draft } = result
    return {
      ok: true,
      draft,
      summary: `черновик: позиций ${draft.items.length}, сумма ${formatPrice(draft.total)}${draft.review ? ', нужна проверка' : ''}`,
      content: {
        status: 'draft_only',
        note: 'Это только черновик. Заказ НЕ оформлен и в корзине его нет: покупатель сам добавляет товары в корзину кнопкой на сайте и оформляет заказ там.',
        items: draft.items,
        subtotal: draft.subtotal,
        discount: draft.discount,
        delivery: draft.delivery,
        total: draft.total,
        total_formatted: formatPrice(draft.total),
        needs_review: draft.review,
      },
    }
  }
  return { ok: false, error: `Неизвестная функция «${name}». Доступны find_products, calculate_total, prepare_order и request_callback.` }
}

export async function assistant(request: Request, env: Env) {
  const body = await request.text()
  // Вопрос до 500 символов плюс история до 12 реплик по 1500 символов (кириллица в JSON может быть длиннее).
  if (body.length > 60_000) return fail(413, 'Слишком длинный запрос.')

  let input: unknown
  try {
    input = JSON.parse(body)
  } catch {
    return fail(400, 'Некорректный запрос.')
  }
  const checked = validateQuestion(input)
  if (!checked.ok) return fail(400, checked.error)

  const messages: Message[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...checked.history,
    { role: 'user', content: checked.question },
  ]
  const log: CallLog[] = []
  let retried = false
  let draft: DraftOrder | undefined
  let callback: CallbackDraft | undefined

  try {
    for (let round = 0; round <= MAX_ROUNDS; round++) {
      // В последнем круге функции не предлагаем: модель обязана ответить текстом.
      const withTools = round < MAX_ROUNDS
      const output = await env.AI.run(MODEL, {
        messages,
        ...(withTools ? { tools: TOOLS, tool_choice: 'auto' } : {}),
        max_tokens: 700,
        temperature: 0.3,
        chat_template_kwargs: { enable_thinking: false },
      } as never)
      const choice = readChoice(output)
      const { toolCalls } = choice
      // Служебные пометки модели («thought <channel|>») покупателю не показываем.
      const content = choice.content.includes('<channel|>') ? choice.content.slice(choice.content.indexOf('<channel|>') + '<channel|>'.length).trim() : choice.content

      if (toolCalls.length === 0 || !withTools) {
        // Иногда модель вместо ответа выводит текст вызова функции: такое покупателю не показываем.
        const leaked = /<\|?tool_call/.test(content)
        if ((leaked || !content) && withTools && !retried) {
          // Один повтор: просим вызвать функцию как положено или ответить обычным текстом.
          retried = true
          messages.push({ role: 'user', content: 'Не выводи служебный текст. Вызови нужную функцию как положено или ответь покупателю обычным текстом.' })
          continue
        }
        // Расчёт пробовали, но ни разу не получили сумму от функции: любая сумма в тексте была бы выдумкой.
        const calcFailed = log.some((entry) => entry.name === 'calculate_total') && !log.some((entry) => entry.name === 'calculate_total' && entry.result !== null)
        const invented = calcFailed && /₸|тенге|тг/i.test(content)
        const answer = invented
          ? 'Не удалось посчитать сумму заказа. Назовите товары точными названиями из каталога и количество, и я попробую снова.'
          : !content || leaked
            ? 'Не получилось обработать запрос. Попробуйте сформулировать иначе, например с точным названием товара.'
            : content
        const reply: AssistantReply = { answer, log, ...(draft ? { draft } : {}), ...(callback ? { callback } : {}) }
        return Response.json(reply)
      }

      // Сначала записываем вызовы в историю, подменяя нечитаемые аргументы на {}.
      const calls = toolCalls.map((call, index) => {
        const id = call.id || `call_${round}_${index}`
        const name = call.function?.name ?? ''
        const raw = call.function?.arguments
        const run = runTool(name, raw)
        const unreadable = typeof raw === 'string' && !run.ok && /JSON/.test(run.error)
        const sent = unreadable ? '{}' : typeof raw === 'string' ? raw : JSON.stringify(raw ?? {})
        return { id, name, run, sent }
      })

      messages.push({
        role: 'assistant',
        content: content || null,
        tool_calls: calls.map(({ id, name, sent }) => ({ id, type: 'function' as const, function: { name, arguments: sent } })),
      })

      for (const { id, name, run, sent } of calls) {
        if (run.ok) {
          if (run.draft) draft = run.draft
          if (run.callback) callback = run.callback
          log.push({ name, arguments: sent, result: run.summary })
          messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(run.content) })
        } else {
          log.push({ name, arguments: sent, result: null, error: run.error })
          messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify({ error: run.error }) })
        }
      }
    }
    return fail(500, 'Консультант не смог ответить. Попробуйте ещё раз.')
  } catch (error) {
    console.error('assistant failed', error)
    return fail(502, 'Консультант сейчас недоступен. Попробуйте позже.')
  }
}

/**
 * Подтверждение черновика. Модель здесь не участвует: сайт присылает только id и количество,
 * сервер заново проверяет товары и считает сумму. Заказ никуда не сохраняется, только выдаётся номер.
 */
export async function confirmOrder(request: Request) {
  const body = await request.text()
  if (body.length > 4_000) return fail(413, 'Слишком длинный запрос.')

  let input: unknown
  try {
    input = JSON.parse(body)
  } catch {
    return fail(400, 'Некорректный запрос.')
  }
  const result = parseConfirmBody(input)
  if (!result.ok) return fail(400, result.error)

  const number = 100_000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900_000)
  const reply: ConfirmReply = { number, draft: result.draft }
  return Response.json(reply, { status: 201 })
}

/**
 * Подтверждение заявки на звонок: модель не участвует. Сервер заново проверяет данные и выдаёт номер.
 * Имя и телефон никуда не сохраняются и не пишутся в логи.
 */
export async function confirmCallback(request: Request) {
  const body = await request.text()
  if (body.length > 2_000) return fail(413, 'Слишком длинный запрос.')

  let input: unknown
  try {
    input = JSON.parse(body)
  } catch {
    return fail(400, 'Некорректный запрос.')
  }
  const result = parseCallbackArgs(input)
  if (!result.ok) return fail(400, result.error)

  const number = 100_000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900_000)
  const reply: CallbackConfirmReply = { number, callback: result.callback }
  return Response.json(reply, { status: 201 })
}
