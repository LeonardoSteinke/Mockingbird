import { useEffect, useRef, useState } from 'react'
import { useTexts } from '../i18n'
import { useStore } from '../lib/store'
import { dismiss, runToastAction, spoken, toast } from '../lib/toast'
import { Icon } from './Icon'

/** O aviso some sozinho, mas espera se houver mouse ou foco em cima. */
export function Toasts() {
  const t = useTexts()
  const current = useStore(toast)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!current || !Number.isFinite(current.ms)) return
    let timer = setTimeout(function end() {
      if (box.current?.matches(':hover, :focus-within')) timer = setTimeout(end, 2000)
      else dismiss(current.id)
    }, current.ms)
    return () => clearTimeout(timer)
  }, [current])
  return (
    <>
      <div className="avisos" role="status" ref={box}>
        {current && (
          <div className="aviso" key={current.id}>
            <span>{current.text}</span>
            {current.action && <button type="button" className="b elo" onClick={runToastAction}>{current.action.label}</button>}
            <button type="button" className="b icone" aria-label={t.common.dismiss} onClick={() => dismiss(current.id)}><Icon name="close" /></button>
          </div>
        )}
      </div>
      <Announcer />
    </>
  )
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
