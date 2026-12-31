import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'wouter'
import { Icon, type IconName } from './Icon'

export type MenuItem = { label: string; keys?: ReactNode; danger?: boolean; className?: string } & ({ href: string } | { onSelect: () => void })

export function Menu({ label, icon, items }: { label: string; icon: IconName; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    list.current?.querySelector<HTMLElement>('.item')?.focus()
    const outside = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  /** O foco volta ao botão antes da ação: se ela abrir um diálogo, é para lá que ele retorna. */
  const close = () => { setOpen(false); trigger.current?.focus() }

  function onKeyDown(event: KeyboardEvent) {
    const all = [...list.current!.querySelectorAll<HTMLElement>('.item')].filter(item => item.offsetParent)
    const at = all.indexOf(document.activeElement as HTMLElement)
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key]
    if (next !== undefined) {
      event.preventDefault()
      all.at(next % all.length)?.focus()
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault()
      event.stopPropagation()
      close()
    }
  }

  return (
    <div className="menu-raiz" ref={root}>
      <button type="button" ref={trigger} className="b icone" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label} onClick={() => setOpen(!open)}>
        <Icon name={icon} />
      </button>
      {open && (
        <div className="menu" role="menu" id={id} aria-label={label} ref={list} onKeyDown={onKeyDown}>
          {items.map(item => {
            const props = { className: `item ${item.danger ? 'perigo' : ''} ${item.className ?? ''}`, role: 'menuitem', tabIndex: -1 }
            const content = <>{item.label}{item.keys && <kbd className="no-cel">{item.keys}</kbd>}</>
            return 'href' in item
              ? <Link key={item.label} href={item.href} {...props} onClick={() => setOpen(false)}>{content}</Link>
              : <button key={item.label} type="button" {...props} onClick={() => { close(); item.onSelect() }}>{content}</button>
          })}
        </div>
      )}
    </div>
  )
}
