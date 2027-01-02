import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PrismaClient, User } from '@prisma/client';
import { Router, type CookieOptions, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { confirmOwner, sendSession } from './accounts.js';
import { currentUser } from './auth.js';
import type { Config, SignInConfig } from './config.js';
import { ApiError, notFound, type ErrorCode } from './errors.js';
import { parse, smallBody } from './http.js';
import { withLock } from './projectLock.js';
import { PROVIDERS, type Profile, type ProviderName } from './providers.js';
import type { RateLimiter } from './rateLimit.js';
import { ownerInput } from './schemas.js';
import { clientKey, type Shield } from './shield.js';

/** O pedido em andamento, entre sair para o serviço e voltar. */
const ASKED = 'mockingbird_asked';
/** Deu certo: o site troca este cookie pela sessão, que assim nunca passa pelo endereço. */
const ENTRY = 'mockingbird_entry';

type Asked = { provider: ProviderName; state: string; verifier: string; linkTo?: number };

/** Cookies e assinaturas do vai e volta. A chave é outra: nada daqui serve como sessão. */
function signIn(config: Config, { apiUrl }: SignInConfig) {
  const key = createHmac('sha256', config.jwtSecret).update('sign-in').digest('hex');
  const { protocol, pathname } = new URL(apiUrl);
  // Só neste caminho: um cookie para o site todo iria junto nas chamadas aos mocks
  const cookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: protocol === 'https:', path: `${pathname.replace(/\/$/, '')}/auth` };

  return {
    save: (res: Response, name: string, data: object, seconds: number) => res.cookie(
      name, jwt.sign(data, key, { algorithm: 'HS256', expiresIn: seconds, audience: name }), { ...cookie, maxAge: seconds * 1000 }),
    /** Vale uma vez só por navegador: ler também apaga. */
    take(req: Request, res: Response, name: string): jwt.JwtPayload | null {
      res.clearCookie(name, cookie);
      const value = req.header('Cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
      if (!value) return null;
      try {
        const data = jwt.verify(value, key, { algorithms: ['HS256'], audience: name });
        return typeof data === 'object' ? data : null;
      } catch {
        return null;
      }
    },
  };
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const text = (value: unknown) => (typeof value === 'string' && value.length <= 1000 ? value : '');

function readProvider(req: Request, setup: SignInConfig): ProviderName {
  const name = String(req.params.provider) as ProviderName;
  if (!Object.hasOwn(setup.providers, name)) throw notFound();
  return name;
}

/** Guarda o pedido no navegador e devolve o endereço do serviço. */
function ask(res: Response, config: Config, setup: SignInConfig, provider: ProviderName, linkTo?: number): string {
  const asked: Asked = { provider, state: randomBytes(24).toString('base64url'), verifier: randomBytes(32).toString('base64url'), linkTo };
  signIn(config, setup).save(res, ASKED, asked, 600);
  const url = new URL(PROVIDERS[provider].authorizeUrl);
  url.search = new URLSearchParams({
    client_id: setup.providers[provider]!.clientId,
    redirect_uri: callbackUrl(setup, provider),
    response_type: 'code',
    state: asked.state,
    code_challenge: createHash('sha256').update(asked.verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

const callbackUrl = ({ apiUrl }: SignInConfig, provider: ProviderName) => `${apiUrl}/auth/${provider}/callback`;

export function publicIdentityRoutes(
  prisma: PrismaClient, config: Config, limits: { login: RateLimiter; register: RateLimiter },
  isFull: () => Promise<boolean>, shield?: Shield,
) {
  const router = Router();
  const setup = config.signIn;
  if (!setup) return router;
  const cookies = signIn(config, setup);

  router.use('/auth', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.get('/auth/:provider', (req, res) => {
    res.redirect(ask(res, config, setup, readProvider(req, setup)));
  });

  /** Quem chega aqui é o navegador, vindo do serviço: todo fim é uma página do site, nunca JSON. */
  router.get('/auth/:provider/callback', async (req, res) => {
    const provider = readProvider(req, setup);
    const asked = cookies.take(req, res, ASKED) as Asked | null;
    const linking = asked?.linkTo !== undefined;
    const back = (query = '') => res.redirect(`${setup.siteUrl}${linking ? '/account' : '/auth'}${query}`);
    try {
      const ip = clientKey(req);
      if (limits.login.hit(ip)) {
        shield?.strike(ip, 5, 'logins');
        throw new ApiError('RATE_LIMITED', 'Too many attempts. Try again in 15 minutes.');
      }
      if (!asked || asked.provider !== provider || !same(asked.state, text(req.query.state)))
        throw new ApiError('SIGN_IN_FAILED', 'This sign-in expired or started in another browser');
      if (req.query.error === 'access_denied') {
        limits.login.refund(ip);
        return res.redirect(`${setup.siteUrl}${linking ? '/account' : '/login'}`);
      }
      const code = text(req.query.code);
      if (!code) throw new ApiError('SIGN_IN_FAILED', 'The provider did not confirm the sign-in');

      const profile = await PROVIDERS[provider].profile({
        ...setup.providers[provider]!, code, verifier: asked.verifier,
        redirectUri: callbackUrl(setup, provider), fetch: setup.fetch ?? fetch,
      }).catch((error: unknown) => {
        // Só a mensagem: o resto pode trazer o código ou o token
        console.error(`Sign-in with ${provider} failed: ${error instanceof Error ? error.message : 'unknown'}`);
        throw new ApiError('SIGN_IN_FAILED', 'The provider did not confirm the sign-in');
      });

      if (linking) await link(asked.linkTo!, provider, profile);
      else {
        const user = await findOrCreate(provider, profile, ip);
        cookies.save(res, ENTRY, { userId: user.id }, 60);
      }
      limits.login.refund(ip);
      back(linking ? `?linked=${provider}` : '');
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      back(`?error=${error instanceof ApiError ? error.code : 'INTERNAL' satisfies ErrorCode}`);
    }
  });

  router.post('/auth/session', async (req, res) => {
    const entry = cookies.take(req, res, ENTRY);
    const user = typeof entry?.userId === 'number' ? await prisma.user.findUnique({ where: { id: entry.userId } }) : null;
    if (!user) throw new ApiError('SIGN_IN_FAILED', 'This sign-in expired or started in another browser');
    sendSession(res, user, config);
  });

  const find = async (provider: ProviderName, { subject }: Profile) =>
    (await prisma.identity.findUnique({ where: { provider_subject: { provider, subject } }, include: { user: true } }))?.user;

  async function findOrCreate(provider: ProviderName, profile: Profile, ip: string): Promise<User> {
    const known = await find(provider, profile);
    if (known) return known;
    if (!config.registrationOpen) throw new ApiError('REGISTRATION_CLOSED', 'Registration is closed');
    if (limits.register.hit(ip)) throw new ApiError('RATE_LIMITED', 'Too many registrations. Try again later.');
    // A mesma trava do cadastro com senha: o teto e o nome livre valem para os dois
    return withLock('accounts', async () => {
      const made = await find(provider, profile);
      if (made) return made;
      if (await isFull()) throw new ApiError('REGISTRATION_CLOSED', 'This server has reached its number of accounts');
      return prisma.user.create({ data: {
        login: await freeLogin(profile.label), name: profile.name,
        identities: { create: { provider, subject: profile.subject, label: profile.label } },
      } });
    });
  }

  /** O nome de fora pode já ser de outra pessoa aqui. São contas diferentes: nunca junta. */
  async function freeLogin(label: string): Promise<string> {
    const base = label.toLowerCase().slice(0, 80);
    for (let n = 1; n <= 20; n++) {
      const login = n === 1 ? base : `${base}-${n}`;
      if (!(await prisma.user.findUnique({ where: { login } }))) return login;
    }
    return `${base}-${randomBytes(6).toString('hex')}`;
  }

  const link = (userId: number, provider: ProviderName, profile: Profile) => withLock('accounts', async () => {
    const owner = await find(provider, profile);
    if (owner?.id === userId) return;
    if (owner) throw new ApiError('IDENTITY_TAKEN', 'This account is already connected to another user');
    if (!(await prisma.user.findUnique({ where: { id: userId } }))) throw notFound();
    const data = { subject: profile.subject, label: profile.label };
    await prisma.identity.upsert({
      where: { userId_provider: { userId, provider } }, create: { ...data, userId, provider }, update: data,
    });
  });

  return router;
}

/** Como a pessoa entra. Conectar e desconectar pedem prova de que é ela, e não só a sessão aberta. */
export function identityRoutes(prisma: PrismaClient, config: Config) {
  const router = Router();

  router.get('/me/access', async (_req, res) => {
    const { password, identities } = await prisma.user.findUniqueOrThrow({
      where: { id: currentUser(res).id }, include: { identities: { select: { provider: true, label: true }, orderBy: { id: 'asc' } } },
    });
    res.json({ password: password !== null, identities });
  });

  const setup = config.signIn;
  if (setup) router.post('/me/identities/:provider', smallBody, async (req, res) => {
    const provider = readProvider(req, setup);
    const { id } = currentUser(res);
    await confirmOwner(res, await prisma.user.findUniqueOrThrow({ where: { id } }), parse(ownerInput, req.body ?? {}).password);
    res.json({ url: ask(res, config, setup, provider, id) });
  });

  // Vale mesmo com o serviço desligado no servidor
  router.delete('/me/identities/:provider', smallBody, async (req, res) => {
    const { id } = currentUser(res);
    const { password } = parse(ownerInput, req.body ?? {});
    await withLock('accounts', async () => {
      const user = await prisma.user.findUniqueOrThrow({ where: { id }, include: { identities: true } });
      const identity = user.identities.find(({ provider }) => provider === req.params.provider);
      if (!identity) throw notFound();
      await confirmOwner(res, user, password);
      if (user.password === null && user.identities.length === 1)
        throw new ApiError('LAST_ACCESS', 'Create a password before disconnecting the only way to sign in');
      await prisma.identity.delete({ where: { id: identity.id } });
    });
    res.status(204).end();
  });

  return router;
}
