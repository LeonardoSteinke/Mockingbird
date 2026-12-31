import { useLayoutEffect, useRef, type FormEvent, type ReactNode, type RefObject } from 'react'
import { useTexts } from '../i18n'
import { closeDialog, dialog, shouldReturnFocus } from '../lib/dialogs'
import { useStore } from '../lib/store'

export function DialogHost() {
  const current = useStore(dialog)
  return current && <Shell key={current.id} className={current.className} opener={current.opener}>{current.content}</Shell>
}

/** `<dialog>` do navegador: foco preso, Esc e o resto da página fora de alcance. */
function Shell({ children, className, opener }: { children: ReactNode; className?: string; opener: Element | null }) {
  const element = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const box = element.current!
    box.showModal()
    const first = box.querySelector<HTMLElement>('[data-focus]') ?? box.querySelector<HTMLElement>('input, select, textarea, button')
    first?.focus()
    return () => {
      box.close()
      if (!shouldReturnFocus()) (document.activeElement as HTMLElement | null)?.blur()
      else if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [opener])
  return (
    <dialog
      ref={element} className={className} aria-labelledby="dialog-title"
      onCancel={event => { event.preventDefault(); closeDialog() }}
      onMouseDown={event => {
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
        if (event.target === event.currentTarget && outside) closeDialog()
      }}
    >
      {children}
    </dialog>
  )
}

export function DialogTitle({ children, focus }: { children: ReactNode; focus?: boolean }) {
  return <h2 id="dialog-title" tabIndex={focus ? -1 : undefined} data-focus={focus || undefined} className="outline-none quebra">{children}</h2>
}

/** Título, campos e botões. `busy` segura o segundo envio. */
export function DialogForm({ title, submit, onSubmit, busy, danger, disabled, form, children }: {
  title: ReactNode; submit: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void
  busy?: boolean; danger?: boolean; disabled?: boolean; form?: RefObject<HTMLFormElement | null>; children: ReactNode
}) {
  const t = useTexts()
  return (
    <form ref={form} className="dlg" noValidate onSubmit={event => { event.preventDefault(); if (!busy && !disabled) onSubmit(event) }}>
      <DialogTitle>{title}</DialogTitle>
      {children}
      <div className="acoes">
        <button type="button" className="b" onClick={() => closeDialog()}>{t.common.cancel}</button>
        <button className={`b cheio ${danger ? 'perigo' : ''}`} disabled={disabled} aria-disabled={busy}>{submit}</button>
      </div>
    </form>
  )
}
