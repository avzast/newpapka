// Общие для страницы и Worker типы и ограничения фотостудии.
import type { CheckAnswer } from './check.ts'

export const IMAGE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b'
export const TRANSLATE_MODEL = '@cf/google/gemma-4-26b-a4b-it'
export const CHECK_MODEL = '@cf/google/gemma-4-26b-a4b-it'

/** С запасом под строки, которые дописывает проверка. */
export const MAX_PROMPT = 1500
/** Сколько раз подряд «Создать с проверкой» рисует фото. */
export const MAX_ATTEMPTS = 3
export const MAX_PROMPT_EN = 3000
/** FLUX.2 klein принимает входные фото только меньше 512×512. */
export const INPUT_SIDE = 511
/** Сторона готового фото. */
export const OUTPUT_SIDE = 1024

export type PhotoVersion = {
  id: string
  promptRu: string
  promptEn: string
  /** Первый промпт цепочки: с ним сверяется проверка, пока к промпту дописываются строки. */
  goalRu?: string
  mime: string
  createdAt: string
  /** Ответы последней проверки, если она была. */
  check?: CheckAnswer[]
}

export type VersionsReply = { versions: PhotoVersion[]; published: string | null }

/** id товара → id версии, которая сейчас показана на сайте вместо исходного фото. */
export type PublishedPhotos = Record<string, string>

/** Настоящий размер из описания товара («8 см», «8 метров») — по-английски, для модели картинок. */
export function sizeRule(description: string, asked?: number): string {
  const centimetres = description.match(/(\d+)\s*см/)
  const metres = description.match(/(\d+)\s*метр/)
  const size = centimetres ? `The product is really ${centimetres[1]} cm in size.` : metres ? `The product is really ${metres[1]} metres long.` : asked ? `The product is really ${asked} cm in size.` : ''
  return `${size} Show it at its true real-life scale compared with furniture, people and other objects.`.trim()
}

/** Есть ли в описании товара настоящий размер; если нет, турнир спрашивает его у владельца. */
export const hasSize = (description: string) => /\d+\s*(см|метр)/.test(description)

/** Размер от владельца, в сантиметрах. */
export function parseSize(value: unknown): number | null {
  const size = Number(value)
  return Number.isInteger(size) && size >= 1 && size <= 1000 ? size : null
}

export const versionUrl = (id: string) => `/api/photos/${id}`

export function validatePrompt(value: unknown, max = MAX_PROMPT): { ok: true; prompt: string } | { ok: false; error: string } {
  const prompt = typeof value === 'string' ? value.trim() : ''
  if (!prompt) return { ok: false, error: 'Напишите, что сделать с фото.' }
  if (prompt.length > max) return { ok: false, error: `Промпт длиннее ${max} символов.` }
  return { ok: true, prompt }
}

/** Тип картинки по первым байтам: ответу модели и файлу из формы на слово не верим. */
export function imageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const starts = (offset: number, signature: number[]) => signature.every((byte, i) => bytes[offset + i] === byte)
  if (starts(0, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (starts(0, [0x89, 0x50, 0x4e, 0x47])) return 'image/png'
  if (starts(0, [0x52, 0x49, 0x46, 0x46]) && starts(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp'
  return null
}
