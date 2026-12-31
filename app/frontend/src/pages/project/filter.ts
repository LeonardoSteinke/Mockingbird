import type { Route } from '../../lib/contract'

export function matching(routes: Route[], text: string): Route[] {
  const wanted = text.trim().toLowerCase()
  return wanted ? routes.filter(route => `${route.method} ${route.path} ${route.name}`.toLowerCase().includes(wanted)) : routes
}
