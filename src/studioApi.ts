// Запросы к API фотостудии: общие для вкладок «Фото» и «Турнир».
import type { Product } from '../shared/products.ts'
import { INPUT_SIDE, type PhotoVersion } from '../shared/studio.ts'

export async function api<T>(password: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/studio/${path}`, {
    ...init,
    headers: { ...init.headers, 'x-studio-password': encodeURIComponent(password) },
  })
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? 'Сервер не ответил. Попробуйте ещё раз.')
  return data
}

export const jsonBody = (value: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
})

export async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export function canvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Не удалось прочитать фото.'))), 'image/jpeg', quality),
  )
}

/** Уменьшает исходное фото до размера, который принимает модель. */
export async function shrinkSource(product: Product): Promise<Blob> {
  const image = await loadImage(`${product.image}-800.webp`)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = INPUT_SIDE
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, INPUT_SIDE, INPUT_SIDE)
  return canvasJpeg(canvas, 0.92)
}

/** Переводит промпт и рисует по нему новую версию. goal — просьба владельца, с ней сверяется проверка. */
export async function drawVersion(password: string, product: Product, ru: string, goal = ru, onTranslated?: (en: string) => void): Promise<PhotoVersion> {
  const { translation: en } = await api<{ translation: string }>(password, 'translate', jsonBody({ prompt: ru, product: product.id }))
  onTranslated?.(en)
  const form = new FormData()
  form.append('product', product.id)
  form.append('promptRu', ru)
  form.append('goalRu', goal)
  form.append('promptEn', en)
  form.append('image', await shrinkSource(product), 'source.jpg')
  return api<PhotoVersion>(password, 'generate', { method: 'POST', body: form })
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Что-то пошло не так.')
