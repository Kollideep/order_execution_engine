# Quick Start Guide

## 1. Prerequisites

Ensure you have:
- Node.js 18+
- PostgreSQL running on localhost:5432
- Redis running on localhost:6379

## 2. Setup

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your database credentials (optional if using defaults)
```

## 3. Start the Server

```bash
npm run dev
```

You should see:
```
[INFO] Database initialized successfully
[INFO] Redis connected
[INFO] Server running at http://0.0.0.0:3000
```

## 4. Submit Your First Order

### Using cURL

```bash
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{
    "type": "market",
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 100,
    "slippage": 0.01,
    "userId": "user-001"
  }'
```

Response:
```json
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

### Using JavaScript

```javascript
const orderId = '550e8400-e29b-41d4-a716-446655440000';

// Connect to WebSocket for real-time updates
const ws = new WebSocket(`ws://localhost:3000/ws/orders/${orderId}`);

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log('Order Status:', message.payload.status);
  
  if (message.payload.status === 'confirmed') {
    console.log('✓ Order confirmed!');
    console.log('TxHash:', message.payload.data.txHash);
    console.log('Executed Price:', message.payload.data.executedPrice);
  }
};

ws.onerror = (error) => {
  console.error('WebSocket error:', error);
};
```

## 5. Monitor Queue

```bash
curl http://localhost:3000/api/queue/stats
```

Response:
```json
{
  "active": 1,
  "waiting": 0,
  "completed": 5,
  "failed": 0
}
```

## 6. Run Tests

```bash
npm test
```

## 7. Submit Multiple Orders

```bash
# Order 1
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{"type":"market","tokenIn":"SOL","tokenOut":"USDC","amountIn":100,"slippage":0.01,"userId":"user-001"}'

# Order 2
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{"type":"market","tokenIn":"ETH","tokenOut":"USDC","amountIn":50,"slippage":0.02,"userId":"user-002"}'

# Order 3
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{"type":"market","tokenIn":"SOL","tokenOut":"USDT","amountIn":200,"slippage":0.015,"userId":"user-003"}'
```

## 8. Check Order Status

```bash
curl http://localhost:3000/api/orders/{orderId}
```

## 9. Get User Orders

```bash
curl http://localhost:3000/api/users/user-001/orders?limit=10
```

## Troubleshooting

### "Connection refused" on Redis
```bash
# Start Redis (macOS with Homebrew)
brew services start redis

# Or Docker
docker run -d -p 6379:6379 redis:latest
```

### "Connection refused" on PostgreSQL
```bash
# Start PostgreSQL (macOS with Homebrew)
brew services start postgresql

# Or Docker
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:latest
```

### Database errors
```bash
# Reset database
psql -U postgres -c "DROP DATABASE IF EXISTS order_execution;"
psql -U postgres -c "CREATE DATABASE order_execution;"

# Restart server
npm run dev
```

## Next Steps

- Import `postman_collection.json` into Postman for easier testing
- Check `src/__tests__/` for unit tests
- Read README.md for full documentation
