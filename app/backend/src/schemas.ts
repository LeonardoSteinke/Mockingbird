import { z } from 'zod';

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
