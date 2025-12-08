const express = require('express');
const { PrismaClient } = require('@prisma/client');
const FraudDetectionService = require('../services/fraudDetectionService');
const { body, validationResult } = require('express-validator');

const router = express.Router();
const prisma = new PrismaClient();

creation
const validateTransaction = [
    body('customerId').isInt({ min: 1 }).withMessage('Valid customer ID is required'),
    body('amount').isFloat({ gt: 0 }).withMessage('Amount must be a positive number'),
    body('currency').optional().isString().isLength({ min: 3, max: 3 }),
    body('transactionDate').isISO8601().withMessage('Valid transaction date (ISO 8601) required'),
    body('destinationSuburb').optional().isString().trim(),
    body('destinationCity').optional().isString().trim(),
    body('description').optional().isString().trim()
];


router.post('/', validateTransaction, async (req, res) => {
    try {
        // Check for validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        
        const { 
            customerId, 
            amount, 
            currency = 'ZAR', 
            transactionDate, 
            destinationSuburb, 
            destinationCity, 
            description 
        } = req.body;
        
        // 1. Find the customer
        const customer = await prisma.customer.findUnique({
            where: { id: parseInt(customerId) }
        });
        
        if (!customer) {
            return res.status(404).json({ error: 'Customer not found' });
        }
        

        const fraudAnalysis = await FraudDetectionService.analyzeTransaction(
            { 
                amount: parseFloat(amount),
                destinationSuburb,
                transactionDate: new Date(transactionDate)
            },
            customer
        );
        
 record
        const transaction = await prisma.transaction.create({
            data: {
                customerId: parseInt(customerId),
                amount: parseFloat(amount),
                currency,
                transactionDate: new Date(transactionDate),
                destinationSuburb,
                destinationCity,
                description: description || 'Transaction',
                isSuspicious: fraudAnalysis.isSuspicious
            }
        });
        

        if (fraudAnalysis.isSuspicious) {
            await prisma.alert.create({
                data: {
                    customerId: parseInt(customerId),
                    transactionId: transaction.id,
                    triggeredRules: fraudAnalysis.triggeredRules,
                    reason: fraudAnalysis.reasons,
                    status: 'pending'
                }
            });
        }
        
  
        res.status(201).json({
            message: 'Transaction created successfully',
            transaction: {
                id: transaction.id,
                amount: transaction.amount,
                currency: transaction.currency,
                date: transaction.transactionDate,
                isSuspicious: transaction.isSuspicious
            },
            fraudAnalysis: fraudAnalysis
        });
        
    } catch (error) {
        console.error('Transaction creation error:', error);
        

        if (error.code === 'P2003') {
            return res.status(404).json({ error: 'Customer not found' });
        }
        
        res.status(500).json({ 
            error: 'Failed to create transaction',
            details: error.message 
        });
    }
});


router.get('/:id', async (req, res) => {
    try {
        const transactionId = parseInt(req.params.id);
        
        if (isNaN(transactionId)) {
            return res.status(400).json({ error: 'Invalid transaction ID' });
        }
        
        const transaction = await prisma.transaction.findUnique({
            where: { id: transactionId },
            include: {
                customer: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true
                    }
                }
            }
        });
        
        if (!transaction) {
            return res.status(404).json({ error: 'Transaction not found' });
        }
        
        res.json(transaction);
        
    } catch (error) {
        console.error('Error fetching transaction:', error);
        res.status(500).json({ error: 'Failed to fetch transaction' });
    }
});

module.exports = router;