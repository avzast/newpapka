import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'

type StepperProps = {
  qty: number
  name: string
  onChange: (qty: number) => void
  /** filled — заливка основным цветом (на карточке), иначе нейтральный фон */
  filled?: boolean
}

export function Stepper({ qty, name, onChange, filled }: StepperProps) {
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: 999,
        bgcolor: filled ? 'primary.main' : 'action.selected',
        color: filled ? 'primary.contrastText' : 'text.primary',
      }}
    >
      <IconButton color="inherit" onClick={() => onChange(qty - 1)} aria-label={`Убрать одну: ${name}`}>
        <RemoveIcon />
      </IconButton>
      <Typography component="span" sx={{ fontWeight: 700, minWidth: '2ch', textAlign: 'center' }} aria-live="polite">
        {qty}
      </Typography>
      <IconButton color="inherit" onClick={() => onChange(qty + 1)} aria-label={`Добавить одну: ${name}`}>
        <AddIcon />
      </IconButton>
    </Stack>
  )
}
