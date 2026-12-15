import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

type StepperProps = {
  qty: number
  name: string
  onChange: (qty: number) => void
}

export function Stepper({ qty, name, onChange }: StepperProps) {
  return (
    <div className="flex w-full items-center justify-between rounded-lg border bg-background">
      <Button variant="ghost" size="icon" className="size-10" onClick={() => onChange(qty - 1)} aria-label={`Убрать одну: ${name}`}>
        <Minus />
      </Button>
      <span className="min-w-[2ch] text-center text-sm font-medium tabular-nums" aria-live="polite">
        {qty}
      </span>
      <Button variant="ghost" size="icon" className="size-10" onClick={() => onChange(qty + 1)} aria-label={`Добавить одну: ${name}`}>
        <Plus />
      </Button>
    </div>
  )
}

/** «1 товар», «2 товара», «5 товаров». */
export function pluralGoods(n: number): string {
  const last = n % 10
  const word = n % 100 >= 11 && n % 100 <= 14 ? 'товаров' : last === 1 ? 'товар' : last >= 2 && last <= 4 ? 'товара' : 'товаров'
  return `${n} ${word}`
}

/** Адреса фото товара разных размеров: браузер сам берёт нужный под экран. */
export function productImage(base: string, sizes: string) {
  return {
    src: `${base}-400.webp`,
    srcSet: `${base}-400.webp 400w, ${base}-800.webp 800w`,
    sizes,
  }
}

export function productThumb(base: string): string {
  return `${base}-160.webp`
}
