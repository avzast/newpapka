import { useSyncExternalStore } from 'react'
import type { Product } from '../shared/products.ts'
import { versionUrl, type PublishedPhotos } from '../shared/studio.ts'

// Какие фото заменены в фотостудии. Пока список не загрузился (или сервер недоступен), видны исходные.
let published: PublishedPhotos = {}
let requested = false
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!requested) {
    requested = true
    fetch('/api/photos')
      .then((response) => (response.ok ? response.json() : {}))
      .then((map: PublishedPhotos) => {
        published = map
        listeners.forEach((notify) => notify())
      })
      .catch(() => {})
  }
  return () => void listeners.delete(listener)
}

export function usePhotos() {
  const map = useSyncExternalStore(subscribe, () => published)
  return {
    /** Адреса фото товара разных размеров: браузер сам берёт нужный под экран. */
    image(product: Product, sizes: string) {
      const id = map[product.id]
      if (id) return { src: versionUrl(id), srcSet: undefined, sizes: undefined }
      const base = product.image
      return { src: `${base}-400.webp`, srcSet: `${base}-400.webp 400w, ${base}-800.webp 800w`, sizes }
    },
    thumb(product: Product) {
      const id = map[product.id]
      return id ? versionUrl(id) : `${product.image}-160.webp`
    },
  }
}
