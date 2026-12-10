import { findProduct } from './products.ts'

export const MAX_QTY = 99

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

  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0)
  return { ok: true, order: { name, phone, address, comment, items, total } }
}
