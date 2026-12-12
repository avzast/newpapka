import { useEffect, useState } from 'react'
import AddIcon from '@mui/icons-material/Add'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined'
import AppBar from '@mui/material/AppBar'
import Badge from '@mui/material/Badge'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActions from '@mui/material/CardActions'
import CardContent from '@mui/material/CardContent'
import Container from '@mui/material/Container'
import Fab from '@mui/material/Fab'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { keyframes, useColorScheme } from '@mui/material/styles'
import { CATEGORIES, PRODUCTS, findProduct, formatPrice, type Category } from '../shared/products.ts'
import { CartDialog } from './CartDialog.tsx'
import { ToyArt } from './ToyArt.tsx'
import { Stepper } from './ui.tsx'
import { useCart } from './useCart.ts'

const HERO_TOYS = ['ball-ruby', 'star-top', 'ball-emerald'].map((id) => findProduct(id)!)

const float = keyframes`
  50% { transform: translateY(-8px) rotate(3deg); }
`

function App() {
  const cart = useCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [category, setCategory] = useState<Category | 'Все'>('Все')

  const { mode, systemMode, setMode } = useColorScheme()
  const scheme = (mode === 'system' ? systemMode : mode) ?? 'light'

  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', scheme === 'dark' ? '#0d1210' : '#f6f5f2')
  }, [scheme])

  const visible = PRODUCTS.filter((product) => category === 'Все' || product.category === category)

  return (
    <>
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{
          bgcolor: 'color-mix(in srgb, var(--mui-palette-background-default) 82%, transparent)',
          backdropFilter: 'blur(16px) saturate(1.5)',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Container maxWidth="lg" disableGutters>
          <Toolbar sx={{ gap: 0.5 }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 26,
                height: 26,
                mr: 1,
                borderRadius: '50%',
                background: 'radial-gradient(circle at 32% 30%, #ff9aa6, #c62839 55%, #7d0f20)',
              }}
            />
            <Typography component="a" href="/" variant="h6" sx={{ flexGrow: 1, color: 'inherit', textDecoration: 'none', fontWeight: 700 }}>
              Ёлочная лавка
            </Typography>
            <IconButton
              onClick={() => setMode(scheme === 'dark' ? 'light' : 'dark')}
              aria-label={scheme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
            >
              {scheme === 'dark' ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
            </IconButton>
            <IconButton onClick={() => setCartOpen(true)} aria-label={`Корзина, товаров: ${cart.count}`}>
              <Badge badgeContent={cart.count} color="primary">
                <ShoppingBagOutlinedIcon />
              </Badge>
            </IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      <Container maxWidth="lg" component="main" sx={{ pt: 2, pb: 4 }}>
        <Paper
          variant="outlined"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
            alignItems: 'center',
            gap: 2,
            mb: 3,
            p: { xs: 3, md: 7 },
            borderRadius: '28px',
            overflow: 'hidden',
            background:
              'radial-gradient(120% 90% at 100% 0%, rgb(198 40 57 / 0.16), transparent 60%), radial-gradient(100% 90% at 0% 100%, rgb(31 154 106 / 0.2), transparent 60%), var(--mui-palette-background-paper)',
          }}
        >
          <Box sx={{ order: { xs: 2, md: 1 } }}>
            <Typography variant="overline" color="secondary" sx={{ fontWeight: 700, letterSpacing: '0.12em' }}>
              Новый год 2027
            </Typography>
            <Typography variant="h1" sx={{ fontSize: { xs: '2.25rem', sm: '3rem', md: '3.75rem' }, my: 1.5, textWrap: 'balance' }}>
              Ёлка, на которую{' '}
              <Box component="em" sx={{ color: 'primary.main', fontStyle: 'normal' }}>
                хочется смотреть
              </Box>
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>
              Шары, фигурки и гирлянды. Оплата при получении.
            </Typography>
            <Button variant="contained" size="large" href="#catalog" endIcon={<ArrowForwardIcon />} sx={{ px: 3 }}>
              Выбрать игрушки
            </Button>
          </Box>
          <Box aria-hidden="true" sx={{ order: { xs: 1, md: 2 }, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            {HERO_TOYS.map((toy, index) => (
              <Box
                key={toy.id}
                sx={{
                  width: index === 1 ? '42%' : '34%',
                  maxWidth: index === 1 ? 240 : 190,
                  filter: 'drop-shadow(0 18px 18px rgb(0 0 0 / 0.18))',
                  animation: `${float} 6s ease-in-out ${index * -2}s infinite`,
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                }}
              >
                <ToyArt shape={toy.shape} colors={toy.colors} />
              </Box>
            ))}
          </Box>
        </Paper>

        <Box id="catalog" sx={{ scrollMarginTop: 80 }}>
          <Tabs
            value={category}
            onChange={(_, value: Category | 'Все') => setCategory(value)}
            variant="scrollable"
            scrollButtons={false}
            aria-label="Категории"
            sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            {(['Все', ...CATEGORIES] as const).map((name) => (
              <Tab key={name} value={name} label={name} />
            ))}
          </Tabs>

          <Box
            component="ul"
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
              gap: { xs: 1.5, md: 2.5 },
              m: 0,
              p: 0,
              listStyle: 'none',
            }}
          >
            {visible.map((product) => {
              const qty = cart.cart[product.id] ?? 0
              return (
                <Card key={product.id} component="li" variant="outlined" sx={{ display: 'flex', flexDirection: 'column', borderRadius: '20px' }}>
                  <Box
                    sx={{
                      display: 'grid',
                      placeItems: 'center',
                      aspectRatio: '1',
                      background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${product.colors[0]} 28%, var(--mui-palette-background-paper)), color-mix(in srgb, ${product.colors[0]} 8%, var(--mui-palette-background-paper)) 75%)`,
                    }}
                  >
                    <Box sx={{ width: '76%', filter: 'drop-shadow(0 12px 12px rgb(0 0 0 / 0.18))' }}>
                      <ToyArt shape={product.shape} colors={product.colors} />
                    </Box>
                  </Box>
                  <CardContent sx={{ flexGrow: 1, p: { xs: 1.5, md: 2 }, pb: '0 !important' }}>
                    <Typography variant="h6" component="p" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
                      {formatPrice(product.price)}
                    </Typography>
                    <Typography variant="subtitle2" component="h2" sx={{ lineHeight: 1.3 }}>
                      {product.name}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mt: 0.5, fontSize: { xs: '0.8rem', md: '0.875rem' }, display: '-webkit-box', overflow: 'hidden', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, lineClamp: 2 }}
                    >
                      {product.description}
                    </Typography>
                  </CardContent>
                  <CardActions sx={{ p: { xs: 1.5, md: 2 } }}>
                    {qty ? (
                      <Box sx={{ width: '100%' }}>
                        <Stepper filled qty={qty} name={product.name} onChange={(next) => cart.setQty(product.id, next)} />
                      </Box>
                    ) : (
                      <Button fullWidth variant="outlined" color="inherit" startIcon={<AddIcon />} onClick={() => cart.setQty(product.id, 1)}>
                        В корзину
                      </Button>
                    )}
                  </CardActions>
                </Card>
              )
            })}
          </Box>
        </Box>
      </Container>

      <Box component="footer" sx={{ py: 3, pb: cart.count > 0 ? { xs: 12, md: 3 } : 3, borderTop: 1, borderColor: 'divider', textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          Ёлочная лавка · Оплата при получении · С наступающим!
        </Typography>
      </Box>

      {cart.count > 0 && (
        <Fab
          variant="extended"
          color="primary"
          onClick={() => setCartOpen(true)}
          sx={{
            display: { xs: 'flex', md: 'none' },
            position: 'fixed',
            left: 16,
            right: 16,
            bottom: 'calc(16px + env(safe-area-inset-bottom))',
            justifyContent: 'space-between',
            px: 3,
          }}
        >
          <span>Корзина · {cart.count}</span>
          <strong>{formatPrice(cart.total)}</strong>
        </Fab>
      )}

      <CartDialog cart={cart} open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  )
}

export default App
