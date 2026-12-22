import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import { validateEndpointPayload } from './validation.js';
import { isBlockedMockHeader, isRegistrationOpen } from './security.js';

// Only load .env file if DATABASE_URL is not already set (Docker sets it via docker-compose.yml)
if (!process.env.DATABASE_URL) {
  dotenv.config();
}

async function startServer() {
  const app = express();
  const port = process.env.PORT || 3000;
  app.set('trust proxy', 1);

  // Detecta automaticamente qual banco usar baseado na DATABASE_URL
  const DATABASE_URL = process.env.DATABASE_URL || 'file:./prisma/dev.db';
  let prisma: PrismaClient;

  console.log(`🔧 Database provider: ${DATABASE_URL.startsWith('postgresql://') ? 'postgresql' : 'sqlite'}`);

  if (DATABASE_URL.startsWith('postgresql://')) {
    // PostgreSQL com adapter (Docker)
    const { PrismaPg } = await import('@prisma/adapter-pg');
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: DATABASE_URL });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter, log: process.env.NODE_ENV === 'production' ? ['error', 'warn'] : ['query', 'error', 'warn'] } as any);
    console.log('🐘 Using PostgreSQL database');
  } else {
    // SQLite com adapter libsql
    const { PrismaLibSql } = await import('@prisma/adapter-libsql');
    const adapter = new PrismaLibSql({ url: DATABASE_URL });
    prisma = new PrismaClient({ adapter, log: process.env.NODE_ENV === 'production' ? ['error', 'warn'] : ['query', 'error', 'warn'] } as any);
    console.log('💾 Using SQLite database');
  }

  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET && process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production');
  }
  if (!JWT_SECRET) {
    console.warn('⚠️  JWT_SECRET not set — using insecure default. Set JWT_SECRET in environment.');
  }
  const SECRET = JWT_SECRET || 'dev-insecure-secret-change-me';

  // Store SSE clients by project token
  const sseClients = new Map<string, express.Response[]>();

  // Simple in-memory rate limiter (per IP, no external deps)
  const _rateLimitMap = new Map<string, { count: number; resetAt: number }>();
  function isRateLimited(ip: string, max = 10, windowMs = 15 * 60 * 1000): boolean {
    const now = Date.now();
    const r = _rateLimitMap.get(ip) ?? { count: 0, resetAt: now + windowMs };
    if (now > r.resetAt) { r.count = 0; r.resetAt = now + windowMs; }
    r.count++;
    _rateLimitMap.set(ip, r);
    return r.count > max;
  }

  function clearRateLimit(ip: string) {
    _rateLimitMap.delete(ip);
  }

  const rateLimitCleanup = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of _rateLimitMap) {
      if (entry.resetAt <= now) _rateLimitMap.delete(ip);
    }
  }, 15 * 60 * 1000);
  rateLimitCleanup.unref();

  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'https://seudominio.com.br,http://seudominio.com.br,http://localhost:5173')
    .split(',').map(s => s.trim());

  const corsOptions: cors.CorsOptions = {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) callback(null, true);
      else callback(null, false);
    },
  };
  app.use((req, res, next) => {
    if (req.path.startsWith('/mock/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', req.header('Access-Control-Request-Headers') || '*');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      return next();
    }
    return cors(corsOptions)(req, res, next);
  });
  app.use((req: any, res: express.Response, next: express.NextFunction) => {
    const origin = req.headers.origin as string | undefined;
    if (!req.path.startsWith('/mock/') && origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'CORS: origin not allowed' });
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  
  // Middleware de auth
  const authenticate = (req: any, res: express.Response, next: express.NextFunction) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Access denied' });
    try {
      const verified = jwt.verify(token, SECRET);
      req.user = verified;
      next();
    } catch (error) {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
  
  // Rota de boas-vindas
  app.get('/', (req, res) => {
    res.json({ message: 'Hello from Mockingbird Backend!' });
  });

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'error' });
    }
  });
  
  // O frontend usa isto para esconder o cadastro quando ele está fechado
  app.get('/config', (_req, res) => {
    res.json({ registrationOpen: isRegistrationOpen(process.env) });
  });

  // Register
  app.post('/register', async (req, res) => {
    if (!isRegistrationOpen(process.env))
      return res.status(403).json({ error: 'Registration is closed' });
    const ip = (req.ip ?? req.socket.remoteAddress ?? 'unknown');
    if (isRateLimited(`register:${ip}`, 5, 60 * 60 * 1000))
      return res.status(429).json({ error: 'Too many registrations. Try again later.' });
    const { login, name, password } = req.body;
    if (!login || !name || !password)
      return res.status(400).json({ error: 'login, name and password are required' });
    if (typeof login !== 'string' || typeof name !== 'string' || typeof password !== 'string')
      return res.status(400).json({ error: 'Invalid field types' });
    if (password.length < 10 || password.length > 128)
      return res.status(400).json({ error: 'Password must be between 10 and 128 characters' });
    if (!login.trim() || !name.trim() || login.length > 100 || name.length > 100)
      return res.status(400).json({ error: 'Invalid login or name' });
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({
        data: { login: login.trim().toLowerCase(), name: name.trim(), password: hashedPassword },
      });
      res.status(201).json({ id: user.id, login: user.login, name: user.name });
    } catch (error) {
      res.status(400).json({ error: 'User already exists or invalid data' });
    }
  });
  
  // Login
  app.post('/login', async (req, res) => {
    const ip = (req.ip ?? req.socket.remoteAddress ?? 'unknown');
    if (isRateLimited(ip, 10, 15 * 60 * 1000))
      return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });

    const { login, password } = req.body;
    if (!login || !password)
      return res.status(400).json({ error: 'login and password are required' });

    try {
      const user = await prisma.user.findUnique({ where: { login: String(login).trim().toLowerCase() } });
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      clearRateLimit(ip);
      const token = jwt.sign({ id: user.id, login: user.login, name: user.name }, SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user.id, login: user.login, name: user.name } });
    } catch (error) {
      res.status(500).json({ error: 'Login failed' });
    }
  });
  
  // Atualizar perfil do usuário
  app.put('/profile', authenticate, async (req: any, res) => {
    const { name, currentPassword, newPassword } = req.body;
    const userId = req.user.id;
    
    try {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) return res.status(404).json({ error: 'User not found' });
      
      // If changing password, verify current password
      if (newPassword) {
        if (typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 128) {
          return res.status(400).json({ error: 'New password must be between 10 and 128 characters' });
        }
        if (!currentPassword) {
          return res.status(400).json({ error: 'Current password required to change password' });
        }
        if (!(await bcrypt.compare(currentPassword, user.password))) {
          return res.status(400).json({ error: 'Current password is incorrect' });
        }
      }
      
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          name: name || user.name,
          password: newPassword ? await bcrypt.hash(newPassword, 10) : user.password,
        },
      });
      
      const token = jwt.sign({ id: updatedUser.id, login: updatedUser.login, name: updatedUser.name }, SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: updatedUser.id, login: updatedUser.login, name: updatedUser.name } });
    } catch (error) {
      console.error('Error updating profile:', error);
      res.status(500).json({ error: 'Failed to update profile' });
    }
  });
  
  // Listar projetos
  app.get('/projects', authenticate, async (req: any, res) => {
    try {
      const projects = await prisma.project.findMany({
        where: { userId: req.user.id },
        include: { endpoints: { include: { responses: true }, orderBy: { order: 'asc' } } },
      });
      
      // Parse headers JSON for each endpoint in each project
      const projectsWithParsedHeaders = projects.map((project: any) => ({
        ...project,
        endpoints: project.endpoints.map((ep: any) => ({
          ...ep,
          headers: ep.headers ? JSON.parse(ep.headers) : {},
        })),
      }));
      
      res.json(projectsWithParsedHeaders);
    } catch (error) {
      console.error('Error fetching projects:', error);
      res.status(500).json({ error: 'Failed to fetch projects' });
    }
  });
  
  // Criar projeto
  app.post('/projects', authenticate, async (req: any, res) => {
    const { name, description } = req.body;
    if (!name || typeof name !== 'string' || !name.trim())
      return res.status(400).json({ error: 'Project name is required' });
    try {
      const project = await prisma.project.create({
        data: {
          name,
          description: description || null,
          token: uuidv4(),
          userId: req.user.id,
        },
      });
      res.json(project);
    } catch (error) {
      console.error('Error creating project:', error);
      res.status(500).json({ error: 'Failed to create project' });
    }
  });
  
  // Atualizar projeto
  app.put('/projects/:projectId', authenticate, async (req: any, res) => {
    const { projectId } = req.params;
    const { name, description } = req.body;
    
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
      
      const updatedProject = await prisma.project.update({
        where: { id: Number(projectId) },
        data: {
          name: name || project.name,
          description: description || project.description,
        },
      });
      
      res.json(updatedProject);
    } catch (error) {
      console.error('Error updating project:', error);
      res.status(500).json({ error: 'Failed to update project' });
    }
  });

  // Deletar projeto
  app.delete('/projects/:projectId', authenticate, async (req: any, res) => {
    const { projectId } = req.params;
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });

      // Delete all endpoints associated with this project first
      await prisma.endpoint.deleteMany({
        where: { projectId: Number(projectId) },
      });

      // Delete the project
      const deletedProject = await prisma.project.delete({
        where: { id: Number(projectId) },
      });

      res.json(deletedProject);
    } catch (error) {
      console.error('Error deleting project:', error);
      res.status(500).json({ error: 'Failed to delete project' });
    }
  });
  
  // Listar endpoints de um projeto
  app.get('/projects/:projectId/endpoints', authenticate, async (req: any, res) => {
    const { projectId } = req.params;
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
        include: { endpoints: { include: { responses: true }, orderBy: { order: 'asc' } } },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
      
      // Parse headers JSON for each endpoint
      const endpoints = project.endpoints.map((ep: any) => ({
        ...ep,
        headers: ep.headers ? JSON.parse(ep.headers) : {},
      }));
      
      res.json(endpoints);
    } catch (error) {
      console.error('Error fetching endpoints:', error);
      res.status(500).json({ error: 'Failed to fetch endpoints' });
    }
  });
  
  // Criar endpoint
  app.post('/projects/:projectId/endpoints', authenticate, async (req: any, res) => {
    const { projectId } = req.params;
    const { path, method, name, authType, authValue, statusCode, delay, headers, responseBody, responses, activeResponseStatusCode, skipDuplicateCheck } = req.body;

    const validationError = validateEndpointPayload(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
  
      // Check if an endpoint with the same method and path already exists (skip if duplicating)
      if (!skipDuplicateCheck) {
        const existingEndpoint = await prisma.endpoint.findFirst({
          where: {
            projectId: Number(projectId),
            method: String(method || 'GET').toUpperCase(),
            path,
          },
        });
        if (existingEndpoint) {
          return res.status(409).json({ 
            error: 'An endpoint with this method and path already exists in this project' 
          });
        }
      }

      // Get the current max order value
      const maxOrderEndpoint = await prisma.endpoint.findFirst({
        where: { projectId: Number(projectId) },
        orderBy: { order: 'desc' },
      });
      const nextOrder = (maxOrderEndpoint?.order || 0) + 1;
  
      const endpoint = await prisma.endpoint.create({
        data: {
          path,
          method: String(method || 'GET').toUpperCase(),
          name: name || null,
          authType: authType || 'none',
          authValue: authValue || null,
          statusCode: statusCode || 200,
          delay: delay || 0,
          headers: headers ? JSON.stringify(headers) : null,
          responseBody: responseBody || '{}',
          activeResponseStatusCode: activeResponseStatusCode || (statusCode || 200),
          order: nextOrder,
          projectId: Number(projectId),
          responses: {
            create: responses || [{ statusCode: statusCode || 200, responseBody: responseBody || '{}' }],
          },
        },
        include: { responses: true },
      });
      res.status(201).json(endpoint);
    } catch (error) {
      console.error('Error creating endpoint:', error);
      res.status(500).json({ error: 'Failed to create endpoint' });
    }
  });
  
  // Editar endpoint
  app.put('/projects/:projectId/endpoints/:id', authenticate, async (req: any, res) => {
    const { projectId, id } = req.params;
    const { path, method, name, authType, authValue, statusCode, delay, headers, responseBody, responses, activeResponseStatusCode } = req.body;

    const validationError = validateEndpointPayload(req.body);
    if (validationError) return res.status(400).json({ error: validationError });
    
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
  
      // Check if another endpoint with the same method and path already exists (excluding current endpoint)
      const existingEndpoint = await prisma.endpoint.findFirst({
        where: {
          projectId: Number(projectId),
          method: method || 'GET',
          path,
          NOT: {
            id: Number(id),
          },
        },
      });
      if (existingEndpoint) {
        return res.status(409).json({ 
          error: 'An endpoint with this method and path already exists in this project' 
        });
      }

      const ownedEndpoint = await prisma.endpoint.findFirst({
        where: { id: Number(id), projectId: Number(projectId) },
      });
      if (!ownedEndpoint) return res.status(404).json({ error: 'Endpoint not found' });

      const endpoint = await prisma.$transaction(async tx => {
        await tx.response.deleteMany({ where: { endpointId: ownedEndpoint.id } });
        return tx.endpoint.update({
          where: { id: ownedEndpoint.id },
          data: {
            path,
            method: String(method || 'GET').toUpperCase(),
            name: name || null,
            authType: authType || 'none',
            authValue: authValue || null,
            statusCode: statusCode || 200,
            delay: delay || 0,
            headers: headers ? JSON.stringify(headers) : null,
            responseBody: responseBody || '{}',
            activeResponseStatusCode: activeResponseStatusCode || (statusCode || 200),
            responses: {
              create: responses || [{ statusCode: statusCode || 200, responseBody: responseBody || '{}' }],
            },
          },
          include: { responses: true },
        });
      });
      res.json(endpoint);
    } catch (error) {
      console.error('Error updating endpoint:', error);
      res.status(500).json({ error: 'Failed to update endpoint' });
    }
  });
  
  // Duplicar endpoint
  app.post('/projects/:projectId/endpoints/:id/duplicate', authenticate, async (req: any, res) => {
    const { projectId, id } = req.params;
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
  
      // Find the endpoint to duplicate
      const originalEndpoint = await prisma.endpoint.findFirst({
        where: { id: Number(id), projectId: Number(projectId) },
        include: { responses: true },
      });
      if (!originalEndpoint) return res.status(404).json({ error: 'Endpoint not found' });
  
      // Get the current max order value
      const maxOrderEndpoint = await prisma.endpoint.findFirst({
        where: { projectId: Number(projectId) },
        orderBy: { order: 'desc' },
      });
      const nextOrder = (maxOrderEndpoint?.order || 0) + 1;
  
      // Create a copy of the endpoint with a new name
      const duplicatedEndpoint = await prisma.endpoint.create({
        data: {
          path: originalEndpoint.path,
          method: originalEndpoint.method,
          name: `${originalEndpoint.name} (Copy)`,
          authType: originalEndpoint.authType,
          authValue: originalEndpoint.authValue,
          statusCode: originalEndpoint.statusCode,
          delay: originalEndpoint.delay,
          headers: originalEndpoint.headers,
          responseBody: originalEndpoint.responseBody,
          activeResponseStatusCode: originalEndpoint.activeResponseStatusCode,
          order: nextOrder,
          projectId: Number(projectId),
          responses: {
            create: originalEndpoint.responses.map(r => ({
              statusCode: r.statusCode,
              responseBody: r.responseBody,
            })),
          },
        },
        include: { responses: true },
      });
      res.json(duplicatedEndpoint);
    } catch (error) {
      console.error('Error duplicating endpoint:', error);
      res.status(500).json({ error: 'Failed to duplicate endpoint' });
    }
  });
  
  // Deletar endpoint
  app.delete('/projects/:projectId/endpoints/:id', authenticate, async (req: any, res) => {
    const { projectId, id } = req.params;
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
  
      await prisma.endpoint.deleteMany({
        where: { id: Number(id), projectId: Number(projectId) },
      });
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete endpoint' });
    }
  });
  
  // Reorder endpoints
  app.post('/projects/:projectId/endpoints/reorder', authenticate, async (req: any, res) => {
    const { projectId } = req.params;
    const { endpointIds } = req.body;
  
    try {
      const project = await prisma.project.findFirst({
        where: { id: Number(projectId), userId: req.user.id },
      });
      if (!project) return res.status(404).json({ error: 'Project not found' });
  
      // Validate all IDs belong to this project before updating
      const projectEndpoints = await prisma.endpoint.findMany({
        where: { projectId: Number(projectId) },
        select: { id: true },
      });
      const validIds = new Set(projectEndpoints.map((e: any) => e.id));
      const normalizedIds = Array.isArray(endpointIds) ? endpointIds.map(Number) : [];
      const allValid = normalizedIds.length === validIds.size
        && new Set(normalizedIds).size === normalizedIds.length
        && normalizedIds.every((id: number) => validIds.has(id));
      if (!allValid) return res.status(403).json({ error: 'One or more endpoint IDs do not belong to this project' });

      await prisma.$transaction(normalizedIds.map((endpointId: number, index: number) =>
        prisma.endpoint.update({ where: { id: endpointId }, data: { order: index } })
      ));
  
      res.json({ success: true });
    } catch (error) {
      console.error('Error reordering endpoints:', error);
      res.status(500).json({ error: 'Failed to reorder endpoints' });
    }
  });
  
  // SSE endpoint for real-time API call logs
  app.get('/api/logs/:projectToken', async (req, res) => {
    const { projectToken } = req.params;

    // Verify project token exists — prevents subscribing to arbitrary streams
    const project = await prisma.project.findUnique({ where: { token: projectToken } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Set headers for SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.flushHeaders();
  
    // Add this client to the list for this project
    if (!sseClients.has(projectToken)) {
      sseClients.set(projectToken, []);
    }
    sseClients.get(projectToken)!.push(res);
    res.write(': connected\n\n');

    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
  
    console.log(`SSE client connected for project ${projectToken}. Total clients: ${sseClients.get(projectToken)!.length}`);
  
    // Remove client on disconnect
    req.on('close', () => {
      clearInterval(heartbeat);
      const clients = sseClients.get(projectToken);
      if (clients) {
        const index = clients.indexOf(res);
        if (index > -1) {
          clients.splice(index, 1);
        }
        if (clients.length === 0) {
          sseClients.delete(projectToken);
        }
        console.log(`SSE client disconnected for project ${projectToken}. Remaining clients: ${clients.length}`);
      }
    });
  });
  
  // Helper function to broadcast API call to SSE clients
  function broadcastApiCall(projectToken: string, logData: any) {
    const clients = sseClients.get(projectToken);
    if (clients && clients.length > 0) {
      const message = `data: ${JSON.stringify(logData)}\n\n`;
      clients.forEach(client => {
        try {
          client.write(message);
        } catch (error) {
          console.error('Error sending SSE message:', error);
        }
      });
      console.log(`Broadcasted API call to ${clients.length} client(s) for project ${projectToken}`);
    }
  }
  
  // Simular endpoint (mock) - protegido por project token (usando middleware para bypass path-to-regexp)
  app.use('/mock/:projectToken', async (req: express.Request, res: express.Response) => {
    const projectToken = String(Array.isArray(req.params.projectToken) ? req.params.projectToken[0] : req.params.projectToken);
    const basePath = `/mock/${projectToken}`;
    const path = req.path || '/';
    const method = req.method;
    const requestStartTime = Date.now();
    
    try {
      const project = await prisma.project.findUnique({
        where: { token: projectToken as string },
      });
      if (!project) return res.status(401).json({ error: 'Invalid project token' });
  
      const endpoint = await prisma.endpoint.findFirst({
        where: {
          path,
          method,
          projectId: project.id,
        },
        include: { responses: true },
      });
      if (endpoint && endpoint.responses.length > 0) {
        // Validar autenticação se configurada
        if (endpoint.authType && endpoint.authType !== 'none') {
          if (endpoint.authType === 'bearer') {
            const authHeader = req.header('Authorization');
            if (!authHeader || !authHeader.startsWith('Bearer ')) {
              return res.status(401).json({ error: 'Bearer token required' });
            }
            const token = authHeader.replace('Bearer ', '');
            if (token !== endpoint.authValue) {
              return res.status(401).json({ error: 'Invalid bearer token' });
            }
          } else if (endpoint.authType === 'basic') {
            const authHeader = req.header('Authorization');
            if (!authHeader || !authHeader.startsWith('Basic ')) {
              return res.status(401).json({ error: 'Basic authentication required' });
            }
            const base64Credentials = authHeader.replace('Basic ', '');
            const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
            if (credentials !== endpoint.authValue) {
              return res.status(401).json({ error: 'Invalid credentials' });
            }
          }
        }
  
        // Return the active response or the first one
        const activeStatusCode = endpoint.activeResponseStatusCode || endpoint.responses?.[0]?.statusCode || 200;
        const response = endpoint.responses.find((r: any) => r.statusCode === activeStatusCode) || endpoint.responses[0];
        if (response) {
          // Apply delay if configured
          if (endpoint.delay && endpoint.delay > 0) {
            await new Promise(resolve => setTimeout(resolve, endpoint.delay));
          }
          
          let responseBody: unknown = response.responseBody;
          const configuredHeaders = endpoint.headers ? JSON.parse(endpoint.headers) as Record<string, unknown> : {};
          const contentTypeEntry = Object.entries(configuredHeaders)
            .find(([key]) => key.toLowerCase() === 'content-type');
          const contentType = String(contentTypeEntry?.[1] || 'application/json');
          try {
            if (contentType.includes('json')) responseBody = JSON.parse(response.responseBody);
          } catch {
            return res.status(500).json({ error: 'Configured response is not valid JSON' });
          }
          
          // Set headers if configured
          if (endpoint.headers) {
            try {
              Object.entries(configuredHeaders).forEach(([key, value]) => {
                // endpoints salvos antes do bloqueio ainda podem ter esses nomes
                if (isBlockedMockHeader(key)) return;
                res.set(key, String(value));
              });
            } catch {
              // Ignore header parsing errors
            }
          }

          // O mock é servido na mesma origem do app (o token fica no localStorage).
          // Um Content-Type text/html configurado pelo usuário viraria XSS: o
          // sandbox isola a resposta numa origem opaca e não pode ser sobrescrito.
          res.set('Content-Security-Policy', 'sandbox; default-src \'none\'');
          res.set('X-Content-Type-Options', 'nosniff');

          const responseTime = Date.now() - requestStartTime;
          
          // Broadcast API call to SSE clients
          broadcastApiCall(projectToken, {
            id: uuidv4(),
            timestamp: new Date().toISOString(),
            method,
            path,
            statusCode: response.statusCode,
            responseTime,
            projectToken,
            requestBody: req.body || null,
            responseBody: responseBody,
          });
          
          if (response.statusCode === 204 || response.statusCode === 304 || method === 'HEAD') {
            res.status(response.statusCode).end();
          } else if (contentType.includes('json')) {
            res.status(response.statusCode).json(responseBody);
          } else {
            res.status(response.statusCode).send(response.responseBody);
          }
        } else {
          const responseTime = Date.now() - requestStartTime;
          const errorResponse = { error: 'No response defined' };
          broadcastApiCall(projectToken, {
            id: uuidv4(),
            timestamp: new Date().toISOString(),
            method,
            path,
            statusCode: 500,
            responseTime,
            projectToken,
            requestBody: req.body || null,
            responseBody: errorResponse,
          });
          res.status(500).json(errorResponse);
        }
      } else {
        const responseTime = Date.now() - requestStartTime;
        const errorResponse = { error: 'Endpoint not found' };
        broadcastApiCall(projectToken, {
          id: uuidv4(),
          timestamp: new Date().toISOString(),
          method,
          path,
          statusCode: 404,
          responseTime,
          projectToken,
          requestBody: req.body || null,
          responseBody: errorResponse,
        });
        res.status(404).json(errorResponse);
      }
    } catch (error) {
      const responseTime = Date.now() - requestStartTime;
      const errorResponse = { error: 'Mock failed' };
      broadcastApiCall(projectToken, {
        id: uuidv4(),
        timestamp: new Date().toISOString(),
        method,
        path,
        statusCode: 500,
        responseTime,
        projectToken,
        requestBody: req.body || null,
        responseBody: errorResponse,
      });
      res.status(500).json(errorResponse);
    }
  });
  
  const server = app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}

startServer().catch(console.error);
