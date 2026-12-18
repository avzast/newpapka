// Каталог общий для витрины и Worker: цены в заказе всегда берутся отсюда на сервере.

export const CATEGORIES = ['Шары', 'Фигурки', 'Верхушки', 'Гирлянды'] as const

export type Category = (typeof CATEGORIES)[number]

export type Product = {
  id: string
  name: string
  category: Category
  /** Цена в тенге */
  price: number
  description: string
  /** Основа пути к фото в public/images/products: файлы <основа>-160.webp, -400.webp, -800.webp */
  image: string
  badge?: 'Хит' | 'Новинка'
}

export const PRODUCTS: Product[] = [
  {
    id: 'ball-ruby',
    name: 'Шар «Рубиновый»',
    category: 'Шары',
    price: 2300,
    description: 'Глянцевый стеклянный шар 8 см с золотым колпачком.',
    image: '/images/products/ball-ruby',
    badge: 'Хит',
  },
  {
    id: 'ball-frost',
    name: 'Шар «Морозное утро»',
    category: 'Шары',
    price: 2700,
    description: 'Синий шар-медальон 8 см с серебристым декором.',
    image: '/images/products/ball-frost',
    badge: 'Новинка',
  },
  {
    id: 'ball-emerald',
    name: 'Шар «Хвойный»',
    category: 'Шары',
    price: 2500,
    description: 'Зеркальный изумрудный шар 10 см.',
    image: '/images/products/ball-emerald',
  },
  {
    id: 'bell-gold',
    name: 'Колокольчик золотой',
    category: 'Фигурки',
    price: 1900,
    description: 'Звонкий колокольчик на красной ленте.',
    image: '/images/products/bell-gold',
  },
  {
    id: 'angel',
    name: 'Ангелочки из соломки',
    category: 'Фигурки',
    price: 3200,
    description: 'Пара подвесных ангелов ручной работы с красными бантами.',
    image: '/images/products/angel',
  },
  {
    id: 'house',
    name: 'Пряничный домик',
    category: 'Фигурки',
    price: 3700,
    description: 'Домик с заснеженной крышей и светлым окошком.',
    image: '/images/products/house',
    badge: 'Новинка',
  },
  {
    id: 'candy',
    name: 'Карамельные трости',
    category: 'Фигурки',
    price: 1100,
    description: 'Красно-белые мятные трости, 13 см.',
    image: '/images/products/candy',
  },
  {
    id: 'tree',
    name: 'Ёлочка нарядная',
    category: 'Фигурки',
    price: 2900,
    description: 'Мягкая ёлочка из ткани ручной работы, 20 см.',
    image: '/images/products/tree',
  },
  {
    id: 'star-top',
    name: 'Звезда на макушку',
    category: 'Верхушки',
    price: 5300,
    description: 'Резная серебристая звезда на макушку, 18 см.',
    image: '/images/products/star-top',
    badge: 'Хит',
  },
  {
    id: 'spire-top',
    name: 'Звезда «Вифлеем»',
    category: 'Верхушки',
    price: 5800,
    description: 'Светящаяся объёмная звезда с прорезным узором, 26 см.',
    image: '/images/products/spire-top',
  },
  {
    id: 'garland-warm',
    name: 'Гирлянда «Тёплый свет»',
    category: 'Гирлянды',
    price: 7700,
    description: '100 тёплых огоньков, 8 метров, 8 режимов.',
    image: '/images/products/garland-warm',
    badge: 'Хит',
  },
  {
    id: 'garland-color',
    name: 'Гирлянда «Разноцветная»',
    category: 'Гирлянды',
    price: 8300,
    description: '100 цветных огоньков, 8 метров, 8 режимов.',
    image: '/images/products/garland-color',
  },
]

const byId = new Map(PRODUCTS.map((product) => [product.id, product]))

export function findProduct(id: string): Product | undefined {
  return byId.get(id)
}

export function formatPrice(value: number): string {
  return `${value.toLocaleString('ru-RU')} ₸`
}

/** «1 товар», «2 товара», «5 товаров». */
export function pluralGoods(n: number): string {
  const last = n % 10
  const word = n % 100 >= 11 && n % 100 <= 14 ? 'товаров' : last === 1 ? 'товар' : last >= 2 && last <= 4 ? 'товара' : 'товаров'
  return `${n} ${word}`
}
