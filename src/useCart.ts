import { useEffect, useState } from 'react'
import { MAX_QTY } from '../shared/order.ts'
import { findProduct } from '../shared/products.ts'

export type Cart = Record<string, number>

const KEY = 'cart'

function load(): Cart {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cart
    return Object.fromEntries(
      Object.entries(saved).filter(
        ([id, qty]) => findProduct(id) && Number.isInteger(qty) && qty > 0 && qty <= MAX_QTY,
      ),
    )
  } catch {
    return {}
  }
}

export function useCart() {
  const [cart, setCart] = useState<Cart>(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(cart))
    } catch {
      // Хранилище может быть запрещено: корзина тогда живёт до перезагрузки.
    }
  }, [cart])

  function setQty(id: string, qty: number) {
    setCart((current) => {
      const next = { ...current }
      if (qty <= 0) delete next[id]
      else next[id] = Math.min(qty, MAX_QTY)
      return next
    })
  }

  const lines = Object.entries(cart).flatMap(([id, qty]) => {
    const product = findProduct(id)
    return product ? [{ product, qty }] : []
  })

  return {
    cart,
    lines,
    count: lines.reduce((sum, line) => sum + line.qty, 0),
    total: lines.reduce((sum, line) => sum + line.product.price * line.qty, 0),
    setQty,
    clear: () => setCart({}),
  }
}
