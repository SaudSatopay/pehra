import { LangProvider } from './i18n/lang'
import { useRoute } from './router'
import { NotFound } from './screens/NotFound'
import { OneNight } from './screens/OneNight'
import { Shell } from './shell/Shell'

export default function App() {
  const route = useRoute()
  return (
    <LangProvider>
      <Shell>
        {route.name === 'night' ? <OneNight id={route.id} /> : <NotFound />}
      </Shell>
    </LangProvider>
  )
}
