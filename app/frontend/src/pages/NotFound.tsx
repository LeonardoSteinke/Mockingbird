import { Link } from 'wouter'
import { Heading } from '../components/Heading'
import { TopBar } from '../components/TopBar'
import { useTexts } from '../i18n'
import { usePageTitle } from '../lib/page'

export function NotFound({ text }: { text?: string }) {
  const t = useTexts()
  usePageTitle(t.common.notFoundTitle)
  return (
    <div className="folha">
      <TopBar />
      <main>
        <div className="pagina grid content-start justify-items-start gap-4">
          <Heading>{t.common.notFoundTitle}</Heading>
          <p className="suave">{text ?? t.common.notFoundText}</p>
          <Link className="b borda" href="/projects">{t.projects.title}</Link>
        </div>
      </main>
    </div>
  )
}
