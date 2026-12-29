// Ключи KV новостей и запуск конвейера.
import type { Run, StorySummary } from '../shared/news.ts'

export const RUNS_KEY = 'news-runs'
export const INDEX_KEY = 'news-index'
export const SEEN_KEY = 'news-seen'
export const runKey = (id: string) => `news-run:${id}`
export const storyKey = (id: string) => `news-story:${id}`

export type Seen = { url: string; title: string }

export const readRunIds = async (env: Env) => (await env.PHOTOS.get<string[]>(RUNS_KEY, 'json')) ?? []
export const readIndex = async (env: Env) => (await env.PHOTOS.get<StorySummary[]>(INDEX_KEY, 'json')) ?? []
export const readRun = (env: Env, id: string) => env.PHOTOS.get<Run>(runKey(id), 'json')

/** Незавершённый запуск дольше этого считается зависшим и не мешает новому. */
const STALE_MS = 45 * 60_000

/** Запускает конвейер. null — предыдущий запуск ещё идёт. */
export async function startRun(env: Env, trigger: Run['trigger']): Promise<string | null> {
  const ids = await readRunIds(env)
  const last = ids[0] ? await readRun(env, ids[0]) : null
  if (last?.status === 'running' && Date.now() - Date.parse(last.startedAt) < STALE_MS) return null
  const id = crypto.randomUUID()
  const run: Run = { id, startedAt: new Date().toISOString(), trigger, status: 'running', stage: 'Запуск', criteria: [], sources: [], candidates: [], votes: [], ranking: [], stories: [] }
  await env.PHOTOS.put(runKey(id), JSON.stringify(run))
  await env.PHOTOS.put(RUNS_KEY, JSON.stringify([id, ...ids].slice(0, 30)))
  await env.NEWS.create({ id, params: { run } })
  return id
}
