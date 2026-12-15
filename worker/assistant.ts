import {
  MAX_ROUNDS,
  MODEL,
  SYSTEM_PROMPT,
  TOOLS,
  findProducts,
  parseFindArgs,
  validateQuestion,
  type AssistantReply,
  type CallLog,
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

export async function assistant(request: Request, env: Env) {
  const body = await request.text()
  if (body.length > 4_000) return fail(413, 'Слишком длинный запрос.')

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
    { role: 'user', content: checked.question },
  ]
  const log: CallLog[] = []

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
      const { content, toolCalls } = readChoice(output)

      if (toolCalls.length === 0 || !withTools) {
        const reply: AssistantReply = { answer: content || 'Не удалось получить ответ. Попробуйте переформулировать вопрос.', log }
        return Response.json(reply)
      }

      // Сначала записываем вызовы в историю, подменяя нечитаемые аргументы на {}.
      const calls = toolCalls.map((call, index) => {
        const id = call.id || `call_${round}_${index}`
        const name = call.function?.name ?? ''
        const raw = call.function?.arguments
        const parsed = name === 'find_products' ? parseFindArgs(raw) : { ok: false as const, error: `Неизвестная функция «${name}». Доступна только find_products.` }
        const unreadable = typeof raw === 'string' && !parsed.ok && /JSON/.test(parsed.error)
        const sent = unreadable ? '{}' : typeof raw === 'string' ? raw : JSON.stringify(raw ?? {})
        return { id, name, parsed, sent }
      })

      messages.push({
        role: 'assistant',
        content: content || null,
        tool_calls: calls.map(({ id, name, sent }) => ({ id, type: 'function' as const, function: { name, arguments: sent } })),
      })

      for (const { id, name, parsed, sent } of calls) {
        if (parsed.ok) {
          const products = findProducts(parsed.args)
          log.push({ name, arguments: sent, found: products.length })
          messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify({ count: products.length, products }) })
        } else {
          log.push({ name, arguments: sent, found: null, error: parsed.error })
          messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify({ error: parsed.error }) })
        }
      }
    }
    return fail(500, 'Консультант не смог ответить. Попробуйте ещё раз.')
  } catch (error) {
    console.error('assistant failed', error)
    return fail(502, 'Консультант сейчас недоступен. Попробуйте позже.')
  }
}
