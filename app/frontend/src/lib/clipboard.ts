import { texts } from '../i18n'
import { notify } from './toast'

/** Sem HTTPS o navegador não oferece `navigator.clipboard`; instalação na rede de casa é assim. */
function copyOldWay(text: string): boolean {
  const box = document.createElement('textarea')
  box.value = text
  box.readOnly = true
  box.style.cssText = 'position:fixed;top:0;opacity:0'
  const focused = document.activeElement as HTMLElement | null
  document.body.append(box)
  box.select()
  const copied = document.execCommand('copy')
  box.remove()
  focused?.focus()
  return copied
}

export async function copy(text: string, what: 'address' | 'curl') {
  let copied: boolean
  try {
    await navigator.clipboard.writeText(text)
    copied = true
  } catch {
    copied = copyOldWay(text)
  }
  notify(copied ? texts().copied[what] : texts().copied.failed, { error: !copied })
}
