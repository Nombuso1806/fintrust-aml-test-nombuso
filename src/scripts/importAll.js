const fs = require('fs');
const csv = require('csv-parser');
const { PrismaClient } = require('@prisma/client');
const path = require('path');


require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

console.log('Starting Data Import Process');
console.log('=============================\n');


const dataDir = path.join(__dirname, '../../../data');
const customersPath = path.join(dataDir, 'customers.csv');
const transactionsPath = path.join(dataDir, 'transactions_2025.csv');


if (!fs.existsSync(customersPath)) {
    console.error(` customers.csv not found at: ${customersPath}`);
    console.log('Please make sure your CSV file is in the data/ folder');
    process.exit(1);
}

if (!fs.existsSync(transactionsPath)) {
    console.error(` transactions_2025.csv not found at: ${transactionsPath}`);
    console.log('Please make sure your CSV file is in the data/ folder');
    process.exit(1);
}

console.log(' Found both CSV files');
console.log(`   Customers: ${customersPath}`);
console.log(`   Transactions: ${transactionsPath}\n`);

async function importCustomers() {
    console.log(' Importing Customers...');
    
    return new Promise((resolve, reject) => {
        const customers = [];
        
        fs.createReadStream(customersPath)
            .pipe(csv())
            .on('data', (row) => {
                try {
                    // FIXED: Use registrationDate (not registeredAt)
                    const customer = {
                        firstName: row.first_name || row.firstName || 'Customer',
                        lastName: row.last_name || row.lastName || 'Unknown',
                        email: row.email || `${row.first_name || 'customer'}.${row.last_name || 'unknown'}@example.com`.toLowerCase(),
                        age: parseInt(row.age) || 30,
                        registrationDate: new Date(row.registered_at || row.registration_date || row.created_at || new Date()) // ← FIXED
                    };
                    
                    customers.push(customer);
                } catch (error) {
                    console.log(` Skipping customer row: ${error.message}`);
                }
            })
            .on('end', async () => {
                console.log(` Read ${customers.length} customers from CSV`);
                
                if (customers.length === 0) {
                    console.log('No customers to import');
                    resolve(0);
                    return;
                }
                
                try {
                    // Clear existing data
                    console.log('Clearing existing customers...');
                    await prisma.transaction.deleteMany({});
                    await prisma.customer.deleteMany({});
                    
                    // Import in batches
                    let importedCount = 0;
                    const batchSize = 50;
                    
                    for (let i = 0; i < customers.length; i += batchSize) {
                        const batch = customers.slice(i, i + batchSize);
                        
                        try {
                            const result = await prisma.customer.createMany({
                                data: batch,
                                skipDuplicates: true
                            });
                            
                            importedCount += result.count;
                            console.log(`   Batch ${Math.floor(i/batchSize) + 1}: ${result.count} customers added`);
                            
                            // Small delay to avoid overwhelming database
                            await new Promise(resolve => setTimeout(resolve, 100));
                        } catch (batchError) {
                            console.error(`    Error in batch: ${batchError.message}`);
                            // Continue with next batch
                        }
                    }
                    
                    console.log(` Customers imported: ${importedCount}`);
                    resolve(importedCount);
                    
                } catch (error) {
                    console.error(' Error importing customers:', error.message);
                    reject(error);
                }
            })
            .on('error', (error) => {
                console.error(' File read error:', error.message);
                reject(error);
            });
    });
}

async function importTransactions() {
    console.log('\n Importing Transactions...');
    const USD_TO_ZAR = 18.0;
    
    return new Promise((resolve, reject) => {
        const transactions = [];
        
        fs.createReadStream(transactionsPath)
            .pipe(csv({ separator: '\t' })) 
            .on('data', (row) => {
                try {
                    // Convert USD to ZAR
                    const amountZAR = parseFloat(row.amount_usd) * USD_TO_ZAR;
                    
                    // Parse date
                    let transactionDate;
                    if (row.transaction_date) {
                        // Handle different date formats
                        if (row.transaction_date.includes('/')) {
                            const [day, month, year] = row.transaction_date.split('/');
                            transactionDate = new Date(`${year}-${month}-${day}`);
                        } else {
                            transactionDate = new Date(row.transaction_date);
                        }
                    } else {
                        transactionDate = new Date();
                    }
                    
                    transactions.push({
                        customerId: parseInt(row.customer_id),
                        amount: amountZAR,
                        currency: 'ZAR',
                        transactionDate: transactionDate,
                        destinationSuburb: row.destination_suburb || null,
                        destinationCity: row.destination_city || null,
                        description: `${row.transaction_type || 'TRANSACTION'}: ${row.description || ''}`
                    });
                } catch (error) {
                    console.log(` Skipping transaction row: ${error.message}`);
                }
            })
            .on('end', async () => {
                console.log(` Read ${transactions.length} transactions from CSV`);
                
                if (transactions.length === 0) {
                    console.log('No transactions to import');
                    resolve(0);
                    return;
                }
                
                try {
                    // Get all existing customer IDs
                    const existingCustomers = await prisma.customer.findMany({
                        select: { id: true }
                    });
                    const existingCustomerIds = new Set(existingCustomers.map(c => c.id));
                    
                    // Filter transactions for existing customers only
                    const validTransactions = transactions.filter(t => existingCustomerIds.has(t.customerId));
                    console.log(`   Valid transactions (customers exist): ${validTransactions.length}/${transactions.length}`);
                    
                    // Import in batches
                    let importedCount = 0;
                    const batchSize = 100;
                    
                    for (let i = 0; i < validTransactions.length; i += batchSize) {
                        const batch = validTransactions.slice(i, i + batchSize);
                        
                        try {
                            const result = await prisma.transaction.createMany({
                                data: batch
                            });
                            
                            importedCount += result.count;
                            console.log(`   Batch ${Math.floor(i/batchSize) + 1}: ${result.count} transactions added`);
                            
                            // Small delay
                            await new Promise(resolve => setTimeout(resolve, 50));
                        } catch (batchError) {
                            console.error(`    Error in batch: ${batchError.message}`);
                            // Continue with next batch
                        }
                    }
                    
                    console.log(` Transactions imported: ${importedCount}`);
                    resolve(importedCount);
                    
                } catch (error) {
                    console.error(' Error importing transactions:', error.message);
                    reject(error);
                }
            })
            .on('error', (error) => {
                console.error(' File read error:', error.message);
                reject(error);
            });
    });
}

async function main() {
    try {
        // Test database connection
        console.log('Testing database connection...');
        await prisma.$connect();
        console.log(' Database connected successfully\n');
        
        // Import customers first
        const customerCount = await importCustomers();
        
        // Import transactions
        const transactionCount = await importTransactions();
        
        console.log('\n DATA IMPORT COMPLETE!');
        console.log('========================');
        console.log(` Customers: ${customerCount}`);
        console.log(` Transactions: ${transactionCount}`);
        console.log('\n Ready to run tests and start the API!');
        
        // Close database connection
        await prisma.$disconnect();
        
    } catch (error) {
        console.error('\n IMPORT FAILED:', error.message);
        
        if (error.message.includes('P1001')) {
            console.log('\n Cannot connect to database.');
            console.log('Make sure the database is running:');
            console.log('1. Open a new terminal');
            console.log('2. Run: docker-compose up -d');
            console.log('3. Wait for database to start, then try again');
        }
        
        process.exit(1);
    }
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = { importCustomers, importTransactions };