import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Фотостудия — отдельная страница /studio, покупателям её код не загружается.
const Studio = lazy(() => import('./Studio.tsx'))
const isStudio = location.pathname.replace(/\/$/, '') === '/studio'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isStudio ? (
      <Suspense fallback={null}>
        <Studio />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
