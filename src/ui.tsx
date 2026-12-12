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
