import type { Route } from '../../lib/contract'
import { plain } from '../../lib/text'

export function matching(routes: Route[], text: string): Route[] {
  const wanted = plain(text.trim())
  return wanted ? routes.filter(route => plain(`${route.method} ${route.path} ${route.name}`).includes(wanted)) : routes
}
