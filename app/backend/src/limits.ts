/** Tetos do modo público, em que qualquer pessoa pode criar conta. */
export type Limits = {
  projects: number;
  routes: number;
  /** Respostas e cabeçalhos guardados por conta. */
  accountBytes: number;
  /** Histórico de chamadas por projeto, além das 500 últimas. */
  callBytes: number;
  streams: number;
  apiPerMinute: number;
  mockPerMinute: number;
  importsPerHour: number;
};

const MB = 1024 * 1024;
export const PUBLIC_LIMITS: Limits = {
  projects: 10, routes: 500, accountBytes: 20 * MB, callBytes: 10 * MB,
  streams: 10, apiPerMinute: 300, mockPerMinute: 600, importsPerHour: 20,
};
