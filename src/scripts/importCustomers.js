const fs = require('fs');
const csv = require('csv-parser');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function calculateAge(birthDate) {
    const today = new Date();
    const dob = new Date(birthDate);
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
        age--;
    }
    return age;
}

async function importCustomers() {
    console.log(' Starting customer import...');
    

    const csvPath = '../data/customers.csv';
    if (!fs.existsSync(csvPath)) {
        console.error(' customers.csv not found at:', csvPath);
        console.log('Please make sure the file is in the data/ folder');
        return 0;
    }
    
    const customers = [];
    
    return new Promise((resolve, reject) => {
        fs.createReadStream(csvPath)
            .pipe(csv())
            .on('data', (row) => {
                try {
              
                    const age = calculateAge(row.date_of_birth.replace(/\//g, '-'));
                    
                    customers.push({
                        firstName: row.first_name,
                        lastName: row.last_name,
                        email: row.email || `noemail_${Date.now()}_${Math.random().toString(36).substr(2, 5)}@temp.com`,
                        age: age,
                        registrationDate: new Date(row.registered_date.replace(/\//g, '-'))
                    });
                } catch (error) {
                    console.log(' Skipping row:', row.first_name, row.last_name);
                }
            })
            .on('end', async () => {
                console.log(` Read ${customers.length} customers from CSV`);
                
                if (customers.length === 0) {
                    console.log(' No customers found in CSV');
                    resolve(0);
                    return;
                }
                
                try {
                   
                    let importedCount = 0;
                    const batchSize = 50;
                    
                    for (let i = 0; i < customers.length; i += batchSize) {
                        const batch = customers.slice(i, i + batchSize);
                        
                        const result = await prisma.customer.createMany({
                            data: batch,
                            skipDuplicates: true
                        });
                        
                        importedCount += result.count;
                        console.log(` Batch ${Math.floor(i/batchSize) + 1}: ${result.count} customers`);
                    }
                    
                    console.log(` IMPORT SUCCESS: ${importedCount} customers imported`);
                    resolve(importedCount);
                    
                } catch (error) {
                    console.error(' Database error:', error.message);
                    reject(error);
                }
            })
            .on('error', (error) => {
                console.error(' File error:', error.message);
                reject(error);
            });
    });
}

if (require.main === module) {
    importCustomers()
        .then(count => {
            console.log(` Finished: ${count} customers in database`);
            process.exit(0);
        })
        .catch(error => {
            console.error(' Failed:', error.message);
            process.exit(1);
        })
        .finally(async () => {
            await prisma.$disconnect();
        });
}

module.exports = { importCustomers };