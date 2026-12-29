import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, RotateCw, Swords, Trophy } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Product } from '../shared/products.ts'
import { MAX_PROMPT, versionUrl, type PhotoVersion } from '../shared/studio.ts'
import {
  BRANCH_NAMES,
  JUDGES,
  MAX_VARIANTS,
  MIN_VARIANTS,
  countVotes,
  entryLabel,
  type Branch,
  type Entry,
  type EntryRef,
  type Tournament as TournamentRecord,
} from '../shared/tournament.ts'
import { api, canvasJpeg, drawVersion, errorText, jsonBody, loadImage, shrinkSource } from './studioApi.ts'

const BRANCHES: Branch[] = ['a', 'b']
const TILE = 448
const LABEL = 40

/** Одна сетка для всех судей: исходное фото и пронумерованные варианты. */
async function collage(product: Product, entries: EntryRef[]): Promise<Blob> {
  const tiles = [
    { title: 'ORIGINAL', src: `${product.image}-800.webp` },
    ...entries.map((entry, i) => ({ title: String(i + 1), src: versionUrl(entry.versionId) })),
  ]
  const images = await Promise.all(tiles.map((tile) => loadImage(tile.src)))
  const columns = Math.min(4, Math.ceil(tiles.length / 2))
  const canvas = document.createElement('canvas')
  canvas.width = columns * TILE
  canvas.height = Math.ceil(tiles.length / columns) * (TILE + LABEL)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.font = 'bold 30px sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  tiles.forEach((tile, i) => {
    const x = (i % columns) * TILE
    const y = Math.floor(i / columns) * (TILE + LABEL)
    context.fillStyle = i ? '#000' : '#b91c1c'
    context.fillRect(x, y, TILE, LABEL)
    context.fillStyle = '#fff'
    context.fillText(tile.title, x + TILE / 2, y + LABEL / 2)
    context.drawImage(images[i], x + 2, y + LABEL, TILE - 4, TILE - 4)
  })
  return canvasJpeg(canvas, 0.9)
}

/** Случайный порядок: судьи не должны угадывать ветку по месту в сетке. */
function shuffle<T>(items: T[]): T[] {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** Модели иногда отвечают ошибкой: одна повторная попытка. */
const retry = <T,>(work: () => Promise<T>) => work().catch(work)

type Draft = EntryRef & { promptRu: string }

export default function Tournament({ password, product }: { password: string; product: Product }) {
  const [prompt, setPrompt] = useState('')
  const [variants, setVariants] = useState(MIN_VARIANTS)
  const [cards, setCards] = useState<Draft[]>([])
  const [result, setResult] = useState<TournamentRecord | null>(null)
  const [history, setHistory] = useState<TournamentRecord[]>([])
  const [status, setStatus] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const busy = useRef(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    api<{ tournaments: TournamentRecord[] }>(password, `tournaments?product=${product.id}`)
      .then((reply) => {
        setHistory(reply.tournaments)
        // Если турнир уже запущен, прошлый результат поверх него не показываем.
        if (!busy.current && reply.tournaments[0]) show(reply.tournaments[0])
      })
      .catch((cause) => setErrors([errorText(cause)]))
  }, [password, product.id])

  function show(tournament: TournamentRecord) {
    setResult(tournament)
    setCards(tournament.entries)
    setPrompt(tournament.goalRu)
    setErrors([])
  }

  async function sendVotes(entries: EntryRef[], goal: string, id = '') {
    setStatus('Три модели голосуют…')
    const order = shuffle(entries)
    const form = new FormData()
    form.append('product', product.id)
    form.append('goalRu', goal)
    form.append('id', id)
    form.append('entries', JSON.stringify(order))
    form.append('collage', await collage(product, order), 'collage.jpg')
    const tournament = await api<TournamentRecord>(password, 'vote', { method: 'POST', body: form })
    setResult(tournament)
    setCards(tournament.entries)
    setHistory((list) => [tournament, ...list.filter((item) => item.id !== tournament.id)])
  }

  async function run(work: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    try {
      await work()
    } catch (cause) {
      setErrors((list) => [...list, errorText(cause)])
    } finally {
      busy.current = false
      setStatus('')
    }
  }

  function start(event: FormEvent) {
    event.preventDefault()
    const goal = prompt.trim()
    if (!goal) return
    void run(async () => {
      setResult(null)
      setCards([])
      setErrors([])
      setStatus('Рисую две ветки…')
      const done: Draft[] = []
      const add = (version: PhotoVersion, branch: Branch, round: number, problem?: string) => {
        done.push({ versionId: version.id, promptRu: version.promptRu, branch, round, problem })
        setCards([...done])
      }

      async function grow(branch: Branch) {
        try {
          let ru = goal
          if (branch === 'b') ru = (await retry(() => api<{ prompt: string }>(password, 'improve', jsonBody({ product: product.id, prompt: goal })))).prompt
          let version = await retry(() => drawVersion(password, product, ru, goal))
          add(version, branch, 0)
          for (let round = 1; round <= variants && alive.current; round++) {
            const previous = version
            const { problem, line } = await retry(async () => {
              const form = new FormData()
              form.append('product', product.id)
              form.append('versionId', previous.id)
              form.append('image', await shrinkSource(product), 'source.jpg')
              return api<{ problem: string; line: string }>(password, 'revise', { method: 'POST', body: form })
            })
            ru = `${ru}\n${line}`
            if (ru.length > MAX_PROMPT) throw new Error('промпт стал слишком длинным.')
            version = await retry(() => drawVersion(password, product, ru, goal))
            add(version, branch, round, problem)
          }
        } catch (cause) {
          setErrors((list) => [...list, `Ветка ${BRANCH_NAMES[branch]} остановилась: ${errorText(cause)}`])
        }
      }

      await Promise.all(BRANCHES.map(grow))
      // Если выбрали другой товар, голосование не запускаем.
      if (!alive.current || done.length < 2) return
      await sendVotes(done, goal)
    })
  }

  const tally = result && countVotes(result)
  const winner = tally?.leaders.length === 1 ? tally.leaders[0] : null
  const score = result && tally ? [...tally.counts.values()].filter(Boolean).sort((a, b) => b - a).join(' : ') : ''
  const byId = (id: string | null): Entry | undefined => result?.entries.find((entry) => entry.versionId === id)
  const name = (entry: Entry) => `${entryLabel(entry)} (ветка ${BRANCH_NAMES[entry.branch]})`

  return (
    <div className="flex flex-col gap-5 pt-3">
      <form onSubmit={start} className="flex max-w-2xl flex-col gap-3">
        <Label htmlFor="tournament-prompt">Что сделать с фото (по-русски)</Label>
        <Textarea
          id="tournament-prompt"
          rows={3}
          maxLength={MAX_PROMPT}
          placeholder="Например: колокольчик в руках женщины, уютный зимний вечер"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="variants">Вариантов в каждой ветке после первой картинки</Label>
          <select
            id="variants"
            value={variants}
            onChange={(event) => setVariants(Number(event.target.value))}
            className="h-10 rounded-lg border border-input bg-background px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            {Array.from({ length: MAX_VARIANTS - MIN_VARIANTS + 1 }, (_, i) => MIN_VARIANTS + i).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
        <Button type="submit" className="h-11" disabled={!prompt.trim() || status !== ''}>
          <Swords /> Начать турнир · {2 * (variants + 1)} картинок
        </Button>
        {status && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" />
            {status}
          </p>
        )}
        {errors.map((text, i) => (
          <Alert key={i} variant="destructive">
            <AlertDescription>{text}</AlertDescription>
          </Alert>
        ))}
        {history.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Прошлые турниры:</span>
            {history.map((item, i) => (
              <Button key={item.id} type="button" variant={result?.id === item.id ? 'secondary' : 'outline'} className="h-9" disabled={status !== ''} onClick={() => show(item)}>
                №{history.length - i}
              </Button>
            ))}
          </div>
        )}
      </form>

      {result && tally && (
        <Card aria-live="polite">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5" />
              {winner ? `Победитель: ${name(winner)}` : tally.leaders.length ? `Ничья: ${tally.leaders.map(entryLabel).join(', ')}` : 'Никто не проголосовал'}
            </CardTitle>
            {score && <CardDescription>Счёт голосов: {score}</CardDescription>}
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {result.votes.map((vote) => {
              const choice = byId(vote.winner)
              return (
                <div key={vote.model}>
                  <p className="font-medium">
                    {JUDGES.find((judge) => judge.model === vote.model)?.name ?? vote.model}: {choice ? `за ${entryLabel(choice)}` : 'без голоса'}
                  </p>
                  <p className="text-muted-foreground">{vote.reason}</p>
                </div>
              )
            })}
            <Button variant="outline" className="h-10 self-start" disabled={status !== ''} onClick={() => run(() => sendVotes(result.entries, result.goalRu, result.id))}>
              <RotateCw /> Проголосовать ещё раз
            </Button>
          </CardContent>
        </Card>
      )}

      {cards.length > 0 && (
        <div className="grid items-start gap-5 md:grid-cols-2">
          {BRANCHES.map((branch) => (
            <section key={branch} aria-label={`Ветка ${BRANCH_NAMES[branch]}`} className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Ветка {BRANCH_NAMES[branch]}</h2>
              {cards
                .filter((card) => card.branch === branch)
                .sort((a, b) => a.round - b.round)
                .map((card) => {
                  const votes = tally?.counts.get(card.versionId) ?? 0
                  return (
                    <Card key={card.versionId} className="overflow-hidden pt-0">
                      <img src={versionUrl(card.versionId)} alt={`Вариант ${entryLabel(card)}`} loading="lazy" className="aspect-square w-full object-cover" />
                      <CardHeader>
                        <CardTitle className="flex flex-wrap items-center gap-2">
                          {entryLabel(card)}
                          {winner?.versionId === card.versionId && <Badge>Победитель</Badge>}
                          {votes > 0 && <Badge variant="secondary">Голосов: {votes}</Badge>}
                        </CardTitle>
                        {card.problem && <CardDescription>Что было не так: {card.problem}</CardDescription>}
                        <CardDescription className="break-words whitespace-pre-line text-foreground">{card.promptRu}</CardDescription>
                      </CardHeader>
                    </Card>
                  )
                })}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
