import type { Language } from './preferences'
import { MAX_CALLS } from './contract'

const locale = (language: Language) => (language === 'pt' ? 'pt-BR' : 'en-US')
const encoder = new TextEncoder()

export const byteLength = (text: string) => encoder.encode(text).length

export const formatNumber = (n: number, language: Language) => n.toLocaleString(locale(language))

/** O servidor só guarda as últimas 500: daí para cima não dá para saber quantas foram. */
export const formatCallCount = (n: number, language: Language) => (n >= MAX_CALLS ? `${MAX_CALLS}+` : formatNumber(n, language))

export function formatSize(bytes: number, language: Language): string {
  if (bytes < 1024) return `${bytes} B`
  const [n, unit] = bytes < 1024 * 1024 ? [bytes / 1024, 'KB'] : [bytes / 1024 / 1024, 'MB']
  return `${n.toLocaleString(locale(language), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`
}

const UNITS = [['day', 86_400], ['hour', 3600], ['minute', 60], ['second', 1]] as const

export function formatAgo(date: string, language: Language, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(date)) / 1000))
  const [unit, size] = UNITS.find(([, s]) => seconds >= s) ?? UNITS[3]
  return new Intl.RelativeTimeFormat(locale(language), { numeric: 'auto' }).format(-Math.floor(seconds / size), unit)
}

/** Hora da chamada; com o dia, se não foi hoje. */
export function formatTime(date: string, language: Language, now = new Date()): string {
  const at = new Date(date)
  const time = at.toLocaleTimeString(locale(language), { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  if (at.toDateString() === now.toDateString()) return time
  return `${at.toLocaleDateString(locale(language), { day: '2-digit', month: '2-digit' })} ${time}`
}

export const formatDateTime = (date: string, language: Language) =>
  new Date(date).toLocaleString(locale(language), { dateStyle: 'medium', timeStyle: 'medium' })
