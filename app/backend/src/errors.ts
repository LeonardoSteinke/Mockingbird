import type { ErrorRequestHandler } from 'express';

const STATUS = {
  INVALID_INPUT: 400,
  INVALID_IMPORT: 400,
  WRONG_PASSWORD: 400,
  SIGN_IN_FAILED: 400,
  UNAUTHORIZED: 401,
  INVALID_CREDENTIALS: 401,
  FORBIDDEN_ORIGIN: 403,
  REGISTRATION_CLOSED: 403,
  SIGN_IN_AGAIN: 403,
  NOT_FOUND: 404,
  ROUTE_EXISTS: 409,
  LOGIN_TAKEN: 409,
  LAST_RESPONSE: 409,
  LAST_ACCESS: 409,
  IDENTITY_TAKEN: 409,
  LIMIT_REACHED: 409,
  TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const;

export type ErrorCode = keyof typeof STATUS;

export class ApiError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly field?: string) {
    super(message);
  }
  get status() { return STATUS[this.code]; }
}

export const notFound = () => new ApiError('NOT_FOUND', 'Not found');

export const isPrismaError = (error: unknown, code: string) =>
  error instanceof Error && 'code' in error && error.code === code;

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  // Registro, ou o projeto dele, apagado por outra aba entre a conferência e a gravação
  if (isPrismaError(error, 'P2025') || isPrismaError(error, 'P2003')) return notFound();
  if (error instanceof Error && 'status' in error) {
    if (error.status === 413) return new ApiError('TOO_LARGE', 'Request body is too large');
    if (typeof error.status === 'number' && error.status < 500)
      return new ApiError('INVALID_INPUT', 'The request could not be read');
  }
  console.error(error);
  return new ApiError('INTERNAL', 'Internal error');
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, code, message, field } = toApiError(error);
  res.status(status).json({ error: message, code, ...(field ? { field } : {}) });
};
