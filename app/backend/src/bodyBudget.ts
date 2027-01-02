import type { Request, Response } from 'express';

/** Soma dos corpos sendo recebidos ao mesmo tempo: muitos envios grandes juntos derrubariam o servidor. */
export class BodyBudget {
  private used = 0;
  constructor(private readonly max: number, private readonly maxEach: number) {}

  /** Reserva o espaço do pedido; devolve como soltá-lo, ou nulo se não couber. */
  take(req: Request, res: Response): (() => void) | null {
    const declared = Number(req.header('Content-Length') ?? (req.header('Transfer-Encoding') ? this.maxEach : 0));
    const size = Math.min(Number.isFinite(declared) ? declared : this.maxEach, this.maxEach);
    if (this.used + size > this.max) return null;
    this.used += size;
    let held = true;
    const release = () => {
      if (held) this.used -= size;
      held = false;
    };
    res.once('close', release);
    return release;
  }
}
