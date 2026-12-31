import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTexts } from '../i18n'
import { drafts } from '../lib/drafts'
import { visibleBottom } from '../lib/keyboard'
import { path } from '../lib/router'
import { useStore } from '../lib/store'
import { closeToast, dismiss, onScreen, runAction, spoken, toasts, type Toast } from '../lib/toast'
import { rail, tab } from '../lib/workspace'
import { Icon } from './Icon'

/** Cada aviso some no seu tempo, mas espera se houver mouse ou foco em cima. */
export function Toasts() {
  const t = useTexts()
  const all = useStore(toasts)
  const shown = onScreen(all)
  const box = useRef<HTMLDivElement>(null)
  useAboveFooter(box)
  const say = (text: Toast['text']) => (typeof text === 'string' ? text : text(t))
  return (
    <>
      <div className="avisos" role="status" ref={box}>
        {all.map(toast => <Clock key={toast.id} toast={toast} box={box} />)}
        {shown.map(toast => (
          <div className="aviso" key={toast.id}>
            <span>{say(toast.text)}</span>
            {toast.action && <button type="button" className="b elo" onClick={() => runAction(toast)}>{say(toast.action.label)}</button>}
            <button type="button" className="b icone" aria-label={t.common.dismiss} onClick={() => closeToast(toast)}><Icon name="close" /></button>
          </div>
        ))}
      </div>
      <Announcer />
    </>
  )
}

/** O tempo corre também para o aviso que espera a vez de aparecer. */
function Clock({ toast, box }: { toast: Toast; box: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    if (!Number.isFinite(toast.ms)) return
    let timer = setTimeout(function end() {
      if (box.current?.matches(':hover, :focus-within')) timer = setTimeout(end, 2000)
      else dismiss(toast.id)
    }, toast.ms)
    return () => clearTimeout(timer)
  }, [toast, box])
  return null
}

const GAP = 8

/** Encosta os avisos acima do rodapé do corpo e das abas do celular, onde quer que eles estejam. */
function place(box: HTMLElement | null) {
  if (!box) return
  let bottom = visibleBottom() - GAP
  for (const selector of ['.trilho', '.rodape-corpo']) {
    const other = document.querySelector(selector)
    const area = other?.checkVisibility() ? other.getBoundingClientRect() : null
    if (area && area.top < bottom && area.bottom > bottom - box.offsetHeight) bottom = area.top - GAP
  }
  box.style.bottom = `${innerHeight - bottom}px`
}

function useAboveFooter(box: RefObject<HTMLDivElement | null>) {
  // Tudo que muda o rodapé de altura ou de lugar desenha isto de novo
  useStore(drafts)
  useStore(tab)
  useStore(rail)
  useStore(path)
  useLayoutEffect(() => place(box.current))
  useEffect(() => {
    const move = () => place(box.current)
    const page = new ResizeObserver(move)
    page.observe(document.getElementById('root')!)
    addEventListener('scroll', move, { capture: true, passive: true })
    addEventListener('resize', move)
    visualViewport?.addEventListener('resize', move)
    return () => {
      page.disconnect()
      removeEventListener('scroll', move, { capture: true })
      removeEventListener('resize', move)
      visualViewport?.removeEventListener('resize', move)
    }
  }, [box])
}

function Announcer() {
  return <div className="so-leitor" aria-live="polite">{useStore(spoken)}</div>
}

/** Só aparece depois de 200 ms: resposta rápida não pisca. */
export function Loading({ label, lines }: { label: string; lines: number }) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 200)
    return () => clearTimeout(timer)
  }, [])
  if (!late) return null
  return (
    <>
      <p className="so-leitor" role="status">{label}</p>
      <Bars lines={lines} />
    </>
  )
}

export function Bars({ lines }: { lines: number }) {
  return (
    <div className="espera" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => <i key={i} style={{ width: `${[82, 64, 73, 51, 88][i % 5]}%` }} />)}
    </div>
  )
}

export function LoadError({ title, detail, onRetry, retrying }: { title: string; detail: string; onRetry: () => void; retrying?: boolean }) {
  const t = useTexts()
  return (
    <div className="vazio" role="alert">
      <h2>{title}</h2>
      <p className="suave">{detail}</p>
      <button type="button" className="b borda" onClick={onRetry} aria-busy={retrying}>{t.common.retry}</button>
    </div>
  )
}
