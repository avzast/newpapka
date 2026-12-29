// Новости: источники, разбор лент и ответов моделей, подсчёт голосов. Без обращений к сети.

export const NEWS_SOURCES = [
  { name: 'Tengrinews', feed: 'https://tengrinews.kz/news.rss' },
  { name: 'Bizmedia', feed: 'https://bizmedia.kz/feed/' },
  { name: 'NewTimes', feed: 'https://newtimes.kz/rss' },
  { name: 'Kazinform', feed: 'https://www.inform.kz/rss/ru.xml' },
  { name: 'Lenta.ru', feed: 'https://lenta.ru/rss/news' },
]

/** Свежей считается новость не старше стольких дней. */
export const FRESH_DAYS = 3
/** Сколько кандидатов видят судьи. */
export const MAX_CANDIDATES = 30
/** Сколько новостей выходит за один запуск. */
export const STORIES_PER_RUN = 3

export type Candidate = { title: string; url: string; source: string; summary: string; date: string }
export type Pick = { n: number; reason: string }
export type SelectionVote = { model: string; picks: Pick[]; error?: string }
export type SourceReport = { name: string; feed: string; fresh: number; onTopic: number; error?: string }

export type Run = {
  id: string
  startedAt: string
  trigger: 'button' | 'schedule'
  status: 'running' | 'done' | 'failed'
  stage: string
  criteria: string[]
  sources: SourceReport[]
  candidates: Candidate[]
  votes: SelectionVote[]
  /** Номера кандидатов (с 1) в порядке мест и число голосов за каждого. */
  ranking: { n: number; votes: number }[]
  stories: { n: number; id?: string; failed?: string }[]
  error?: string
}

export type Retell = { title: string; text: string; problems: string[] }
export type NewsImage = { id: string; branch: 'a' | 'b'; round: number; prompt: string; problem?: string }
export type ImageVote = { model: string; winner: string | null; reason: string; scores: Record<string, number> }

export type Story = {
  id: string
  runId: string
  n: number
  publishedAt: string
  title: string
  text: string
  url: string
  source: string
  attempts: Retell[]
  images: NewsImage[]
  votes: ImageVote[]
  winner: string
}

export type StorySummary = { [P in 'id' | 'runId' | 'publishedAt' | 'title' | 'text' | 'url' | 'source' | 'winner']: Story[P] }

const TOPIC = /ёлк|елк|ёлоч|елоч|гирлянд|новогодн|новый год|новому году|нового года|рождеств|игрушк|украшени|украси|декор|подарк/i
export const onTopic = (candidate: Candidate) => TOPIC.test(`${candidate.title} ${candidate.summary}`)

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' }

/** Убирает CDATA, теги и HTML-сущности. */
export function plainText(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10) || 32))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Свежие записи RSS. Записи без ссылки или даты пропускаются. */
export function parseFeed(xml: string, source: string, now: number): Candidate[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? []
  const tag = (item: string, name: string) => plainText(item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? '')
  return items.flatMap((item) => {
    const title = tag(item, 'title')
    const url = tag(item, 'link')
    const date = Date.parse(tag(item, 'pubDate'))
    if (!title || !/^https:\/\//.test(url) || !(now - date <= FRESH_DAYS * 86_400_000)) return []
    return [{ title, url, source, summary: tag(item, 'description').slice(0, 300), date: new Date(date).toISOString() }]
  })
}

/** Текст статьи: абзацы из <article>, а если его нет — со всей страницы. */
export function articleText(html: string): string {
  const body = html.replace(/<(script|style|noscript|nav|footer|header|aside|form)[\s>][\s\S]*?<\/\1>/gi, ' ')
  const area = body.match(/<article[\s>][\s\S]*<\/article>/i)?.[0] ?? body
  const paragraphs = (area.match(/<p[\s>][\s\S]*?<\/p>/gi) ?? []).map(plainText).filter((text) => text.length > 40)
  return paragraphs.join('\n').slice(0, 4000)
}

const stems = (title: string) => new Set(title.toLowerCase().match(/[a-zа-яё]{4,}/g)?.map((word) => word.slice(0, 5)) ?? [])

/** Два заголовка про одно и то же: общих слов не меньше 40% от более короткого. */
export function sameStory(a: string, b: string): boolean {
  const x = stems(a)
  const y = stems(b)
  const common = [...x].filter((word) => y.has(word)).length
  return common >= 2 && common / Math.min(x.size, y.size) >= 0.4
}

/** JSON из ответа модели, даже если вокруг есть текст или ```. */
export function jsonFrom(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** До трёх разных выборов судьи. Ответ модели может быть обрезан, поэтому объекты ищутся по одному. */
export function parsePicks(text: string, count: number): Pick[] {
  const picks: Pick[] = []
  for (const [, number, reason] of text.matchAll(/"n"\s*:\s*"?(\d+)"?\s*,\s*"reason"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
    const n = Number(number)
    if (n >= 1 && n <= count && !picks.some((pick) => pick.n === n)) picks.push({ n, reason: reason.replace(/\\(.)/g, '$1').slice(0, 300) })
  }
  return picks.slice(0, 3)
}

/** Сначала по числу голосов, при равенстве — по местам в списках судей (первое место дороже). */
export function rankCandidates(votes: SelectionVote[]): { n: number; votes: number }[] {
  const table = new Map<number, { n: number; votes: number; points: number }>()
  for (const vote of votes) {
    vote.picks.forEach((pick, place) => {
      const row = table.get(pick.n) ?? { n: pick.n, votes: 0, points: 0 }
      row.votes++
      row.points += 3 - place
      table.set(pick.n, row)
    })
  }
  return [...table.values()].sort((a, b) => b.votes - a.votes || b.points - a.points || a.n - b.n).map(({ n, votes }) => ({ n, votes }))
}

/** Числа из пересказа, которых нет в источнике: самая частая выдумка, и проверяется без модели. */
export function unknownNumbers(retell: string, source: string): string[] {
  const numbers = (text: string) => (text.replace(/(\d)[\s\u00a0](?=\d{3}\b)/g, '$1').match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'))
  const known = new Set(numbers(source))
  return [...new Set(numbers(retell))].filter((n) => !known.has(n))
}

/**
 * Победитель по оценкам трёх судей. Голос судьи — картинка с его высшей оценкой
 * (при равенстве та, у которой больше сумма всех оценок). Больше голосов — победа,
 * при ничьей решает сумма оценок.
 */
export function pickWinner(ids: string[], scores: Record<string, number>[]) {
  const total = (id: string) => scores.reduce((sum, judge) => sum + (judge[id] ?? 0), 0)
  const choices = scores.map((judge) => {
    const rated = ids.filter((id) => judge[id] !== undefined)
    return rated.sort((a, b) => judge[b] - judge[a] || total(b) - total(a))[0] ?? null
  })
  const count = (id: string) => choices.filter((choice) => choice === id).length
  const winner = [...ids].sort((a, b) => count(b) - count(a) || total(b) - total(a))[0]
  return { choices, winner }
}
