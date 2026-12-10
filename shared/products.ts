// Каталог общий для витрины и Worker: цены в заказе всегда берутся отсюда на сервере.

export const CATEGORIES = ['Шары', 'Фигурки', 'Верхушки', 'Гирлянды'] as const

export type Category = (typeof CATEGORIES)[number]

export type ToyShape =
  | 'ball'
  | 'stripedBall'
  | 'star'
  | 'spire'
  | 'bell'
  | 'tree'
  | 'snowman'
  | 'house'
  | 'candy'
  | 'garland'

export type Product = {
  id: string
  name: string
  category: Category
  /** Цена в рублях */
  price: number
  description: string
  shape: ToyShape
  colors: [string, string]
}

export const PRODUCTS: Product[] = [
  {
    id: 'ball-ruby',
    name: 'Шар «Рубиновый»',
    category: 'Шары',
    price: 390,
    description: 'Глянцевый стеклянный шар 8 см с золотым колпачком.',
    shape: 'ball',
    colors: ['#c8203a', '#f4c553'],
  },
  {
    id: 'ball-frost',
    name: 'Шар «Морозное утро»',
    category: 'Шары',
    price: 450,
    description: 'Голубой шар 8 см с белыми морозными полосами.',
    shape: 'stripedBall',
    colors: ['#3f82c4', '#ffffff'],
  },
  {
    id: 'ball-emerald',
    name: 'Шар «Хвойный»',
    category: 'Шары',
    price: 420,
    description: 'Изумрудный шар 10 см с золотым орнаментом.',
    shape: 'stripedBall',
    colors: ['#1f7a52', '#f4c553'],
  },
  {
    id: 'bell-gold',
    name: 'Колокольчик золотой',
    category: 'Фигурки',
    price: 320,
    description: 'Звонкий колокольчик с красным бантом.',
    shape: 'bell',
    colors: ['#e0a526', '#c8203a'],
  },
  {
    id: 'snowman',
    name: 'Снеговик в шарфе',
    category: 'Фигурки',
    price: 540,
    description: 'Подвесная фигурка ручной росписи, 11 см.',
    shape: 'snowman',
    colors: ['#c8203a', '#1f2f4a'],
  },
  {
    id: 'house',
    name: 'Пряничный домик',
    category: 'Фигурки',
    price: 610,
    description: 'Домик с заснеженной крышей и светлым окошком.',
    shape: 'house',
    colors: ['#a9622f', '#ffffff'],
  },
  {
    id: 'candy',
    name: 'Карамельная трость',
    category: 'Фигурки',
    price: 190,
    description: 'Красно-белая трость, 13 см.',
    shape: 'candy',
    colors: ['#c8203a', '#ffffff'],
  },
  {
    id: 'tree',
    name: 'Ёлочка нарядная',
    category: 'Фигурки',
    price: 480,
    description: 'Мини-ёлка с разноцветными огоньками.',
    shape: 'tree',
    colors: ['#1f7a52', '#f4c553'],
  },
  {
    id: 'star-top',
    name: 'Звезда на макушку',
    category: 'Верхушки',
    price: 890,
    description: 'Золотая пятиконечная звезда, 18 см.',
    shape: 'star',
    colors: ['#f4c553', '#e0a526'],
  },
  {
    id: 'spire-top',
    name: 'Шпиль «Классика»',
    category: 'Верхушки',
    price: 960,
    description: 'Стеклянный шпиль в духе советских ёлок, 26 см.',
    shape: 'spire',
    colors: ['#c8203a', '#f4c553'],
  },
  {
    id: 'garland-warm',
    name: 'Гирлянда «Тёплый свет»',
    category: 'Гирлянды',
    price: 1290,
    description: '100 тёплых огоньков, 8 метров, 8 режимов.',
    shape: 'garland',
    colors: ['#f4c553', '#f4c553'],
  },
  {
    id: 'garland-color',
    name: 'Гирлянда «Разноцветная»',
    category: 'Гирлянды',
    price: 1390,
    description: '100 цветных огоньков, 8 метров, 8 режимов.',
    shape: 'garland',
    colors: ['#c8203a', '#3f82c4'],
  },
]

const byId = new Map(PRODUCTS.map((product) => [product.id, product]))

export function findProduct(id: string): Product | undefined {
  return byId.get(id)
}

export function formatPrice(value: number): string {
  return `${value.toLocaleString('ru-RU')} ₽`
}
