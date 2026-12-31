import type { MockResponse, Route } from '../lib/contract'
import { openDialog } from '../lib/dialogs'
import { rebaseDraft } from '../lib/drafts'
import { saveBody } from '../lib/routes'
import { Conflict } from './Conflict'

/** Salva; se outra janela mudou o corpo, pergunta qual fica. Só `'saved'` quer dizer que não há mais o que salvar. */
export async function saveOrAsk(route: Route, response: MockResponse): Promise<'saved' | 'failed' | 'asked'> {
  const result = await saveBody(route, response)
  if (typeof result === 'string') return result
  const { route: now, theirs } = result
  const saveMine = () => {
    rebaseDraft(theirs)
    void saveOrAsk(now, theirs)
  }
  openDialog(<Conflict route={now} theirs={theirs} onSaveMine={saveMine} />)
  return 'asked'
}
