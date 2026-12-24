import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Download, ListChecks, Loader2, PencilLine, Sparkles, Undo2, Upload } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { CheckAnswer } from '../shared/check.ts'
import { PRODUCTS, type Product } from '../shared/products.ts'
import { INPUT_SIDE, MAX_PROMPT, versionUrl, type PhotoVersion, type VersionsReply } from '../shared/studio.ts'

const PASSWORD_KEY = 'studio-password'

async function api<T>(password: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/studio/${path}`, {
    ...init,
    headers: { ...init.headers, 'x-studio-password': encodeURIComponent(password) },
  })
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? 'Сервер не ответил. Попробуйте ещё раз.')
  return data
}

const jsonBody = (value: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
})

/** Уменьшает исходное фото до размера, который принимает модель. */
async function shrinkSource(product: Product): Promise<Blob> {
  const image = new Image()
  image.src = `${product.image}-800.webp`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = INPUT_SIDE
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, INPUT_SIDE, INPUT_SIDE)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Не удалось прочитать фото.'))), 'image/jpeg', 0.92),
  )
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Что-то пошло не так.')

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

function Workspace({ password, product }: { password: string; product: Product }) {
  const [versions, setVersions] = useState<PhotoVersion[] | null>(null)
  const [published, setPublished] = useState<string | null>(null)
  const [prompt, setPrompt] = useState('')
  const [translation, setTranslation] = useState<{ ru: string; en: string } | null>(null)
  const [step, setStep] = useState<'translate' | 'generate' | 'publish' | null>(null)
  const [error, setError] = useState('')
  // Если выбрали другой товар, пока шёл запрос, ответ всё равно сохранится на сервере.
  const busy = useRef(false)
  // id версии, которую сейчас проверяет модель, и ошибка проверки под её картинкой.
  const [checking, setChecking] = useState<string | null>(null)
  const [checkError, setCheckError] = useState<{ id: string; text: string } | null>(null)

  useEffect(() => {
    api<VersionsReply>(password, `versions?product=${product.id}`)
      .then((reply) => {
        setVersions(reply.versions)
        setPublished(reply.published)
      })
      .catch((cause) => setError(errorText(cause)))
  }, [password, product.id])

  async function create(event: FormEvent) {
    event.preventDefault()
    const ru = prompt.trim()
    if (!ru || busy.current) return
    busy.current = true
    setError('')
    setTranslation(null)
    try {
      setStep('translate')
      const { translation: en } = await api<{ translation: string }>(password, 'translate', jsonBody({ prompt: ru }))
      setTranslation({ ru, en })
      setStep('generate')
      const form = new FormData()
      form.append('product', product.id)
      form.append('promptRu', ru)
      form.append('promptEn', en)
      form.append('image', await shrinkSource(product), 'source.jpg')
      const version = await api<PhotoVersion>(password, 'generate', { method: 'POST', body: form })
      setVersions((list) => [version, ...(list ?? [])])
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      busy.current = false
      setStep(null)
    }
  }

  async function check(versionId: string) {
    setChecking(versionId)
    setCheckError(null)
    try {
      const form = new FormData()
      form.append('product', product.id)
      form.append('versionId', versionId)
      form.append('image', await shrinkSource(product), 'source.jpg')
      const reply = await api<{ check: CheckAnswer[] }>(password, 'check', { method: 'POST', body: form })
      setVersions((list) => list?.map((item) => (item.id === versionId ? { ...item, check: reply.check } : item)) ?? null)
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
            {step === 'translate' || step === 'generate' ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {step === 'translate' ? 'Перевожу…' : step === 'generate' ? 'Создаю фото…' : 'Создать'}
          </Button>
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
                      {version.check && (
                        <ul className="flex flex-col gap-2">
                          {version.check.map((item) => (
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
                      )}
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
          {/* key: при смене товара всё состояние начинается заново */}
          <Workspace key={product.id} password={password} product={product} />
        </>
      )}
    </main>
  )
}
