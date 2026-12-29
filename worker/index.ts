import { validateOrder } from '../shared/order.ts'
import { assistant, confirmCallback, confirmOrder } from './assistant.ts'
import { newsList, newsStory } from './newsApi.ts'
import { startRun } from './newsStore.ts'
import { photo, publishedPhotos, studio } from './studio.ts'

export { NewsWorkflow } from './newsPipeline.ts'

function fail(status: number, error: string) {
  return Response.json({ error }, { status })
}

async function createOrder(request: Request, env: Env) {
  const body = await request.text()
  if (body.length > 10_000) return fail(413, 'Слишком большой заказ.')

  let input: unknown
  try {
    input = JSON.parse(body)
  } catch {
    return fail(400, 'Некорректный запрос.')
  }

  const result = validateOrder(input)
  if (!result.ok) return fail(400, result.error)

  const { name, phone, address, comment, items, total } = result.order
  try {
    const row = await env.DB.prepare(
      `INSERT INTO orders (name, phone, address, comment, items, total)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
      .bind(name, phone, address, comment, JSON.stringify(items), total)
      .first<{ id: number }>()
    return Response.json({ id: row!.id, total }, { status: 201 })
  } catch (error) {
    console.error('order insert failed', error)
    return fail(500, 'Не удалось сохранить заказ. Попробуйте ещё раз.')
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)

    if (pathname === '/api/orders') {
      if (request.method !== 'POST') return fail(405, 'Метод не поддерживается.')
      return createOrder(request, env)
    }
    if (pathname === '/api/assistant/callback') {
      if (request.method !== 'POST') return fail(405, 'Метод не поддерживается.')
      return confirmCallback(request)
    }
    if (pathname === '/api/assistant/confirm') {
      if (request.method !== 'POST') return fail(405, 'Метод не поддерживается.')
      return confirmOrder(request)
    }
    if (pathname === '/api/assistant') {
      if (request.method !== 'POST') return fail(405, 'Метод не поддерживается.')
      return assistant(request, env)
    }
    if (pathname.startsWith('/api/studio/')) return studio(request, env)
    if (request.method === 'GET') {
      if (pathname === '/api/news') return newsList(env)
      if (pathname.startsWith('/api/news/')) return newsStory(pathname.slice('/api/news/'.length), env)
      if (pathname === '/api/photos') return publishedPhotos(env)
      if (pathname.startsWith('/api/photos/')) return photo(pathname.slice('/api/photos/'.length), env)
    }
    return fail(404, 'Не найдено.')
  },
  // Расписание из wrangler.jsonc: выпуск новостей раз в день.
  async scheduled(_controller, env) {
    await startRun(env, 'schedule')
  },
} satisfies ExportedHandler<Env>
