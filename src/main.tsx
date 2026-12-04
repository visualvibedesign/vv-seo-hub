import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './styles/index.css'
import App from './App.tsx'
import { applySavedTheme } from './lib/theme'
import { SAVED_EVENT } from './lib/api'

// Use the saved light/dark choice before the first paint (same key as HQ: vv-theme)
applySavedTheme()

// TanStack Query: loads /api data and keeps it fresh (same setup as HQ)
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
})

// Approving / rejecting anything (on any client page) updates the Review queue count straight
// away instead of after 30 s: reloads now if it's on screen, else as soon as the hub shows it.
window.addEventListener(SAVED_EVENT, () => void queryClient.invalidateQueries({ queryKey: ['review-queue'] }))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
