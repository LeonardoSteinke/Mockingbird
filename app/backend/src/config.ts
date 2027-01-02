import { PUBLIC_LIMITS, type Limits } from './limits.js';
import { PROVIDER_NAMES, type Credentials, type ProviderName } from './providers.js';
import { isRegistrationOpen } from './security.js';

/** Entrar com uma conta de fora. Sem as chaves no ambiente, não existe. */
export type SignInConfig = {
  siteUrl: string;
  /** Como o navegador alcança a API: o endereço de retorno cadastrado no serviço parte daqui. */
  apiUrl: string;
  providers: Partial<Record<ProviderName, Credentials>>;
  fetch?: typeof fetch;
};

export type Config = {
  jwtSecret: string;
  allowedOrigins: string[];
  registrationOpen: boolean;
  /** Só no modo público (PUBLIC_MODE=true): tetos por conta, bloqueio de abuso e página de privacidade. */
  limits?: Limits;
  maxAccounts?: number;
  contactUrl?: string;
  signIn?: SignInConfig;
};

function publicMode(env: Record<string, string | undefined>): Partial<Config> {
  if (env.PUBLIC_MODE !== 'true') return {};
  const maxAccounts = Number(env.MAX_ACCOUNTS || 100);
  if (!Number.isInteger(maxAccounts) || maxAccounts < 1) throw new Error('MAX_ACCOUNTS must be a positive integer');
  const contactUrl = env.CONTACT_URL || undefined;
  if (contactUrl && !/^(https:\/\/|mailto:)/.test(contactUrl)) throw new Error('CONTACT_URL must start with https:// or mailto:');
  return { limits: PUBLIC_LIMITS, maxAccounts, contactUrl };
}

function signInConfig(env: Record<string, string | undefined>, siteUrl: string): Partial<Config> {
  const providers: SignInConfig['providers'] = {};
  for (const name of PROVIDER_NAMES) {
    const [clientId, clientSecret] = ['CLIENT_ID', 'CLIENT_SECRET'].map(key => env[`${name.toUpperCase()}_${key}`]?.trim());
    if (!clientId && !clientSecret) continue;
    if (!clientId || !clientSecret)
      throw new Error(`${name.toUpperCase()}_CLIENT_ID and ${name.toUpperCase()}_CLIENT_SECRET must be set together`);
    providers[name] = { clientId, clientSecret };
  }
  if (Object.keys(providers).length === 0) return {};
  const apiUrl = (env.API_URL || `${siteUrl}/api`).replace(/\/+$/, '');
  if (!/^https?:\/\//.test(apiUrl) || !URL.canParse(apiUrl)) throw new Error('API_URL must be a full http(s) address');
  return { signIn: { siteUrl, apiUrl, providers } };
}

/** Valores de exemplo que já estiveram neste repositório: qualquer um os conhece. */
const PUBLIC_SECRETS = ['change-me', 'dev-secret-key-change-in-production', 'somente-para-desenvolvimento'];

export function readConfig(env: Record<string, string | undefined>): Config {
  if (!env.JWT_SECRET && env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
  if (env.NODE_ENV === 'production' && PUBLIC_SECRETS.includes(env.JWT_SECRET!))
    throw new Error('JWT_SECRET is still the example value: generate one with `openssl rand -hex 32`');
  if (!env.JWT_SECRET) console.warn('JWT_SECRET not set: using an insecure default, for development only');
  const allowedOrigins = (env.ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',').map(origin => origin.trim());
  return {
    jwtSecret: env.JWT_SECRET || 'dev-insecure-secret-change-me',
    allowedOrigins,
    registrationOpen: isRegistrationOpen(env),
    ...publicMode(env),
    ...signInConfig(env, allowedOrigins[0]!),
  };
}
