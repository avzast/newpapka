// Страницы /news и /news/<id>: лента и путь каждой новости от источников до картинки.
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Trophy } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Run, Story, StorySummary } from '../shared/news.ts'
import { versionUrl } from '../shared/studio.ts'
import { JUDGES, entryLabel, type Branch } from '../shared/tournament.ts'
import TournamentGraph, { Arrow, Node } from './Graph.tsx'

const BRANCH_TITLES: Record<Branch, string> = { a: 'Ветка А · заголовок', b: 'Ветка Б · промпт от ИИ' }
const judgeName = (model: string) => JUDGES.find((judge) => judge.model === model)?.name ?? model
const day = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

async function load<T>(path: string): Promise<T> {
  const response = await fetch(path)
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? 'Сервер не ответил. Обновите страницу.')
  return data
}

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    load<T>(path).then(setData, (cause: Error) => setError(cause.message))
  }, [path])
  return { data, error }
}

function Page({ back, label, children }: { back: string; label: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <Button variant="outline" className="mb-5 h-10" nativeButton={false} render={<a href={back} />}>
        <ArrowLeft /> {label}
      </Button>
      {children}
    </main>
  )
}

function List() {
  const { data, error } = useLoad<{ stories: StorySummary[] }>('/api/news')
  useEffect(() => {
    document.title = 'Новости — Ёлочная лавка'
  }, [])
  return (
    <Page back="/" label="В магазин">
      <h1 className="mb-5 text-3xl font-bold tracking-tight">Новости</h1>
      {error && <p className="text-destructive">{error}</p>}
      {!data && !error && <p className="text-muted-foreground">Загружаю…</p>}
      {data && !data.stories.length && <p className="text-muted-foreground">Первый выпуск ещё не вышел.</p>}
      <ul className="grid gap-5 sm:grid-cols-2">
        {data?.stories.map((story) => (
          <li key={story.id} className="flex">
            <a href={`/news/${story.id}`} className="flex w-full rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50">
              <Card className={`w-full overflow-hidden ${story.winner ? 'pt-0' : ''}`}>
                {story.winner && <img src={versionUrl(story.winner)} alt="" loading="lazy" className="aspect-square w-full object-cover" />}
                <CardHeader>
                  <CardDescription>{day(story.publishedAt)}</CardDescription>
                  <CardTitle className="text-lg">{story.title}</CardTitle>
                </CardHeader>
                <CardContent className="line-clamp-4 text-sm text-muted-foreground">{story.text}</CardContent>
              </Card>
            </a>
          </li>
        ))}
      </ul>
    </Page>
  )
}

/** Узлы пути до картинок: источники → кандидаты → голоса → пересказ и проверка. */
function Path({ story, run }: { story: Story; run: Run }) {
  const found = run.sources.reduce((sum, source) => sum + source.fresh, 0)
  const title = (n: number) => run.candidates[n - 1]?.title
  return (
    <>
      <Node title={`1. Источники · свежих новостей: ${found}`}>
        <ul className="mt-2 flex flex-col gap-1">
          {run.sources.map((source) => (
            <li key={source.name}>
              <a href={source.feed} className="underline underline-offset-4" target="_blank" rel="noreferrer">
                {source.name}
              </a>
              <span className="text-muted-foreground">{source.error ? `: ${source.error}` : `: свежих ${source.fresh}, по теме ${source.onTopic}`}</span>
            </li>
          ))}
        </ul>
      </Node>
      <Arrow />
      <Node title={`2. Кандидаты: ${run.candidates.length}`}>
        <details className="mt-2">
          <summary className="cursor-pointer text-muted-foreground">Показать список</summary>
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-6">
            {run.candidates.map((candidate, i) => (
              <li key={candidate.url} className={i + 1 === story.n ? 'font-semibold' : ''}>
                <a href={candidate.url} target="_blank" rel="noreferrer" className="hover:underline">
                  {candidate.title}
                </a>{' '}
                <span className="text-muted-foreground">({candidate.source})</span>
              </li>
            ))}
          </ol>
        </details>
      </Node>
      <Arrow />
      <Node title="3. Голоса судей (источник они не видели)">
        <p className="mt-1 text-muted-foreground">Критерии: {run.criteria.join(' ')}</p>
        <div className="mt-2 flex flex-col gap-3">
          {run.votes.map((vote) => (
            <div key={vote.model}>
              <p className="font-medium">{judgeName(vote.model)}</p>
              {vote.error && <p className="text-muted-foreground">{vote.error}</p>}
              <ol className="list-decimal pl-6">
                {vote.picks.map((pick) => (
                  <li key={pick.n} className={pick.n === story.n ? 'font-semibold' : ''}>
                    {title(pick.n)} <span className="font-normal text-muted-foreground">— {pick.reason}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <p className="mt-3 font-medium">
          Эта новость получила голосов: {run.ranking.find((row) => row.n === story.n)?.votes ?? 0} из {run.votes.length}
        </p>
      </Node>
      <Arrow />
      <Node title="4. Пересказ и проверка по источнику">
        <ol className="mt-2 flex flex-col gap-3">
          {story.attempts.map((attempt, i) => (
            <li key={i}>
              <p className="flex flex-wrap items-center gap-2 font-medium">
                Попытка {i + 1}
                <Badge variant={attempt.problems.length ? 'destructive' : 'secondary'}>{attempt.problems.length ? 'Не прошла' : 'Всё есть в источнике'}</Badge>
              </p>
              {attempt.problems.length > 0 && (
                <ul className="list-disc pl-6 text-muted-foreground">
                  {attempt.problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </Node>
      <Arrow />
    </>
  )
}

function StoryPage({ id }: { id: string }) {
  const { data, error } = useLoad<{ story: Story; run: Run | null }>(`/api/news/${id}`)
  useEffect(() => {
    if (data) document.title = `${data.story.title} — Ёлочная лавка`
  }, [data])

  if (!data) {
    return (
      <Page back="/news" label="Все новости">
        <p className={error ? 'text-destructive' : 'text-muted-foreground'}>{error || 'Загружаю…'}</p>
      </Page>
    )
  }
  const { story, run } = data
  const byId = (imageId: string | null) => story.images.find((image) => image.id === imageId)
  const winner = byId(story.winner)
  const count = (imageId: string) => story.votes.filter((vote) => vote.winner === imageId).length

  return (
    <Page back="/news" label="Все новости">
      <article className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{day(story.publishedAt)}</p>
        <h1 className="text-3xl font-bold tracking-tight">{story.title}</h1>
        {winner && <img src={versionUrl(winner.id)} alt="Картинка к новости, нарисована ИИ" className="aspect-square w-full max-w-xl rounded-xl object-cover" />}
        <p className="max-w-2xl text-lg whitespace-pre-line">{story.text}</p>
        <p className="text-sm">
          Источник:{' '}
          <a href={story.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {story.source}
          </a>
          . Пересказ и картинку сделал ИИ.
        </p>
      </article>

      <h2 className="mt-10 mb-4 text-xl font-semibold">Путь новости</h2>
      <div className="flex flex-col items-center">
        {run && <Path story={story} run={run} />}
        <TournamentGraph
          start={<Node title="5. Картинки: две ветки">Без исходного фото.</Node>}
          branches={(['a', 'b'] as Branch[]).map((branch) => ({
            title: BRANCH_TITLES[branch],
            images: story.images
              .filter((image) => image.branch === branch)
              .map((image, i, list) => ({
                id: image.id,
                label: entryLabel({ ...image, versionId: image.id }),
                alt: `Вариант ${entryLabel({ ...image, versionId: image.id })}`,
                winner: image.id === story.winner,
                votes: count(image.id),
                edge: i ? image.prompt.slice(list[i - 1].prompt.length).trim() || 'тот же промпт' : undefined,
                problem: image.problem,
                prompt: image.prompt,
              })),
          }))}
          result={
            <Node title={<span className="flex items-center gap-2"><Trophy className="size-5" />{winner ? `6. Победитель: ${entryLabel({ ...winner, versionId: winner.id })}` : '6. Подходящей картинки нет'}</span>}>
              <div className="mt-2 flex flex-col gap-3">
                {story.votes.map((vote) => {
                  const choice = byId(vote.winner)
                  return (
                    <div key={vote.model}>
                      <p className="font-medium">
                        {judgeName(vote.model)}: {choice ? `за ${entryLabel({ ...choice, versionId: choice.id })}, оценка ${vote.scores[choice.id]}` : 'без голоса'}
                      </p>
                      <p className="text-muted-foreground">{vote.reason}</p>
                    </div>
                  )
                })}
              </div>
            </Node>
          }
        />
      </div>
    </Page>
  )
}

export default function News() {
  const id = location.pathname.split('/')[2]
  return id ? <StoryPage id={id} /> : <List />
}
