import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { currentUser, isStillValid } from './auth.js';
import type { CallHub } from './callHub.js';
import { publicCall, type CallRecorder } from './callRecorder.js';
import { ApiError } from './errors.js';
import type { Limits } from './limits.js';
import { idParam, parse } from './http.js';
import { ownedProject } from './projects.js';
import { callsQuery } from './schemas.js';

export function callRoutes(prisma: PrismaClient, hub: CallHub, recorder: CallRecorder, limits?: Limits) {
  const router = Router();

  router.get('/projects/:id/calls', async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    const { limit, before, routeId } = parse(callsQuery, req.query);
    const calls = await prisma.call.findMany({
      where: { projectId, id: { lt: before }, endpointId: routeId },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });
    res.json({ calls: calls.slice(0, limit).map(publicCall), hasMore: calls.length > limit });
  });

  router.delete('/projects/:id/calls', async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    await recorder.flush();
    await prisma.call.deleteMany({ where: { projectId } });
    recorder.forget(projectId);
    res.status(204).end();
  });

  router.get('/projects/:id/calls/stream', async (req, res) => {
    const { id: projectId } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    if (hub.isFull(projectId) || (limits && hub.countUser(currentUser(res).id) >= limits.streams)) throw new ApiError('RATE_LIMITED', 'Too many open streams for this project');
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    hub.add(projectId, currentUser(res).id, res);
    if (!(await isStillValid(res))) res.end();
  });

  return router;
}
