import { useState, type FormEvent } from 'react'
import { CircleCheck } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { formatPrice } from '../shared/products.ts'
import { ToyArt } from './ToyArt.tsx'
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
        className={
          desktop
            ? 'inset-y-3 right-3 h-auto rounded-3xl border data-[side=right]:sm:max-w-[440px]'
            : 'max-h-[92dvh] rounded-t-[28px]'
        }
      >
        <SheetHeader className="p-5 pb-0">
          <SheetTitle className="text-2xl font-bold tracking-tight">{orderId ? 'Заказ принят' : 'Корзина'}</SheetTitle>
        </SheetHeader>

        <div className="overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {orderId ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <CircleCheck className="size-16 text-accent-foreground" />
              <p>
                Номер вашего заказа: <strong>№ {orderId}</strong>
              </p>
              <p className="text-muted-foreground">Мы позвоним, чтобы подтвердить доставку. Оплата при получении.</p>
              <Button size="lg" onClick={close}>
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
                    <div className="w-14 flex-none rounded-xl bg-muted p-1">
                      <ToyArt shape={product.shape} colors={product.colors} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-tight">{product.name}</p>
                      <p className="text-sm font-extrabold">{formatPrice(product.price * qty)}</p>
                    </div>
                    <div className="flex-none">
                      <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex items-baseline justify-between py-4">
                <span>Итого</span>
                <strong className="text-2xl font-extrabold tracking-tight">{formatPrice(cart.total)}</strong>
              </div>
              <Separator className="mb-4" />

              <form className="grid gap-4" onSubmit={submit}>
                <div className="grid gap-1.5">
                  <Label htmlFor="name">Имя</Label>
                  <Input id="name" name="name" required minLength={2} maxLength={100} autoComplete="name" className="h-11 text-base" />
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
                    className="h-11 text-base"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="address">Адрес доставки</Label>
                  <Input id="address" name="address" required minLength={5} maxLength={300} autoComplete="street-address" className="h-11 text-base" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="comment">Комментарий</Label>
                  <Textarea id="comment" name="comment" rows={2} maxLength={500} className="text-base" />
                </div>
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <Button type="submit" size="lg" disabled={sending}>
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
