import { useState, type FormEvent } from 'react'
import { Bot, CircleCheck, Send } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { DISCOUNT_FROM_UNITS, DISCOUNT_PERCENT, FREE_DELIVERY_FROM, MAX_QUESTION, REVIEW_FROM, type AssistantReply, type CallLog, type CallbackConfirmReply, type CallbackDraft, type ConfirmReply, type DraftOrder } from '../shared/assistant.ts'
import { formatPrice, pluralGoods } from '../shared/products.ts'
import { useMediaQuery } from './useMediaQuery.ts'

type Props = {
  open: boolean
  onClose: () => void
}

const EXAMPLES = ['Что есть из шаров до 2500 ₸?', 'Подарок до 3000 ₸', 'Сколько стоят шар «Рубиновый» и 2 карамельные трости?', 'Хочу заказать 2 шара «Рубиновый» и звезду на макушку', 'Перезвоните мне завтра после 15:00, я Анна, +7 701 123 45 67', 'Привет!']

function LogLine({ call }: { call: CallLog }) {
  return (
    <li className="grid gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
      <p>
        Модель запросила функцию <code className="font-mono font-semibold">{call.name}</code>
      </p>
      <p className="break-all text-muted-foreground">
        Аргументы: <code className="font-mono text-foreground">{call.arguments}</code>
      </p>
      {call.result === null ? (
        <p className="text-destructive">Ошибка: {call.error}</p>
      ) : (
        <p className="text-muted-foreground">
          Код вернул: <strong className="text-foreground">{call.result}</strong>
        </p>
      )}
    </li>
  )
}

type Confirm = { status: 'idle' | 'sending' | 'done' | 'cancelled'; number?: number; review?: boolean; total?: number; error?: string }

/** Черновик заказа от консультанта: только после «Подтвердить» сайт отправляет отдельный запрос. */
function DraftCard({ draft, state, onConfirm, onCancel }: { draft: DraftOrder; state: Confirm; onConfirm: () => void; onCancel: () => void }) {
  if (state.status === 'cancelled') {
    return <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Черновик отменён.</p>
  }
  if (state.status === 'done') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-4 text-center">
          <CircleCheck className="size-10" />
          <p className="font-semibold">{state.review ? 'Заказ принят на проверку' : 'Заказ принят'}</p>
          <p className="text-sm">
            Номер заказа: <strong>№ {state.number}</strong>
          </p>
          <p className="text-sm text-muted-foreground">Сумма: {formatPrice(state.total ?? draft.total)}</p>
          {state.review && <p className="text-sm text-muted-foreground">Менеджер проверит заказ перед выполнением.</p>}
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          Черновик заказа <Badge variant="secondary">не оформлен</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ul className="grid gap-1 text-sm">
          {draft.items.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span>
                {line.name}
                <span className="block text-xs text-muted-foreground">
                  {formatPrice(line.price)} × {line.qty} шт.
                </span>
              </span>
              <span className="tabular-nums">{formatPrice(line.sum)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid gap-1 border-t pt-2 text-sm">
          {draft.discount > 0 && (
            <div className="flex justify-between gap-3">
              <dt>Скидка {DISCOUNT_PERCENT}% (от {DISCOUNT_FROM_UNITS} игрушек)</dt>
              <dd className="tabular-nums">−{formatPrice(draft.discount)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt>Доставка</dt>
            <dd className="tabular-nums">{draft.delivery === 0 ? 'бесплатно' : formatPrice(draft.delivery)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <dt>Итого, {pluralGoods(draft.units)}</dt>
            <dd>
              <strong className="text-lg tabular-nums">{formatPrice(draft.total)}</strong>
            </dd>
          </div>
        </dl>
        {draft.delivery > 0 && (
          <p className="text-xs text-muted-foreground">Доставка бесплатная при заказе от {formatPrice(FREE_DELIVERY_FROM)}.</p>
        )}
        {draft.review && (
          <Alert>
            <AlertDescription>Заказ от {formatPrice(REVIEW_FROM)} перед выполнением проверяет менеджер.</AlertDescription>
          </Alert>
        )}
        <p className="text-xs text-muted-foreground">Оплата при получении. Заказ создаётся только после нажатия «Подтвердить».</p>
        {state.error && (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-10" onClick={onConfirm} disabled={state.status === 'sending'}>
            {state.status === 'sending' ? 'Отправляем…' : 'Подтвердить'}
          </Button>
          <Button variant="outline" className="h-10" onClick={onCancel} disabled={state.status === 'sending'}>
            Отменить
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

/** Заявка на звонок от консультанта: отправляется только по кнопке «Подтвердить». */
function CallbackCard({ callback }: { callback: CallbackDraft }) {
  const [state, setState] = useState<Confirm>({ status: 'idle' })

  async function send() {
    setState({ status: 'sending' })
    try {
      const response = await fetch('/api/assistant/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: callback.name, phone: callback.phone, call_time: callback.callTime, topic: callback.topic }),
      })
      const data = (await response.json()) as Partial<CallbackConfirmReply> & { error?: string }
      if (!response.ok || typeof data.number !== 'number') throw new Error(data.error)
      setState({ status: 'done', number: data.number })
    } catch (reason) {
      const message = reason instanceof Error && /[а-я]/i.test(reason.message) ? reason.message : ''
      setState({ status: 'idle', error: message || 'Не удалось отправить заявку. Попробуйте ещё раз.' })
    }
  }

  if (state.status === 'cancelled') {
    return <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Заявка отменена.</p>
  }
  if (state.status === 'done') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-4 text-center">
          <CircleCheck className="size-10" />
          <p className="font-semibold">Заявка принята</p>
          <p className="text-sm">
            Номер заявки: <strong>№ {state.number}</strong>
          </p>
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          Заявка на звонок <Badge variant="secondary">не отправлена</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Имя</dt>
          <dd>{callback.name}</dd>
          <dt className="text-muted-foreground">Телефон</dt>
          <dd className="tabular-nums">{callback.phone}</dd>
          <dt className="text-muted-foreground">Когда</dt>
          <dd>{callback.callTime}</dd>
          {callback.topic && (
            <>
              <dt className="text-muted-foreground">Тема</dt>
              <dd>{callback.topic}</dd>
            </>
          )}
        </dl>
        <p className="text-xs text-muted-foreground">Заявка отправляется только после нажатия «Подтвердить».</p>
        {state.error && (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-10" onClick={() => void send()} disabled={state.status === 'sending'}>
            {state.status === 'sending' ? 'Отправляем…' : 'Подтвердить'}
          </Button>
          <Button variant="outline" className="h-10" onClick={() => setState({ status: 'cancelled' })} disabled={state.status === 'sending'}>
            Отменить
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function AssistantDialog({ open, onClose }: Props) {
  const desktop = useMediaQuery('(min-width: 768px)')
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState('')
  const [reply, setReply] = useState<AssistantReply | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>({ status: 'idle' })

  async function ask(text: string) {
    const value = text.trim()
    if (!value || loading) return
    setLoading(true)
    setError('')
    setReply(null)
    setConfirm({ status: 'idle' })
    setAsked(value)
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: value }),
      })
      const data = (await response.json()) as Partial<AssistantReply> & { error?: string }
      if (!response.ok || typeof data.answer !== 'string') throw new Error(data.error)
      setReply({ answer: data.answer, log: data.log ?? [], draft: data.draft, callback: data.callback })
    } catch (reason) {
      const message = reason instanceof Error && /[а-я]/i.test(reason.message) ? reason.message : ''
      setError(message || 'Не удалось связаться с консультантом. Проверьте связь и попробуйте ещё раз.')
    } finally {
      setLoading(false)
    }
  }

  async function confirmDraft(draft: DraftOrder) {
    setConfirm({ status: 'sending' })
    try {
      const response = await fetch('/api/assistant/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: draft.items.map(({ id, qty }) => ({ id, qty })) }),
      })
      const data = (await response.json()) as Partial<ConfirmReply> & { error?: string }
      if (!response.ok || typeof data.number !== 'number') throw new Error(data.error)
      setConfirm({ status: 'done', number: data.number, review: data.draft?.review, total: data.draft?.total })
    } catch (reason) {
      const message = reason instanceof Error && /[а-я]/i.test(reason.message) ? reason.message : ''
      setConfirm({ status: 'idle', error: message || 'Не удалось подтвердить заказ. Попробуйте ещё раз.' })
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void ask(question)
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side={desktop ? 'right' : 'bottom'}
        className={desktop ? 'data-[side=right]:sm:max-w-md' : 'max-h-[92dvh] rounded-t-xl'}
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 text-lg">
            <Bot className="size-5" />
            Консультант
          </SheetTitle>
          <SheetDescription>Подскажет по товарам и ценам. Ищет только в нашем каталоге.</SheetDescription>
        </SheetHeader>

        <div className="grid gap-4 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <form className="grid gap-3" onSubmit={submit}>
            <div className="grid gap-1.5">
              <Label htmlFor="question">Ваш вопрос</Label>
              <Textarea
                id="question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault()
                    void ask(question)
                  }
                }}
                rows={3}
                maxLength={MAX_QUESTION}
                placeholder="Например: что подарить до 3000 ₸?"
              />
              <p className="text-right text-xs text-muted-foreground tabular-nums">
                {question.length} / {MAX_QUESTION}
              </p>
            </div>
            <ul className="flex flex-wrap gap-2" aria-label="Примеры вопросов">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={loading}
                    onClick={() => {
                      setQuestion(example)
                      void ask(example)
                    }}
                  >
                    {example}
                  </Button>
                </li>
              ))}
            </ul>
            <Button type="submit" size="lg" className="h-11" disabled={loading || question.trim() === ''}>
              <Send />
              {loading ? 'Думаем…' : 'Спросить'}
            </Button>
          </form>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div aria-live="polite" className="grid gap-4">
            {loading && <p className="text-sm text-muted-foreground">Консультант ищет в каталоге, это может занять несколько секунд…</p>}

            {reply && (
              <>
                <Card>
                  <CardHeader>
                    <p className="text-xs text-muted-foreground">Вы: {asked}</p>
                    <CardTitle className="text-sm">Ответ консультанта</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="whitespace-pre-line text-sm">{reply.answer}</p>
                  </CardContent>
                </Card>

                {reply.draft && (
                  <DraftCard
                    draft={reply.draft}
                    state={confirm}
                    onConfirm={() => void confirmDraft(reply.draft!)}
                    onCancel={() => setConfirm({ status: 'cancelled' })}
                  />
                )}

                {reply.callback && <CallbackCard callback={reply.callback} />}

                <section aria-label="Журнал вызова функции" className="grid gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    Журнал
                    {reply.log.length > 0 && <Badge variant="secondary">вызовов: {reply.log.length}</Badge>}
                  </h3>
                  {reply.log.length === 0 ? (
                    <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">без функции</p>
                  ) : (
                    <ul className="grid gap-2">
                      {reply.log.map((call, index) => (
                        <LogLine key={index} call={call} />
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
