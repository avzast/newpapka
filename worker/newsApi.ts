// Публичные страницы новостей и кнопка запуска в студии.
import type { Run, Story } from '../shared/news.ts'
import { readIndex, readRun, readRunIds, startRun, storyKey, STALE_MS } from './newsStore.ts'
import { UUID, fail } from './studioCommon.ts'

const fresh = { headers: { 'Cache-Control': 'no-store' } }

export async function newsList(env: Env) {
  return Response.json({ stories: await readIndex(env) }, fresh)
}

export async function newsStory(id: string, env: Env) {
  if (!UUID.test(id)) return fail(404, 'Новость не найдена.')
  const story = await env.PHOTOS.get<Story>(storyKey(id), 'json')
  if (!story) return fail(404, 'Новость не найдена.')
  return Response.json({ story, run: await readRun(env, story.runId) })
}

export async function newsStatus(env: Env) {
  const ids = (await readRunIds(env)).slice(0, 10)
  const runs = (await Promise.all(ids.map((id) => readRun(env, id)))).filter((run): run is Run => run !== null)
  // Оборвавшийся выпуск не должен вечно выглядеть идущим и блокировать кнопку.
  for (const run of runs) {
    if (run.status === 'running' && Date.now() - Date.parse(run.startedAt) > STALE_MS) Object.assign(run, { status: 'failed', stage: 'Запуск прерван' })
  }
  return Response.json({ runs }, fresh)
}

export async function newsRun(env: Env) {
  const id = await startRun(env, 'button')
  if (!id) return fail(409, 'Выпуск уже готовится. Дождитесь, пока он закончится.')
  return Response.json({ id }, { status: 202 })
}
