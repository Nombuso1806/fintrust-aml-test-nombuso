const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Import routes
const alertsRouter = require('./routes/alerts');
const customersRouter = require('./routes/customers');
const transactionsRouter = require('./routes/transactions');

// Use routes
app.use('/alerts', alertsRouter);
app.use('/customers', customersRouter);
app.use('/transactions', transactionsRouter);

// Health check
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK' });
});

// Export the app without starting the server
module.exports = app;

// Only start the server if this file is run directly
if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on port ${PORT}`);
    });
}
