import { randomUUID } from 'node:crypto';
import type { PrismaClient, User } from '@prisma/client';
import bcrypt from 'bcrypt';
import { Router, type Response } from 'express';
import { currentUser, publicUser, signedInAt, signedInRecently, signToken } from './auth.js';
import type { CallHub } from './callHub.js';
import type { CallRecorder } from './callRecorder.js';
import type { Config } from './config.js';
import { ApiError, isPrismaError } from './errors.js';
import { parse, smallBody } from './http.js';
import { withLock } from './projectLock.js';
import type { RateLimiter } from './rateLimit.js';
import { clientKey, type Shield } from './shield.js';
import { loginInput, ownerInput, profileInput, registerInput } from './schemas.js';

/** Sem a conta, compara com este: a demora igual não revela quais usuários existem. */
const NO_ACCOUNT = bcrypt.hashSync(randomUUID(), 10);

export const sendSession = (res: Response, user: User, config: Config, since?: number) =>
  res.json({ token: signToken(user, config.jwtSecret, since), user: publicUser(user) });

/**
 * Antes do que não tem volta ou dá acesso à conta: uma sessão esquecida aberta
 * não basta. Com senha, pede a senha; sem ela, vale ter entrado há pouco.
 */
export async function confirmOwner(res: Response, user: User, password: string | undefined, field = 'password') {
  if (user.password === null) {
    if (!signedInRecently(res)) throw new ApiError('SIGN_IN_AGAIN', 'Sign out and sign in again to confirm it is you');
  } else if (!password) throw new ApiError('INVALID_INPUT', `${field}: Required`, field);
  else if (!(await bcrypt.compare(password, user.password)))
    throw new ApiError('WRONG_PASSWORD', 'Password is incorrect', field);
}

export function publicAccountRoutes(
  prisma: PrismaClient, config: Config, limits: { login: RateLimiter; register: RateLimiter },
  isFull: () => Promise<boolean>, shield?: Shield,
) {
  const router = Router();

  // O site usa isto para esconder o cadastro quando ele está fechado
  router.get('/config', async (_req, res) => {
    res.json({
      registrationOpen: config.registrationOpen && !(await isFull()),
      ...(config.limits && { publicMode: true, contactUrl: config.contactUrl ?? null }),
      ...(config.signIn && { providers: Object.keys(config.signIn.providers) }),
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
      await confirmOwner(res, await prisma.user.findUniqueOrThrow({ where: { id } }), currentPassword, 'currentPassword');
      password = await bcrypt.hash(newPassword, 10);
    }
    const user = await prisma.user.update({ where: { id }, data: { name, password } });
    // As outras sessões acabam aqui, inclusive as transmissões já abertas
    if (password) hub.closeUser(id);
    sendSession(res, user, config, password ? undefined : signedInAt(res));
  });

  /** Apaga a conta e, pelo banco, tudo o que é dela. Não tem volta. */
  router.delete('/me', smallBody, async (req, res) => {
    const { password } = parse(ownerInput, req.body ?? {});
    const { id } = currentUser(res);
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, include: { projects: { select: { id: true } } } });
    await confirmOwner(res, user, password);
    await prisma.user.delete({ where: { id } });
    hub.closeUser(id);
    for (const project of user.projects) recorder.forget(project.id);
    res.status(204).end();
  });

  return router;
}
