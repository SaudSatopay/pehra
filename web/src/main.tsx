import './styles/fonts.css'
import './styles/tokens.css'
import './styles/base.css'
import './cloth/lantern.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { armOnFirstTouch } from './audio/player'
import { watchStaleBuild } from './shell/stale'

armOnFirstTouch()
watchStaleBuild()

// With no network, the farmer's page still opens: the service worker keeps its files (src/sw.ts).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* the page works without it, only not offline */
    })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
