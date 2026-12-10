import { useState } from 'react'
import { CATEGORIES, PRODUCTS, formatPrice, type Category } from '../shared/products.ts'
import { CartDialog } from './CartDialog.tsx'
import { ToyArt } from './ToyArt.tsx'
import { useCart } from './useCart.ts'

function App() {
  const cart = useCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [category, setCategory] = useState<Category | 'Все'>('Все')

  const visible = PRODUCTS.filter((product) => category === 'Все' || product.category === category)

  return (
    <>
      <header>
        <a className="logo" href="/">
          🎄 Ёлочная лавка
        </a>
        <button type="button" className="cart-button" onClick={() => setCartOpen(true)}>
          Корзина <span className="badge">{cart.count}</span>
        </button>
      </header>

      <section className="hero">
        <h1>Новогодние игрушки</h1>
        <p>Шары, фигурки и гирлянды, чтобы ёлка получилась как в детстве.</p>
      </section>

      <main>
        <div className="filters" role="group" aria-label="Категории">
          {(['Все', ...CATEGORIES] as const).map((name) => (
            <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>
              {name}
            </button>
          ))}
        </div>

        <ul className="grid">
          {visible.map((product) => {
            const qty = cart.cart[product.id] ?? 0
            return (
              <li key={product.id} className="card">
                <div className="picture">
                  <ToyArt shape={product.shape} colors={product.colors} />
                </div>
                <h2>{product.name}</h2>
                <p>{product.description}</p>
                <div className="buy">
                  <strong>{formatPrice(product.price)}</strong>
                  <button type="button" className="primary" onClick={() => cart.setQty(product.id, qty + 1)}>
                    {qty ? `В корзине: ${qty}` : 'В корзину'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </main>

      <footer>Оплата при получении · С наступающим!</footer>

      <CartDialog cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  )
}

export default App
