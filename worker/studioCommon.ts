// Общее для фотостудии и турнира: ключи KV, разбор запросов, картинки для моделей.
export const MAX_INPUT_BYTES = 1_000_000

export function fail(status: number, error: string) {
  return Response.json({ error }, { status })
}

export const imageKey = (id: string) => `image:${id}`
export const versionPrefix = (productId: string) => `version:${productId}:`
export const sizeKey = (productId: string) => `size:${productId}`
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.text()
  if (body.length > 10_000) return null
  try {
    const value: unknown = JSON.parse(body)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function dataUrl(bytes: Uint8Array, mime: string) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${mime};base64,${btoa(binary)}`
}

/** Текстовый ответ модели. Служебные метки gemma считаются пустым ответом. */
export async function ask(env: Env, model: string, input: Record<string, unknown>) {
  const output = (await env.AI.run(model as never, input as never)) as { choices?: { message?: { content?: unknown } }[] }
  const content = output.choices?.[0]?.message?.content
  return typeof content === 'string' && !content.includes('<channel|>') ? content.trim() : ''
}
