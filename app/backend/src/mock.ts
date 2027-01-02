import type { Endpoint, PrismaClient } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { loggedHeaders, loggedText, readableBody } from './callCapture.js';
import type { CallRecorder } from './callRecorder.js';
import { readMockHeaders, utf8ContentType } from './mockHeaders.js';
import { BodyBudget } from './bodyBudget.js';
import type { Limits } from './limits.js';
import { RateLimiter } from './rateLimit.js';
import { matchRoute } from './paths.js';
import { MAX_BODY_BYTES } from './schemas.js';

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
    const credentials = Buffer.from(header.slice(6), 'base64').toString('utf8');
    return credentials === route.authValue ? null : 'Invalid credentials';
  }
  return null;
}

/** Espera o atraso da rota, ou até quem chamou desistir. */
const wait = (ms: number, res: Response) => new Promise<void>(resolve => {
  const timer = setTimeout(resolve, ms);
  res.once('close', () => { clearTimeout(timer); resolve(); });
});

/** Chamadas em atraso ao mesmo tempo. Cada uma ocupa memória por até 30 s. */
const MAX_WAITING = 500;
const MAX_WAITING_PER_PROJECT = 100;

class Waiting {
  private total = 0;
  private readonly projects = new Map<number, number>();

  enter(projectId: number): boolean {
    const count = this.projects.get(projectId) ?? 0;
    if (this.total >= MAX_WAITING || count >= MAX_WAITING_PER_PROJECT) return false;
    this.total++;
    this.projects.set(projectId, count + 1);
    return true;
  }

  leave(projectId: number) {
    this.total--;
    const count = this.projects.get(projectId)! - 1;
    if (count > 0) this.projects.set(projectId, count);
    else this.projects.delete(projectId);
  }
}

function protect(req: Request, res: Response) {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS',
    'Access-Control-Allow-Headers': req.header('Access-Control-Request-Headers') || '*',
    // O mock divide o domínio com o site, onde fica a sessão: um text/html
    // configurado viraria XSS. O sandbox isola a resposta numa origem opaca.
    'Content-Security-Policy': "sandbox; default-src 'none'",
    'X-Content-Type-Options': 'nosniff',
  });
}

/** Resposta do próprio servidor: só com as proteções, sem nada da rota. Nunca lança. */
function sendError(req: Request, res: Response, status: number, body: object) {
  if (res.headersSent) return;
  try {
    for (const name of res.getHeaderNames()) res.removeHeader(name);
    protect(req, res);
    sendBody(res.status(status), JSON.stringify(body));
  } catch (error) {
    console.error('Could not answer', error);
    res.destroy();
  }
}

/** Sem `res.send`, que troca o corpo e o código por conta própria (ETag, 304, 205). */
function sendBody(res: Response, body: string) {
  const bytes = Buffer.from(body);
  if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', bytes.length);
  res.end(bytes);
}

/** `/token/caminho`: o caminho segue cru; token ilegível é vazio, que não existe. */
function splitToken(path: string): { token: string; path: string } {
  const end = path.indexOf('/', 1);
  const token = path.slice(1, end === -1 ? undefined : end);
  try {
    return { token: decodeURIComponent(token), path: end === -1 ? '/' : path.slice(end) };
  } catch {
    return { token: '', path: '/' };
  }
}

/** Aberto direto no navegador, e não chamado por um aplicativo. */
const isNavigation = (req: Request) => /^(document|iframe|frame|embed|object)$/.test(req.header('Sec-Fetch-Dest') ?? '');
const NAVIGATION_BLOCKED = new Set(['location', 'refresh', 'content-disposition', 'content-type', 'link']);

export function mockRouter(prisma: PrismaClient, recorder: CallRecorder, limits?: Limits, calls?: RateLimiter) {
  const router = Router();
  const waiting = new Waiting();
  const budget = new BodyBudget(24 * MAX_BODY_BYTES, MAX_BODY_BYTES);

  router.use(async (req, res) => {
    protect(req, res);
    if (req.method === 'OPTIONS' && req.header('Access-Control-Request-Method')) return void res.sendStatus(204);

    const createdAt = new Date();
    const started = performance.now();
    const { token, path } = splitToken(req.path);
    const project = token.includes('\0') ? null : await prisma.project.findUnique({
      where: { token },
      select: {
        id: true,
        userId: true,
        endpoints: {
          where: { method: { in: req.method === 'HEAD' ? ['HEAD', 'GET'] : [req.method] } },
          select: { id: true, method: true, path: true },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!project) return sendError(req, res, 401, { error: 'Invalid project token' });

    if (calls?.hit(String(project.userId)))
      return sendError(req, res, 429, { error: 'Too many calls to this account. Wait a minute.', code: 'RATE_LIMITED' });
    const release = budget.take(req, res);
    if (!release) return sendError(req, res, 429, { error: 'The server is receiving too much data', code: 'RATE_LIMITED' });

    let tooLarge: boolean;
    let received: Promise<ReturnType<typeof loggedText>>;
    try {
      const request = await readBody(req);
      tooLarge = request.tooLarge;
      // Fica só o que vai para o histórico: o corpo inteiro não espera o atraso na memória
      received = readableBody(request.body, req.header('Content-Encoding')).then(loggedText);
    } catch {
      return;
    } finally {
      release();
    }

    let endpointId: number | null = null;
    /** Registra sem fazer a resposta esperar. */
    const log = (statusCode: number, sent: string) => {
      const durationMs = Math.round(performance.now() - started);
      recorder.recordSoon(received.then(received => {
        const answered = loggedText(sent);
        return {
          projectId: project.id, endpointId, method: req.method, path,
          query: req.url.split('?').slice(1).join('?'),
          requestHeaders: loggedHeaders(req.headers),
          requestBody: received.text, requestTruncated: received.truncated || tooLarge,
          statusCode, responseBody: answered.text, responseTruncated: answered.truncated,
          durationMs, createdAt,
        };
      }));
    };
    const fail = (status: number, error: string, code?: string) => {
      const body = { error, ...(code && { code }) };
      sendError(req, res, status, body);
      log(status, req.method === 'HEAD' ? '' : JSON.stringify(body));
    };

    try {
      if (tooLarge) return fail(413, 'Request body is too large', 'TOO_LARGE');

      const own = project.endpoints.filter(route => route.method === req.method);
      const match = matchRoute(own, path)
        ?? (req.method === 'HEAD' ? matchRoute(project.endpoints, path) : undefined);
      const route = match && await prisma.endpoint.findUnique({ where: { id: match.id } });
      const chosen = route && (
        await prisma.response.findFirst({ where: { endpointId: route.id, id: route.activeResponseId ?? 0 }, select: { id: true } })
        ?? await prisma.response.findFirst({
          where: { endpointId: route.id }, orderBy: [{ order: 'asc' }, { id: 'asc' }], select: { id: true },
        }));
      if (!route || !chosen) return fail(404, 'Endpoint not found');
      endpointId = route.id;

      const denied = authError(route, req.header('Authorization'));
      if (denied) return fail(401, denied);
      if (route.delay > 0) {
        if (!waiting.enter(project.id)) return fail(429, 'Too many delayed calls at the same time', 'RATE_LIMITED');
        try {
          await wait(route.delay, res);
        } finally {
          waiting.leave(project.id);
        }
      }
      // O corpo, de até 1 MB, só é lido depois do atraso
      const response = await prisma.response.findUnique({ where: { id: chosen.id } });
      if (!response) return fail(404, 'Endpoint not found');

      // Num servidor aberto, um link do mock não pode servir de isca: no navegador vira texto puro, sem redirecionar
      const plain = limits && isNavigation(req);
      if (plain) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      for (const [name, value] of Object.entries(readMockHeaders(route.headers)))
        if (!plain || !NAVIGATION_BLOCKED.has(name.toLowerCase())) res.setHeader(name, name.toLowerCase() === 'content-type' ? utf8ContentType(value)! : value);

      res.status(response.statusCode);
      const bodiless = response.statusCode === 204 || response.statusCode === 304;
      if (bodiless || route.method === 'HEAD') {
        res.end();
      } else {
        // O corpo sai como foi escrito: conferir ou arrumar o JSON é papel do editor
        sendBody(res, response.responseBody);
      }
      log(response.statusCode, bodiless || req.method === 'HEAD' ? '' : response.responseBody);
    } catch (error) {
      console.error('Mock failed', error instanceof Error ? error.message : error);
      fail(500, 'Mock failed');
    }
  });

  return router;
}
