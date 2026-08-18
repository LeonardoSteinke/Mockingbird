import { z } from 'zod';

// User Schema
export const userSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string(),
});

export type User = z.infer<typeof userSchema>;

// Project Schema
export const projectSchema = z.object({
  id: z.number(),
  name: z.string(),
  token: z.string(),
  userId: z.number(),
  description: z.string().optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});

export const insertProjectSchema = z.object({
  name: z.string().min(1, 'Project name is required'),
  description: z.string().optional(),
});

export type Project = z.infer<typeof projectSchema>;
export type InsertProject = z.infer<typeof insertProjectSchema>;

// Response Schema (for endpoint responses)
export const responseSchema = z.object({
  id: z.number(),
  statusCode: z.number().default(200),
  responseBody: z.string().default('{}'),
  endpointId: z.number(),
});

export type Response = z.infer<typeof responseSchema>;

const insertResponseSchema = responseSchema.omit({ id: true, endpointId: true });

// Endpoint Schema
export const endpointSchema = z.object({
  id: z.number(),
  path: z.string(),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']),
  projectId: z.number(),
  authType: z.string().optional(),
  authValue: z.string().optional(),
  name: z.string().optional(),
  statusCode: z.number().default(200),
  delay: z.number().default(0),
  activeResponseStatusCode: z.number().optional(),
  headers: z.record(z.string(), z.any()).optional(),
  responseBody: z.string().default('{}'),
  responses: z.array(insertResponseSchema).optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});

export const insertEndpointSchema = z.object({
  path: z.string().min(1, 'Path is required'),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']).default('GET'),
  projectId: z.number(),
  name: z.string().optional(),
  authType: z.string().optional(),
  authValue: z.string().optional(),
  statusCode: z.number().default(200),
  delay: z.number().default(0),
  activeResponseStatusCode: z.number().optional(),
  headers: z.record(z.string(), z.any()).optional(),
  responseBody: z.string().default('{}'),
  responses: z.array(insertResponseSchema).optional(),
});

export type Endpoint = z.infer<typeof endpointSchema>;
export type InsertEndpoint = z.infer<typeof insertEndpointSchema>;
