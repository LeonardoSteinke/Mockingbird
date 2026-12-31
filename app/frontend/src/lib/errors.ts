import type { Texts } from '../i18n'
import { ApiError } from './api'
import type { ErrorCode } from './contract'

export const codeOf = (error: unknown): ErrorCode => (error instanceof ApiError ? error.code : 'INTERNAL')
export const errorText = (t: Texts, error: unknown): string => t.errors[codeOf(error)]

type InvalidKey = { [K in keyof Texts['invalid']]: Texts['invalid'][K] extends string ? K : never }[keyof Texts['invalid']]

/** Se o servidor recusou justamente este campo, a frase do campo; senão, a do código. */
export function fieldText(t: Texts, error: unknown, fields: Record<string, InvalidKey>): string {
  if (error instanceof ApiError && error.code === 'INVALID_INPUT' && error.field) {
    const key = fields[error.field.split('.')[0]!]
    if (key) return t.invalid[key]
  }
  return errorText(t, error)
}
