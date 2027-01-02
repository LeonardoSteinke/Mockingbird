import { randomUUID } from 'node:crypto';
import type { PrismaClient, User } from '@prisma/client';
import bcrypt from 'bcrypt';
import { Router, type Response } from 'express';
import { currentUser, publicUser, signToken } from './auth.js';
import type { CallHub } from './callHub.js';
import type { CallRecorder } from './callRecorder.js';
import type { Config } from './config.js';
import { ApiError, isPrismaError } from './errors.js';
import { parse, smallBody } from './http.js';
import { withLock } from './projectLock.js';
import type { RateLimiter } from './rateLimit.js';
import { clientKey, type Shield } from './shield.js';
import { deleteAccountInput, loginInput, profileInput, registerInput } from './schemas.js';

/** Sem a conta, compara com este: a demora igual não revela quais usuários existem. */
const NO_ACCOUNT = bcrypt.hashSync(randomUUID(), 10);

const sendSession = (res: Response, user: User, config: Config) =>
  res.json({ token: signToken(user, config.jwtSecret), user: publicUser(user) });

export function publicAccountRoutes(
  prisma: PrismaClient, config: Config, limits: { login: RateLimiter; register: RateLimiter },
  shield?: Shield,
) {
  const router = Router();
  const isFull = async () => config.maxAccounts !== undefined && await prisma.user.count() >= config.maxAccounts;

  // O site usa isto para esconder o cadastro quando ele está fechado
  router.get('/config', async (_req, res) => {
    res.json({
      registrationOpen: config.registrationOpen && !(await isFull()),
      ...(config.limits && { publicMode: true, contactUrl: config.contactUrl ?? null }),
    });
  });

  router.post('/register', smallBody, async (req, res) => {
    if (!config.registrationOpen) throw new ApiError('REGISTRATION_CLOSED', 'Registration is closed');
    if (limits.register.hit(clientKey(req))) {
      shield?.strike(clientKey(req), 10, 'registrations');
      throw new ApiError('RATE_LIMITED', 'Too many registrations. Try again later.');
    }
    const { login, name, password } = parse(registerInput, req.body);
    try {
      const hash = await bcrypt.hash(password, 10);
      const user = await withLock('accounts', async () => {
        if (await isFull()) throw new ApiError('REGISTRATION_CLOSED', 'This server has reached its number of accounts');
        return prisma.user.create({ data: { login, name, password: hash } });
      });
      sendSession(res.status(201), user, config);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) throw new ApiError('LOGIN_TAKEN', 'This login is already in use', 'login');
      throw error;
    }
  });

  router.post('/login', smallBody, async (req, res) => {
    const ip = clientKey(req);
    const fail = () => shield?.strike(ip, 5, 'logins');
    if (limits.login.hit(ip)) {
      fail();
      throw new ApiError('RATE_LIMITED', 'Too many attempts. Try again in 15 minutes.');
    }
    const { login, password } = parse(loginInput, req.body);
    const user = await prisma.user.findUnique({ where: { login } });
    const matches = await bcrypt.compare(password, user?.password ?? NO_ACCOUNT);
    if (!user || !matches) {
      fail();
      throw new ApiError('INVALID_CREDENTIALS', 'Invalid credentials');
    }
    // Só esta: zerar deixaria quem tem uma conta tentar a senha das outras sem limite
    limits.login.refund(ip);
    sendSession(res, user, config);
  });

  return router;
}

export function accountRoutes(prisma: PrismaClient, config: Config, hub: CallHub, recorder: CallRecorder) {
  const router = Router();

  router.get('/me', (_req, res) => { res.json(currentUser(res)); });

  router.put('/me', smallBody, async (req, res) => {
    const { name, currentPassword, newPassword } = parse(profileInput, req.body);
    const { id } = currentUser(res);
    let password: string | undefined;
    if (newPassword) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id } });
      if (!(await bcrypt.compare(currentPassword!, user.password)))
        throw new ApiError('WRONG_PASSWORD', 'Current password is incorrect', 'currentPassword');
      password = await bcrypt.hash(newPassword, 10);
    }
    const user = await prisma.user.update({ where: { id }, data: { name, password } });
    // As outras sessões acabam aqui, inclusive as transmissões já abertas
    if (password) hub.closeUser(id);
    sendSession(res, user, config);
  });

  /** Apaga a conta e, pelo banco, tudo o que é dela. Não tem volta. */
  router.delete('/me', smallBody, async (req, res) => {
    const input = parse(deleteAccountInput, req.body);
    const { id } = currentUser(res);
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, include: { projects: { select: { id: true } } } });
    if (!(await bcrypt.compare(input.password, user.password)))
      throw new ApiError('WRONG_PASSWORD', 'Password is incorrect', 'password');
    await prisma.user.delete({ where: { id } });
    hub.closeUser(id);
    for (const project of user.projects) recorder.forget(project.id);
    res.status(204).end();
  });

  return router;
}
