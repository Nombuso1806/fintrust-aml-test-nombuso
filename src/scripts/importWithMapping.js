const fs = require('fs');
const csv = require('csv-parser');
const { PrismaClient } = require('@prisma/client');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

console.log(' IMPORT WITH CUSTOMER ID MAPPING\n');

async function importWithMapping() {
    try {
        console.log('Testing database connection...');
        await prisma.$connect();
        console.log(' Database connected\n');
        
        // STEP 1: Check CSV format
        console.log(' Checking CSV format...');
        
        // First, let's see what's in your customers CSV
        const customersSample = await new Promise((resolve) => {
            const rows = [];
            fs.createReadStream(path.join(__dirname, '../../../data/customers.csv'))
                .pipe(csv())
                .on('data', (row) => {
                    if (rows.length < 3) rows.push(row);
                })
                .on('end', () => resolve(rows));
        });
        
        console.log('Customers CSV sample (first row):', customersSample[0]);
        console.log('Customers CSV columns:', Object.keys(customersSample[0]));
        
        // Check transactions CSV
        const transactionsSample = await new Promise((resolve) => {
            const rows = [];
            fs.createReadStream(path.join(__dirname, '../../../data/transactions_2025.csv'))
                .pipe(csv({ separator: '\t' }))
                .on('data', (row) => {
                    if (rows.length < 3) rows.push(row);
                })
                .on('end', () => resolve(rows));
        });
        
        console.log('\nTransactions CSV sample (first row):', transactionsSample[0]);
        console.log('Transactions CSV columns:', Object.keys(transactionsSample[0]));
        console.log('First transaction customer_id:', transactionsSample[0].customer_id, '\n');
        
        // STEP 2: Import customers with their CSV IDs
        console.log('📋 Importing Customers with CSV IDs...');
        
        const customerIdMap = new Map(); // Maps CSV ID -> Database ID
        const customersData = [];
        
        const customers = await new Promise((resolve, reject) => {
            const results = [];
            fs.createReadStream(path.join(__dirname, '../../../data/customers.csv'))
                .pipe(csv())
                .on('data', (row) => {
                    try {
                        // Try to get the CSV customer ID - check different possible column names
                        let csvId;
                        if (row.id) csvId = parseInt(row.id);
                        else if (row.customer_id) csvId = parseInt(row.customer_id);
                        else if (row.customerId) csvId = parseInt(row.customerId);
                        else csvId = null;
                        
                        const customerData = {
                            firstName: row.first_name || row.firstName || 'Customer',
                            lastName: row.last_name || row.lastName || 'Unknown',
                            email: row.email || `customer${results.length}@example.com`,
                            age: parseInt(row.age) || 30,
                            registrationDate: new Date(row.registered_at || row.registration_date || row.created_at || new Date())
                        };
                        
                        results.push({
                            csvId: csvId,
                            data: customerData
                        });
                        
                    } catch (e) {
                        console.log(`Skipping customer row: ${e.message}`);
                    }
                })
                .on('end', () => resolve(results))
                .on('error', reject);
        });
        
        console.log(` Found ${customers.length} customers in CSV`);
        
        // Clear existing data
        console.log('Clearing existing data...');
        await prisma.transaction.deleteMany({});
        await prisma.customer.deleteMany({});
        
        // Insert customers and build ID mapping
        let customerIndex = 1;
        for (const customer of customers) {
            try {
                const dbCustomer = await prisma.customer.create({
                    data: customer.data
                });
                
                // Store mapping: CSV ID -> Database ID
                // If no CSV ID, use sequential numbering
                const effectiveCsvId = customer.csvId || customerIndex;
                customerIdMap.set(effectiveCsvId, dbCustomer.id);
                
                console.log(`   Database ID ${dbCustomer.id} <-> CSV ID ${effectiveCsvId}: ${customer.data.firstName} ${customer.data.lastName}`);
                customerIndex++;
                
            } catch (error) {
                console.log(`   Failed to create customer: ${error.message}`);
            }
        }
        
        console.log(` ${customers.length} customers imported`);
        console.log(`   Created ID mapping for ${customerIdMap.size} customers\n`);
        
        // STEP 3: Import transactions using the mapping
        console.log(' Importing Transactions with customer ID mapping...');
        
        const transactions = await new Promise((resolve, reject) => {
            const results = [];
            fs.createReadStream(path.join(__dirname, '../../../data/transactions_2025.csv'))
                .pipe(csv({ separator: '\t' }))
                .on('data', (row) => results.push(row))
                .on('end', () => resolve(results))
                .on('error', reject);
        });
        
        console.log(` Found ${transactions.length} transactions in CSV`);
        
        const USD_TO_ZAR = 18.0;
        let importedCount = 0;
        let skippedCount = 0;
        let mappedCount = 0;
        let unmappedCount = 0;
        
        // Process in batches
        for (let i = 0; i < transactions.length; i += 100) {
            const batch = transactions.slice(i, i + 100);
            const transactionData = [];
            
            for (const t of batch) {
                try {
                    const csvCustomerId = parseInt(t.customer_id);
                    
                    if (isNaN(csvCustomerId)) {
                        console.log(`   Skipping transaction: Invalid customer_id "${t.customer_id}"`);
                        skippedCount++;
                        continue;
                    }
                    
                    // Try to find the mapped database ID
                    let dbCustomerId;
                    if (customerIdMap.has(csvCustomerId)) {
                        dbCustomerId = customerIdMap.get(csvCustomerId);
                        mappedCount++;
                    } else {
                        // If no mapping found, use first customer as fallback
                        dbCustomerId = customerIdMap.values().next().value;
                        unmappedCount++;
                        console.log(`   Warning: CSV customer_id ${csvCustomerId} not found in mapping. Using database ID ${dbCustomerId} as fallback.`);
                    }
                    
                    // Parse date
                    let transactionDate;
                    if (t.transaction_date) {
                        if (t.transaction_date.includes('/')) {
                            const [day, month, year] = t.transaction_date.split('/');
                            transactionDate = new Date(`${year}-${month}-${day}`);
                        } else {
                            transactionDate = new Date(t.transaction_date);
                        }
                    } else {
                        transactionDate = new Date();
                    }
                    
                    transactionData.push({
                        customerId: dbCustomerId,
                        amount: parseFloat(t.amount_usd || 0) * USD_TO_ZAR,
                        currency: 'ZAR',
                        transactionDate: transactionDate,
                        destinationSuburb: t.destination_suburb || null,
                        destinationCity: t.destination_city || null,
                        description: t.description || `${t.transaction_type || 'TRANSACTION'}`
                    });
                    
                } catch (error) {
                    skippedCount++;
                }
            }
            
            if (transactionData.length > 0) {
                try {
                    const result = await prisma.transaction.createMany({
                        data: transactionData
                    });
                    importedCount += result.count;
                } catch (error) {
                    console.log(`   Batch ${Math.floor(i/100) + 1} failed: ${error.message}`);
                }
            }
            
            // Progress update
            if (i % 500 === 0 || i + 100 >= transactions.length) {
                console.log(`   Processed ${Math.min(i + 100, transactions.length)}/${transactions.length} transactions`);
            }
        }
        
        console.log(`\n IMPORT STATISTICS:`);
        console.log(`   Total transactions in CSV: ${transactions.length}`);
        console.log(`   Successfully imported: ${importedCount}`);
        console.log(`   Skipped: ${skippedCount}`);
        console.log(`   Mapped customer IDs: ${mappedCount}`);
        console.log(`   Unmapped (used fallback): ${unmappedCount}`);
        
        // STEP 4: Verify the import
        console.log('\n Verifying import...');
        
        const dbCustomerCount = await prisma.customer.count();
        const dbTransactionCount = await prisma.transaction.count();
        
        console.log(' FINAL COUNTS:');
        console.log(`   Customers in database: ${dbCustomerCount}`);
        console.log(`   Transactions in database: ${dbTransactionCount}`);
        
        // Show sample transactions with customer info
        console.log('\n📋 Sample transactions:');
        const sampleTransactions = await prisma.transaction.findMany({
            take: 5,
            include: {
                customer: {
                    select: {
                        firstName: true,
                        lastName: true,
                        email: true
                    }
                }
            },
            orderBy: { id: 'asc' }
        });
        
        sampleTransactions.forEach((t, i) => {
            console.log(`   ${i + 1}. ${t.customer.firstName} ${t.customer.lastName}: ZAR ${t.amount.toFixed(2)} - ${t.description}`);
        });
        
        await prisma.$disconnect();
        console.log('\n IMPORT COMPLETE! Ready for tests and API.');
        
    } catch (error) {
        console.error('\n ERROR:', error.message);
        console.error('Full error:', error);
        await prisma.$disconnect();
        process.exit(1);
    }
}

// Run the import
importWithMapping().catch(console.error);