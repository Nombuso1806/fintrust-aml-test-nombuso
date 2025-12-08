# AML/Fraud Detection Backend API

## Endpoints

### Health Check
- `GET /health` - Returns API status

### Customers
- `GET /customers` - Get paginated customers
  - Query params: `page`, `size`, `riskProfile`
  
### Transactions
- `GET /transactions` - Get paginated transactions
- `POST /transactions` - Create new transaction (triggers fraud detection)

### Alerts
- `GET /alerts` - Get suspicious activity alerts
  - Query params: `page`, `size`, `status`

## Fraud Detection Rules
1. **Rule 1**: Amount > 10,000 ZAR and customer age < 25
2. **Rule 2**: Amount > 15,000 ZAR and customer registered < 30 days ago
3. **Rule 3**: >5 transactions in 24 hours totaling >20,000 ZAR
4. **Rule 4**: Transaction amount > 50,000 ZAR

## Setup
1. `npm install`
2. Configure `.env` file
3. `npx prisma migrate dev`
4. `npm run dev`

## Testing
- `npm test` - Run tests
- `npm run test:coverage` - Run tests with coverage report
