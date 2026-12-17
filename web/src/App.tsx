import { Suspense, lazy, useEffect } from 'react'
import { LangProvider } from './i18n/lang'
import { farmerPage, useRoute } from './router'
import { Boundary } from './shell/Boundary'
import { Shell } from './shell/Shell'

/* Each screen is its own download: a farmer opening a link on a weak signal fetches only the
   farmer's page, not the recorded nights and charts shown to visitors. */
const Tonight = lazy(() => import('./screens/Tonight').then((m) => ({ default: m.Tonight })))
const Enrol = lazy(() => import('./screens/Enrol').then((m) => ({ default: m.Enrol })))
const Landing = lazy(() => import('./screens/Landing').then((m) => ({ default: m.Landing })))
const OneNight = lazy(() => import('./screens/OneNight').then((m) => ({ default: m.OneNight })))
const Proof = lazy(() => import('./screens/Proof').then((m) => ({ default: m.Proof })))
const Register = lazy(() => import('./screens/Register').then((m) => ({ default: m.Register })))
const NotFound = lazy(() => import('./screens/NotFound').then((m) => ({ default: m.NotFound })))

/** While a screen downloads: the night ground, nothing to read. */
const Waiting = () => <div className="page-wait" aria-busy="true" />

export default function App() {
  const route = useRoute()
  const page = JSON.stringify(route)
  const farmer = farmerPage(route)

  // A new page starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])

  return (
    <LangProvider initial="en" force={farmer ? 'hi' : undefined}>
      {/* A farmer's page is the whole screen: no site menu, nothing to find one's way through. */}
      {farmer && (
        <main id="page">
          <Boundary key={page}>
            <Suspense fallback={<Waiting />}>
              {route.name === 'tonight' && <Tonight key={route.token} token={route.token} />}
              {route.name === 'enrol' && <Enrol key={route.key ?? ''} helperKey={route.key} />}
            </Suspense>
          </Boundary>
        </main>
      )}
      {!farmer && (
        <Shell>
          <Boundary key={page}>
            <Suspense fallback={<Waiting />}>
              {route.name === 'landing' && <Landing />}
              {route.name === 'night' && <OneNight id={route.id} />}
              {route.name === 'proof' && <Proof />}
              {route.name === 'register' && <Register key={route.key ?? ''} helperKey={route.key} />}
              {route.name === 'missing' && <NotFound />}
            </Suspense>
          </Boundary>
        </Shell>
      )}
    </LangProvider>
  )
}
