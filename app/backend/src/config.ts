import { PUBLIC_LIMITS, type Limits } from './limits.js';
import { isRegistrationOpen } from './security.js';

export type Config = {
  jwtSecret: string;
  allowedOrigins: string[];
  registrationOpen: boolean;
  /** Só no modo público (PUBLIC_MODE=true): tetos por conta, bloqueio de abuso e página de privacidade. */
  limits?: Limits;
  maxAccounts?: number;
  contactUrl?: string;
};

function publicMode(env: Record<string, string | undefined>): Partial<Config> {
  if (env.PUBLIC_MODE !== 'true') return {};
  const maxAccounts = Number(env.MAX_ACCOUNTS || 100);
  if (!Number.isInteger(maxAccounts) || maxAccounts < 1) throw new Error('MAX_ACCOUNTS must be a positive integer');
  const contactUrl = env.CONTACT_URL || undefined;
  if (contactUrl && !/^(https:\/\/|mailto:)/.test(contactUrl)) throw new Error('CONTACT_URL must start with https:// or mailto:');
  return { limits: PUBLIC_LIMITS, maxAccounts, contactUrl };
}

/** Valores de exemplo que já estiveram neste repositório: qualquer um os conhece. */
const PUBLIC_SECRETS = ['change-me', 'dev-secret-key-change-in-production', 'somente-para-desenvolvimento'];

export function readConfig(env: Record<string, string | undefined>): Config {
  if (!env.JWT_SECRET && env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
  if (env.NODE_ENV === 'production' && PUBLIC_SECRETS.includes(env.JWT_SECRET!))
    throw new Error('JWT_SECRET is still the example value: generate one with `openssl rand -hex 32`');
  if (!env.JWT_SECRET) console.warn('JWT_SECRET not set: using an insecure default, for development only');
  return {
    jwtSecret: env.JWT_SECRET || 'dev-insecure-secret-change-me',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',').map(origin => origin.trim()),
    registrationOpen: isRegistrationOpen(env),
    ...publicMode(env),
  };
}
