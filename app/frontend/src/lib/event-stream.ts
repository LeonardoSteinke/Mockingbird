/**
 * Lê um fluxo SSE enviando o login no cabeçalho, o que o EventSource não permite.
 * Reconecta sozinho até ser cancelado; para se o servidor recusar o acesso.
 */
export async function readEventStream(
  url: string,
  token: string,
  onMessage: (data: string) => void,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted) {
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal });
      if (res.status === 401 || res.status === 403 || res.status === 404) return;
      if (res.ok && res.body) {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          for (const event of events) {
            if (event.startsWith("data: ")) onMessage(event.slice(6));
          }
        }
      }
    } catch {
      // queda de rede: tenta de novo abaixo
    }
    if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
