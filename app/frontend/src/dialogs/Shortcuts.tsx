import { Fragment } from 'react'
import { DialogTitle } from '../components/Dialog'
import { Icon } from '../components/Icon'
import { useTexts } from '../i18n'
import { closeDialog } from '../lib/dialogs'
import { ctrlKey } from '../lib/layout'
import { singleKeys } from '../lib/preferences'
import { useStore } from '../lib/store'

export function Shortcuts() {
  const t = useTexts()
  const s = t.shortcuts
  const groups: [string, [string, string[]][]][] = [
    [s.anywhere, [[t.search.open, [`${ctrlKey} K`]], [s.undo, [`${ctrlKey} Z`]], [s.help, ['?']], [s.close, ['Esc']]]],
    [s.inProject, [[s.switch, ['1', '9']], [s.nextPrevious, ['J', 'K']], [t.routes.new, ['N']], [t.routes.filter, ['/']], [s.move, ['Alt ↑', 'Alt ↓']]]],
    [s.inRoute, [[t.responses.save, [`${ctrlKey} S`]], [t.route.test, ['T']], [s.call, [`${ctrlKey} Enter`]]]],
  ]
  return (
    <div className="dlg">
      <div className="bloco-topo">
        <DialogTitle>{s.title}</DialogTitle>
        <button type="button" className="b icone" data-focus aria-label={t.common.close} onClick={() => closeDialog()}><Icon name="close" /></button>
      </div>
      <div className="atalhos">
        {groups.map(([title, items]) => (
          <Fragment key={title}>
            <h3>{title}</h3>
            {items.map(([label, keys]) => (
              <Fragment key={label}><span>{label}</span><span>{keys.map((key, i) => <Fragment key={key}>{i > 0 && ' '}<kbd>{key}</kbd></Fragment>)}</span></Fragment>
            ))}
          </Fragment>
        ))}
      </div>
      {!useStore(singleKeys) && <p>{s.off}</p>}
    </div>
  )
}
