import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2, RotateCw, Swords, Trophy } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Product } from '../shared/products.ts'
import { MAX_PROMPT, hasSize, parseSize, versionUrl, type PhotoVersion } from '../shared/studio.ts'
import {
  BRANCH_NAMES,
  JUDGES,
  MAX_VARIANTS,
  MIN_VARIANTS,
  branchDone,
  countVotes,
  entryLabel,
  type Branch,
  type Entry,
  type EntryRef,
  type Tournament as TournamentRecord,
} from '../shared/tournament.ts'
import TournamentGraph, { Node } from './Graph.tsx'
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
  // Размер спрашивается один раз, и только если его нет в описании товара. null — ещё не известен.
  const [size, setSize] = useState<number | null>(null)
  const [sizeInput, setSizeInput] = useState('')
  const needSize = !hasSize(product.description) && size === null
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

  useEffect(() => {
    if (hasSize(product.description)) return
    api<{ size: number | null }>(password, `size?product=${product.id}`)
      .then((reply) => setSize(reply.size))
      .catch((cause) => setErrors([errorText(cause)]))
  }, [password, product.id, product.description])

  function answerSize(event: FormEvent) {
    event.preventDefault()
    const value = parseSize(sizeInput)
    if (!value) return
    api<{ size: number }>(password, 'size', jsonBody({ product: product.id, size: value }))
      .then((reply) => setSize(reply.size))
      .catch((cause) => setErrors([errorText(cause)]))
  }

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
          let liked = false
          for (let round = 1; !branchDone(round - 1, liked) && alive.current; round++) {
            const previous = version
            const { good, problem, line } = await retry(async () => {
              const form = new FormData()
              form.append('product', product.id)
              form.append('versionId', previous.id)
              form.append('image', await shrinkSource(product), 'source.jpg')
              return api<{ good: boolean; problem: string; line: string }>(password, 'revise', { method: 'POST', body: form })
            })
            liked = good
            if (branchDone(round - 1, liked)) break
            if (line) ru = `${ru}\n${line}`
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
      {needSize && (
        <form onSubmit={answerSize} className="flex max-w-2xl flex-col gap-2 rounded-xl border p-4">
          <Label htmlFor="size">Один вопрос: какой настоящий размер товара «{product.name}», в сантиметрах?</Label>
          <div className="flex gap-2">
            <Input id="size" type="number" inputMode="numeric" min={1} max={1000} className="h-10 w-32" value={sizeInput} onChange={(event) => setSizeInput(event.target.value)} />
            <Button type="submit" className="h-10" disabled={!parseSize(sizeInput)}>
              Ответить
            </Button>
          </div>
        </form>
      )}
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
        <p className="text-sm text-muted-foreground">
          Каждая ветка сама решает, когда остановиться: от {MIN_VARIANTS} до {MAX_VARIANTS} новых вариантов, пока модели не понравится картинка.
        </p>
        <Button type="submit" className="h-11" disabled={!prompt.trim() || status !== '' || needSize}>
          <Swords /> Начать турнир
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

      {cards.length > 0 && (
        <TournamentGraph
          start={
            <Node title="Исходное фото">
              <img src={`${product.image}-800.webp`} alt={`Исходное фото: ${product.name}`} className="mt-2 aspect-square w-full rounded-lg object-cover" />
              {size !== null && <p className="mt-2 text-muted-foreground">Настоящий размер: {size} см</p>}
            </Node>
          }
          branches={BRANCHES.map((branch) => ({
            title: `Ветка ${BRANCH_NAMES[branch]}`,
            images: cards
              .filter((card) => card.branch === branch)
              .sort((a, b) => a.round - b.round)
              .map((card, i, list) => ({
                id: card.versionId,
                label: entryLabel(card),
                alt: `Вариант ${entryLabel(card)}`,
                winner: winner?.versionId === card.versionId,
                votes: tally?.counts.get(card.versionId) ?? 0,
                // Дописанное на этом шаге — то, чего не было в предыдущем промпте.
                edge: i ? card.promptRu.slice(list[i - 1].promptRu.length).trim() || 'тот же промпт' : undefined,
                problem: card.problem,
                prompt: card.promptRu,
              })),
          }))}
          result={
            result &&
            tally && (
              <Node title={<span className="flex items-center gap-2"><Trophy className="size-5" />{winner ? `Победитель: ${name(winner)}` : tally.leaders.length ? `Ничья: ${tally.leaders.map(entryLabel).join(', ')}` : 'Никто не проголосовал'}</span>}>
                <div className="mt-2 flex flex-col gap-3" aria-live="polite">
                  {score && <p className="text-muted-foreground">Счёт голосов: {score}</p>}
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
                </div>
              </Node>
            )
          }
        />
      )}
    </div>
  )
}
