/** Limite de tentativas em memória, por chave (IP). */
export class RateLimiter {
  private readonly entries = new Map<string, { count: number; resetAt: number }>();
  private readonly cleanup: NodeJS.Timeout;

  constructor(private readonly max: number, private readonly windowMs: number) {
    this.cleanup = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.entries) if (entry.resetAt <= now) this.entries.delete(key);
    }, windowMs);
    this.cleanup.unref();
  }

  /** Conta uma tentativa e diz se passou do limite. */
  hit(key: string): boolean {
    const now = Date.now();
    const current = this.entries.get(key);
    const entry = current && now <= current.resetAt ? current : { count: 0, resetAt: now + this.windowMs };
    entry.count++;
    this.entries.set(key, entry);
    return entry.count > this.max;
  }

  /** Devolve uma tentativa que deu certo; as erradas continuam contadas. */
  refund(key: string) {
    const entry = this.entries.get(key);
    if (entry && entry.count > 0) entry.count--;
  }

  close() { clearInterval(this.cleanup); }
}
