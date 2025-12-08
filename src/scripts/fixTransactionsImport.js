const fs = require('fs');
const csv = require('csv-parser');
const { PrismaClient } = require('@prisma/client');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

console.log(' FIXED TRANSACTIONS IMPORT\n');

async function fixedImport() {
    try {
        await prisma.$connect();
        console.log(' Database connected\n');
        
        // 1. First, let's manually read and fix the transactions CSV
        console.log(' Reading and fixing transactions CSV...');
        const transactionsPath = path.join(__dirname, '../../../data/transactions_2025.csv');
        
        // Read the file as text first to see the format
        const fileContent = fs.readFileSync(transactionsPath, 'utf8');
        const lines = fileContent.split('\n');
        
        console.log('First 3 lines of CSV:');
        lines.slice(0, 3).forEach((line, i) => {
            console.log(`  Line ${i + 1}: ${line}`);
        });
        
        console.log('\n Detected CSV structure...');
        
        // Check if it's comma-separated or tab-separated
        const firstLine = lines[0];
        const tabCount = (firstLine.match(/\t/g) || []).length;
        const commaCount = (firstLine.match(/,/g) || []).length;
        
        console.log(`  Tab separators in first line: ${tabCount}`);
        console.log(`  Comma separators in first line: ${commaCount}`);
        console.log(`  Likely separator: ${commaCount > tabCount ? 'Comma' : 'Tab'}`);
        
        // 2. Parse the CSV correctly
        console.log('\n📋 Parsing transactions...');
        
        const transactions = await new Promise((resolve, reject) => {
            const results = [];
            
            // Try different parsers
            const separator = commaCount > tabCount ? ',' : '\t';
            console.log(`  Using separator: "${separator === ',' ? 'Comma' : 'Tab'}"`);
            
            fs.createReadStream(transactionsPath)
                .pipe(csv({ separator: separator }))
                .on('data', (row) => {
                    // Log first few rows to debug
                    if (results.length < 3) {
                        console.log(`  Sample row ${results.length + 1}:`, row);
                        console.log(`  Row keys:`, Object.keys(row));
                    }
                    
                    results.push(row);
                })
                .on('end', () => {
                    console.log(`  Total rows parsed: ${results.length}`);
                    resolve(results);
                })
                .on('error', reject);
        });
        
        // 3. Check what columns we have
        console.log('\n Available columns in transactions:');
        if (transactions.length > 0) {
            const firstRow = transactions[0];
            console.log('  Column names:', Object.keys(firstRow));
            
            // Check if we have concatenated data
            const firstKey = Object.keys(firstRow)[0];
            if (firstKey.includes(',')) {
                console.log('\n WARNING: Data appears to be concatenated in one column!');
                console.log('  First key:', firstKey);
                console.log('  First value:', firstRow[firstKey]);
            }
        }
        
        // 4. Manual parsing if CSV is malformed
        if (transactions.length > 0 && Object.keys(transactions[0]).length === 1) {
            console.log('\n🔧 Manual parsing needed - data is in single column');
            
            const parsedTransactions = [];
            const expectedColumns = [
                'id', 'customer_id', 'transaction_date', 'amount_usd', 'currency',
                'destination_suburb', 'destination_city', 'transaction_type',
                'description', 'reference_number'
            ];
            
            for (const row of transactions) {
                const singleColumn = Object.values(row)[0];
                if (singleColumn && typeof singleColumn === 'string') {
                    const parts = singleColumn.split(',');
                    
                    if (parts.length >= expectedColumns.length) {
                        const transaction = {};
                        expectedColumns.forEach((col, index) => {
                            transaction[col] = parts[index] || '';
                        });
                        parsedTransactions.push(transaction);
                    }
                }
            }
            
            console.log(`  Manually parsed: ${parsedTransactions.length} transactions`);
            
            // Use the manually parsed data
            await processTransactions(parsedTransactions);
            
        } else {
            // Use normally parsed data
            await processTransactions(transactions);
        }
        
        await prisma.$disconnect();
        
    } catch (error) {
        console.error('\n ERROR:', error.message);
        await prisma.$disconnect();
        process.exit(1);
    }
}

async function processTransactions(transactions) {
    console.log('\n Processing transactions...');
    
    // Get all customers for mapping
    const customers = await prisma.customer.findMany({
        select: { id: true }
    });
    const customerIds = customers.map(c => c.id);
    
    if (customerIds.length === 0) {
        console.log(' No customers found in database!');
        return;
    }
    
    console.log(`  Available customer IDs: ${customerIds.slice(0, 10).join(', ')}...`);
    
    const USD_TO_ZAR = 18.0;
    let successCount = 0;
    let errorCount = 0;
    
    for (let i = 0; i < transactions.length; i++) {
        const t = transactions[i];
        
        try {
            // Extract customer_id from various possible field names
            let customerId;
            
            if (t.customer_id !== undefined) {
                customerId = parseInt(t.customer_id);
            } else if (t['customer_id'] !== undefined) {
                customerId = parseInt(t['customer_id']);
            } else if (t['customer id'] !== undefined) {
                customerId = parseInt(t['customer id']);
            }
            
            if (isNaN(customerId)) {
                console.log(`  Row ${i + 1}: No valid customer_id found. Using first customer as fallback.`);
                customerId = customerIds[0];
            }
            
            // Ensure customerId is valid
            const validCustomerId = customerIds.includes(customerId) 
                ? customerId 
                : customerIds[customerId % customerIds.length];
            
            // Parse amount
            let amount = 0;
            if (t.amount_usd !== undefined) {
                amount = parseFloat(t.amount_usd) * USD_TO_ZAR;
            } else if (t.amount !== undefined) {
                amount = parseFloat(t.amount);
            }
            
            // Parse date
            let transactionDate = new Date();
            if (t.transaction_date) {
                // Handle "2025/01/01 08:42" format
                const dateStr = t.transaction_date.replace(/\//g, '-');
                transactionDate = new Date(dateStr);
            }
            
            // Create transaction
            await prisma.transaction.create({
                data: {
                    customerId: validCustomerId,
                    amount: amount,
                    currency: 'ZAR',
                    transactionDate: transactionDate,
                    destinationSuburb: t.destination_suburb || t.destinationSuburb || null,
                    destinationCity: t.destination_city || t.destinationCity || null,
                    description: t.description || 'Transaction'
                }
            });
            
            successCount++;
            
            if (successCount % 500 === 0) {
                console.log(`  Processed ${successCount}/${transactions.length} transactions`);
            }
            
        } catch (error) {
            errorCount++;
            if (errorCount < 5) { // Only show first few errors
                console.log(`  Error on row ${i + 1}: ${error.message}`);
            }
        }
    }
    
    console.log('\n IMPORT RESULTS:');
    console.log(`  Successfully imported: ${successCount}`);
    console.log(`  Errors: ${errorCount}`);
    console.log(`  Total in database: ${await prisma.transaction.count()} transactions`);
}

// Run the import
fixedImport().catch(console.error);