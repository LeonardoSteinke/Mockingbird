/** O nome que o servidor deu ao arquivo; `filename*` traz os acentos. */
export function fileNameOf(header: string | null, fallback: string): string {
  const extended = /filename\*=UTF-8''([^;]+)/i.exec(header ?? '')?.[1]
  if (extended) try { return decodeURIComponent(extended) } catch { /* segue para o nome simples */ }
  return /filename="?([^";]+)"?/i.exec(header ?? '')?.[1] ?? fallback
}

export async function download(response: Response, fallback: string) {
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = fileNameOf(response.headers.get('Content-Disposition'), fallback)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
