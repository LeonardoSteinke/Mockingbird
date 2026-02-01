import request from 'supertest';
import express from 'express';
const app = express();
app.use(express.json());
app.get('/', (req, res) => {
    res.json({ message: 'Hello from Mockingbird Backend!' });
});
describe('GET /', () => {
    it('should return a welcome message', async () => {
        const response = await request(app).get('/');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({ message: 'Hello from Mockingbird Backend!' });
    });
});
//# sourceMappingURL=server.test.js.map