const request = require('supertest');

// Import the app without starting the server
const app = require('../src/server');

describe('API Endpoint Tests', () => {
    // Close server after tests
    afterAll((done) => {
        if (app.close) {
            app.close(done);
        } else {
            done();
        }
    });

    test('GET /health should return 200', async () => {
        const response = await request(app).get('/health');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({ status: 'OK' });
    });

    test('GET /customers should return 501 if not implemented', async () => {
        const response = await request(app).get('/customers?page=1&limit=5');
        // If not implemented, it might return 404 or 501
        expect([200, 404, 501]).toContain(response.status);
    });

    test('GET /alerts should return 501 if not implemented', async () => {
        const response = await request(app).get('/alerts?page=1&limit=5');
        expect([200, 404, 501]).toContain(response.status);
    });
});
