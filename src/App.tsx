import { useState, type CSSProperties } from 'react'
import { CATEGORIES, PRODUCTS, findProduct, formatPrice, type Category } from '../shared/products.ts'
import { CartDialog } from './CartDialog.tsx'
import { ToyArt } from './ToyArt.tsx'
import { Icon, Stepper } from './ui.tsx'
import { useCart } from './useCart.ts'
import { useTheme } from './useTheme.ts'

const HERO_TOYS = ['ball-ruby', 'star-top', 'ball-emerald'].map((id) => findProduct(id)!)

function tone(color: string) {
  return { '--tone': color } as CSSProperties
}

function App() {
  const cart = useCart()
  const { theme, toggle } = useTheme()
  const [cartOpen, setCartOpen] = useState(false)
  const [category, setCategory] = useState<Category | 'Все'>('Все')

  const visible = PRODUCTS.filter((product) => category === 'Все' || product.category === category)

  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <a className="logo" href="/">
            <span className="logo-mark" />
            Ёлочная лавка
          </a>
          <button
            type="button"
            className="icon-button"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setCartOpen(true)}
            aria-label={`Корзина, товаров: ${cart.count}`}
          >
            <Icon name="bag" />
            {cart.count > 0 && <span className="badge">{cart.count}</span>}
          </button>
        </div>
      </header>

      <main className="wrap">
        <section className="hero">
          <div className="hero-text">
            <p className="eyebrow">Новый год 2027</p>
            <h1>
              Ёлка, на которую <em>хочется смотреть</em>
            </h1>
            <p className="lead">Шары, фигурки и гирлянды. Оплата при получении.</p>
            <a className="primary" href="#catalog">
              Выбрать игрушки
              <Icon name="arrow" />
            </a>
          </div>
          <div className="hero-art" aria-hidden="true">
            {HERO_TOYS.map((toy) => (
              <ToyArt key={toy.id} shape={toy.shape} colors={toy.colors} />
            ))}
          </div>
        </section>

        <section id="catalog" aria-label="Каталог">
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
                  <div className="picture" style={tone(product.colors[0])}>
                    <ToyArt shape={product.shape} colors={product.colors} />
                  </div>
                  <div className="card-body">
                    <strong className="price">{formatPrice(product.price)}</strong>
                    <h2>{product.name}</h2>
                    <p>{product.description}</p>
                    {qty ? (
                      <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                    ) : (
                      <button type="button" className="add" onClick={() => cart.setQty(product.id, 1)}>
                        <Icon name="plus" />В корзину
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </main>

      <footer className={cart.count > 0 ? 'with-bar' : undefined}>
        <div className="wrap">Ёлочная лавка · Оплата при получении · С наступающим!</div>
      </footer>

      {cart.count > 0 && (
        <button type="button" className="cart-bar" onClick={() => setCartOpen(true)}>
          <span>Корзина · {cart.count}</span>
          <strong>{formatPrice(cart.total)}</strong>
        </button>
      )}

      <CartDialog cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  )
}

export default App
