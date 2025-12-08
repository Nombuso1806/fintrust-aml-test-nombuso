const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class FraudDetectionService {
    

    static getHighRiskSuburbs() {
        return [
         
            { name: 'Diepsloot', city: 'Johannesburg', risk: 'Very High' },
            { name: 'Mitchells Plain', city: 'Cape Town', risk: 'Very High' },
            { name: 'Khayelitsha', city: 'Cape Town', risk: 'Very High' },
            { name: 'Nyanga', city: 'Cape Town', risk: 'Very High' },
            { name: 'Manenberg', city: 'Cape Town', risk: 'Very High' },
            { name: 'Orange Farm', city: 'Johannesburg', risk: 'Very High' },
            
          
            { name: 'Hillbrow', city: 'Johannesburg', risk: 'High' },
            { name: 'Sunnyside', city: 'Pretoria', risk: 'High' },
            { name: 'Alexandra', city: 'Johannesburg', risk: 'High' },
            { name: 'Mamelodi', city: 'Pretoria', risk: 'High' },
            { name: 'Tembisa', city: 'Ekurhuleni', risk: 'High' },
            { name: 'Soshanguve', city: 'Pretoria', risk: 'High' },
            { name: 'Umlazi', city: 'Durban', risk: 'High' },
            { name: 'Soweto', city: 'Johannesburg', risk: 'High' },
            { name: 'Mabopane', city: 'Pretoria', risk: 'High' },
            { name: 'Atteridgeville', city: 'Pretoria', risk: 'High' },
            { name: 'Tsakane', city: 'Ekurhuleni', risk: 'High' },
            { name: 'Katlehong', city: 'Ekurhuleni', risk: 'High' },
            { name: 'Thokoza', city: 'Ekurhuleni', risk: 'High' },
            { name: 'Vosloorus', city: 'Ekurhuleni', risk: 'High' },
            { name: 'Ivory Park', city: 'Johannesburg', risk: 'High' },
            { name: 'Daveyton', city: 'Ekurhuleni', risk: 'High' },
            
        
            { name: 'Chatsworth', city: 'Durban', risk: 'Medium-High' },
            { name: 'Phoenix', city: 'Durban', risk: 'Medium-High' },
            { name: 'Berea', city: 'Johannesburg', risk: 'Medium-High' }
        ];
    }
    

    static isHighRiskSuburb(suburbName) {
        if (!suburbName) return false;
        
        const suburbs = this.getHighRiskSuburbs();
        const normalizedSuburb = suburbName.toLowerCase().trim();
        
        return suburbs.some(suburb => 
            suburb.name.toLowerCase() === normalizedSuburb
        );
    }
checkYoungCustomerLargeTransaction(transaction, customer) {
        if (transaction.amount > 10000 && customer.age < 25) {
            return {
                rule: 'RULE_1',
                reason: `Large transaction (ZAR ${transaction.amount.toFixed(2)}) by young customer (age ${customer.age})`
            };
        }
        return null;
    }
    
checkNewCustomerLargeTransaction(transaction, customer) {
        const registrationDate = new Date(customer.registrationDate);
        const daysSinceRegistration = Math.floor((new Date() - registrationDate) / (1000 * 60 * 60 * 24));
        
        if (transaction.amount > 15000 && daysSinceRegistration < 30) {
            return {
                rule: 'RULE_2',
                reason: `Large transaction (ZAR ${transaction.amount.toFixed(2)}) by new customer (registered ${daysSinceRegistration} days ago)`
            };
        }
        return null;
    }
    
checkHighRiskSuburb(transaction) {
        if (!transaction.destinationSuburb) return null;
        
        if (this.isHighRiskSuburb(transaction.destinationSuburb)) {
            const suburbs = this.getHighRiskSuburbs();
            const suburbInfo = suburbs.find(s => 
                s.name.toLowerCase() === transaction.destinationSuburb.toLowerCase()
            );
            
            const riskLevel = suburbInfo ? suburbInfo.risk : 'High';
            
            return {
                rule: 'RULE_3',
                reason: `Transaction to ${riskLevel} risk suburb: ${transaction.destinationSuburb} (FIC Circular No: FIC/2024/231)`
            };
        }
        return null;
    }
    

    static checkRoundAmount(transaction) {
        if (transaction.amount <= 5000) return null;
        
        const amountStr = Math.floor(transaction.amount).toString();
        const lastThreeDigits = amountStr.slice(-3);
        const suspiciousPatterns = ['000', '500', '900', '950', '990', '999'];
        
        if (suspiciousPatterns.includes(lastThreeDigits)) {
            return {
                rule: 'RULE_4',
                reason: `Round amount pattern detected: ZAR ${transaction.amount.toFixed(2)} ends with ${lastThreeDigits}`
            };
        }
        return null;
    }
    
// totaling >20,000 ZAR
    static async checkTransactionVelocity(customerId, transactionDate, amount) {
        try {
            const twentyFourHoursAgo = new Date(transactionDate);
            twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);
            
            const twentyFourHoursLater = new Date(transactionDate);
            twentyFourHoursLater.setHours(twentyFourHoursLater.getHours() + 24);
            
            const recentTransactions = await prisma.transaction.findMany({
                where: {
                    customerId: customerId,
                    transactionDate: {
                        gte: twentyFourHoursAgo,
                        lte: twentyFourHoursLater
                    }
                },
                select: { 
                    amount: true,
                    transactionDate: true 
                }
            });
            
 
            const totalAmount = recentTransactions.reduce((sum, t) => sum + t.amount, 0) + amount;
            
            if (recentTransactions.length >= 3 && totalAmount > 20000) {
                return {
                    rule: 'RULE_5',
                    reason: `Velocity alert: ${recentTransactions.length + 1} transactions within 24-hour window totaling ZAR ${totalAmount.toFixed(2)}`
                };
            }
            return null;
        } catch (error) {
            console.error('Velocity rule error:', error);
            return null;
        }
    }
    
    // Main function to check all rules
    static async analyzeTransaction(transactionData, customer) {
        const triggeredAlerts = [];
        

        const rule1 = this.checkYoungCustomerLargeTransaction(transactionData, customer);
        if (rule1) triggeredAlerts.push(rule1);
        
        const rule2 = this.checkNewCustomerLargeTransaction(transactionData, customer);
        if (rule2) triggeredAlerts.push(rule2);
        
        const rule3 = this.checkHighRiskSuburb(transactionData);
        if (rule3) triggeredAlerts.push(rule3);
        
        const rule4 = this.checkRoundAmount(transactionData);
        if (rule4) triggeredAlerts.push(rule4);
        
        
        const rule5 = await this.checkTransactionVelocity(
            customer.id, 
            transactionData.transactionDate || new Date(),
            transactionData.amount
        );
        if (rule5) triggeredAlerts.push(rule5);
        
        return {
            isSuspicious: triggeredAlerts.length > 0,
            triggeredRules: triggeredAlerts.map(alert => alert.rule),
            reasons: triggeredAlerts.map(alert => alert.reason).join(' | ')
        };
    }
    
  
    static getAllHighRiskSuburbs() {
        return this.getHighRiskSuburbs();
    }
}

module.exports = FraudDetectionService;
