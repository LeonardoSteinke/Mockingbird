import type { ReactNode } from 'react'

export function Section({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return <section className="secao"><div><h2>{title}</h2><p>{text}</p></div><div>{children}</div></section>
}
