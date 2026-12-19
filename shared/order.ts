import { findProduct } from './products.ts'

export const MAX_QTY = 99

/** Правила цены (задал заказчик). */
export const DISCOUNT_FROM_UNITS = 10 // скидка при покупке от 10 игрушек (штук всего)
export const DISCOUNT_PERCENT = 10
export const FREE_DELIVERY_FROM = 20_000 // порог считается после скидки
export const DELIVERY_COST = 3_000

export type Pricing = { subtotal: number; units: number; discount: number; delivery: number; total: number }

/** Итог заказа: скидка 10% от 10 штук, доставка бесплатна от 20 000 ₸ (после скидки), иначе 3 000 ₸. */
export function priceOrder(subtotal: number, units: number): Pricing {
  const discount = units >= DISCOUNT_FROM_UNITS ? Math.round((subtotal * DISCOUNT_PERCENT) / 100) : 0
  const afterDiscount = subtotal - discount
  const delivery = afterDiscount >= FREE_DELIVERY_FROM ? 0 : DELIVERY_COST
  return { subtotal, units, discount, delivery, total: afterDiscount + delivery }
}

export type OrderRequest = {
  name: string
  phone: string
  address: string
  comment: string
  items: { id: string; qty: number }[]
}

export type ValidOrder = Omit<OrderRequest, 'items'> & {
  items: { id: string; name: string; price: number; qty: number }[]
  total: number
}

type Result = { ok: true; order: ValidOrder } | { ok: false; error: string }

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Проверяет заказ и пересчитывает сумму по каталогу: ценам из браузера не доверяем. */
export function validateOrder(input: unknown): Result {
  const data = (input ?? {}) as Record<string, unknown>
  const name = text(data.name, 100)
  const phone = text(data.phone, 30)
  const address = text(data.address, 300)
  const comment = text(data.comment, 500)

  if (name.length < 2) return { ok: false, error: 'Укажите имя.' }
  if (phone.replace(/\D/g, '').length < 10) {
    return { ok: false, error: 'Укажите телефон полностью, с кодом.' }
  }
  if (address.length < 5) return { ok: false, error: 'Укажите адрес доставки.' }
  if (!Array.isArray(data.items) || data.items.length === 0 || data.items.length > 50) {
    return { ok: false, error: 'Корзина пуста.' }
  }

  const items: ValidOrder['items'] = []
  for (const raw of data.items) {
    const { id, qty } = (raw ?? {}) as { id?: unknown; qty?: unknown }
    const product = typeof id === 'string' ? findProduct(id) : undefined
    if (!product || typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      return { ok: false, error: 'В корзине есть недоступный товар. Соберите её заново.' }
    }
    items.push({ id: product.id, name: product.name, price: product.price, qty })
  }

  // Сумма заказа с учётом скидки и доставки, как её видит покупатель в корзине.
  const { total } = priceOrder(
    items.reduce((sum, item) => sum + item.price * item.qty, 0),
    items.reduce((sum, item) => sum + item.qty, 0),
  )
  return { ok: true, order: { name, phone, address, comment, items, total } }
}
