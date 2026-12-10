import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatPrice } from '../shared/products.ts'
import { ToyArt } from './ToyArt.tsx'
import { Icon, Stepper } from './ui.tsx'
import type { useCart } from './useCart.ts'

type Props = {
  cart: ReturnType<typeof useCart>
  open: boolean
  onClose: () => void
}

export function CartDialog({ cart, open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [orderId, setOrderId] = useState<number | null>(null)

  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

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
    <dialog
      ref={ref}
      className="cart"
      onClose={close}
      onClick={(event) => {
        // Клик мимо панели приходит на сам dialog.
        if (event.target === ref.current) close()
      }}
      aria-label="Корзина"
    >
      <div className="cart-body">
      <div className="cart-head">
        <h2>{orderId ? 'Заказ принят' : 'Корзина'}</h2>
        <button type="button" className="icon-button" onClick={close} aria-label="Закрыть">
          <Icon name="close" />
        </button>
      </div>

      {orderId ? (
        <div className="done">
          <span className="done-mark">
            <Icon name="check" />
          </span>
          <p>
            Номер вашего заказа: <strong>№ {orderId}</strong>
          </p>
          <p>Мы позвоним, чтобы подтвердить доставку. Оплата при получении.</p>
          <button type="button" className="primary" onClick={close}>
            Вернуться к игрушкам
          </button>
        </div>
      ) : cart.lines.length === 0 ? (
        <p className="empty">Пока пусто. Добавьте что-нибудь на ёлку 🎄</p>
      ) : (
        <>
          <ul className="lines">
            {cart.lines.map(({ product, qty }) => (
              <li key={product.id}>
                <div className="thumb">
                  <ToyArt shape={product.shape} colors={product.colors} />
                </div>
                <div className="line-info">
                  <span>{product.name}</span>
                  <strong>{formatPrice(product.price * qty)}</strong>
                </div>
                <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
              </li>
            ))}
          </ul>

          <p className="total">
            <span>Итого</span> <strong>{formatPrice(cart.total)}</strong>
          </p>

          <form onSubmit={submit}>
            <label>
              Имя
              <input name="name" required minLength={2} maxLength={100} autoComplete="name" />
            </label>
            <label>
              Телефон
              <input name="phone" type="tel" inputMode="tel" placeholder="+7 900 000-00-00" required maxLength={30} autoComplete="tel" />
            </label>
            <label>
              Адрес доставки
              <input name="address" required minLength={5} maxLength={300} autoComplete="street-address" />
            </label>
            <label>
              Комментарий
              <textarea name="comment" rows={2} maxLength={500} />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="primary" disabled={sending}>
              {sending ? 'Отправляем…' : 'Оформить заказ'}
            </button>
          </form>
        </>
      )}
      </div>
    </dialog>
  )
}
