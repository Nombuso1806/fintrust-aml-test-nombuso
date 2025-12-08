const fs = require('fs');
const csv = require('csv-parser');
const { PrismaClient } = require('@prisma/client');
const path = require('path');

// Load environment variables from root .env
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

// Initialize Prisma Client with error handling
let prisma;
try {
    prisma = new PrismaClient({
        log: ['error', 'warn'],
    });
    console.log(' Prisma Client initialized');
} catch (error) {
    console.error(' Prisma Client initialization failed:', error.message);
    console.log('Make sure you have:');
    console.log('1. Run "npx prisma generate"');
    console.log('2. Set DATABASE_URL in .env file');
    console.log('3. Database is running (docker-compose up -d)');
    process.exit(1);
}

const USD_TO_ZAR = 18.0;

function parseDate(dateStr) {
    return new Date(dateStr.replace(/\//g, '-'));
}

async function importTransactions() {
    console.log('Starting transactions import...');
    
    // Use correct path from your structure
    const csvPath = path.join(__dirname, '../../../data/transactions_2025.csv');
    console.log('Looking for CSV at:', csvPath);
    
    if (!fs.existsSync(csvPath)) {
        console.error('CSV not found at:', csvPath);
        console.log('Please ensure the data/ folder contains transactions_2025.csv');
        return 0;
    }
    
    const transactions = [];
    
    return new Promise((resolve, reject) => {
        fs.createReadStream(csvPath)
            .pipe(csv({ separator: '\t' }))
            .on('data', (row) => {
                try {
                    const amountZAR = parseFloat(row.amount_usd) * USD_TO_ZAR;
                    
                    transactions.push({
                        customerId: parseInt(row.customer_id),
                        amount: amountZAR,
                        currency: 'ZAR', // Always ZAR after conversion
                        transactionDate: parseDate(row.transaction_date),
                        destinationSuburb: row.destination_suburb || null,
                        destinationCity: row.destination_city || null,
                        description: `${row.transaction_type}: ${row.description || ''}`
                    });
                } catch (error) {
                    console.log('Skipping row with error:', error.message);
                }
            })
            .on('end', async () => {
                console.log(`Read ${transactions.length} transactions from CSV`);
                
                if (transactions.length === 0) {
                    console.log('No transactions to import');
                    resolve(0);
                    return;
                }
                
                try {
                    // Test connection
                    await prisma.$connect();
                    console.log('Database connected');
                    
                    // Import in batches
                    let importedCount = 0;
                    const batchSize = 50;
                    
                    for (let i = 0; i < transactions.length; i += batchSize) {
                        const batch = transactions.slice(i, i + batchSize);
                        
                        try {
                            const result = await prisma.transaction.createMany({
                                data: batch,
                                skipDuplicates: false
                            });
                            
                            importedCount += result.count;
                            console.log(`Batch ${Math.floor(i/batchSize) + 1}: ${result.count} transactions`);
                            
                            // Small delay
                            await new Promise(resolve => setTimeout(resolve, 50));
                        } catch (batchError) {
                            console.error(`Error in batch: ${batchError.message}`);
                            // Continue with next batch
                        }
                    }
                    
                    console.log(`✅ SUCCESS: ${importedCount} transactions imported`);
                    resolve(importedCount);
                    
                } catch (error) {
                    console.error('Database error:', error.message);
                    
                    if (error.message.includes('P2003')) {
                        console.log('\n⚠️ IMPORTANT: Customer IDs not found.');
                        console.log('Run customers import first: node src/scripts/importCustomers.js');
                    } else if (error.message.includes('P1001')) {
                        console.log('\n⚠️ Cannot connect to database.');
                        console.log('Start the database: docker-compose up -d');
                    }
                    
                    reject(error);
                }
            })
            .on('error', (error) => {
                console.error('File read error:', error);
                reject(error);
            });
    });
}

// Run if called directly
if (require.main === module) {
    importTransactions()
        .then(count => {
            console.log(`Total: ${count} transactions imported`);
            process.exit(0);
        })
        .catch(error => {
            console.error('Import failed:', error);
            process.exit(1);
        })
        .finally(async () => {
            if (prisma) {
                await prisma.$disconnect();
            }
        });
}

module.exports = { importTransactions };