import type { ReactNode } from 'react'
import { Link } from 'wouter'
import { useTexts } from '../i18n'
import { Search } from '../dialogs/Search'
import { Shortcuts } from '../dialogs/Shortcuts'
import { openDialog } from '../lib/dialogs'
import { ctrlKey } from '../lib/layout'
import { signOut } from '../lib/signOut'
import { Brand, Icon } from './Icon'
import { Menu } from './Menu'

/** `back` só aparece no celular, no lugar da marca. */
export function TopBar({ children, back }: { children?: ReactNode; back?: { href: string; label: string } }) {
  const t = useTexts()
  const search = () => openDialog(<Search />, 'd-busca')
  return (
    <header className="barra">
      {back && <Link className="b icone so-cel" href={back.href} aria-label={back.label}><Icon name="back" /></Link>}
      <Link className={back ? 'no-cel' : ''} href="/projects" aria-label={t.common.seeProjects}><Brand /></Link>
      {children ?? <span className="cresce" />}
      <button type="button" className="b busca no-cel" onClick={search}><Icon name="search" />{t.search.open}<kbd>{ctrlKey} K</kbd></button>
      <button type="button" className="b icone so-cel" aria-label={t.search.open} onClick={search}><Icon name="search" /></button>
      <Menu label={t.common.accountMenu} icon="person" items={[
        { label: t.account.title, href: '/account' },
        { label: t.shortcuts.title, keys: '?', className: 'no-cel', onSelect: () => openDialog(<Shortcuts />) },
        { label: t.account.signOut, onSelect: signOut },
      ]} />
    </header>
  )
}
