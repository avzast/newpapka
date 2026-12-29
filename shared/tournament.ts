// Турнир картинок: две ветки вариантов и голосование трёх зрячих моделей.

export const JUDGES = [
  { model: '@cf/google/gemma-4-26b-a4b-it', name: 'Gemma 4' },
  { model: '@cf/meta/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout' },
  { model: '@cf/meta/llama-3.2-11b-vision-instruct', name: 'Llama 3.2 Vision' },
] as const

/** Сколько новых вариантов в ветке после стартовой картинки: ветка останавливается сама. */
export const MIN_VARIANTS = 2
export const MAX_VARIANTS = 4

/** А — промпт владельца как есть, Б — промпт, который ИИ поправил до генерации. */
export type Branch = 'a' | 'b'
export const BRANCH_NAMES: Record<Branch, string> = { a: 'А · ваш промпт', b: 'Б · промпт от ИИ' }

/** Картинка турнира, как её присылает страница: round 0 — стартовая. */
export type EntryRef = { versionId: string; branch: Branch; round: number; problem?: string }
export type Entry = EntryRef & { promptRu: string; promptEn: string }

/** winner — id версии; null, если модель не ответила по форме. */
export type Vote = { model: string; winner: string | null; reason: string }

export type Tournament = { id: string; createdAt: string; goalRu: string; entries: Entry[]; votes: Vote[] }

/** Ветка останавливается, когда модели нравится картинка, но не раньше MIN_VARIANTS и не позже MAX_VARIANTS. */
export const branchDone = (round: number, liked: boolean) => round >= MAX_VARIANTS || (round >= MIN_VARIANTS && liked)

/** Замечание или строка от модели. «Нет», «-» и пустое значат, что дописывать нечего. */
export function meaningful(value: unknown, max: number): string {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return /^(нет|no|none|n\/a|ничего|не требуется|-|—)?[.!]?$/i.test(text) ? '' : text.slice(0, max)
}

export const entryLabel = (entry: EntryRef) => `${entry.branch === 'a' ? 'А' : 'Б'}${entry.round + 1}`

export const MIN_ENTRIES = 2
export const MAX_ENTRIES = 2 * (MAX_VARIANTS + 1)

/** Проверяет список картинок из запроса: чужие поля отбрасываются. */
export function parseEntries(value: unknown): EntryRef[] | null {
  if (!Array.isArray(value) || value.length < MIN_ENTRIES || value.length > MAX_ENTRIES) return null
  const entries: EntryRef[] = []
  for (const item of value) {
    const { versionId, branch, round, problem } = (item ?? {}) as Record<string, unknown>
    if (typeof versionId !== 'string' || (branch !== 'a' && branch !== 'b')) return null
    if (typeof round !== 'number' || !Number.isInteger(round) || round < 0 || round > MAX_VARIANTS) return null
    if (entries.some((entry) => entry.versionId === versionId)) return null
    entries.push({ versionId, branch, round, ...(typeof problem === 'string' && problem ? { problem: problem.slice(0, 300) } : {}) })
  }
  return entries
}

/** Номер картинки (с 1) и объяснение из ответа судьи: JSON, иногда с текстом вокруг. */
export function parseVote(content: unknown, count: number): { winner: number; reason: string } | null {
  const text = typeof content === 'string' ? content : JSON.stringify(content ?? '')
  const winner = Number(text.match(/"winner"\s*:\s*"?\s*#?(\d+)/i)?.[1])
  if (!Number.isInteger(winner) || winner < 1 || winner > count) return null
  const quoted = text.match(/"reason"\s*:\s*"((?:[^"\\]|\\.)*)/i)?.[1] ?? ''
  const reason = quoted.replace(/\\n/g, ' ').replace(/\\(.)/g, '$1').trim().slice(0, 300)
  return { winner, reason }
}

/** Голоса по картинкам и лидеры. Больше одного лидера — ничья. */
export function countVotes(tournament: Pick<Tournament, 'entries' | 'votes'>) {
  const counts = new Map(tournament.entries.map((entry) => [entry.versionId, 0]))
  for (const vote of tournament.votes) {
    if (vote.winner && counts.has(vote.winner)) counts.set(vote.winner, counts.get(vote.winner)! + 1)
  }
  const top = Math.max(0, ...counts.values())
  const leaders = top ? tournament.entries.filter((entry) => counts.get(entry.versionId) === top) : []
  return { counts, leaders, top }
}
