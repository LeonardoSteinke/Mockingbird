/**
 * Caminhos de rota: `:nome` vale exatamente um segmento, a barra final não
 * conta e os segmentos fixos são comparados já decodificados.
 */
const PARAM = /^:[\p{L}_][\p{L}\p{N}_-]*$/u;

export const isParam = (segment: string) => PARAM.test(segment);

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function split(path: string): string[] {
  const trimmed = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  return trimmed.slice(1).split('/');
}

/** Duas rotas com a mesma forma respondem às mesmas chamadas. */
export function pathShape(path: string): string {
  return JSON.stringify(split(path).map(segment => (isParam(segment) ? null : decode(segment))));
}

/**
 * Escolhe a rota de um caminho cru. A de texto idêntico vence: rotas antigas
 * `/a` e `/a/` podem coexistir e cada uma continua com a sua resposta. Depois
 * vale a que tem mais segmentos fixos e, no empate, a fixa mais à esquerda.
 */
export function matchRoute<T extends { path: string }>(routes: T[], path: string): T | undefined {
  const exact = routes.find(route => route.path === path);
  if (exact) return exact;

  const wanted = split(path).map(decode);
  let best: { route: T; fixed: number; pattern: string } | undefined;
  for (const route of routes) {
    const segments = split(route.path);
    if (segments.length !== wanted.length) continue;
    let fixed = 0;
    let pattern = '';
    const matches = segments.every((segment, i) => {
      if (isParam(segment)) {
        pattern += '0';
        return wanted[i] !== '';
      }
      fixed++;
      pattern += '1';
      return decode(segment) === wanted[i];
    });
    if (!matches) continue;
    if (!best || fixed > best.fixed || (fixed === best.fixed && pattern > best.pattern)) best = { route, fixed, pattern };
  }
  return best?.route;
}

/** Caminho da cópia de número `n`. O sufixo vai no último segmento fixo: em `:id-copy` a forma seria a mesma. */
export function copyPath(path: string, n: number): string {
  const suffix = n === 1 ? '-copy' : `-copy-${n}`;
  const segments = path.split('/');
  const last = segments.findLastIndex(segment => segment !== '' && !isParam(segment));
  if (last === -1) return `/${suffix.slice(1)}${path === '/' ? '' : path}`;
  segments[last] += suffix;
  return segments.join('/');
}
