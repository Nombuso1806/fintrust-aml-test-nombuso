const request = require('supertest');
const express = require('express');
const { PrismaClient } = require('@prisma/client');

// Mock Prisma BEFORE importing the route creator
jest.mock('@prisma/client', () => ({
    PrismaClient: jest.fn().mockImplementation(() => ({
        suspiciousActivityAlert: {
            findMany: jest.fn(),
            count: jest.fn()
        },
        $disconnect: jest.fn()
    }))
}));

// Import the route creator
const createAlertsRouter = require('../../src/routes/alerts');

describe('Alerts Route', () => {
    let app;
    let mockPrisma;
    let alertsRouter;

    beforeEach(() => {
        // Create new Express app for each test
        app = express();
        app.use(express.json());
        
        // Create mock Prisma instance
        mockPrisma = new PrismaClient();
        
        // Create router with mock Prisma
        alertsRouter = createAlertsRouter(mockPrisma);
        app.use('/alerts', alertsRouter);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('GET /alerts', () => {
        test('should return 200 with alerts data', async () => {
            const mockAlerts = [
                {
                    id: 1,
                    rule: 'RULE_1',
                    severity: 'MEDIUM',
                    status: 'pending',
                    transactionId: 1,
                    createdAt: new Date().toISOString()
                }
            ];

            mockPrisma.suspiciousActivityAlert.findMany.mockResolvedValue(mockAlerts);
            mockPrisma.suspiciousActivityAlert.count.mockResolvedValue(1);

            const response = await request(app)
                .get('/alerts')
                .query({ page: 1, size: 10 });

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('data');
            expect(response.body).toHaveProperty('pagination');
            expect(response.body.data).toHaveLength(1);
        });

        test('should filter by status', async () => {
            mockPrisma.suspiciousActivityAlert.findMany.mockResolvedValue([]);
            mockPrisma.suspiciousActivityAlert.count.mockResolvedValue(0);

            const response = await request(app)
                .get('/alerts')
                .query({ status: 'pending', page: 1, size: 10 });

            expect(response.status).toBe(200);
            expect(mockPrisma.suspiciousActivityAlert.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        status: 'pending'
                    })
                })
            );
        });

        test('should return 400 for invalid status', async () => {
            const response = await request(app)
                .get('/alerts')
                .query({ status: 'invalid_status' });

            expect(response.status).toBe(400);
            expect(response.body).toHaveProperty('errors');
        });
    });
});
