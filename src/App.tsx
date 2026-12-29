import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowRight, Bot, Gift, Moon, Plus, ShoppingBag, Sparkles, Sun, Truck, Newspaper, TreePine, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CATEGORIES, PRODUCTS, formatPrice, pluralGoods, type Category } from '../shared/products.ts'
import { usePhotos } from './photos.ts'
import { Stepper } from './ui.tsx'
import { useCart } from './useCart.ts'
import { useTheme } from './useTheme.ts'

// Корзина подгружается отдельным файлом: на первом экране она не нужна.
const loadCartDialog = () => import('./CartDialog.tsx').then((m) => ({ default: m.CartDialog }))
const CartDialog = lazy(loadCartDialog)
// Консультант тоже грузится только когда нужен.
const AssistantDialog = lazy(() => import('./AssistantDialog.tsx').then((m) => ({ default: m.AssistantDialog })))

const BENEFITS = [
  { icon: Wallet, title: 'Оплата при получении', text: 'Платите, когда увидели товар своими глазами.' },
  { icon: Truck, title: 'Быстрая доставка', text: 'Привезём курьером и позвоним заранее.' },
  { icon: Gift, title: 'Подарочная упаковка', text: 'Каждая игрушка в мягкой коробке.' },
  { icon: Sparkles, title: 'Проверено вручную', text: 'Осматриваем каждый шар перед отправкой.' },
]

function App() {
  const cart = useCart()
  const photos = usePhotos()
  const { theme, toggle } = useTheme()
  const [cartOpen, setCartOpen] = useState(false)
  const [cartReady, setCartReady] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  // Один раз открыв консультанта, окно уже не размонтируем: иначе вместе с ним пропадёт диалог.
  const [assistantMounted, setAssistantMounted] = useState(false)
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

  function openAssistant() {
    setAssistantMounted(true)
    setAssistantOpen(true)
  }

  const visible = PRODUCTS.filter((product) => category === 'Все' || product.category === category)

  function pickCategory(name: Category) {
    setCategory(name)
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <a href="/" className="mr-auto flex items-center gap-2 font-semibold">
            <TreePine className="size-5" />
            Ёлочная лавка
          </a>
          <nav className="mr-2 hidden items-center gap-1 text-sm md:flex" aria-label="Разделы">
            <Button variant="ghost" nativeButton={false} render={<a href="#catalog" />}>
              Каталог
            </Button>
            <Button variant="ghost" nativeButton={false} render={<a href="#benefits" />}>
              Почему мы
            </Button>
          </nav>
          <Button variant="outline" className="h-10 px-3" nativeButton={false} render={<a href="/news" aria-label="Новости" />}>
            <Newspaper />
            <span className="hidden sm:inline">Новости</span>
          </Button>
          <Button variant="outline" className="h-10 px-3" onClick={openAssistant} aria-label="Консультант">
            <Bot />
            <span className="hidden min-[400px]:inline">Консультант</span>
          </Button>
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

      <main>
        {/* Первый экран: большое фото и главный призыв */}
        <section className="relative isolate overflow-hidden">
          <picture>
            <source media="(max-width: 767px)" srcSet="/images/hero-mobile.webp" />
            <img
              src="/images/hero-1920.webp"
              srcSet="/images/hero-1280.webp 1280w, /images/hero-1920.webp 1920w"
              sizes="100vw"
              alt=""
              width={1920}
              height={1080}
              fetchPriority="high"
              className="absolute inset-0 -z-20 size-full object-cover"
            />
          </picture>
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/50 to-black/20 md:bg-gradient-to-r md:from-black/80 md:via-black/50 md:to-transparent" />
          <div className="mx-auto flex min-h-[28rem] max-w-6xl flex-col justify-end gap-4 px-4 py-12 text-white md:min-h-[34rem] md:justify-center md:py-20">
            <Badge className="w-fit bg-white/15 text-white backdrop-blur">Новый год 2027</Badge>
            <h1 className="max-w-xl text-4xl font-bold tracking-tight text-balance md:text-6xl">Игрушки, с которых начинается праздник</h1>
            <p className="max-w-md text-base text-white/85 md:text-lg">
              Стеклянные шары, фигурки ручной росписи, верхушки и гирлянды. Оплата при получении.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Button size="lg" className="h-12 bg-white px-6 text-black hover:bg-white/90" nativeButton={false} render={<a href="#catalog" />}>
                Выбрать игрушки <ArrowRight />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-12 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
                nativeButton={false}
                render={<a href="#benefits" />}
              >
                Почему мы
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-12 border-white/40 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
                onClick={openAssistant}
              >
                <Bot /> Консультант
              </Button>
            </div>
          </div>
        </section>

        {/* Плитки категорий */}
        <section className="mx-auto max-w-6xl px-4 pt-10 md:pt-14" aria-label="Категории">
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {CATEGORIES.map((name) => {
              const cover = PRODUCTS.find((product) => product.category === name)!
              const count = PRODUCTS.filter((product) => product.category === name).length
              return (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => pickCategory(name)}
                    className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:aspect-square"
                  >
                    <img
                      {...photos.image(cover, '(min-width: 1024px) 280px, (min-width: 768px) 25vw, 50vw')}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width={400}
                      height={400}
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <span className="absolute inset-x-3 bottom-3 text-white">
                      <span className="block text-base font-semibold md:text-lg">{name}</span>
                      <span className="text-xs text-white/80">{pluralGoods(count)}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {/* Каталог */}
        <section id="catalog" className="mx-auto max-w-6xl px-4 py-12 md:py-16" aria-label="Каталог">
          <div className="mb-6 flex flex-col gap-1">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Каталог</h2>
            <p className="text-sm text-muted-foreground">Всё для ёлки: от шара до верхушки.</p>
          </div>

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

          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {visible.map((product) => {
              const qty = cart.cart[product.id] ?? 0
              return (
                <li key={product.id} className="flex">
                  <Card className="group w-full gap-3 overflow-hidden pt-0">
                    <div className="relative aspect-square overflow-hidden bg-muted">
                      <img
                        {...photos.image(product, '(min-width: 1024px) 270px, (min-width: 768px) 33vw, 50vw')}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        width={400}
                        height={400}
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      {product.badge && <Badge className="absolute top-2 left-2">{product.badge}</Badge>}
                    </div>
                    <CardHeader>
                      <p className="text-xs text-muted-foreground">{product.category}</p>
                      <CardTitle className="text-sm md:text-base">{product.name}</CardTitle>
                      <CardDescription className="line-clamp-2 text-xs md:text-sm">{product.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto">
                      <p className="text-lg font-semibold">{formatPrice(product.price)}</p>
                    </CardContent>
                    <CardFooter>
                      {qty ? (
                        <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                      ) : (
                        <Button className="h-10 w-full" onClick={() => cart.setQty(product.id, 1)}>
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

        {/* Преимущества */}
        <section id="benefits" className="border-y bg-muted/40" aria-label="Преимущества">
          <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
            <h2 className="mb-8 text-2xl font-bold tracking-tight md:text-3xl">Почему выбирают нас</h2>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {BENEFITS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex flex-col gap-2">
                  <span className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className={`py-8 text-sm text-muted-foreground ${cart.count > 0 ? 'pb-28 md:pb-8' : ''}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2 font-medium text-foreground">
            <TreePine className="size-4" />
            Ёлочная лавка
          </p>
          <p>Оплата при получении · С наступающим!</p>
          <p>
            Фото:{' '}
            <a href="/images/credits.txt" className="underline underline-offset-4">
              источники
            </a>
          </p>
        </div>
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

      {assistantMounted && (
        <Suspense fallback={null}>
          <AssistantDialog
            open={assistantOpen}
            onClose={() => setAssistantOpen(false)}
            onAddToCart={cart.addMany}
            onOpenCart={() => {
              setAssistantOpen(false)
              setCartOpen(true)
            }}
          />
        </Suspense>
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
