import '@fontsource-variable/anek-latin/wdth.css'
import '@fontsource-variable/anek-devanagari/wdth.css'
import './styles/tokens.css'
import './styles/base.css'
import './cloth/lantern.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { armOnFirstTouch } from './audio/player'

armOnFirstTouch()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
