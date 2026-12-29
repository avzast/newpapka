import { findProduct } from '../shared/products.ts'
import { CHECK_MODEL, MAX_PROMPT, imageType, validatePrompt, type PhotoVersion } from '../shared/studio.ts'
import { JUDGES, meaningful, parseEntries, parseVote, type Entry, type Tournament, type Vote } from '../shared/tournament.ts'
import { MAX_INPUT_BYTES, UUID, ask, dataUrl, fail, imageKey, readJson, versionPrefix } from './studioCommon.ts'

/** Коллаж из всех картинок турнира крупнее одного фото. */
const MAX_COLLAGE_BYTES = 3_000_000

const tournamentPrefix = (productId: string) => `tournament:${productId}:`
const gemma = { chat_template_kwargs: { enable_thinking: false } }

async function readImage(file: File | string | null, limit: number) {
  if (!file || typeof file === 'string' || file.size > limit) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  const mime = imageType(bytes)
  return mime ? { bytes, mime } : null
}

/** Старт ветки Б: ИИ переписывает просьбу владельца ещё до генерации. */
export async function improve(request: Request, env: Env) {
  const input = await readJson(request)
  const product = findProduct(String(input?.product))
  if (!product) return fail(404, 'Нет такого товара.')
  const checked = validatePrompt(input?.prompt)
  if (!checked.ok) return fail(400, checked.error)
  const text = await ask(env, CHECK_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'Ты улучшаешь промпт для модели, которая редактирует фото товара. Перепиши просьбу владельца по-русски так, чтобы картинка получилась лучше: уточни, где стоит или как лежит товар, его настоящий размер в кадре, свет, фон и композицию. Сохрани все требования владельца: предметы, людей, количество, расположение. Не меняй цвет и форму товара, не добавляй новых главных предметов. Не больше четырёх предложений. Ответь только новым промптом, без кавычек и пояснений.',
      },
      { role: 'user', content: `Товар: ${product.name}. ${product.description}\nПросьба владельца: ${checked.prompt}` },
    ],
    max_tokens: 500,
    temperature: 0.4,
    ...gemma,
  })
  if (!text) return fail(502, 'Не получилось поправить промпт. Попробуйте ещё раз.')
  return Response.json({ prompt: text.slice(0, MAX_PROMPT) })
}

/** Следующий вариант ветки: модель смотрит на картинку, называет проблему и дописывает строку. */
export async function revise(request: Request, env: Env) {
  if (Number(request.headers.get('content-length')) > MAX_INPUT_BYTES + 20_000) return fail(413, 'Слишком большое фото.')
  const form = await request.formData().catch(() => null)
  if (!form) return fail(400, 'Некорректный запрос.')
  const product = findProduct(String(form.get('product')))
  const versionId = String(form.get('versionId'))
  if (!product || !UUID.test(versionId)) return fail(404, 'Нет такой версии.')
  const original = await readImage(form.get('image') as File | string | null, MAX_INPUT_BYTES)
  if (!original) return fail(400, 'Исходное фото не читается.')
  const [version, stored] = await Promise.all([
    env.PHOTOS.get<PhotoVersion>(versionPrefix(product.id) + versionId, 'json'),
    env.PHOTOS.getWithMetadata<{ mime: string }>(imageKey(versionId), 'arrayBuffer'),
  ])
  if (!version || !stored.value || !stored.metadata) return fail(404, 'Нет такой версии.')

  const text = await ask(env, CHECK_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'Ты дорабатываешь промпт для модели, которая редактирует фото товара. Тебе дают исходное фото, картинку по нынешнему промпту и просьбу владельца. Найди на картинке самый заметный недостаток: товар изменил цвет или форму, плохо виден, не того размера, есть лишнее, просьба выполнена не полностью. Если грубых ошибок нет, назови, что сильнее всего улучшит фото товара. Напиши одну короткую строку по-русски, которую надо дописать к промпту. Не отменяй и не ослабляй ничего из просьбы владельца. good — true, только если фото уже можно ставить в магазин: товар того же цвета и формы, правдоподобного размера, хорошо виден, просьба выполнена полностью. Ответь JSON вида {"good":false,"problem":"что не так","line":"строка для промпта"}.',
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: `Товар: ${product.name}. ${product.description}\nИсходное фото:` },
          { type: 'image_url', image_url: { url: dataUrl(original.bytes, original.mime) } },
          { type: 'text', text: 'Картинка по нынешнему промпту:' },
          { type: 'image_url', image_url: { url: dataUrl(new Uint8Array(stored.value), stored.metadata.mime) } },
          { type: 'text', text: `Просьба владельца: ${version.goalRu ?? version.promptRu}\nНынешний промпт: ${version.promptRu}` },
        ],
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'revision',
        schema: { type: 'object', properties: { good: { type: 'boolean' }, problem: { type: 'string' }, line: { type: 'string' } }, required: ['good', 'problem', 'line'] },
      },
    },
    max_tokens: 500,
    temperature: 0.3,
    ...gemma,
  })
  let reply: { good?: unknown; problem?: unknown; line?: unknown } = {}
  try {
    reply = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  } catch {
    // Пустой reply ниже превратится в понятную ошибку.
  }
  const good = reply.good === true
  // Картинка понравилась: дописывать нечего.
  const line = good ? '' : meaningful(reply.line, 200)
  const problem = good ? '' : meaningful(reply.problem, 300)
  if (!good && !line) return fail(502, 'Модель ответила не по форме. Попробуйте ещё раз.')
  return Response.json({ good, problem, line })
}

/** Один судья. Ошибка одной модели не срывает турнир. */
async function judge(env: Env, model: string, collage: string, goal: string, about: string, entries: Entry[]): Promise<Vote> {
  const instruction = `You judge product photos for an online shop. The picture is a grid of tiles. The tile labelled ORIGINAL is the real product photo (${about}). The tiles numbered 1 to ${entries.length} are candidate photos made from it for this request of the shop owner: "${goal}". Choose the single best candidate: the product keeps the exact shape and colour of the original, is clearly visible at a believable size, the request is fully met and nothing looks broken. Reply with JSON only: {"winner": <tile number>, "reason": "<one short sentence about what you see>"}`
  try {
    const text = await ask(env, model, {
      messages: [{ role: 'user', content: [{ type: 'text', text: instruction }, { type: 'image_url', image_url: { url: collage } }] }],
      max_tokens: 300,
      temperature: 0.1,
      ...(model === CHECK_MODEL ? gemma : {}),
    })
    const vote = parseVote(text, entries.length)
    if (!vote) return { model, winner: null, reason: 'Ответила не по форме.' }
    return { model, winner: entries[vote.winner - 1].versionId, reason: vote.reason || 'Без объяснения.' }
  } catch (error) {
    console.error('judge failed', model, error)
    return { model, winner: null, reason: `Модель недоступна: ${error instanceof Error ? error.message.slice(0, 150) : ''}` }
  }
}

/** Судьи отвечают по-английски (так надёжнее), объяснения переводит gemma одним запросом. */
async function toRussian(env: Env, votes: Vote[]) {
  const answered = votes.filter((vote) => vote.winner)
  if (!answered.length) return
  try {
    const text = await ask(env, CHECK_MODEL, {
      messages: [
        { role: 'system', content: 'Translate each numbered line into Russian. Keep the numbering, one line per item, nothing else.' },
        { role: 'user', content: answered.map((vote, i) => `${i + 1}. ${vote.reason.replace(/\s+/g, ' ')}`).join('\n') },
      ],
      max_tokens: 800,
      temperature: 0.1,
      ...gemma,
    })
    const lines = text.split('\n').map((line) => line.match(/^\s*\d+[.)]\s*(.+)$/)?.[1]).filter(Boolean) as string[]
    if (lines.length === answered.length) answered.forEach((vote, i) => (vote.reason = lines[i]))
  } catch (error) {
    // Без перевода остаются английские объяснения.
    console.error('translate reasons failed', error)
  }
}

/** Голосование: entries идут в том порядке, в каком пронумерованы на коллаже. */
export async function vote(request: Request, env: Env) {
  if (Number(request.headers.get('content-length')) > MAX_COLLAGE_BYTES + 20_000) return fail(413, 'Слишком большой коллаж.')
  const form = await request.formData().catch(() => null)
  if (!form) return fail(400, 'Некорректный запрос.')
  const product = findProduct(String(form.get('product')))
  if (!product) return fail(404, 'Нет такого товара.')
  const goal = validatePrompt(form.get('goalRu'))
  if (!goal.ok) return fail(400, goal.error)
  let refs
  try {
    refs = parseEntries(JSON.parse(String(form.get('entries'))))
  } catch {
    refs = null
  }
  if (!refs || !refs.every((ref) => UUID.test(ref.versionId))) return fail(400, 'Некорректный список картинок.')
  const collage = await readImage(form.get('collage') as File | string | null, MAX_COLLAGE_BYTES)
  if (!collage) return fail(400, 'Коллаж не читается.')

  const records = await Promise.all(refs.map((ref) => env.PHOTOS.get<PhotoVersion>(versionPrefix(product.id) + ref.versionId, 'json')))
  const entries: Entry[] = []
  for (const [i, ref] of refs.entries()) {
    const record = records[i]
    if (!record) return fail(404, 'Нет такой версии у этого товара.')
    entries.push({ ...ref, promptRu: record.promptRu, promptEn: record.promptEn })
  }
  // Просьба по-английски — это перевод стартового промпта ветки А.
  const goalEn = entries.find((entry) => entry.branch === 'a' && entry.round === 0)?.promptEn ?? goal.prompt
  const url = dataUrl(collage.bytes, collage.mime)
  const votes = await Promise.all(JUDGES.map(({ model }) => judge(env, model, url, goalEn, `${product.name}. ${product.description}`, entries)))
  await toRussian(env, votes)

  const previous = String(form.get('id'))
  const tournament: Tournament = {
    // Повторное голосование перезаписывает тот же турнир.
    id: UUID.test(previous) ? previous : crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    goalRu: goal.prompt,
    entries: entries.sort((a, b) => a.branch.localeCompare(b.branch) || a.round - b.round),
    votes,
  }
  await env.PHOTOS.put(tournamentPrefix(product.id) + tournament.id, JSON.stringify(tournament))
  return Response.json(tournament, { status: 201 })
}

export async function tournaments(url: URL, env: Env) {
  const product = findProduct(url.searchParams.get('product') ?? '')
  if (!product) return fail(404, 'Нет такого товара.')
  const { keys } = await env.PHOTOS.list({ prefix: tournamentPrefix(product.id) })
  const records = await Promise.all(keys.map((key) => env.PHOTOS.get<Tournament>(key.name, 'json')))
  const list = records.filter((record) => record !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return Response.json({ tournaments: list })
}
