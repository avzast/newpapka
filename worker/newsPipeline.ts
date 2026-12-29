// Конвейер новостей на Cloudflare Workflows: идёт на сервере, каждый шаг сохраняется и повторяется при сбое.
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'
import criteriaFile from '../shared/news-criteria.txt?raw'
import imageRulesFile from '../shared/news-image-rules.txt?raw'
import { parseQuestions as parseLines } from '../shared/check.ts'
import {
  MAX_CANDIDATES,
  NEWS_SOURCES,
  STORIES_PER_RUN,
  articleText,
  jsonFrom,
  onTopic,
  parseFeed,
  parsePicks,
  pickWinner,
  rankCandidates,
  sameStory,
  unknownNumbers,
  type Candidate,
  type ImageVote,
  type NewsImage,
  type Retell,
  type Run,
  type SelectionVote,
  type SourceReport,
  type Story,
  type StorySummary,
} from '../shared/news.ts'
import { CHECK_MODEL, IMAGE_MODEL, TRANSLATE_MODEL, imageType } from '../shared/studio.ts'
import { JUDGES, branchDone, meaningful, type Branch } from '../shared/tournament.ts'
import { INDEX_KEY, SEEN_KEY, readIndex, runKey, storyKey, type Seen } from './newsStore.ts'
import { ask, dataUrl, imageKey } from './studioCommon.ts'

const SIDE = 768
const MAX_TRIES = 6
const MAX_RETELLS = 3
const RETRY = { retries: { limit: 2, delay: '10 seconds' as const }, timeout: '3 minutes' as const }
const gemma = { chat_template_kwargs: { enable_thinking: false } }
const extra = (model: string) => (model === CHECK_MODEL ? gemma : {})
const AGENT = { 'User-Agent': 'Mozilla/5.0 (compatible; NewsBot/1.0)' }

async function download(url: string) {
  const response = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`Сайт ответил ${response.status}.`)
  return (await response.text()).slice(0, 600_000)
}

/** Переводит строки на русский одним запросом; если не вышло, остаются исходные. */
async function toRussian(env: Env, lines: string[]): Promise<string[]> {
  if (!lines.length) return lines
  const text = await ask(env, TRANSLATE_MODEL, {
    messages: [
      { role: 'system', content: 'Translate each numbered line into Russian. Keep the numbering, one line per item, nothing else.' },
      { role: 'user', content: lines.map((line, i) => `${i + 1}. ${line.replace(/\s+/g, ' ')}`).join('\n') },
    ],
    max_tokens: 1200,
    temperature: 0.1,
    ...gemma,
  })
  const result = text.split('\n').map((line) => line.match(/^\s*\d+[.)]\s*(.+)$/)?.[1]).filter((line): line is string => Boolean(line))
  return result.length === lines.length ? result : lines
}

async function collect(seen: Seen[]) {
  const now = Date.now()
  const sources: SourceReport[] = []
  const lists: Candidate[][] = []
  for (const { name, feed } of NEWS_SOURCES) {
    try {
      const items = parseFeed(await download(feed), name, now)
      const matching = items.filter(onTopic)
      sources.push({ name, feed, fresh: items.length, onTopic: matching.length })
      lists.push(matching.sort((a, b) => b.date.localeCompare(a.date)))
    } catch (error) {
      sources.push({ name, feed, fresh: 0, onTopic: 0, error: error instanceof Error ? error.message.slice(0, 150) : 'Лента не читается.' })
    }
  }
  // По одной из каждого источника по очереди, чтобы один сайт не занял весь список.
  const candidates: Candidate[] = []
  for (let i = 0; candidates.length < MAX_CANDIDATES && lists.some((list) => i < list.length); i++) {
    for (const list of lists) {
      const item = list[i]
      if (!item || candidates.length >= MAX_CANDIDATES) continue
      const known = [...seen, ...candidates].some((old) => old.url === item.url || sameStory(old.title, item.title))
      if (!known) candidates.push(item)
    }
  }
  return { sources, candidates }
}

/** Судья выбирает три новости. Названия источников он не видит. */
async function select(env: Env, model: string, criteria: string[], candidates: Candidate[]): Promise<SelectionVote> {
  const list = candidates.map((item, i) => `${i + 1}. ${item.title} — ${item.summary.slice(0, 200)}`).join('\n')
  const text = await ask(env, model, {
    messages: [
      {
        role: 'system',
        content: `You choose news for the customers of a Christmas decoration shop. The news are in Russian. Criteria of the shop owner:\n${criteria.join('\n')}\nChoose exactly 3 news about 3 different events that fit the criteria best, the best one first. Reply with JSON only: {"picks":[{"n":<number>,"reason":"<one short sentence in English>"}]}`,
      },
      { role: 'user', content: list },
    ],
    max_tokens: 600,
    temperature: 0.1,
    ...extra(model),
  })
  const picks = parsePicks(text, candidates.length)
  if (!picks.length) return { model, picks, error: 'Ответила не по форме.' }
  const reasons = await toRussian(env, picks.map((pick) => pick.reason))
  return { model, picks: picks.map((pick, i) => ({ n: pick.n, reason: reasons[i] })) }
}

/** Пересказ и его проверка: в тексте не должно быть ничего, чего нет в источнике. */
async function retell(env: Env, source: string, previous: Retell | undefined): Promise<Retell> {
  const remarks = previous ? `\n\nПрошлый вариант не прошёл проверку. Убери это:\n${previous.problems.join('\n')}` : ''
  const written = jsonFrom(
    await ask(env, TRANSLATE_MODEL, {
      messages: [
        {
          role: 'system',
          content:
            'Ты пишешь короткую новость для сайта магазина новогодних украшений. Перескажи статью своими словами по-русски: заголовок и 3–5 предложений. Бери только то, что есть в статье: ничего не добавляй, не додумывай, не давай своих советов и оценок. Не копируй предложения дословно. Ответь JSON вида {"title":"…","text":"…"}.',
        },
        { role: 'user', content: source + remarks },
      ],
      max_tokens: 900,
      temperature: 0.3,
      ...gemma,
    }),
  )
  const title = typeof written.title === 'string' ? written.title.trim().slice(0, 200) : ''
  const text = typeof written.text === 'string' ? written.text.trim().slice(0, 2000) : ''
  if (!title || !text) throw new Error('Модель не написала пересказ.')

  const checked = jsonFrom(
    await ask(env, CHECK_MODEL, {
      messages: [
        {
          role: 'system',
          content:
            'Ты проверяешь пересказ по источнику. Найди в пересказе утверждения, которых в источнике нет или которые ему противоречат: выдуманные факты, числа, имена, места, причины, советы, оценки. Другие слова с тем же смыслом — не ошибка. Ответь JSON вида {"unsupported":["цитата из пересказа — почему"]}. Если всё есть в источнике, ответь {"unsupported":[]}.',
        },
        { role: 'user', content: `ИСТОЧНИК:\n${source}\n\nПЕРЕСКАЗ:\n${title}\n${text}` },
      ],
      max_tokens: 700,
      temperature: 0.1,
      ...gemma,
    }),
  )
  if (!Array.isArray(checked.unsupported)) throw new Error('Проверка ответила не по форме.')
  const problems = checked.unsupported.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.slice(0, 300))
  problems.push(...unknownNumbers(`${title} ${text}`, source).map((number) => `Числа ${number} нет в источнике.`))
  return { title, text, problems }
}

async function improvePrompt(env: Env, title: string, text: string) {
  const prompt = await ask(env, CHECK_MODEL, {
    messages: [
      {
        role: 'system',
        content:
          'Ты пишешь промпт для модели, которая рисует картинку к новости на сайте магазина новогодних украшений. Опиши по-русски одну ясную сцену: что в центре, окружение, свет, композиция. Без лиц людей, без настоящих людей по именам, без логотипов, вывесок и надписей. Не больше трёх предложений. Ответь только промптом.',
      },
      { role: 'user', content: `${title}\n${text}` },
    ],
    max_tokens: 400,
    temperature: 0.5,
    ...gemma,
  })
  if (!prompt) throw new Error('Не получилось написать промпт.')
  return prompt.slice(0, 700)
}

async function draw(env: Env, promptRu: string): Promise<string> {
  const english = await ask(env, TRANSLATE_MODEL, {
    messages: [
      { role: 'system', content: 'Translate this image description from Russian into English. Reply with the translation only.' },
      { role: 'user', content: promptRu },
    ],
    max_tokens: 800,
    temperature: 0.1,
    ...gemma,
  })
  if (!english) throw new Error('Не получилось перевести промпт.')
  const input = new FormData()
  input.append('prompt', [english, ...parseLines(imageRulesFile)].join('\n'))
  input.append('width', String(SIDE))
  input.append('height', String(SIDE))
  const multipart = new Response(input)
  const output = (await env.AI.run(IMAGE_MODEL, {
    multipart: { body: multipart.body!, contentType: multipart.headers.get('content-type')! },
  } as never)) as { image?: string }
  if (!output.image) throw new Error('Модель не вернула картинку.')
  // Обычный цикл: на бесплатном плане у шага всего несколько миллисекунд процессора.
  const binary = atob(output.image)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const mime = imageType(bytes)
  if (!mime) throw new Error('Модель вернула не картинку.')
  const id = crypto.randomUUID()
  await env.PHOTOS.put(imageKey(id), bytes, { metadata: { mime } })
  return id
}

async function picture(env: Env, id: string) {
  const { value, metadata } = await env.PHOTOS.getWithMetadata<{ mime: string }>(imageKey(id), 'arrayBuffer')
  if (!value || !metadata) throw new Error('Картинка ещё не сохранилась.')
  return dataUrl(new Uint8Array(value), metadata.mime)
}

const look = (text: string, url: string) => [{ role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url } }] }]

/** Нравится ли картинка, и если нет — что дописать. */
async function review(env: Env, id: string, title: string, prompt: string) {
  const reply = jsonFrom(
    await ask(env, CHECK_MODEL, {
      messages: look(
        `Это картинка к новости «${title}» для сайта магазина новогодних украшений. Промпт: «${prompt}». Это не фоторепортаж: картинке достаточно передавать тему новости, буквально изображать событие не нужно. good — true, если тема узнаётся, нет лиц людей, логотипов и надписей, ничего не нарисовано криво и картинка красивая. good — false только при заметном изъяне. Поля problem и line пиши только по-русски. Ответь JSON вида {"good":true,"problem":"что не так","line":"одна короткая строка по-русски, которую дописать в промпт"}.`,
        await picture(env, id),
      ),
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'review', schema: { type: 'object', properties: { good: { type: 'boolean' }, problem: { type: 'string' }, line: { type: 'string' } }, required: ['good', 'problem', 'line'] } },
      },
      max_tokens: 400,
      temperature: 0.2,
      ...gemma,
    }),
  )
  return {
    good: reply.good === true,
    problem: meaningful(reply.problem, 300),
    line: meaningful(reply.line, 200),
  }
}

type Score = { model: string; score: number; forbidden: boolean; reason: string }

/** Три судьи оценивают одну картинку. Llama 3.2 принимает только одно изображение за раз. */
async function rate(env: Env, id: string, title: string): Promise<Score[]> {
  const url = await picture(env, id)
  return Promise.all(
    JUDGES.map(async ({ model }) => {
      try {
        const reply = jsonFrom(
          await ask(env, model, {
            messages: look(
              `You judge a picture for the news "${title}" (in Russian) on a Christmas decoration shop site. Rate from 1 to 10 how well it illustrates the news and how good it looks. "forbidden" is true if you see a human face, a logo or brand, or written text. Reply with JSON only: {"score": <1-10>, "forbidden": <true or false>, "reason": "<one short sentence in English>"}`,
              url,
            ),
            max_tokens: 250,
            temperature: 0.1,
            ...extra(model),
          }),
        )
        const score = Number(reply.score)
        if (!(score >= 1 && score <= 10)) return { model, score: 0, forbidden: false, reason: '' }
        return { model, score, forbidden: reply.forbidden === true, reason: typeof reply.reason === 'string' ? reply.reason.slice(0, 300) : '' }
      } catch (error) {
        console.error('judge failed', model, error)
        return { model, score: 0, forbidden: false, reason: '' }
      }
    }),
  )
}

export class NewsWorkflow extends WorkflowEntrypoint<Env, { run: Run }> {
  async run(event: Readonly<WorkflowEvent<{ run: Run }>>, step: WorkflowStep) {
    const env = this.env
    const run: Run = { ...event.payload.run, criteria: parseLines(criteriaFile), stories: [] }
    // Запись о запуске всегда пишется целиком из памяти: KV отдаёт свежие данные не сразу.
    const save = (name: string, stage: string) =>
      step.do(`save ${name}`, RETRY, async () => {
        run.stage = stage
        await env.PHOTOS.put(runKey(run.id), JSON.stringify(run))
        return true
      })

    try {
      const memory = await step.do('memory', RETRY, async () => ({
        seen: (await env.PHOTOS.get<Seen[]>(SEEN_KEY, 'json')) ?? [],
        index: await readIndex(env),
      }))
      const { sources, candidates } = await step.do('sources', RETRY, () => collect(memory.seen))
      run.sources = sources
      run.candidates = candidates
      await save('sources', 'Судьи выбирают новости')
      if (!candidates.length) {
        run.status = 'done'
        await save('empty', 'Свежих новостей по теме нет')
        return
      }

      run.votes = await Promise.all(JUDGES.map(({ model }) => step.do(`select ${model}`, RETRY, () => select(env, model, run.criteria, candidates))))
      run.ranking = rankCandidates(run.votes)
      await save('votes', 'Готовим новости')

      let published = 0
      const chosen: string[] = []
      for (const { n } of run.ranking.slice(0, MAX_TRIES)) {
        if (published >= STORIES_PER_RUN) break
        const candidate = candidates[n - 1]
        if (chosen.some((title) => sameStory(title, candidate.title))) continue
        try {
          const story = await this.story(step, run, n, candidate, (name) => save(name, `Новость ${published + 1}: ${name.split(' ')[0]}`))
          // Новые списки считаются вне шага: при повторном проходе Workflow готовый шаг не выполняется.
          const summary: StorySummary = { id: story.id, runId: story.runId, publishedAt: story.publishedAt, title: story.title, text: story.text, url: story.url, source: story.source, winner: story.winner }
          memory.index = [summary, ...memory.index.filter((item) => item.id !== story.id)].slice(0, 60)
          memory.seen = [{ url: candidate.url, title: candidate.title }, ...memory.seen].slice(0, 300)
          await step.do(`publish ${n}`, RETRY, async () => {
            await env.PHOTOS.put(storyKey(story.id), JSON.stringify(story))
            await env.PHOTOS.put(INDEX_KEY, JSON.stringify(memory.index))
            await env.PHOTOS.put(SEEN_KEY, JSON.stringify(memory.seen))
            return true
          })
          run.stories.push({ n, id: story.id })
          chosen.push(candidate.title)
          published++
        } catch (error) {
          console.error('story failed', candidate.url, error)
          run.stories.push({ n, failed: error instanceof Error ? error.message.slice(0, 200) : 'Не получилось.' })
        }
        await save(`story ${n}`, 'Готовим новости')
      }
      run.status = 'done'
      await save('done', `Готово: опубликовано ${published}`)
    } catch (error) {
      console.error('news run failed', error)
      run.status = 'failed'
      run.error = error instanceof Error ? error.message.slice(0, 200) : 'Не получилось.'
      await save('failed', 'Запуск прерван')
    }
  }

  async story(step: WorkflowStep, run: Run, n: number, candidate: Candidate, progress: (name: string) => Promise<unknown>): Promise<Story> {
    const env = this.env
    const source = await step.do(`article ${n}`, RETRY, async () => {
      const text = articleText(await download(candidate.url))
      return `${candidate.title}\n${candidate.summary}\n${text}`
    })
    if (source.length < 300) throw new Error('В статье слишком мало текста для пересказа.')

    await progress(`пересказ ${n}`)
    const attempts: Retell[] = []
    while (attempts.length < MAX_RETELLS && (!attempts.length || attempts.at(-1)!.problems.length)) {
      attempts.push(await step.do(`retell ${n}.${attempts.length + 1}`, RETRY, () => retell(env, source, attempts.at(-1))))
    }
    const final = attempts.at(-1)!
    if (final.problems.length) throw new Error(`Пересказ не прошёл проверку за ${MAX_RETELLS} попытки: ${final.problems[0]}`)

    await progress(`картинки ${n}`)
    const improved = await step.do(`improve ${n}`, RETRY, () => improvePrompt(env, final.title, final.text))
    const grow = async (branch: Branch, start: string) => {
      const images: NewsImage[] = []
      let prompt = start
      let problem = ''
      for (let round = 0; ; round++) {
        const id = await step.do(`draw ${n}${branch}${round}`, RETRY, () => draw(env, prompt))
        images.push({ id, branch, round, prompt, ...(problem ? { problem } : {}) })
        if (branchDone(round, false)) break
        const verdict = await step.do(`review ${n}${branch}${round}`, RETRY, () => review(env, id, final.title, prompt))
        if (branchDone(round, verdict.good)) break
        // Нечего дописать, а минимум вариантов ещё не набран: рисуем заново по тому же промпту.
        const line = verdict.good ? '' : verdict.line
        if (line) prompt = `${prompt}\n${line}`
        problem = line ? verdict.problem : ''
      }
      return images
    }
    const images = (await Promise.all([grow('a', final.title), grow('b', improved)])).flat()

    await progress(`голосование ${n}`)
    const scores: Score[][] = []
    for (const image of images) scores.push(await step.do(`rate ${image.id}`, RETRY, () => rate(env, image.id, final.title)))

    const votes = await step.do(`votes ${n}`, RETRY, async () => {
      // Картинку с лицом, логотипом или надписью не берём: так считает gemma или двое судей.
      const banned = images.filter((_, i) => scores[i].some((s) => s.forbidden && s.model === CHECK_MODEL) || scores[i].filter((s) => s.forbidden).length >= 2)
      const allowed = images.filter((image) => !banned.includes(image)).map((image) => image.id)
      const tables = JUDGES.map(({ model }) => Object.fromEntries(images.flatMap((image, i) => scores[i].filter((s) => s.model === model && s.score).map((s) => [image.id, s.score]))))
      const { choices, winner } = allowed.length ? pickWinner(allowed, tables) : { choices: JUDGES.map(() => null), winner: '' }
      const english = choices.map((choice, judge) => (choice ? scores[images.findIndex((image) => image.id === choice)][judge].reason || 'No reason.' : ''))
      const translated = await toRussian(env, english.filter(Boolean))
      let next = 0
      const list: ImageVote[] = JUDGES.map(({ model }, judge) => ({ model, winner: choices[judge], reason: choices[judge] ? translated[next++] : 'Не проголосовала.', scores: tables[judge] }))
      return { list, winner }
    })

    const meta = await step.do(`meta ${n}`, async () => ({ id: crypto.randomUUID(), publishedAt: new Date().toISOString() }))
    return {
      ...meta,
      runId: run.id,
      n,
      title: final.title,
      text: final.text,
      url: candidate.url,
      source: candidate.source,
      attempts,
      images,
      votes: votes.list,
      winner: votes.winner,
    }
  }
}
