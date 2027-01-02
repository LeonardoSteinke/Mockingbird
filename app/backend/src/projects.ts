import { randomUUID } from 'node:crypto';
import type { PrismaClient, Project } from '@prisma/client';
import { Router } from 'express';
import { currentUser } from './auth.js';
import { notFound } from './errors.js';
import type { Limits } from './limits.js';
import { idParam, parse, smallBody } from './http.js';
import { withLock } from './projectLock.js';
import { assertProjectCount } from './projectSize.js';
import { projectInput, projectPatch } from './schemas.js';

const DAY = 24 * 60 * 60 * 1000;

export const publicProject = ({ id, name, description, token, createdAt, updatedAt }: Project) =>
  ({ id, name, description, token, createdAt, updatedAt });

/** Todo acesso a projeto passa por aqui: de outra conta é como se não existisse. */
export async function ownedProject(prisma: PrismaClient, userId: number, id: number): Promise<Project> {
  const project = await prisma.project.findFirst({ where: { id, userId } });
  if (!project) throw notFound();
  return project;
}

export function projectRoutes(prisma: PrismaClient, onDelete: (projectId: number) => void, limits?: Limits) {
  const router = Router();

  router.get('/projects', async (_req, res) => {
    const projects = await prisma.project.findMany({
      where: { userId: currentUser(res).id },
      include: { _count: { select: { endpoints: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const projectId = { in: projects.map(project => project.id) };
    const [recent, last] = await Promise.all([
      prisma.call.groupBy({
        by: ['projectId'], where: { projectId, createdAt: { gte: new Date(Date.now() - DAY) } }, _count: { _all: true },
      }),
      prisma.call.groupBy({ by: ['projectId'], where: { projectId }, _max: { createdAt: true } }),
    ]);
    const recentById = new Map(recent.map(row => [row.projectId, row._count._all]));
    const lastById = new Map(last.map(row => [row.projectId, row._max.createdAt]));
    res.json(projects.map(project => ({
      ...publicProject(project),
      routeCount: project._count.endpoints,
      callCount24h: recentById.get(project.id) ?? 0,
      lastCallAt: lastById.get(project.id) ?? null,
    })));
  });

  router.post('/projects', smallBody, async (req, res) => {
    const input = parse(projectInput, req.body);
    const userId = currentUser(res).id;
    const project = await withLock(`user ${userId}`, async () => {
      await assertProjectCount(prisma, userId, limits);
      return prisma.project.create({ data: { ...input, token: randomUUID(), userId } });
    });
    res.status(201).json(publicProject(project));
  });

  router.get('/projects/:id', async (req, res) => {
    res.json(publicProject(await ownedProject(prisma, currentUser(res).id, idParam(req))));
  });

  router.put('/projects/:id', smallBody, async (req, res) => {
    const { id } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    res.json(publicProject(await prisma.project.update({ where: { id }, data: parse(projectPatch, req.body) })));
  });

  router.delete('/projects/:id', async (req, res) => {
    const { id } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    await prisma.project.delete({ where: { id } });
    onDelete(id);
    res.status(204).end();
  });

  router.post('/projects/:id/rotate-token', async (req, res) => {
    const { id } = await ownedProject(prisma, currentUser(res).id, idParam(req));
    res.json(publicProject(await prisma.project.update({ where: { id }, data: { token: randomUUID() } })));
  });

  return router;
}
