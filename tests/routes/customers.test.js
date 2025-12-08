const request = require('supertest');
const express = require('express');
const { PrismaClient } = require('@prisma/client');

// Mock Prisma
jest.mock('@prisma/client', () => ({
    PrismaClient: jest.fn().mockImplementation(() => ({
        customer: {
            findMany: jest.fn(),
            count: jest.fn()
        },
        $disconnect: jest.fn()
    }))
}));

const customersRouter = require('../../src/routes/customers');

describe('Customers Route', () => {
    let app;
    let mockPrisma;

    beforeEach(() => {
        app = express();
        app.use(express.json());
        app.use('/customers', customersRouter);
        mockPrisma = new PrismaClient();
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('GET /customers', () => {
        test('should return paginated customers', async () => {
            const mockCustomers = [
                {
                    id: 1,
                    firstName: 'John',
                    lastName: 'Doe',
                    email: 'john@example.com',
                    age: 30
                },
                {
                    id: 2,
                    firstName: 'Jane',
                    lastName: 'Smith',
                    email: 'jane@example.com',
                    age: 25
                }
            ];

            mockPrisma.customer.findMany.mockResolvedValue(mockCustomers);
            mockPrisma.customer.count.mockResolvedValue(2);

            const response = await request(app)
                .get('/customers')
                .query({ page: 1, size: 10 });

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('data');
            expect(response.body).toHaveProperty('pagination');
            expect(response.body.data).toHaveLength(2);
        });

        test('should filter by risk profile', async () => {
            mockPrisma.customer.findMany.mockResolvedValue([]);
            mockPrisma.customer.count.mockResolvedValue(0);

            const response = await request(app)
                .get('/customers')
                .query({ riskProfile: 'HIGH', page: 1, size: 10 });

            expect(response.status).toBe(200);
            expect(mockPrisma.customer.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        riskProfile: 'HIGH'
                    })
                })
            );
        });
    });
});
