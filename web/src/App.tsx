import { useEffect } from 'react'
import { LangProvider } from './i18n/lang'
import { farmerPage, useRoute } from './router'
import { Enrol } from './screens/Enrol'
import { Landing } from './screens/Landing'
import { NotFound } from './screens/NotFound'
import { OneNight } from './screens/OneNight'
import { Proof } from './screens/Proof'
import { Register } from './screens/Register'
import { Tonight } from './screens/Tonight'
import { Shell } from './shell/Shell'

export default function App() {
  const route = useRoute()
  const page = JSON.stringify(route)
  const farmer = farmerPage(route)

  // A new page starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])

  return (
    <LangProvider initial={farmer ? 'hi' : 'en'}>
      {/* A farmer's page is the whole screen: no site menu, nothing to find one's way through. */}
      {route.name === 'tonight' && (
        <main id="page">
          <Tonight key={route.token} token={route.token} />
        </main>
      )}
      {route.name === 'enrol' && (
        <main id="page">
          <Enrol key={route.key ?? ''} helperKey={route.key} />
        </main>
      )}
      {!farmer && (
        <Shell>
          {route.name === 'landing' && <Landing />}
          {route.name === 'night' && <OneNight id={route.id} />}
          {route.name === 'proof' && <Proof />}
          {route.name === 'register' && <Register key={route.key ?? ''} helperKey={route.key} />}
          {route.name === 'missing' && <NotFound />}
        </Shell>
      )}
    </LangProvider>
  )
}
