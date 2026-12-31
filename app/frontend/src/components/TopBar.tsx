import type { ReactNode } from 'react'
import { Link } from 'wouter'
import { useTexts } from '../i18n'
import { Shortcuts } from '../dialogs/Shortcuts'
import { openDialog } from '../lib/dialogs'
import { signOut } from '../lib/signOut'
import { Brand, Icon } from './Icon'
import { Menu } from './Menu'

/** `back` só aparece no celular, no lugar da marca. */
export function TopBar({ children, back }: { children?: ReactNode; back?: { href: string; label: string } }) {
  const t = useTexts()
  return (
    <header className="barra">
      {back && <Link className="b icone so-cel" href={back.href} aria-label={back.label}><Icon name="back" /></Link>}
      <Link className={back ? 'no-cel' : ''} href="/projects" aria-label={t.common.seeProjects}><Brand /></Link>
      {children ?? <span className="cresce" />}
      <Menu label={t.common.accountMenu} icon="person" items={[
        { label: t.account.title, href: '/account' },
        { label: t.shortcuts.title, keys: '?', className: 'no-cel', onSelect: () => openDialog(<Shortcuts />) },
        { label: t.account.signOut, onSelect: signOut },
      ]} />
    </header>
  )
}
