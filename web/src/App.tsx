import { LangProvider } from './i18n/lang'
import { useRoute } from './router'
import { NotFound } from './screens/NotFound'
import { Shell } from './shell/Shell'

export default function App() {
  const route = useRoute()
  return (
    <LangProvider>
      <Shell>{route.name === 'missing' ? <NotFound /> : <NotFound />}</Shell>
    </LangProvider>
  )
}
