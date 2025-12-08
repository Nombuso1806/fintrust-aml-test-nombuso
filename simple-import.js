const fs = require('fs');
const csv = require('csv-parser');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function importCustomers() {
    console.log('Starting import from: C:/Users/Nombuso/fintrust-aml-test-nombuso/data/customers.csv');
    
    const customers = [];
    
    return new Promise((resolve, reject) => {
        fs.createReadStream('C:/Users/Nombuso/fintrust-aml-test-nombuso/data/customers.csv')
            .pipe(csv())
            .on('data', (row) => {
                try {
                    // Calculate age from date_of_birth
                    const birthDate = new Date(row.date_of_birth.replace(/\//g, '-'));
                    const today = new Date();
                    let age = today.getFullYear() - birthDate.getFullYear();
                    
                    customers.push({
                        firstName: row.first_name,
                        lastName: row.last_name,
                        email: row.email || `noemail_${Date.now()}@placeholder.com`,
                        age: age,
                        registrationDate: new Date(row.registered_date.replace(/\//g, '-'))
                    });
                } catch (e) {
                    console.log('Skipping row:', row);
                }
            })
            .on('end', async () => {
                console.log(`Found ${customers.length} customers`);
                
                try {
                    const result = await prisma.customer.createMany({
                        data: customers,
                        skipDuplicates: true
                    });
                    
                    console.log(`✅ Imported ${result.count} customers`);
                    resolve(result.count);
                } catch (error) {
                    console.error('Import error:', error.message);
                    reject(error);
                }
            });
    });
}

importCustomers()
    .then(() => {
        console.log('Done!');
        process.exit(0);
    })
    .catch(error => {
        console.error('Failed:', error);
        process.exit(1);
    });