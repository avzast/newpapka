import { useState, type FormEvent } from 'react'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CloseIcon from '@mui/icons-material/Close'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import { formatPrice } from '../shared/products.ts'
import { ToyArt } from './ToyArt.tsx'
import { Stepper } from './ui.tsx'
import type { useCart } from './useCart.ts'

type Props = {
  cart: ReturnType<typeof useCart>
  open: boolean
  onClose: () => void
}

export function CartDialog({ cart, open, onClose }: Props) {
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up('md'))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [orderId, setOrderId] = useState<number | null>(null)

  function close() {
    setOrderId(null)
    setError('')
    onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setSending(true)
    setError('')
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...fields,
          items: cart.lines.map((line) => ({ id: line.product.id, qty: line.qty })),
        }),
      })
      const data = (await response.json()) as { id?: number; error?: string }
      if (!response.ok || !data.id) throw new Error(data.error)
      setOrderId(data.id)
      cart.clear()
    } catch (reason) {
      const message = reason instanceof Error && /[а-я]/i.test(reason.message) ? reason.message : ''
      setError(message || 'Не удалось отправить заказ. Проверьте связь и попробуйте ещё раз.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Drawer
      anchor={desktop ? 'right' : 'bottom'}
      open={open}
      onClose={close}
      slotProps={{
        paper: {
          'aria-label': 'Корзина',
          sx: desktop
            ? { backgroundImage: 'none', width: 440, m: 1.5, height: 'calc(100% - 24px)', borderRadius: '24px' }
            : { backgroundImage: 'none', maxHeight: '92dvh', borderRadius: '28px 28px 0 0' },
        },
      }}
    >
      <Box sx={{ p: 2.5, pb: 'calc(24px + env(safe-area-inset-bottom))' }}>
        <Stack direction="row" sx={{ mb: 1, alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
            {orderId ? 'Заказ принят' : 'Корзина'}
          </Typography>
          <IconButton onClick={close} aria-label="Закрыть">
            <CloseIcon />
          </IconButton>
        </Stack>

        {orderId ? (
          <Stack spacing={1.5} sx={{ py: 3, alignItems: 'center', textAlign: 'center' }}>
            <CheckCircleIcon color="secondary" sx={{ fontSize: 64 }} />
            <Typography>
              Номер вашего заказа: <strong>№ {orderId}</strong>
            </Typography>
            <Typography color="text.secondary">Мы позвоним, чтобы подтвердить доставку. Оплата при получении.</Typography>
            <Button variant="contained" size="large" onClick={close}>
              Вернуться к игрушкам
            </Button>
          </Stack>
        ) : cart.lines.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            Пока пусто. Добавьте что-нибудь на ёлку 🎄
          </Typography>
        ) : (
          <>
            <List disablePadding>
              {cart.lines.map(({ product, qty }) => (
                <ListItem key={product.id} disableGutters divider sx={{ gap: 1.5 }}>
                  <Box sx={{ flex: 'none', width: 56, p: 0.5, borderRadius: '12px', bgcolor: 'action.hover' }}>
                    <ToyArt shape={product.shape} colors={product.colors} />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ lineHeight: 1.3 }}>
                      {product.name}
                    </Typography>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                      {formatPrice(product.price * qty)}
                    </Typography>
                  </Box>
                  <Box sx={{ flex: 'none' }}>
                    <Stepper qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                  </Box>
                </ListItem>
              ))}
            </List>

            <Stack direction="row" sx={{ py: 2, alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Typography>Итого</Typography>
              <Typography variant="h5" component="strong" sx={{ fontWeight: 800 }}>
                {formatPrice(cart.total)}
              </Typography>
            </Stack>
            <Divider sx={{ mb: 2 }} />

            <Stack component="form" spacing={2} onSubmit={submit}>
              <TextField name="name" label="Имя" required fullWidth autoComplete="name" slotProps={{ htmlInput: { minLength: 2, maxLength: 100 } }} />
              <TextField
                name="phone"
                label="Телефон"
                type="tel"
                required
                fullWidth
                placeholder="+7 900 000-00-00"
                autoComplete="tel"
                slotProps={{ htmlInput: { maxLength: 30, inputMode: 'tel' } }}
              />
              <TextField
                name="address"
                label="Адрес доставки"
                required
                fullWidth
                autoComplete="street-address"
                slotProps={{ htmlInput: { minLength: 5, maxLength: 300 } }}
              />
              <TextField name="comment" label="Комментарий" fullWidth multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
              {error && <Alert severity="error">{error}</Alert>}
              <Button type="submit" variant="contained" size="large" disabled={sending}>
                {sending ? 'Отправляем…' : 'Оформить заказ'}
              </Button>
            </Stack>
          </>
        )}
      </Box>
    </Drawer>
  )
}
