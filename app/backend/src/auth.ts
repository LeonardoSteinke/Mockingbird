import type { PrismaClient } from '@prisma/client';
import type { RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ApiError } from './errors.js';

export type User = { id: number; login: string; name: string };

export const publicUser = ({ id, login, name }: User): User => ({ id, login, name });

export const signToken = (user: User, secret: string) =>
  jwt.sign(publicUser(user), secret, { algorithm: 'HS256', expiresIn: '7d' });

/** A conta é lida do banco: um token de conta que não existe mais não vale. */
export function authenticate(prisma: PrismaClient, secret: string): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer (.+)$/.exec(req.header('Authorization') ?? '')?.[1];
    if (!token) throw new ApiError('UNAUTHORIZED', 'Access denied');
    let id: unknown;
    try {
      const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
      id = typeof payload === 'object' ? payload.id : undefined;
    } catch {
      throw new ApiError('UNAUTHORIZED', 'Invalid or expired token');
    }
    const user = typeof id === 'number' ? await prisma.user.findUnique({ where: { id } }) : null;
    if (!user) throw new ApiError('UNAUTHORIZED', 'Invalid or expired token');
    res.locals.user = publicUser(user);
    next();
  };
}

export const currentUser = (res: Response) => res.locals.user as User;
