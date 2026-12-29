import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Фотостудия — отдельная страница /studio, покупателям её код не загружается.
const Studio = lazy(() => import('./Studio.tsx'))
const News = lazy(() => import('./News.tsx'))
const path = location.pathname.replace(/\/$/, '')
const Page = path === '/studio' ? Studio : path === '/news' || path.startsWith('/news/') ? News : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Page ? (
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
