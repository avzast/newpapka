import { useState, type CSSProperties } from 'react'
import { ArrowRight, Moon, Plus, ShoppingBag, Sun } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CATEGORIES, PRODUCTS, findProduct, formatPrice, type Category } from '../shared/products.ts'
import { CartDialog } from './CartDialog.tsx'
import { ToyArt } from './ToyArt.tsx'
import { Stepper } from './ui.tsx'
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
      <header className="sticky top-0 z-40 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-1 px-4 sm:px-6">
          <span
            aria-hidden="true"
            className="mr-2 size-6 rounded-full bg-[radial-gradient(circle_at_32%_30%,#ff9aa6,#c62839_55%,#7d0f20)]"
          />
          <a href="/" className="mr-auto text-lg font-bold tracking-tight">
            Ёлочная лавка
          </a>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            onClick={() => setCartOpen(true)}
            aria-label={`Корзина, товаров: ${cart.count}`}
          >
            <ShoppingBag />
            {cart.count > 0 && <Badge className="absolute -top-0.5 -right-0.5 h-5 min-w-5 px-1">{cart.count}</Badge>}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 pt-4 pb-10 sm:px-6">
        <section className="mb-8 grid items-center gap-4 overflow-hidden rounded-[28px] border bg-[radial-gradient(120%_90%_at_100%_0%,rgb(198_40_57/0.16),transparent_60%),radial-gradient(100%_90%_at_0%_100%,rgb(31_154_106/0.2),transparent_60%)] bg-card p-6 md:grid-cols-2 md:p-14">
          <div className="order-2 md:order-1">
            <p className="text-xs font-bold tracking-[0.12em] text-accent-foreground uppercase">Новый год 2027</p>
            <h1 className="my-3 text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl md:text-6xl">
              Ёлка, на которую <em className="text-primary not-italic">хочется смотреть</em>
            </h1>
            <p className="mb-6 text-muted-foreground">Шары, фигурки и гирлянды. Оплата при получении.</p>
            <Button size="lg" nativeButton={false} render={<a href="#catalog" />}>
              Выбрать игрушки
              <ArrowRight />
            </Button>
          </div>
          <div aria-hidden="true" className="order-1 flex items-center justify-center md:order-2">
            {HERO_TOYS.map((toy, index) => (
              <div
                key={toy.id}
                className={`animate-float drop-shadow-[0_18px_18px_rgb(0_0_0/0.18)] motion-reduce:animate-none ${
                  index === 1 ? 'w-[42%] max-w-60' : 'w-[34%] max-w-48'
                }`}
                style={{ animationDelay: `${index * -2}s` }}
              >
                <ToyArt shape={toy.shape} colors={toy.colors} />
              </div>
            ))}
          </div>
        </section>

        <section id="catalog" aria-label="Каталог">
          <Tabs value={category} onValueChange={(value) => setCategory(value as Category | 'Все')} className="mb-4">
            <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
              <TabsList className="h-auto w-max gap-2 bg-transparent p-0">
                {(['Все', ...CATEGORIES] as const).map((name) => (
                  <TabsTrigger
                    key={name}
                    value={name}
                    className="h-11 flex-none rounded-full bg-secondary px-4 text-base data-active:bg-foreground data-active:text-background dark:data-active:border-transparent dark:data-active:bg-foreground dark:data-active:text-background"
                  >
                    {name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-5">
            {visible.map((product) => {
              const qty = cart.cart[product.id] ?? 0
              return (
                <li key={product.id} className="flex">
                  <Card className="w-full gap-0 overflow-hidden rounded-[20px] py-0">
                  <div
                    className="grid aspect-square place-items-center bg-[radial-gradient(circle_at_50%_40%,color-mix(in_srgb,var(--tone)_28%,var(--card)),color-mix(in_srgb,var(--tone)_8%,var(--card))_75%)]"
                    style={tone(product.colors[0])}
                  >
                    <div className="w-[76%] drop-shadow-[0_12px_12px_rgb(0_0_0/0.18)]">
                      <ToyArt shape={product.shape} colors={product.colors} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3 md:p-4">
                    <p className="text-xl font-extrabold tracking-tight">{formatPrice(product.price)}</p>
                    <h2 className="text-sm leading-tight font-medium">{product.name}</h2>
                    <p className="mb-2 line-clamp-2 flex-1 text-xs text-muted-foreground md:text-sm">{product.description}</p>
                    {qty ? (
                      <Stepper filled qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                    ) : (
                      <Button variant="outline" size="lg" className="w-full" onClick={() => cart.setQty(product.id, 1)}>
                        <Plus />В корзину
                      </Button>
                    )}
                  </div>
                  </Card>
                </li>
              )
            })}
          </ul>
        </section>
      </main>

      <footer className={`border-t py-6 text-center text-sm text-muted-foreground ${cart.count > 0 ? 'pb-28 md:pb-6' : ''}`}>
        Ёлочная лавка · Оплата при получении · С наступающим!
      </footer>

      {cart.count > 0 && (
        <Button
          size="lg"
          className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 h-14 justify-between px-6 shadow-lg md:hidden"
          onClick={() => setCartOpen(true)}
        >
          <span>Корзина · {cart.count}</span>
          <strong>{formatPrice(cart.total)}</strong>
        </Button>
      )}

      <CartDialog cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  )
}

export default App
