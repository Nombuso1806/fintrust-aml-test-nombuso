const express = require('express');
const { query, validationResult } = require('express-validator');

const validateCustomerQuery = [
    query('riskProfile').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('size').optional().isInt({ min: 1, max: 100 }).toInt()
];

module.exports = (prisma) => {
    const router = express.Router();

    router.get('/', validateCustomerQuery, async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const { riskProfile, page = 1, size = 10 } = req.query;
            const skip = (page - 1) * size;

            const where = {};
            if (riskProfile) {
                where.riskProfile = riskProfile;
            }

            const [customers, total] = await Promise.all([
                prisma.customer.findMany({
                    where,
                    skip,
                    take: parseInt(size),
                    orderBy: { lastName: 'asc' }
                }),
                prisma.customer.count({ where })
            ]);

            res.status(200).json({
                data: customers,
                pagination: {
                    page: parseInt(page),
                    size: parseInt(size),
                    total,
                    pages: Math.ceil(total / size)
                }
            });
        } catch (error) {
            console.error('Error fetching customers:', error);
            res.status(500).json({ error: 'Failed to fetch customers' });
        }
    });

    return router;
};
