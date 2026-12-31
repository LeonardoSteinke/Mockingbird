import type { Endpoint, PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { loggedHeaders, loggedText, readableBody } from './callCapture.js';
import type { CallRecorder } from './callRecorder.js';
import { matchRoute } from './paths.js';
import { MAX_BODY_BYTES } from './schemas.js';
import { isBlockedMockHeader } from './security.js';

/** Lê até 1 MB, de qualquer tipo e sem interpretar. Rejeita só se quem chamou desistir. */
function readBody(req: Request): Promise<{ body: Buffer; tooLarge: boolean }> {
  return new Promise((resolve, reject) => {
    if (req.destroyed) return reject(new Error('aborted'));
    const chunks: Buffer[] = [];
    let size = 0;
    const finish = (tooLarge: boolean) => {
      req.off('data', onData).off('end', onEnd).off('close', onClose);
      if (tooLarge) req.resume();
      resolve({ body: Buffer.concat(chunks), tooLarge });
    };
    const onData = (chunk: Buffer) => {
      chunks.push(chunk);
      size += chunk.length;
      if (size > MAX_BODY_BYTES) finish(true);
    };
    const onEnd = () => finish(false);
    const onClose = () => reject(new Error('aborted'));
    req.on('data', onData).on('end', onEnd).on('close', onClose).on('error', onClose);
  });
}

function authError(route: Endpoint, header: string | undefined): string | null {
  if (route.authType === 'bearer') {
    if (!header?.startsWith('Bearer ')) return 'Bearer token required';
    return header.slice(7) === route.authValue ? null : 'Invalid bearer token';
  }
  if (route.authType === 'basic') {
    if (!header?.startsWith('Basic ')) return 'Basic authentication required';
    const credentials = Buffer.from(header.slice(6), 'base64').toString('ascii');
    return credentials === route.authValue ? null : 'Invalid credentials';
  }
  return null;
}

/** Espera o atraso da rota, ou até quem chamou desistir. */
const wait = (ms: number, res: Response) => new Promise<void>(resolve => {
  const timer = setTimeout(resolve, ms);
  res.once('close', () => { clearTimeout(timer); resolve(); });
});

export function mockRouter(prisma: PrismaClient, recorder: CallRecorder) {
  const router = Router();

  router.use('/:token', async (req, res) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS',
      'Access-Control-Allow-Headers': req.header('Access-Control-Request-Headers') || '*',
      // O mock divide o domínio com o site, onde fica a sessão: um text/html
      // configurado viraria XSS. O sandbox isola a resposta numa origem opaca.
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'OPTIONS' && req.header('Access-Control-Request-Method')) return void res.sendStatus(204);

    const createdAt = new Date();
    const started = performance.now();
    const token = String(req.params.token);
    const project = token.includes('\0') ? null : await prisma.project.findUnique({
      where: { token },
      select: {
        id: true,
        endpoints: {
          where: { method: { in: req.method === 'HEAD' ? ['HEAD', 'GET'] : [req.method] } },
          select: { id: true, method: true, path: true },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!project) return void res.status(401).json({ error: 'Invalid project token' });

    let request: Awaited<ReturnType<typeof readBody>>;
    try {
      request = await readBody(req);
    } catch {
      return;
    }

    let endpointId: number | null = null;
    /** Registra sem fazer a resposta esperar. */
    const log = (statusCode: number, sent: string) => {
      const durationMs = Math.round(performance.now() - started);
      void readableBody(request.body, req.header('Content-Encoding')).then(body => {
        const received = loggedText(body);
        const answered = loggedText(sent);
        recorder.record({
          projectId: project.id, endpointId, method: req.method, path: req.path,
          query: req.url.split('?').slice(1).join('?'),
          requestHeaders: loggedHeaders(req.headers),
          requestBody: received.text, requestTruncated: received.truncated || request.tooLarge,
          statusCode, responseBody: answered.text, responseTruncated: answered.truncated,
          durationMs, createdAt,
        });
      }).catch(error => console.error('Could not record call', error));
    };
    const fail = (status: number, error: string, code?: string) => {
      const body = { error, ...(code && { code }) };
      if (!res.headersSent) res.status(status).json(body);
      log(status, req.method === 'HEAD' ? '' : JSON.stringify(body));
    };

    try {
      if (request.tooLarge) return fail(413, 'Request body is too large', 'TOO_LARGE');

      const own = project.endpoints.filter(route => route.method === req.method);
      const match = matchRoute(own, req.path)
        ?? (req.method === 'HEAD' ? matchRoute(project.endpoints, req.path) : undefined);
      const route = match && await prisma.endpoint.findUnique({ where: { id: match.id } });
      const response = route && (
        await prisma.response.findFirst({ where: { endpointId: route.id, id: route.activeResponseId ?? 0 } })
        ?? await prisma.response.findFirst({ where: { endpointId: route.id }, orderBy: [{ order: 'asc' }, { id: 'asc' }] }));
      if (!route || !response) return fail(404, 'Endpoint not found');
      endpointId = route.id;

      const denied = authError(route, req.header('Authorization'));
      if (denied) return fail(401, denied);
      if (route.delay > 0) await wait(route.delay, res);

      const headers = route.headers ? JSON.parse(route.headers) as Record<string, unknown> : {};
      const contentType = String(Object.entries(headers)
        .find(([name]) => name.toLowerCase() === 'content-type')?.[1] || 'application/json');
      const isJson = contentType.includes('json');
      let body = response.responseBody;
      if (isJson) {
        try {
          body = JSON.stringify(JSON.parse(body));
        } catch {
          return fail(500, 'Configured response is not valid JSON');
        }
      }

      try {
        for (const [name, value] of Object.entries(headers)) {
          // Rotas salvas antes do bloqueio ainda podem ter esses nomes
          if (!isBlockedMockHeader(name)) res.set(name, String(value));
        }
      } catch {
        // Cabeçalho antigo inválido: responde sem ele
      }

      res.status(response.statusCode);
      const bodiless = response.statusCode === 204 || response.statusCode === 304;
      if (bodiless || route.method === 'HEAD') {
        res.end();
      } else {
        if (isJson && !res.get('Content-Type')) res.type('json');
        res.send(body);
      }
      log(response.statusCode, bodiless || req.method === 'HEAD' ? '' : body);
    } catch (error) {
      console.error('Mock failed', error instanceof Error ? error.message : error);
      fail(500, 'Mock failed');
    }
  });

  return router;
}
