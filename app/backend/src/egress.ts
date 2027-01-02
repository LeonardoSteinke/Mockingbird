// Saída para a internet de quem roda o backend isolado (docker-compose.isolado.yml).
// Proxy CONNECT que só abre conexão com os serviços de login, na porta 443: um
// backend invadido não alcança a internet nem a rede de casa.
import http from 'node:http';
import net from 'node:net';
import { pathToFileURL } from 'node:url';

const ALLOWED = new Set(['github.com', 'api.github.com']);
const IDLE_MS = 30_000;

export function createEgress(connect = (host: string): net.Socket => net.connect(443, host)) {
  const server = http.createServer((_req, res) => { res.writeHead(403).end(); });
  server.on('connect', (req, client, head) => {
    const [, host = '', port] = /^([a-z0-9.-]+):(\d+)$/i.exec(req.url ?? '') ?? [];
    client.on('error', () => client.destroy());
    if (port !== '443' || !ALLOWED.has(host.toLowerCase())) {
      console.warn(`Refused: ${JSON.stringify(String(req.url).slice(0, 100))}`);
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    const target = connect(host);
    for (const socket of [client as net.Socket, target]) socket.setTimeout(IDLE_MS, () => socket.destroy());
    client.on('close', () => target.destroy());
    target.on('close', () => client.destroy());
    target.on('error', (error: NodeJS.ErrnoException) => {
      console.error(`Failed to reach ${host}: ${error.code ?? error.message}`);
      client.destroy();
    });
    target.once('connect', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      target.write(head);
      client.pipe(target).pipe(client);
    });
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  createEgress().listen(3128, () => console.log('Egress to the sign-in services on port 3128'));
