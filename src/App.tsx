import { lazy, Suspense, useEffect, useState } from 'react'
import { Moon, Plus, ShoppingBag, Sun, TreePine } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CATEGORIES, PRODUCTS, formatPrice, type Category } from '../shared/products.ts'
import { ToyArt } from './ToyArt.tsx'
import { Stepper } from './ui.tsx'
import { useCart } from './useCart.ts'
import { useTheme } from './useTheme.ts'

// Корзина подгружается отдельным файлом: на первом экране она не нужна.
const loadCartDialog = () => import('./CartDialog.tsx').then((m) => ({ default: m.CartDialog }))
const CartDialog = lazy(loadCartDialog)

function App() {
  const cart = useCart()
  const { theme, toggle } = useTheme()
  const [cartOpen, setCartOpen] = useState(false)
  const [cartReady, setCartReady] = useState(false)
  const [category, setCategory] = useState<Category | 'Все'>('Все')

  useEffect(() => {
    // После первой отрисовки, в свободное время, готовим корзину заранее.
    const start = () => void loadCartDialog().then(() => setCartReady(true))
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(start, { timeout: 3000 })
      return () => cancelIdleCallback(id)
    }
    const id = setTimeout(start, 1500)
    return () => clearTimeout(id)
  }, [])

  const visible = PRODUCTS.filter((product) => category === 'Все' || product.category === category)

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <a href="/" className="mr-auto flex items-center gap-2 font-semibold">
            <TreePine className="size-5" />
            Ёлочная лавка
          </a>
          <Button
            variant="outline"
            size="icon"
            className="size-10"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          <Button variant="outline" size="icon" className="relative size-10" onClick={() => setCartOpen(true)} aria-label={`Корзина, товаров: ${cart.count}`}>
            <ShoppingBag />
            {cart.count > 0 && <Badge className="absolute -top-2 -right-2 h-5 min-w-5 rounded-full px-1">{cart.count}</Badge>}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-10">
        <section className="flex flex-col items-center gap-4 py-12 text-center md:py-20">
          <Badge variant="secondary">Новый год 2027</Badge>
          <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-balance md:text-5xl">Новогодние игрушки для вашей ёлки</h1>
          <p className="max-w-xl text-muted-foreground">Шары, фигурки, верхушки и гирлянды. Оплата при получении.</p>
          <Button size="lg" className="h-11 px-6" nativeButton={false} render={<a href="#catalog" />}>
            Выбрать игрушки
          </Button>
        </section>

        <section id="catalog" aria-label="Каталог">
          <Tabs value={category} onValueChange={(value) => setCategory(value as Category | 'Все')} className="mb-6">
            <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
              <TabsList className="h-10 w-max">
                {(['Все', ...CATEGORIES] as const).map((name) => (
                  <TabsTrigger key={name} value={name} className="px-4">
                    {name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4">
            {visible.map((product) => {
              const qty = cart.cart[product.id] ?? 0
              return (
                <li key={product.id} className="flex">
                  <Card className="w-full gap-3 pt-0">
                    <div className="grid aspect-square place-items-center bg-muted">
                      <div className="w-3/4">
                        <ToyArt shape={product.shape} colors={product.colors} />
                      </div>
                    </div>
                    <CardHeader>
                      <CardTitle className="text-sm">{product.name}</CardTitle>
                      <CardDescription className="line-clamp-2 text-xs md:text-sm">{product.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto">
                      <p className="text-lg font-semibold">{formatPrice(product.price)}</p>
                    </CardContent>
                    <CardFooter>
                      {qty ? (
                        <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                      ) : (
                        <Button variant="outline" className="h-10 w-full" onClick={() => cart.setQty(product.id, 1)}>
                          <Plus />В корзину
                        </Button>
                      )}
                    </CardFooter>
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
          className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 h-12 justify-between px-4 shadow-lg md:hidden"
          onClick={() => setCartOpen(true)}
        >
          <span>Корзина · {cart.count}</span>
          <strong>{formatPrice(cart.total)}</strong>
        </Button>
      )}

      {(cartReady || cartOpen) && (
        <Suspense fallback={null}>
          <CartDialog cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} />
        </Suspense>
      )}
    </>
  )
}

export default App
