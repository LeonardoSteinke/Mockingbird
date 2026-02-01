import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
const app = express();
const port = process.env.PORT || 3000;
const prisma = new PrismaClient({ log: ['query', 'error', 'warn'] });
const JWT_SECRET = 'your-secret-key'; // Use env var in production
app.use(cors());
app.use(express.json());
// Middleware de auth
const authenticate = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token)
        return res.status(401).json({ error: 'Access denied' });
    try {
        const verified = jwt.verify(token, JWT_SECRET);
        req.user = verified;
        next();
    }
    catch (error) {
        res.status(400).json({ error: 'Invalid token' });
    }
};
// Rota de boas-vindas
app.get('/', (req, res) => {
    res.json({ message: 'Hello from Mockingbird Backend!' });
});
// Register
app.post('/register', async (req, res) => {
    const { login, name, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { login, name, password: hashedPassword },
        });
        res.json({ id: user.id, login: user.login, name: user.name });
    }
    catch (error) {
        res.status(400).json({ error: 'User already exists or invalid data' });
    }
});
// Login
app.post('/login', async (req, res) => {
    const { login, password } = req.body;
    try {
        const user = await prisma.user.findUnique({ where: { login } });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }
        const token = jwt.sign({ id: user.id, login: user.login, name: user.name }, JWT_SECRET);
        res.json({ token, user: { id: user.id, login: user.login, name: user.name } });
    }
    catch (error) {
        res.status(500).json({ error: 'Login failed' });
    }
});
// Listar projetos
app.get('/projects', authenticate, async (req, res) => {
    try {
        const projects = await prisma.project.findMany({
            where: { userId: req.user.id },
            include: { endpoints: { include: { responses: true } } },
        });
        res.json(projects);
    }
    catch (error) {
        console.error('Error fetching projects:', error);
        res.status(500).json({ error: 'Failed to fetch projects' });
    }
});
// Criar projeto
app.post('/projects', authenticate, async (req, res) => {
    const { name } = req.body;
    try {
        const project = await prisma.project.create({
            data: {
                name,
                token: uuidv4(),
                userId: req.user.id,
            },
        });
        res.json(project);
    }
    catch (error) {
        console.error('Error creating project:', error);
        res.status(500).json({ error: 'Failed to create project' });
    }
});
// Listar endpoints de um projeto
app.get('/projects/:projectId/endpoints', authenticate, async (req, res) => {
    const { projectId } = req.params;
    try {
        const project = await prisma.project.findFirst({
            where: { id: Number(projectId), userId: req.user.id },
            include: { endpoints: { include: { responses: true } } },
        });
        if (!project)
            return res.status(404).json({ error: 'Project not found' });
        res.json(project.endpoints);
    }
    catch (error) {
        console.error('Error fetching endpoints:', error);
        res.status(500).json({ error: 'Failed to fetch endpoints' });
    }
});
// Criar endpoint
app.post('/projects/:projectId/endpoints', authenticate, async (req, res) => {
    const { projectId } = req.params;
    const { path, method, authType, authValue, responses } = req.body;
    try {
        const project = await prisma.project.findFirst({
            where: { id: Number(projectId), userId: req.user.id },
        });
        if (!project)
            return res.status(404).json({ error: 'Project not found' });
        const endpoint = await prisma.endpoint.create({
            data: {
                path,
                method: method || 'GET',
                authType: authType || 'none',
                authValue,
                projectId: Number(projectId),
                responses: {
                    create: responses || [{ statusCode: 200, responseBody: '{}' }],
                },
            },
            include: { responses: true },
        });
        res.json(endpoint);
    }
    catch (error) {
        console.error('Error creating endpoint:', error);
        res.status(500).json({ error: 'Failed to create endpoint' });
    }
});
// Editar endpoint
app.put('/projects/:projectId/endpoints/:id', authenticate, async (req, res) => {
    const { projectId, id } = req.params;
    const { path, method, authType, authValue, responses } = req.body;
    try {
        const project = await prisma.project.findFirst({
            where: { id: Number(projectId), userId: req.user.id },
        });
        if (!project)
            return res.status(404).json({ error: 'Project not found' });
        // Delete existing responses
        await prisma.response.deleteMany({ where: { endpointId: Number(id) } });
        // Update endpoint and create new responses
        const endpoint = await prisma.endpoint.update({
            where: { id: Number(id), projectId: Number(projectId) },
            data: {
                path,
                method,
                authType,
                authValue,
                responses: {
                    create: responses || [],
                },
            },
            include: { responses: true },
        });
        res.json(endpoint);
    }
    catch (error) {
        console.error('Error updating endpoint:', error);
        res.status(500).json({ error: 'Failed to update endpoint' });
    }
});
// Deletar endpoint
app.delete('/projects/:projectId/endpoints/:id', authenticate, async (req, res) => {
    const { projectId, id } = req.params;
    try {
        const project = await prisma.project.findFirst({
            where: { id: Number(projectId), userId: req.user.id },
        });
        if (!project)
            return res.status(404).json({ error: 'Project not found' });
        await prisma.endpoint.deleteMany({
            where: { id: Number(id), projectId: Number(projectId) },
        });
        res.status(204).send();
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to delete endpoint' });
    }
});
// Simular endpoint (mock) - protegido por project token
app.all('/mock/:projectToken/*', async (req, res) => {
    const { projectToken } = req.params;
    const path = req.path.replace(`/mock/${projectToken}`, '');
    const method = req.method;
    try {
        const project = await prisma.project.findUnique({
            where: { token: projectToken },
        });
        if (!project)
            return res.status(401).json({ error: 'Invalid project token' });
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
                }
                else if (endpoint.authType === 'basic') {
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
            // For simplicity, return the first response or the one with 200
            const response = endpoint.responses.find(r => r.statusCode === 200) || endpoint.responses[0];
            if (response) {
                let responseBody;
                try {
                    responseBody = JSON.parse(response.responseBody);
                }
                catch {
                    responseBody = { error: 'Invalid JSON in responseBody' };
                }
                res.status(response.statusCode).json(responseBody);
            }
            else {
                res.status(500).json({ error: 'No response defined' });
            }
        }
        else {
            res.status(404).json({ error: 'Endpoint not found' });
        }
    }
    catch (error) {
        res.status(500).json({ error: 'Mock failed' });
    }
});
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
//# sourceMappingURL=server.js.map