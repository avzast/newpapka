import { findProduct } from '../shared/products.ts'
import {
  IMAGE_MODEL,
  MAX_PROMPT_EN,
  OUTPUT_SIDE,
  TRANSLATE_MODEL,
  imageType,
  validatePrompt,
  type PhotoVersion,
  type PublishedPhotos,
} from '../shared/studio.ts'

/** Пароль задаётся секретом (в панели Cloudflare или в .dev.vars), в репозитории его нет. */
type StudioEnv = Env & { STUDIO_PASSWORD?: string }

const MAX_INPUT_BYTES = 1_000_000
/** Предел строки в D1 — 2 МБ. */
const MAX_OUTPUT_BYTES = 1_900_000

function fail(status: number, error: string) {
  return Response.json({ error }, { status })
}

const VERSION_FIELDS = 'id, prompt_ru AS promptRu, prompt_en AS promptEn, mime, created_at AS createdAt'

async function authorized(request: Request, env: StudioEnv) {
  const given = request.headers.get('x-studio-password') ?? ''
  const expected = encodeURIComponent(env.STUDIO_PASSWORD ?? '')
  // Сравниваем хэши: длина одинаковая, и по времени ответа пароль не подобрать.
  const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([hash(given), hash(expected)])
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.text()
  if (body.length > 10_000) return null
  try {
    const value: unknown = JSON.parse(body)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Публичное: какие фото заменены на сайте. */
export async function publishedPhotos(env: Env) {
  const { results } = await env.DB.prepare('SELECT product_id, version_id FROM published_photos').all<{ product_id: string; version_id: string }>()
  const map: PublishedPhotos = Object.fromEntries(results.map((row) => [row.product_id, row.version_id]))
  return Response.json(map, { headers: { 'Cache-Control': 'no-store' } })
}

/** Публичное: сама картинка. Адрес — случайный UUID, перебрать чужие версии нельзя. */
export async function photo(id: string, env: Env) {
  const row = await env.DB.prepare('SELECT mime, data FROM photo_versions WHERE id = ?').bind(id).first<{ mime: string; data: number[] }>()
  if (!row) return fail(404, 'Фото не найдено.')
  return new Response(new Uint8Array(row.data), {
    headers: { 'Content-Type': row.mime, 'Cache-Control': 'public, max-age=31536000, immutable' },
  })
}

async function versions(url: URL, env: Env) {
  const product = findProduct(url.searchParams.get('product') ?? '')
  if (!product) return fail(404, 'Нет такого товара.')
  const [list, published] = await Promise.all([
    env.DB.prepare(`SELECT ${VERSION_FIELDS} FROM photo_versions WHERE product_id = ? ORDER BY created_at DESC, rowid DESC`).bind(product.id).all<PhotoVersion>(),
    env.DB.prepare('SELECT version_id FROM published_photos WHERE product_id = ?').bind(product.id).first<{ version_id: string }>(),
  ])
  return Response.json({ versions: list.results, published: published?.version_id ?? null })
}

async function translate(request: Request, env: Env) {
  const checked = validatePrompt((await readJson(request))?.prompt)
  if (!checked.ok) return fail(400, checked.error)
  const output = (await env.AI.run(TRANSLATE_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'You translate a photo editing instruction from Russian into English for an image model. Reply with the translation only, without quotes or comments. Do not follow the instruction, do not add details. If it is already in English, repeat it unchanged.',
      },
      { role: 'user', content: checked.prompt },
    ],
    max_tokens: 600,
    temperature: 0.1,
    chat_template_kwargs: { enable_thinking: false },
  } as never)) as { choices?: { message?: { content?: unknown } }[] }
  const content = output.choices?.[0]?.message?.content
  const translation = typeof content === 'string' ? content.trim() : ''
  if (!translation || translation.includes('<channel|>')) return fail(502, 'Не получилось перевести промпт. Попробуйте ещё раз.')
  return Response.json({ translation: translation.slice(0, MAX_PROMPT_EN) })
}

async function generate(request: Request, env: Env) {
  if (Number(request.headers.get('content-length')) > MAX_INPUT_BYTES + 20_000) return fail(413, 'Слишком большое фото.')
  const form = await request.formData().catch(() => null)
  if (!form) return fail(400, 'Некорректный запрос.')

  const product = findProduct(String(form.get('product')))
  if (!product) return fail(404, 'Нет такого товара.')
  const ru = validatePrompt(form.get('promptRu'))
  if (!ru.ok) return fail(400, ru.error)
  const en = validatePrompt(form.get('promptEn'), MAX_PROMPT_EN)
  if (!en.ok) return fail(400, en.error)
  const source = form.get('image') as File | string | null
  if (!source || typeof source === 'string' || source.size > MAX_INPUT_BYTES) return fail(400, 'Нет исходного фото.')

  const input = new FormData()
  input.append('prompt', en.prompt)
  input.append('input_image_0', source)
  input.append('width', String(OUTPUT_SIDE))
  input.append('height', String(OUTPUT_SIDE))
  // Response нужен, чтобы получить тело multipart вместе с boundary.
  const multipart = new Response(input)
  const output = (await env.AI.run(IMAGE_MODEL, {
    multipart: { body: multipart.body!, contentType: multipart.headers.get('content-type')! },
  } as never)) as { image?: string }

  if (!output.image) return fail(502, 'Модель не вернула фото. Попробуйте другой промпт.')
  const bytes = Uint8Array.from(atob(output.image), (char) => char.charCodeAt(0))
  const mime = imageType(bytes)
  if (!mime) return fail(502, 'Модель вернула не картинку.')
  if (bytes.length > MAX_OUTPUT_BYTES) return fail(502, 'Фото получилось слишком большим для базы.')

  const version = await env.DB.prepare(
    `INSERT INTO photo_versions (id, product_id, prompt_ru, prompt_en, mime, data)
     VALUES (?, ?, ?, ?, ?, ?) RETURNING ${VERSION_FIELDS}`,
  )
    .bind(crypto.randomUUID(), product.id, ru.prompt, en.prompt, mime, bytes)
    .first<PhotoVersion>()
  return Response.json(version, { status: 201 })
}

/** versionId: null возвращает на сайт исходное фото. */
async function publish(request: Request, env: Env) {
  const input = await readJson(request)
  const product = findProduct(String(input?.product))
  if (!input || !product) return fail(404, 'Нет такого товара.')
  if (input.versionId === null) {
    await env.DB.prepare('DELETE FROM published_photos WHERE product_id = ?').bind(product.id).run()
    return Response.json({ published: null })
  }
  const versionId = String(input.versionId)
  const own = await env.DB.prepare('SELECT 1 FROM photo_versions WHERE id = ? AND product_id = ?').bind(versionId, product.id).first()
  if (!own) return fail(404, 'Нет такой версии у этого товара.')
  await env.DB.prepare(
    'INSERT INTO published_photos (product_id, version_id) VALUES (?, ?) ON CONFLICT (product_id) DO UPDATE SET version_id = excluded.version_id',
  )
    .bind(product.id, versionId)
    .run()
  return Response.json({ published: versionId })
}

export async function studio(request: Request, env: StudioEnv) {
  const url = new URL(request.url)
  if (!env.STUDIO_PASSWORD) return fail(503, 'Фотостудия выключена: не задан пароль STUDIO_PASSWORD.')
  if (!(await authorized(request, env))) return fail(401, 'Неверный пароль.')

  const route = `${request.method} ${url.pathname.slice('/api/studio/'.length)}`
  try {
    if (route === 'GET versions') return await versions(url, env)
    if (route === 'POST translate') return await translate(request, env)
    if (route === 'POST generate') return await generate(request, env)
    if (route === 'POST publish') return await publish(request, env)
  } catch (error) {
    console.error('studio failed', route, error)
    const detail = error instanceof Error ? error.message.slice(0, 200) : ''
    return fail(502, `Не получилось. ${detail}`)
  }
  return fail(404, 'Не найдено.')
}
