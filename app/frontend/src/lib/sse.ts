/**
 * Lê `text/event-stream` de um fetch. O EventSource do navegador não serve:
 * ele não envia Authorization. Devolve os eventos de cada pedaço recebido;
 * lista vazia quer dizer que só veio batimento.
 */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<string[]> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  let data: string[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      rest += decoder.decode(value, { stream: true })
      const events: string[] = []
      // Um \r no fim do pedaço pode ser metade de um \r\n
      const lines = rest.split(/\r\n|\n|\r(?!$)/)
      rest = lines.pop()!
      for (const line of lines) {
        if (line === '') {
          if (data.length) events.push(data.join('\n'))
          data = []
        } else if (line.startsWith('data:')) {
          data.push(line.slice(5).replace(/^ /, ''))
        }
      }
      yield events
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}
