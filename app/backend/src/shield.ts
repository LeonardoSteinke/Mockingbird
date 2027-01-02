import { isIPv6 } from 'node:net';
import type { Request } from 'express';

/** Quem controla um IPv6 costuma controlar os 2^64 da mesma rede: todos contam como um. */
export function ipKey(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return mapped;
  if (!isIPv6(ip)) return ip;
  const [head = '', tail] = ip.split('%')[0]!.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map(group => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

export const clientKey = (req: Request) => ipKey(req.ip ?? req.socket.remoteAddress ?? 'unknown');

/** Endereços que só robôs procurando falhas pedem. */
const PROBE = /(^|\/)(\.(env|git|aws|ssh|svn|htaccess)|wp-(login|admin|content|includes|json|config)|xmlrpc|phpmyadmin|cgi-bin|phpunit|actuator)([/.]|$)|\.(php\d?|aspx?|jsp|cgi)$/i;
export const isProbe = (path: string) => PROBE.test(path);

const MINUTE = 60_000;
const WINDOW = 10 * MINUTE;
const LIMIT = 100;
const FIRST_BAN = 60 * MINUTE;
const LONGEST_BAN = 24 * 60 * MINUTE;
const MAX_ENTRIES = 50_000;

/**
 * Soma pontos de quem insiste no que não deve e bloqueia por um tempo: 1 hora,
 * dobrando a cada reincidência, até 24 horas. Fica na memória: reiniciar perdoa.
 */
export class Shield {
  private readonly entries = new Map<string, { points: number; resetAt: number; bans: number; until: number }>();
  private readonly cleanup: NodeJS.Timeout;

  constructor(private readonly now: () => number = Date.now) {
    this.cleanup = setInterval(() => this.clean(), WINDOW);
    this.cleanup.unref();
  }

  strike(key: string, points: number, reason: string) {
    const now = this.now();
    const entry = this.entries.get(key) ?? { points: 0, resetAt: 0, bans: 0, until: 0 };
    if (now < entry.until) return;
    if (now >= entry.resetAt) Object.assign(entry, { points: 0, resetAt: now + WINDOW });
    entry.points += points;
    if (entry.points >= LIMIT) {
      const length = Math.min(FIRST_BAN * 2 ** entry.bans, LONGEST_BAN);
      Object.assign(entry, { points: 0, bans: entry.bans + 1, until: now + length });
      console.warn(`Blocked ${key} for ${length / MINUTE} minutes: ${reason}`);
    }
    this.entries.set(key, entry);
    if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
  }

  /** Segundos que faltam, ou zero. */
  blockedFor(key: string): number {
    return Math.max(0, Math.ceil(((this.entries.get(key)?.until ?? 0) - this.now()) / 1000));
  }

  close() { clearInterval(this.cleanup); }

  /** Lembra de um bloqueio por um dia, para a reincidência. */
  private clean() {
    const now = this.now();
    for (const [key, { resetAt, until, bans }] of this.entries)
      if (now >= resetAt && now >= until + (bans ? LONGEST_BAN : 0)) this.entries.delete(key);
  }
}
