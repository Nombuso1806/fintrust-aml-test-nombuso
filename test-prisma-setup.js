const path = require('path');
const fs = require('fs');

console.log(' Prisma Setup Diagnostic');
console.log('==========================\n');

// 1. Check .env file
const envPath = path.join(__dirname, '.env');
console.log('1. Checking .env file:');
console.log(`   Path: ${envPath}`);
console.log(`   Exists: ${fs.existsSync(envPath) ? ' YES' : ' NO'}`);

if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    console.log(`   Content: ${envContent}`);
    
    if (!envContent.includes('DATABASE_URL')) {
        console.log('    DATABASE_URL not found in .env');
    }
}

// 2. Check Prisma schema
const prismaDir = path.join(__dirname, 'prisma');
const schemaPath = path.join(prismaDir, 'schema.prisma');
console.log('\n2. Checking Prisma schema:');
console.log(`   Path: ${schemaPath}`);
console.log(`   Exists: ${fs.existsSync(schemaPath) ? ' YES' : ' NO'}`);

// 3. Check node_modules
console.log('\n3. Checking dependencies:');
try {
    const packageJson = require('./package.json');
    console.log('    package.json found');
    
    const hasPrisma = packageJson.dependencies && packageJson.dependencies['@prisma/client'];
    console.log(`   @prisma/client installed: ${hasPrisma ? ' YES' : ' NO'}`);
} catch (e) {
    console.log('    package.json not found or invalid');
}

console.log('\n4. Simple Prisma test:');
try {
    // Minimal test without loading .env
    const { PrismaClient } = require('@prisma/client');
    console.log('    @prisma/client module loaded');
    
    // Try to create client with minimal config
    const prisma = new PrismaClient({
        log: ['error'],
    });
    console.log('    PrismaClient created successfully');
    
    prisma.$connect()
        .then(() => {
            console.log('    Database connection successful');
            process.exit(0);
        })
        .catch(err => {
            console.log('    Database connection failed:', err.message);
            process.exit(1);
        });
} catch (error) {
    console.log('    Error:', error.message);
    process.exit(1);
}