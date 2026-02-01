const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:3000';

export function buildUrl(path: string, params?: Record<string, any>): string {
  if (!params) return API_BASE + path;
  
  let url = path;
  Object.entries(params).forEach(([key, value]) => {
    url = url.replace(`:${key}`, String(value));
  });
  
  return API_BASE + url;
}

// API Routes configuration
export const api = {
  auth: {
    login: {
      path: '/login',
      method: 'POST',
      responses: {
        200: { parse: (data: any) => data },
      },
    },
    register: {
      path: '/register',
      method: 'POST',
      responses: {
        201: { parse: (data: any) => data },
      },
    },
  },
  projects: {
    list: {
      path: '/projects',
      method: 'GET',
      responses: {
        200: { parse: (data: any) => data },
      },
    },
    get: {
      path: '/projects/:id',
      method: 'GET',
      responses: {
        200: { parse: (data: any) => data },
      },
    },
    create: {
      path: '/projects',
      method: 'POST',
      responses: {
        201: { parse: (data: any) => data },
      },
    },
  },
  endpoints: {
    list: {
      path: '/projects/:projectId/endpoints',
      method: 'GET',
      responses: {
        200: { parse: (data: any) => data },
      },
    },
    create: {
      path: '/projects/:projectId/endpoints',
      method: 'POST',
      responses: {
        201: { parse: (data: any) => data },
      },
    },
    update: {
      path: '/projects/:projectId/endpoints/:id',
      method: 'PUT',
      responses: {
        200: { parse: (data: any) => data },
      },
    },
    delete: {
      path: '/projects/:projectId/endpoints/:id',
      method: 'DELETE',
      responses: {
        204: { parse: () => null },
      },
    },
  },
};
