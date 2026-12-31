import { NewRoute } from '../../dialogs/NewRoute'
import { hadNoRoute } from '../../lib/calls'
import { METHODS, type Call, type Method } from '../../lib/contract'
import { openDialog } from '../../lib/dialogs'
import { readablePath } from '../../lib/paths'

export const createFromCall = (projectId: number, call: Call) =>
  openDialog(<NewRoute projectId={projectId} from={{ method: call.method as Method, path: readablePath(call.path) }} />)

/** TRACE, PROPFIND e outros chegam ao mock, mas não podem virar rota. */
export const canCreateFrom = (call: Call) => hadNoRoute(call) && (METHODS as readonly string[]).includes(call.method)
