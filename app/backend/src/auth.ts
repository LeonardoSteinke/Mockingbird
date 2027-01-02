import { createHmac } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ApiError } from './errors.js';

export type User = { id: number; login: string; name: string };

export const publicUser = ({ id, login, name }: User): User => ({ id, login, name });

type Account = User & { password: string | null };

/** Marca da senha atual: trocá-la invalida todos os tokens anteriores. Não revela nada do hash. */
const sessionMark = ({ password }: Account, secret: string) =>
  createHmac('sha256', secret).update(password ?? '').digest('base64url').slice(0, 16);

const now = () => Math.floor(Date.now() / 1000);

/** `signedInAt`: quando a pessoa provou quem é. Renovar o token não conta. */
export const signToken = (account: Account, secret: string, signedInAt = now()) =>
  jwt.sign({ ...publicUser(account), session: sessionMark(account, secret), signedInAt }, secret, { algorithm: 'HS256', expiresIn: '7d' });

/** A conta é lida do banco: não vale token de conta que não existe mais ou de antes da troca de senha. */
export function authenticate(prisma: PrismaClient, secret: string): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer (.+)$/.exec(req.header('Authorization') ?? '')?.[1];
    if (!token) throw new ApiError('UNAUTHORIZED', 'Access denied');
    const invalid = () => new ApiError('UNAUTHORIZED', 'Invalid or expired token');
    let payload: string | jwt.JwtPayload;
    try {
      payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch {
      throw invalid();
    }
    const { id, session, signedInAt } = typeof payload === 'object' ? payload : {};
    const findUser = async () => {
      const account = typeof id === 'number' ? await prisma.user.findUnique({ where: { id } }) : null;
      return account && session === sessionMark(account, secret) ? publicUser(account) : null;
    };
    const user = await findUser();
    if (!user) throw invalid();
    res.locals.user = user;
    res.locals.signedInAt = typeof signedInAt === 'number' ? signedInAt : 0;
    res.locals.isStillValid = async () => (await findUser()) !== null;
    next();
  };
}

export const currentUser = (res: Response) => res.locals.user as User;
export const signedInAt = (res: Response) => res.locals.signedInAt as number;
export const signedInRecently = (res: Response) => now() - signedInAt(res) <= 10 * 60;
/** Para quem fica aberto por muito tempo: a senha pode ter mudado desde o começo do pedido. */
export const isStillValid = (res: Response) => (res.locals.isStillValid as () => Promise<boolean>)();
