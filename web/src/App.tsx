import { useEffect } from 'react'
import { LangProvider } from './i18n/lang'
import { useRoute } from './router'
import { Landing } from './screens/Landing'
import { NotFound } from './screens/NotFound'
import { OneNight } from './screens/OneNight'
import { Proof } from './screens/Proof'
import { Shell } from './shell/Shell'

export default function App() {
  const route = useRoute()
  const page = route.name === 'night' ? `night/${route.id ?? ''}` : route.name

  // A new page starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])

  return (
    <LangProvider>
      <Shell>
        {route.name === 'landing' && <Landing />}
        {route.name === 'night' && <OneNight id={route.id} />}
        {route.name === 'proof' && <Proof />}
        {route.name === 'missing' && <NotFound />}
      </Shell>
    </LangProvider>
  )
}
