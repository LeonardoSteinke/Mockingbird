import { validateHeaderName, validateHeaderValue } from 'node:http';
import { z } from 'zod';
import { isBlockedMockHeader } from './security.js';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;
export const MAX_BODY_BYTES = 1024 * 1024;
export const MAX_RESPONSES = 50;

// O PostgreSQL não aceita o caractere nulo em texto
const text = () => z.string().refine(value => !value.includes('\0'), 'Must not contain null characters');
const title = text().trim().min(1).max(100);
const password = z.string().min(10).max(128);

export const registerInput = z.object({
  login: title.transform(login => login.toLowerCase()),
  name: title,
  password,
});
// Contas antigas podem ter senha fora dos limites atuais: aqui só o tipo importa
export const loginInput = z.object({
  login: text().min(1).transform(login => login.trim().toLowerCase()),
  password: z.string().min(1),
});
export const profileInput = z.object({
  name: title.optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: password.optional(),
}).refine(input => !input.newPassword || input.currentPassword, {
  path: ['currentPassword'],
  message: 'Required to change the password',
});

const description = text().trim().max(500).nullable().transform(value => value || null);
export const projectInput = z.object({ name: title, description: description.default(null) });
export const projectPatch = z.object({ name: title.optional(), description: description.optional() });

const body = text().superRefine((value, ctx) => {
  if (Buffer.byteLength(value) > MAX_BODY_BYTES)
    ctx.addIssue({ code: 'custom', message: 'Must have at most 1 MB', params: { tooLarge: true } });
});
const statusCode = z.number().int().min(200).max(599);
const responseName = text().trim().max(100);
export const responseInput = z.object({ name: responseName.default(''), statusCode, body });
/** `order` é a posição em que a resposta entra; além do fim, vai para o fim. */
export const newResponseInput = responseInput.extend({ order: z.number().int().min(0).optional() });
export const responsePatch = z.object({
  name: responseName.optional(),
  statusCode: statusCode.optional(),
  body: body.optional(),
});

/** Recusa listas enormes antes de examinar item por item. */
const atMost = (max: number, what: string) => z.custom<unknown>(
  value => typeof value !== 'object' || value === null || Object.keys(value).length <= max, `At most ${max} ${what}`);

const headers = atMost(100, 'headers').pipe(z.record(z.string(), z.string().max(8192)).superRefine((value, ctx) => {
  for (const [name, content] of Object.entries(value)) {
    if (isBlockedMockHeader(name)) {
      ctx.addIssue({ code: 'custom', message: `Header not allowed in mocks: ${name}` });
      continue;
    }
    try {
      validateHeaderName(name);
      validateHeaderValue(name, content);
    } catch {
      ctx.addIssue({ code: 'custom', message: `Invalid header: ${name}` });
    }
  }
}));

const routeFields = {
  method: z.string().toUpperCase().pipe(z.enum(METHODS)),
  path: z.string().max(2048)
    .refine(path => path.startsWith('/'), 'Must start with /')
    .refine(path => !/[?#\u0000-\u001f\u007f]/.test(path), 'Must not contain ?, # or control characters'),
  name: text().trim().max(100),
  delay: z.number().int().min(0).max(30_000),
  authType: z.enum(['none', 'bearer', 'basic']),
  authValue: text().max(8192),
  headers,
};

export const routePatch = z.object(routeFields).partial();
export const routeInput = z.object({
  method: routeFields.method,
  path: routeFields.path,
  name: routeFields.name.default(''),
  delay: routeFields.delay.default(0),
  authType: routeFields.authType.default('none'),
  authValue: routeFields.authValue.default(''),
  headers: routeFields.headers.default({}),
  responses: atMost(MAX_RESPONSES, 'responses').pipe(z.array(responseInput).min(1))
    .default([{ name: '', statusCode: 200, body: '{}' }]),
  activeIndex: z.number().int().min(0).default(0),
}).refine(route => route.activeIndex < route.responses.length, {
  path: ['activeIndex'],
  message: 'Must point to one of the responses',
});
export type RouteInput = z.output<typeof routeInput>;

const id = z.number().int().positive();
export const orderInput = z.object({ ids: z.array(id).max(10_000) });
export const activeInput = z.object({ responseId: id });

export const callsQuery = z.object({
  limit: z.coerce.number().int().min(1).default(100).transform(limit => Math.min(limit, 100)),
  before: z.coerce.number().int().positive().max(2_147_483_647).optional(),
  routeId: z.coerce.number().int().positive().max(2_147_483_647).optional(),
});

export const importInput = z.object({ content: z.string().min(1), name: title.optional() });
