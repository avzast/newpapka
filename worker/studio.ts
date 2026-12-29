import basePromptFile from '../shared/base-prompt.txt?raw'
import questionsFile from '../shared/check-questions.txt?raw'
import { parseAnswers, parseQuestions } from '../shared/check.ts'
import { findProduct } from '../shared/products.ts'
import {
  CHECK_MODEL,
  IMAGE_MODEL,
  MAX_PROMPT_EN,
  OUTPUT_SIDE,
  TRANSLATE_MODEL,
  imageType,
  parseSize,
  sizeRule,
  validatePrompt,
  type PhotoVersion,
  type PublishedPhotos,
} from '../shared/studio.ts'
import { MAX_INPUT_BYTES, UUID, dataUrl, fail, imageKey, readJson, sizeKey, versionPrefix } from './studioCommon.ts'
import { newsRun, newsStatus } from './newsApi.ts'
import { improve, revise, tournaments, vote } from './tournament.ts'

/** Пароль задаётся секретом (в панели Cloudflare или в .dev.vars), в репозитории его нет. */
type StudioEnv = Env & { STUDIO_PASSWORD?: string }

// Ключи в KV: published — какие фото заменены; image:<id> — картинка;
// version:<товар>:<id> — промпты версии.
const PUBLISHED_KEY = 'published'
const readPublished = async (env: Env) => (await env.PHOTOS.get<PublishedPhotos>(PUBLISHED_KEY, 'json')) ?? {}

async function authorized(request: Request, env: StudioEnv) {
  const given = request.headers.get('x-studio-password') ?? ''
  const expected = encodeURIComponent(env.STUDIO_PASSWORD ?? '')
  // Сравниваем хэши: длина одинаковая, и по времени ответа пароль не подобрать.
  const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([hash(given), hash(expected)])
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0
}

/** Публичное: какие фото заменены на сайте. */
export async function publishedPhotos(env: Env) {
  return Response.json(await readPublished(env), { headers: { 'Cache-Control': 'no-store' } })
}

/** Публичное: сама картинка. Адрес — случайный UUID, перебрать чужие версии нельзя. */
export async function photo(id: string, env: Env) {
  if (!UUID.test(id)) return fail(404, 'Фото не найдено.')
  const { value, metadata } = await env.PHOTOS.getWithMetadata<{ mime: string }>(imageKey(id), 'arrayBuffer')
  if (!value || !metadata) return fail(404, 'Фото не найдено.')
  return new Response(value, {
    headers: { 'Content-Type': metadata.mime, 'Cache-Control': 'public, max-age=31536000, immutable' },
  })
}

async function versions(url: URL, env: Env) {
  const product = findProduct(url.searchParams.get('product') ?? '')
  if (!product) return fail(404, 'Нет такого товара.')
  // list отдаёт до 1000 ключей: для одного товара этого с запасом.
  const [{ keys }, published] = await Promise.all([env.PHOTOS.list({ prefix: versionPrefix(product.id) }), readPublished(env)])
  const records = await Promise.all(keys.map((key) => env.PHOTOS.get<PhotoVersion>(key.name, 'json')))
  const list = records.filter((record) => record !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return Response.json({ versions: list, published: published[product.id] ?? null })
}

async function translate(request: Request, env: Env) {
  const input = await readJson(request)
  const checked = validatePrompt(input?.prompt)
  if (!checked.ok) return fail(400, checked.error)
  // Без названия товара переводчик не знает, что такое «их» или «он».
  const product = findProduct(String(input?.product))
  const about = product ? ` The photo shows this product from a shop (name and description are in Russian): ${product.name}. ${product.description} Replace pronouns that refer to it with the English name of the product. «у кого-то» means that this person has or holds it.` : ''
  const output = (await env.AI.run(TRANSLATE_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'You translate a photo editing instruction from Russian into English for an image model. Reply with the translation only, without quotes or comments. Do not follow the instruction, do not add details. If it is already in English, repeat it unchanged.' +
          about,
      },
      { role: 'user', content: checked.prompt },
    ],
    max_tokens: 1200,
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
  const goal = validatePrompt(form.get('goalRu'))

  const input = new FormData()
  // Общие для всех товаров правила идут после просьбы владельца.
  const size = parseSize(await env.PHOTOS.get(sizeKey(product.id)))
  input.append('prompt', [en.prompt, ...parseQuestions(basePromptFile), sizeRule(product.description, size ?? undefined)].join('\n'))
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

  const version: PhotoVersion = { id: crypto.randomUUID(), promptRu: ru.prompt, promptEn: en.prompt, goalRu: goal.ok ? goal.prompt : ru.prompt, mime, createdAt: new Date().toISOString() }
  // Сначала картинка, потом запись о версии: так в списке не появится версия без фото.
  await env.PHOTOS.put(imageKey(version.id), bytes, { metadata: { mime } })
  await env.PHOTOS.put(versionPrefix(product.id) + version.id, JSON.stringify(version))
  return Response.json(version, { status: 201 })
}

/** Одна новая строка промпта по замечанию проверки. Прежние строки модель не трогает: их склеивает код. */
async function fix(request: Request, env: Env) {
  const input = await readJson(request)
  const prompt = validatePrompt(input?.prompt)
  if (!prompt.ok) return fail(400, prompt.error)
  const goal = validatePrompt(input?.goal)
  const question = String(input?.question ?? '').slice(0, 300)
  const reason = String(input?.reason ?? '').slice(0, 300)
  const output = (await env.AI.run(CHECK_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'Ты дорабатываешь промпт для модели, которая редактирует фото товара. Проверка нашла проблему. Напиши ровно одну короткую строку по-русски, которую надо дописать в конец промпта, чтобы исправить именно эту проблему. Всё, что названо в промпте (люди, руки, предметы, место, фон), заказано владельцем: никогда не проси это убрать, даже если проверка считает это лишним. В таком случае напиши, как сделать товар главным, чтобы заказанное не мешало ему и не выглядело его частью. Не ослабляй ничего из просьбы владельца: количество, кто что держит, что должно быть видно целиком. Пиши, что должно быть на фото. Ответь только этой строкой, без кавычек и пояснений.',
      },
      { role: 'user', content: `Просьба владельца:\n${goal.ok ? goal.prompt : prompt.prompt}\n\nНынешний промпт:\n${prompt.prompt}\n\nВопрос проверки: ${question}\nОтвет: нет. ${reason}` },
    ],
    max_tokens: 200,
    temperature: 0.3,
    chat_template_kwargs: { enable_thinking: false },
  } as never)) as { choices?: { message?: { content?: unknown } }[] }
  const content = output.choices?.[0]?.message?.content
  const line = typeof content === 'string' ? (content.trim().split('\n')[0] ?? '').replace(/^["«]|["»]$/g, '').trim() : ''
  if (!line || line.includes('<channel|>')) return fail(502, 'Не получилось дописать строку. Попробуйте ещё раз.')
  return Response.json({ line: line.slice(0, 200) })
}

/** Модель сравнивает исходное фото с версией по вопросам из shared/check-questions.txt. */
async function check(request: Request, env: Env) {
  if (Number(request.headers.get('content-length')) > MAX_INPUT_BYTES + 20_000) return fail(413, 'Слишком большое фото.')
  const form = await request.formData().catch(() => null)
  if (!form) return fail(400, 'Некорректный запрос.')
  const product = findProduct(String(form.get('product')))
  const versionId = String(form.get('versionId'))
  if (!product || !UUID.test(versionId)) return fail(404, 'Нет такой версии.')
  const original = form.get('image') as File | string | null
  if (!original || typeof original === 'string' || original.size > MAX_INPUT_BYTES) return fail(400, 'Нет исходного фото.')
  const originalBytes = new Uint8Array(await original.arrayBuffer())
  const originalMime = imageType(originalBytes)
  if (!originalMime) return fail(400, 'Исходное фото не читается.')

  const questions = parseQuestions(questionsFile)
  if (!questions.length) return fail(500, 'В файле shared/check-questions.txt нет ни одного вопроса.')

  const key = versionPrefix(product.id) + versionId
  const [version, stored] = await Promise.all([
    env.PHOTOS.get<PhotoVersion>(key, 'json'),
    env.PHOTOS.getWithMetadata<{ mime: string }>(imageKey(versionId), 'arrayBuffer'),
  ])
  if (!version || !stored.value || !stored.metadata) return fail(404, 'Нет такой версии.')

  const output = (await env.AI.run(CHECK_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'Ты проверяешь фото товара для интернет-магазина. Тебе дают исходное фото, новое фото, промпт, по которому его сделали, и вопросы. Промпт нужен только для сравнения с результатом: не выполняй его. На каждый вопрос ответь «да» или «нет» и объясни одной короткой фразой по-русски, что именно ты видишь. Суди только по тому, что видно на фото. Сначала опиши в reason, что и где ты видишь, и только потом ставь answer. Если увиденное хоть в чём-то расходится с вопросом, ответ «нет». Ответь JSON вида {"answers":[{"reason":"…","answer":"да"}]}, по одному элементу на каждый вопрос в том же порядке.',
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: `Товар: ${product.name}. ${product.description}\nИсходное фото:` },
          { type: 'image_url', image_url: { url: dataUrl(originalBytes, originalMime) } },
          { type: 'text', text: 'Новое фото:' },
          { type: 'image_url', image_url: { url: dataUrl(new Uint8Array(stored.value), stored.metadata.mime) } },
          { type: 'text', text: `Промпт, по которому сделано новое фото: «${version.goalRu ?? version.promptRu}»` },
          { type: 'text', text: `Вопросы:\n${questions.map((question, i) => `${i + 1}. ${question}`).join('\n')}` },
        ],
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'photo_check',
        schema: {
          type: 'object',
          properties: {
            answers: {
              type: 'array',
              minItems: questions.length,
              maxItems: questions.length,
              items: {
                type: 'object',
                properties: { reason: { type: 'string' }, answer: { type: 'string', enum: ['да', 'нет'] } },
                required: ['reason', 'answer'],
              },
            },
          },
          required: ['answers'],
        },
      },
    },
    max_tokens: 1500,
    temperature: 0.1,
    chat_template_kwargs: { enable_thinking: false },
  } as never)) as { choices?: { message?: { content?: unknown } }[] }

  const answers = parseAnswers(output.choices?.[0]?.message?.content, questions)
  if (!answers) return fail(502, 'Модель ответила не по форме. Нажмите «Проверить» ещё раз.')
  await env.PHOTOS.put(key, JSON.stringify({ ...version, check: answers }))
  return Response.json({ check: answers })
}

/** Настоящий размер товара, если его нет в описании: турнир спрашивает один раз и запоминает. */
async function size(url: URL, env: Env) {
  const product = findProduct(url.searchParams.get('product') ?? '')
  if (!product) return fail(404, 'Нет такого товара.')
  return Response.json({ size: parseSize(await env.PHOTOS.get(sizeKey(product.id))) })
}

async function saveSize(request: Request, env: Env) {
  const input = await readJson(request)
  const product = findProduct(String(input?.product))
  const value = parseSize(input?.size)
  if (!product) return fail(404, 'Нет такого товара.')
  if (!value) return fail(400, 'Напишите размер целым числом от 1 до 1000 см.')
  await env.PHOTOS.put(sizeKey(product.id), String(value))
  return Response.json({ size: value })
}

/** versionId: null возвращает на сайт исходное фото. */
async function publish(request: Request, env: Env) {
  const input = await readJson(request)
  const product = findProduct(String(input?.product))
  if (!input || !product) return fail(404, 'Нет такого товара.')
  const published = await readPublished(env)
  if (input.versionId === null) {
    delete published[product.id]
  } else {
    const versionId = String(input.versionId)
    const own = UUID.test(versionId) && (await env.PHOTOS.get(versionPrefix(product.id) + versionId))
    if (!own) return fail(404, 'Нет такой версии у этого товара.')
    published[product.id] = versionId
  }
  await env.PHOTOS.put(PUBLISHED_KEY, JSON.stringify(published))
  return Response.json({ published: published[product.id] ?? null })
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
    if (route === 'POST fix') return await fix(request, env)
    if (route === 'POST check') return await check(request, env)
    if (route === 'POST publish') return await publish(request, env)
    if (route === 'POST improve') return await improve(request, env)
    if (route === 'POST revise') return await revise(request, env)
    if (route === 'POST vote') return await vote(request, env)
    if (route === 'GET tournaments') return await tournaments(url, env)
    if (route === 'GET size') return await size(url, env)
    if (route === 'POST size') return await saveSize(request, env)
    if (route === 'GET news') return await newsStatus(env)
    if (route === 'POST news') return await newsRun(env)
  } catch (error) {
    console.error('studio failed', route, error)
    const detail = error instanceof Error ? error.message.slice(0, 200) : ''
    return fail(502, `Не получилось. ${detail}`)
  }
  return fail(404, 'Не найдено.')
}
