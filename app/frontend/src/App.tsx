import { Brand } from './components/Icon'
import { Toasts } from './components/feedback'
import { Eye } from './components/marks'
import { useTexts } from './i18n'

export function App() {
  const t = useTexts()
  return (
    <>
      <main className="vazio">
        <Brand />
        <Eye open />
        <h1>Mockingbird</h1>
        <p className="suave">{t.sign.demoText}</p>
      </main>
      <Toasts />
    </>
  )
}
