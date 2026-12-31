import { Component, type ReactNode } from 'react'
import { texts } from '../i18n'

/** Um erro de desenho, ou uma parte do site que não pôde ser baixada, não pode deixar a tela em branco. */
export class CrashGuard extends Component<{ children: ReactNode }> {
  override state = { crashed: false }
  static getDerivedStateFromError() { return { crashed: true } }
  override render() {
    if (!this.state.crashed) return this.props.children
    const t = texts().common
    return (
      <main className="papel min-h-dvh">
        <div className="vazio" role="alert">
          <h1>{t.crashTitle}</h1>
          <p className="suave">{t.crashText}</p>
          <button type="button" className="b cheio" onClick={() => location.reload()}>{t.reload}</button>
        </div>
      </main>
    )
  }
}
