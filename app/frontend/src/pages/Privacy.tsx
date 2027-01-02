import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import { Heading } from '../components/Heading'
import { useTexts } from '../i18n'
import { api } from '../lib/api'
import { usePageTitle } from '../lib/page'

/** Para servidores abertos ao público. Aparece com ou sem sessão. */
export default function Privacy() {
  const t = useTexts()
  usePageTitle(t.privacy.title)
  const config = useQuery({ queryKey: ['config'], queryFn: ({ signal }) => api.config(signal), staleTime: 60_000 })
  const contact = config.data?.contactUrl
  return (
    <div className="folha">
      <main>
        <div className="pagina">
          <div className="topo"><div className="cresce"><Heading>{t.privacy.title}</Heading></div></div>
          {t.privacy.sections.map(({ title, items }) => (
            <section key={title} className="grid gap-2 max-w-[70ch] py-4">
              <h2>{title}</h2>
              <ul className="grid gap-2 list-disc pl-5">{items.map(item => <li key={item}>{item}</li>)}</ul>
            </section>
          ))}
          {contact && <p className="py-4">{t.privacy.contact} <a href={contact} rel="noreferrer">{t.privacy.contactLink}</a></p>}
          <p className="py-4"><Link href="/">{t.privacy.back}</Link></p>
        </div>
      </main>
    </div>
  )
}
