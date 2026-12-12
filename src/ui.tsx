import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type StepperProps = {
  qty: number
  name: string
  onChange: (qty: number) => void
  /** filled — заливка основным цветом (на карточке), иначе нейтральный фон */
  filled?: boolean
}

export function Stepper({ qty, name, onChange, filled }: StepperProps) {
  const button = cn(
    'size-11 hover:bg-black/10 dark:hover:bg-black/10',
    filled ? 'text-primary-foreground hover:text-primary-foreground' : 'text-foreground',
  )

  return (
    <div
      className={cn(
        'flex items-center justify-between rounded-full',
        filled ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground',
      )}
    >
      <Button variant="ghost" size="icon" className={button} onClick={() => onChange(qty - 1)} aria-label={`Убрать одну: ${name}`}>
        <Minus />
      </Button>
      <span className="min-w-[2ch] text-center font-bold tabular-nums" aria-live="polite">
        {qty}
      </span>
      <Button variant="ghost" size="icon" className={button} onClick={() => onChange(qty + 1)} aria-label={`Добавить одну: ${name}`}>
        <Plus />
      </Button>
    </div>
  )
}
