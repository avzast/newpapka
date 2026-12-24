import { useState, type FormEvent } from 'react'
import { CircleCheck } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { DISCOUNT_FROM_UNITS, DISCOUNT_PERCENT, FREE_DELIVERY_FROM } from '../shared/order.ts'
import { formatPrice } from '../shared/products.ts'
import { usePhotos } from './photos.ts'
import { Stepper } from './ui.tsx'
import type { useCart } from './useCart.ts'
import { useMediaQuery } from './useMediaQuery.ts'

type Props = {
  cart: ReturnType<typeof useCart>
  open: boolean
  onClose: () => void
}

export function CartDialog({ cart, open, onClose }: Props) {
  const desktop = useMediaQuery('(min-width: 768px)')
  const photos = usePhotos()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [orderId, setOrderId] = useState<number | null>(null)

  function close() {
    setOrderId(null)
    setError('')
    onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setSending(true)
    setError('')
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...fields,
          items: cart.lines.map((line) => ({ id: line.product.id, qty: line.qty })),
        }),
      })
      const data = (await response.json()) as { id?: number; error?: string }
      if (!response.ok || !data.id) throw new Error(data.error)
      setOrderId(data.id)
      cart.clear()
    } catch (reason) {
      const message = reason instanceof Error && /[а-я]/i.test(reason.message) ? reason.message : ''
      setError(message || 'Не удалось отправить заказ. Проверьте связь и попробуйте ещё раз.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent
        side={desktop ? 'right' : 'bottom'}
        className={desktop ? 'data-[side=right]:sm:max-w-md' : 'max-h-[92dvh] rounded-t-xl'}
      >
        <SheetHeader>
          <SheetTitle className="text-lg">{orderId ? 'Заказ принят' : 'Корзина'}</SheetTitle>
        </SheetHeader>

        <div className="overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {orderId ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <CircleCheck className="size-12" />
              <p>
                Номер вашего заказа: <strong>№ {orderId}</strong>
              </p>
              <p className="text-muted-foreground">Мы позвоним, чтобы подтвердить доставку. Оплата при получении.</p>
              <Button size="lg" className="h-11" onClick={close}>
                Вернуться к игрушкам
              </Button>
            </div>
          ) : cart.lines.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">Пока пусто. Добавьте что-нибудь на ёлку 🎄</p>
          ) : (
            <>
              <ul>
                {cart.lines.map(({ product, qty }) => (
                  <li key={product.id} className="flex items-center gap-3 border-b py-3">
                    <img src={photos.thumb(product)} alt="" width={56} height={56} className="size-14 flex-none rounded-lg bg-muted object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-tight">{product.name}</p>
                      <p className="text-sm font-semibold">{formatPrice(product.price * qty)}</p>
                    </div>
                    <div className="w-28 flex-none">
                      <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                    </div>
                  </li>
                ))}
              </ul>

              <dl className="grid gap-1 py-4 text-sm">
                <div className="flex justify-between gap-3">
                  <dt>Товары</dt>
                  <dd className="tabular-nums">{formatPrice(cart.pricing.subtotal)}</dd>
                </div>
                {cart.pricing.discount > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt>
                      Скидка {DISCOUNT_PERCENT}% (от {DISCOUNT_FROM_UNITS} игрушек)
                    </dt>
                    <dd className="tabular-nums">−{formatPrice(cart.pricing.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt>Доставка</dt>
                  <dd className="tabular-nums">{cart.pricing.delivery === 0 ? 'бесплатно' : formatPrice(cart.pricing.delivery)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 pt-1">
                  <dt className="text-base">Итого</dt>
                  <dd>
                    <strong className="text-xl font-semibold tabular-nums">{formatPrice(cart.pricing.total)}</strong>
                  </dd>
                </div>
              </dl>
              {cart.pricing.delivery > 0 && (
                <p className="pb-4 text-xs text-muted-foreground">Доставка бесплатная при заказе от {formatPrice(FREE_DELIVERY_FROM)}.</p>
              )}
              <Separator className="mb-4" />

              <form className="grid gap-4" onSubmit={submit}>
                <div className="grid gap-1.5">
                  <Label htmlFor="name">Имя</Label>
                  <Input id="name" name="name" required minLength={2} maxLength={100} autoComplete="name" className="h-10" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="phone">Телефон</Label>
                  <Input
                    id="phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="+7 900 000-00-00"
                    required
                    maxLength={30}
                    autoComplete="tel"
                    className="h-10"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="address">Адрес доставки</Label>
                  <Input id="address" name="address" required minLength={5} maxLength={300} autoComplete="street-address" className="h-10" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="comment">Комментарий</Label>
                  <Textarea id="comment" name="comment" rows={2} maxLength={500} />
                </div>
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <Button type="submit" size="lg" className="h-11" disabled={sending}>
                  {sending ? 'Отправляем…' : 'Оформить заказ'}
                </Button>
              </form>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
