import type { Call, Prisma, PrismaClient } from '@prisma/client';
import type { CallHub } from './callHub.js';

export type NewCall = Prisma.CallCreateManyInput;

export function publicCall({ endpointId, projectId: _projectId, requestHeaders, ...call }: Call) {
  return { ...call, routeId: endpointId, requestHeaders: JSON.parse(requestHeaders) as Record<string, string> };
}

type Options = { keep?: number; pruneDelayMs?: number; maxPendingBytes?: number };
const BATCH = 50;
/** Folga acima do limite antes de podar sem esperar o temporizador. */
const SLACK = 100;

const sizeOf = (call: NewCall) =>
  2 * ((call.requestBody?.length ?? 0) + (call.responseBody?.length ?? 0) + call.requestHeaders.length
    + call.path.length + call.query.length) + 200;

/**
 * Grava as chamadas depois que o mock já respondeu, em lotes e fora do caminho
 * da resposta. A fila tem teto: com o banco parado, perde-se o registro, nunca
 * o mock.
 */
export class CallRecorder {
  private queue: NewCall[] = [];
  private pendingBytes = 0;
  private dropped = 0;
  private working: Promise<void> | undefined;
  private batch: Promise<void> = Promise.resolve();
  /** Chamadas já postas na fila e já gravadas (ou perdidas), desde que o servidor subiu. */
  private queued = 0;
  private settled = 0;
  /** Chamadas respondidas cujo corpo ainda está sendo preparado para o histórico. */
  private readonly preparing = new Set<Promise<void>>();
  /** Quantas chamadas cada projeto tem no banco; só passa a podar além do limite. */
  private readonly counts = new Map<number, number>();
  private readonly pruning = new Map<number, NodeJS.Timeout>();
  private readonly keep: number;
  private readonly pruneDelayMs: number;
  private readonly maxPendingBytes: number;

  constructor(private readonly prisma: PrismaClient, private readonly hub: CallHub, options: Options = {}) {
    this.keep = options.keep ?? 500;
    this.pruneDelayMs = options.pruneDelayMs ?? 5_000;
    this.maxPendingBytes = options.maxPendingBytes ?? 16 * 1024 * 1024;
  }

  /** Como `record`, para uma chamada que ainda está sendo montada. */
  recordSoon(call: Promise<NewCall>) {
    const ready = call.then(call => this.record(call))
      .catch(error => console.error('Could not record call', error))
      .finally(() => { this.preparing.delete(ready); });
    this.preparing.add(ready);
  }

  record(call: NewCall) {
    const size = sizeOf(call);
    if (this.pendingBytes + size > this.maxPendingBytes) {
      if (this.dropped++ === 0) console.warn('Call log is behind: some calls will not be recorded');
      return;
    }
    this.pendingBytes += size;
    this.queue.push(call);
    this.queued++;
    this.working ??= this.drain();
  }

  /** O histórico do projeto foi apagado: reconta na próxima chamada. */
  forget(projectId: number) {
    this.counts.delete(projectId);
    clearTimeout(this.pruning.get(projectId));
    this.pruning.delete(projectId);
  }

  /** Espera gravar o que já chegou; o que chegar depois não a prolonga. */
  async flush() {
    await Promise.all(this.preparing);
    const target = this.queued;
    while (this.settled < target) await this.batch;
  }

  async close() {
    await this.flush();
    for (const projectId of [...this.pruning.keys()]) await this.prune(projectId);
  }

  private async drain() {
    while (this.queue.length > 0) {
      this.batch = this.saveBatch(this.queue.splice(0, BATCH));
      await this.batch;
    }
    if (this.dropped > 0) console.warn(`${this.dropped} calls were not recorded`);
    this.dropped = 0;
    this.working = undefined;
  }

  private async saveBatch(batch: NewCall[]) {
    try {
      const saved = await this.save(batch);
      for (const call of saved) this.hub.publish(call.projectId, publicCall(call));
      for (const projectId of new Set(saved.map(call => call.projectId)))
        await this.count(projectId, saved.filter(call => call.projectId === projectId).length);
    } catch (error) {
      console.error('Could not record calls', error instanceof Error ? error.message : error);
    } finally {
      for (const call of batch) this.pendingBytes -= sizeOf(call);
      this.settled += batch.length;
    }
  }

  private async save(batch: NewCall[]): Promise<Call[]> {
    try {
      const saved = await this.prisma.call.createManyAndReturn({ data: batch });
      return saved.sort((a, b) => a.id - b.id);
    } catch {
      // Rota ou projeto apagado durante a chamada: uma a uma, sem perder as outras
      const saved: Call[] = [];
      for (const data of batch) {
        const call = await this.prisma.call.create({ data })
          .catch(() => this.prisma.call.create({ data: { ...data, endpointId: null } }))
          .catch(() => null);
        if (call) saved.push(call);
      }
      return saved;
    }
  }

  private async count(projectId: number, added: number) {
    const known = this.counts.get(projectId);
    const total = known === undefined ? await this.prisma.call.count({ where: { projectId } }) : known + added;
    this.counts.set(projectId, total);
    if (total >= this.keep + SLACK) await this.prune(projectId);
    else if (total > this.keep && !this.pruning.has(projectId)) {
      const timer = setTimeout(() => void this.prune(projectId), this.pruneDelayMs);
      timer.unref();
      this.pruning.set(projectId, timer);
    }
  }

  private async prune(projectId: number) {
    clearTimeout(this.pruning.get(projectId));
    this.pruning.delete(projectId);
    try {
      const oldest = await this.prisma.call.findFirst({
        where: { projectId }, orderBy: { id: 'desc' }, skip: this.keep, select: { id: true },
      });
      if (!oldest) return;
      const { count } = await this.prisma.call.deleteMany({ where: { projectId, id: { lte: oldest.id } } });
      const known = this.counts.get(projectId);
      if (known !== undefined) this.counts.set(projectId, Math.max(0, known - count));
    } catch (error) {
      console.error('Could not prune calls', error instanceof Error ? error.message : error);
    }
  }
}
