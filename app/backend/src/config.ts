import { isRegistrationOpen } from './security.js';

export type Config = {
  jwtSecret: string;
  allowedOrigins: string[];
  registrationOpen: boolean;
};

export function readConfig(env: Record<string, string | undefined>): Config {
  if (!env.JWT_SECRET && env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
  if (!env.JWT_SECRET) console.warn('JWT_SECRET not set: using an insecure default, for development only');
  return {
    jwtSecret: env.JWT_SECRET || 'dev-insecure-secret-change-me',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',').map(origin => origin.trim()),
    registrationOpen: isRegistrationOpen(env),
  };
}
