/** Aceita o caminho com ou sem a barra do começo. */
export const asPath = (text: string) => `/${text.trim().replace(/^\/+/, '')}`
