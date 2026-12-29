import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Download, ListChecks, Loader2, PencilLine, Sparkles, WandSparkles, Undo2, Upload } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import type { CheckAnswer } from '../shared/check.ts'
import { PRODUCTS, type Product } from '../shared/products.ts'
import { MAX_ATTEMPTS, MAX_PROMPT, versionUrl, type PhotoVersion, type VersionsReply } from '../shared/studio.ts'
import { api, drawVersion, errorText, jsonBody, shrinkSource } from './studioApi.ts'
import Tournament from './Tournament.tsx'
import NewsAdmin from './NewsAdmin.tsx'

const PASSWORD_KEY = 'studio-password'

function Login({ onLogin }: { onLogin: (password: string) => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await api(value, `versions?product=${PRODUCTS[0].id}`)
      onLogin(value)
    } catch (cause) {
      setError(errorText(cause))
    }
  }

  return (
    <Card className="mx-auto mt-10 max-w-sm">
      <CardHeader>
        <CardTitle>Вход в фотостудию</CardTitle>
        <CardDescription>Страница только для владельца магазина.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Label htmlFor="password">Пароль</Label>
          <Input id="password" type="password" autoComplete="current-password" className="h-10" value={value} onChange={(event) => setValue(event.target.value)} />
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type="submit" className="h-10" disabled={!value}>
            Войти
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

/** Один шаг цепочки «Создать с проверкой». */
type Attempt = { version: PhotoVersion; check?: CheckAnswer[]; added?: string }

/** Номер (с нуля) проверенной попытки, где больше всего «да»; при равенстве — более ранняя. */
function bestAttempt(attempts: Attempt[]) {
  const score = (attempt: Attempt) => attempt.check?.filter((item) => item.answer === 'да').length ?? -1
  return attempts.reduce((best, attempt, i) => (score(attempt) > score(attempts[best]) ? i : best), 0)
}

function Answers({ items }: { items: CheckAnswer[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.question}>
          <p className="text-muted-foreground">{item.question}</p>
          <p>
            <Badge variant={item.answer === 'да' ? 'secondary' : 'destructive'} className="mr-1.5">
              {item.answer === 'да' ? 'Да' : 'Нет'}
            </Badge>
            {item.reason}
          </p>
        </li>
      ))}
    </ul>
  )
}

function Workspace({ password, product, active }: { password: string; product: Product; active: boolean }) {
  const [versions, setVersions] = useState<PhotoVersion[] | null>(null)
  const [published, setPublished] = useState<string | null>(null)
  const [prompt, setPrompt] = useState('')
  const [translation, setTranslation] = useState<{ ru: string; en: string } | null>(null)
  const [step, setStep] = useState<'translate' | 'generate' | 'check' | 'fix' | 'publish' | null>(null)
  // Шаги последней цепочки и чем она закончилась.
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [outcome, setOutcome] = useState('')
  const [error, setError] = useState('')
  // Если выбрали другой товар, пока шёл запрос, ответ всё равно сохранится на сервере.
  const busy = useRef(false)
  // После смены товара цепочка не должна продолжать тратить запросы к моделям.
  const alive = useRef(true)
  // id версии, которую сейчас проверяет модель, и ошибка проверки под её картинкой.
  const [checking, setChecking] = useState<string | null>(null)
  const [checkError, setCheckError] = useState<{ id: string; text: string } | null>(null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // Список перечитывается при возврате на вкладку: турнир тоже добавляет версии.
  useEffect(() => {
    if (!active) return
    api<VersionsReply>(password, `versions?product=${product.id}`)
      .then((reply) => {
        setVersions(reply.versions)
        setPublished(reply.published)
      })
      .catch((cause) => setError(errorText(cause)))
  }, [password, product.id, active])

  /** Перевод и рисование: возвращает новую версию. */
  async function draw(ru: string, goal = ru) {
    setStep('translate')
    const version = await drawVersion(password, product, ru, goal, (en) => {
      setTranslation({ ru, en })
      setStep('generate')
    })
    setVersions((list) => [version, ...(list ?? [])])
    return version
  }

  async function inspect(versionId: string) {
    const form = new FormData()
    form.append('product', product.id)
    form.append('versionId', versionId)
    form.append('image', await shrinkSource(product), 'source.jpg')
    const reply = await api<{ check: CheckAnswer[] }>(password, 'check', { method: 'POST', body: form })
    setVersions((list) => list?.map((item) => (item.id === versionId ? { ...item, check: reply.check } : item)) ?? null)
    return reply.check
  }

  async function run(work: (ru: string) => Promise<unknown>) {
    const ru = prompt.trim()
    if (!ru || busy.current) return
    busy.current = true
    setError('')
    setTranslation(null)
    setAttempts([])
    setOutcome('')
    try {
      await work(ru)
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      busy.current = false
      setStep(null)
    }
  }

  function create(event: FormEvent) {
    event.preventDefault()
    void run(draw)
  }

  /** Рисует, проверяет и, пока есть «нет», дописывает по одной строке. Не больше MAX_ATTEMPTS попыток. */
  function createChecked() {
    void run(async (start) => {
      let ru = start
      const done: Attempt[] = []
      const show = () => setAttempts(done.map((attempt) => ({ ...attempt })))
      for (let number = 1; number <= MAX_ATTEMPTS && alive.current; number++) {
        const attempt: Attempt = { version: await draw(ru, start) }
        done.push(attempt)
        show()
        if (!alive.current) return

        setStep('check')
        attempt.check = await inspect(attempt.version.id)
        show()
        const problem = attempt.check.find((item) => item.answer === 'нет')
        if (!problem) return setOutcome(`Готово с попытки ${number}: на все вопросы «да».`)
        if (number === MAX_ATTEMPTS || !alive.current) break

        setStep('fix')
        const { line } = await api<{ line: string }>(password, 'fix', jsonBody({ prompt: ru, goal: start, question: problem.question, reason: problem.reason }))
        const next = `${ru}\n${line}`
        if (next.length > MAX_PROMPT) return setOutcome(`Промпт стал слишком длинным, цепочка остановлена. Лучшая — попытка ${bestAttempt(done) + 1}.`)
        attempt.added = line
        ru = next
        show()
      }
      setOutcome(`Сделано попыток: ${done.length}. Ответы «нет» остались. Больше всего «да» у попытки ${bestAttempt(done) + 1}, но посмотрите фото сами.`)
    })
  }

  async function check(versionId: string) {
    setChecking(versionId)
    setCheckError(null)
    try {
      await inspect(versionId)
    } catch (cause) {
      setCheckError({ id: versionId, text: errorText(cause) })
    } finally {
      setChecking(null)
    }
  }

  /** Кладёт промпт версии обратно в поле, чтобы дописать строку. */
  function reuse(text: string) {
    setPrompt(text)
    const field = document.getElementById('prompt')
    field?.focus()
    field?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  async function publish(versionId: string | null) {
    setError('')
    setStep('publish')
    try {
      await api(password, 'publish', jsonBody({ product: product.id, versionId }))
      setPublished(versionId)
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setStep(null)
    }
  }

  return (
    <div className="grid items-start gap-5 md:grid-cols-[20rem_1fr]">
      <div className="flex flex-col gap-4 md:sticky md:top-4">
        <Card className="overflow-hidden pt-0">
          <img src={`${product.image}-800.webp`} alt={`Исходное фото: ${product.name}`} className="aspect-square w-full object-cover" />
          <CardHeader>
            <CardTitle>Исходное фото</CardTitle>
            <CardDescription>{published ? 'На сайте сейчас другая версия.' : 'Сейчас на сайте.'}</CardDescription>
          </CardHeader>
          {published && (
            <CardFooter>
              <Button variant="outline" className="h-10 w-full" disabled={step !== null} onClick={() => publish(null)}>
                <Undo2 /> Вернуть на сайт
              </Button>
            </CardFooter>
          )}
        </Card>

        <form onSubmit={create} className="flex flex-col gap-3">
          <Label htmlFor="prompt">Что сделать с фото (по-русски)</Label>
          <Textarea
            id="prompt"
            rows={4}
            maxLength={MAX_PROMPT}
            placeholder="Например: белый фон, мягкий свет, убрать всё лишнее"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
          />
          <Button type="submit" className="h-11" disabled={!prompt.trim() || step !== null}>
            <Sparkles /> Создать
          </Button>
          <Button type="button" variant="outline" className="h-11" disabled={!prompt.trim() || step !== null} onClick={createChecked}>
            <WandSparkles /> Создать с проверкой
          </Button>
          {step && step !== 'publish' && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" />
              {{ translate: 'Перевожу…', generate: 'Создаю фото…', check: 'Проверяю…', fix: 'Дописываю строку…' }[step]}
            </p>
          )}
          {translation && (
            <div className="rounded-lg border bg-muted/40 p-3 text-sm" aria-live="polite">
              <p className="text-muted-foreground">Перевод, который получает модель:</p>
              <p lang="en">{translation.en}</p>
            </div>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </form>
      </div>

      <section aria-label="Версии">
        {attempts.length > 0 && (
          <div className="mb-6">
            <h2 className="mb-3 text-lg font-semibold">Шаги проверки</h2>
            <ol className="flex flex-col gap-3">
              {attempts.map((attempt, index) => (
                <li key={attempt.version.id}>
                  <Card>
                    <CardHeader>
                      <CardTitle>
                        Попытка {index + 1} из {MAX_ATTEMPTS}
                        {outcome && index === bestAttempt(attempts) && <Badge className="ml-2">Лучшая</Badge>}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
                      <img src={versionUrl(attempt.version.id)} alt={`Попытка ${index + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                      <div className="flex flex-col gap-3">
                        {attempt.check ? <Answers items={attempt.check} /> : <p className="text-muted-foreground">Ждёт проверки.</p>}
                        {attempt.added && (
                          <div className="rounded-lg border bg-muted/40 p-3">
                            <p className="text-muted-foreground">Дописано в промпт:</p>
                            <p>{attempt.added}</p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
            {outcome && (
              <p className="mt-3 text-sm font-medium" role="status">
                {outcome}
              </p>
            )}
          </div>
        )}
        <h2 className="mb-3 text-lg font-semibold">Версии{versions?.length ? ` · ${versions.length}` : ''}</h2>
        {versions && !versions.length && <p className="text-sm text-muted-foreground">Пока нет ни одной. Напишите промпт и нажмите «Создать».</p>}
        {!versions && !error && <p className="text-sm text-muted-foreground">Загружаю…</p>}
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {versions?.map((version, index) => {
            const number = versions.length - index
            return (
              <li key={version.id} className="flex">
                <Card className="w-full overflow-hidden pt-0">
                  <div className="relative">
                    <img src={versionUrl(version.id)} alt={`Версия ${number}: ${version.promptRu}`} loading="lazy" className="aspect-square w-full object-cover" />
                    {published === version.id && <Badge className="absolute top-2 left-2">На сайте</Badge>}
                  </div>
                  {(version.check || checkError?.id === version.id) && (
                    <CardContent className="flex flex-col gap-3 text-sm" aria-live="polite">
                      {checkError?.id === version.id && (
                        <Alert variant="destructive">
                          <AlertDescription>{checkError.text}</AlertDescription>
                        </Alert>
                      )}
                      {version.check && <Answers items={version.check} />}
                    </CardContent>
                  )}
                  <CardHeader>
                    <CardTitle>Версия {number}</CardTitle>
                    <CardDescription className="break-words whitespace-pre-line text-foreground">{version.promptRu}</CardDescription>
                    <CardDescription className="break-words" lang="en">
                      {version.promptEn}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="mt-auto flex-col gap-2">
                    <Button variant="outline" className="h-10 w-full" disabled={checking !== null} onClick={() => check(version.id)}>
                      {checking === version.id ? <Loader2 className="animate-spin" /> : <ListChecks />}
                      {checking === version.id ? 'Проверяю…' : 'Проверить'}
                    </Button>
                    <Button variant="outline" className="h-10 w-full" onClick={() => reuse(version.promptRu)}>
                      <PencilLine /> Доработать промпт
                    </Button>
                    <Button
                      variant="outline"
                      className="h-10 w-full"
                      nativeButton={false}
                      render={<a href={versionUrl(version.id)} download={`${product.id}-${number}.${version.mime === 'image/jpeg' ? 'jpg' : version.mime.slice(6)}`} />}
                    >
                      <Download /> Скачать
                    </Button>
                    <Button className="h-10 w-full" disabled={step !== null || published === version.id} onClick={() => publish(version.id)}>
                      <Upload /> Заменить на сайте
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

export default function Studio() {
  const [password, setPassword] = useState(() => sessionStorage.getItem(PASSWORD_KEY) ?? '')
  const [productId, setProductId] = useState(PRODUCTS[0].id)
  const product = PRODUCTS.find((item) => item.id === productId)!
  const [tab, setTab] = useState('photo')

  useEffect(() => {
    document.title = 'Фотостудия — Ёлочная лавка'
  }, [])

  function login(value: string) {
    sessionStorage.setItem(PASSWORD_KEY, value)
    setPassword(value)
  }

  function logout() {
    sessionStorage.removeItem(PASSWORD_KEY)
    setPassword('')
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" className="size-10" nativeButton={false} render={<a href="/" aria-label="В магазин" />}>
          <ArrowLeft />
        </Button>
        <h1 className="mr-auto text-2xl font-bold tracking-tight">Фотостудия</h1>
        {password && (
          <Button variant="ghost" className="h-10" onClick={logout}>
            Выйти
          </Button>
        )}
      </div>

      {!password ? (
        <Login onLogin={login} />
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-2 md:max-w-80">
            <Label htmlFor="product">Товар</Label>
            <select
              id="product"
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              className="h-10 rounded-lg border border-input bg-background px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            >
              {PRODUCTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="gap-4">
            <TabsList className="group-data-horizontal/tabs:h-11">
              <TabsTrigger value="photo" className="px-4">
                Фото
              </TabsTrigger>
              <TabsTrigger value="tournament" className="px-4">
                Турнир
              </TabsTrigger>
              <TabsTrigger value="news" className="px-4">
                Новости
              </TabsTrigger>
            </TabsList>
            {/* keepMounted: идущая цепочка или турнир не прерываются при переключении вкладок.
                key: при смене товара всё состояние начинается заново. */}
            <TabsContent value="photo" keepMounted>
              <Workspace key={product.id} password={password} product={product} active={tab === 'photo'} />
            </TabsContent>
            <TabsContent value="tournament" keepMounted>
              <Tournament key={product.id} password={password} product={product} />
            </TabsContent>
            <TabsContent value="news" keepMounted>
              <NewsAdmin password={password} active={tab === 'news'} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </main>
  )
}
