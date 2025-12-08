const express = require('express');
const { query, validationResult } = require('express-validator');

const validateAlertQuery = [
    query('status').optional().isIn(['pending', 'reviewed', 'resolved', 'false_positive']),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('size').optional().isInt({ min: 1, max: 100 }).toInt()
];

// Export a function that creates the router with Prisma
module.exports = (prisma) => {
    const router = express.Router();

    router.get('/', validateAlertQuery, async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const { status, page = 1, size = 10 } = req.query;
            const skip = (page - 1) * size;

            const where = {};
            if (status) {
                where.status = status;
            }

            const [alerts, total] = await Promise.all([
                prisma.suspiciousActivityAlert.findMany({
                    where,
                    skip,
                    take: parseInt(size),
                    orderBy: { createdAt: 'desc' },
                    include: {
                        transaction: true,
                        customer: true
                    }
                }),
                prisma.suspiciousActivityAlert.count({ where })
            ]);

            res.status(200).json({
                data: alerts,
                pagination: {
                    page: parseInt(page),
                    size: parseInt(size),
                    total,
                    pages: Math.ceil(total / size)
                }
            });
        } catch (error) {
            console.error('Error fetching alerts:', error);
            res.status(500).json({ error: 'Failed to fetch alerts' });
        }
    });

    return router;
};
