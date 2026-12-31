import type { ReactNode } from 'react'

const PATHS = {
  search: <><circle cx="8" cy="8" r="5" /><path d="m12 12 4 4" /></>,
  plus: <path d="M9 3v12M3 9h12" />,
  copy: <><rect x="6.5" y="6.5" width="9" height="9" rx="1.5" /><path d="M11.5 3.5v-1h-9v9h1" /></>,
  more: <path d="M4 9h.01M9 9h.01M14 9h.01" strokeWidth="2.6" />,
  back: <path d="M11 4 6 9l5 5" />,
  close: <path d="m4.5 4.5 9 9m0-9-9 9" />,
  trash: <path d="M3 5h12M7 5V3h4v2M4.5 5l.7 10h7.6l.7-10" />,
  settings: <><path d="M3 5.5h7M14 5.5h1M3 12.5h1M8 12.5h7" /><circle cx="12" cy="5.5" r="2" /><circle cx="6" cy="12.5" r="2" /></>,
  person: <><circle cx="9" cy="6" r="3" /><path d="M3.5 15.5c.6-3 2.7-4.5 5.5-4.5s4.9 1.5 5.5 4.5" /></>,
  grip: <path d="M6 4h.01M6 9h.01M6 14h.01M12 4h.01M12 9h.01M12 14h.01" strokeWidth="2.6" />,
  project: <path d="M2.5 14.5v-11h5l1.500 2h6.500v9z" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return <svg className="i" viewBox="0 0 18 18" aria-hidden="true">{PATHS[name]}</svg>
}

export function Brand() {
  return <span className="marca" role="img" aria-label="Mockingbird" />
}
