import type { Response } from 'express';

/** Além disso, o cliente está lento demais: é derrubado e o site reconecta. */
const MAX_PENDING_BYTES = 2 * 1024 * 1024;
const MAX_CLIENTS_PER_PROJECT = 20;

/** Conexões ao vivo por projeto. */
export class CallHub {
  private readonly clients = new Map<number, Map<Response, { userId: number; stalled: boolean }>>();
  private readonly heartbeat: NodeJS.Timeout;

  constructor(heartbeatMs = 25_000) {
    this.heartbeat = setInterval(() => this.beat(), heartbeatMs);
    this.heartbeat.unref();
  }

  isFull(projectId: number) { return this.count(projectId) >= MAX_CLIENTS_PER_PROJECT; }
  count(projectId: number) { return this.clients.get(projectId)?.size ?? 0; }

  countUser(userId: number) {
    let total = 0;
    for (const project of this.clients.values()) for (const client of project.values()) if (client.userId === userId) total++;
    return total;
  }

  add(projectId: number, userId: number, res: Response) {
    // Desconectou enquanto o dono era conferido: o 'close' já passou e não voltaria
    if (res.destroyed || res.closed) return;
    const project = this.clients.get(projectId) ?? new Map();
    this.clients.set(projectId, project.set(res, { userId, stalled: false }));
    res.on('error', () => res.destroy());
    res.on('close', () => {
      project.delete(res);
      if (project.size === 0 && this.clients.get(projectId) === project) this.clients.delete(projectId);
    });
  }

  publish(projectId: number, call: unknown) {
    const project = this.clients.get(projectId);
    if (!project) return;
    const message = `data: ${JSON.stringify(call)}\n\n`;
    for (const res of project.keys()) this.send(res, message);
  }

  closeProject(projectId: number) {
    for (const res of this.clients.get(projectId)?.keys() ?? []) res.end();
  }

  closeUser(userId: number) {
    for (const project of this.clients.values())
      for (const [res, client] of project) if (client.userId === userId) res.end();
  }

  close() {
    clearInterval(this.heartbeat);
    for (const projectId of this.clients.keys()) this.closeProject(projectId);
  }

  private send(res: Response, message: string) {
    if (res.writableLength > MAX_PENDING_BYTES) res.destroy();
    else if (!res.writableEnded) res.write(message);
  }

  /** Quem passa um batimento inteiro sem ler nada também é derrubado. */
  private beat() {
    for (const project of this.clients.values()) {
      for (const [res, state] of project) {
        if (state.stalled && res.writableNeedDrain) { res.destroy(); continue; }
        this.send(res, ': heartbeat\n\n');
        state.stalled = res.writableNeedDrain;
      }
    }
  }
}
