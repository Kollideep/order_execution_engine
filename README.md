# Order Execution Engine

A high-performance order execution engine with DEX routing, WebSocket status updates, and concurrent order processing. Built with Node.js, TypeScript, Fastify, BullMQ, and PostgreSQL.

## Overview

This engine processes **market orders** with automatic DEX routing between Raydium and Meteora pools. It features:

- **DEX Routing**: Fetches quotes from both Raydium and Meteora, automatically routes to the best price
- **WebSocket Updates**: Real-time order status streaming (pending → routing → building → submitted → confirmed/failed)
- **Queue Management**: Processes up to 10 concurrent orders with exponential backoff retry logic
- **Mock Implementation**: Simulates realistic DEX responses and execution delays

### Why Market Orders?

Market orders provide immediate execution at current prices, making them ideal for demonstrating the core architecture. The same engine extends to **limit orders** (by adding price threshold checks before execution) and **sniper orders** (by adding token launch detection and pre-execution monitoring).

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    HTTP API (Fastify)                       │
│  POST /api/orders/execute  →  Returns orderId (202)         │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                  Order Queue (BullMQ)                        │
│  Manages up to 10 concurrent orders with retry logic         │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│              Order Processor (Worker)                        │
│  1. Fetch quotes from both DEXs (parallel)                   │
│  2. Select best DEX by price                                 │
│  3. Execute swap with slippage protection                    │
│  4. Emit status updates via WebSocket                        │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│         WebSocket (Real-time Status Updates)                 │
│  ws://localhost:3000/ws/orders/{orderId}                     │
└─────────────────────────────────────────────────────────────┘
```

## Tech Stack

- **Runtime**: Node.js 18+
- **Language**: TypeScript
- **API Framework**: Fastify with WebSocket support
- **Queue System**: BullMQ + Redis
- **Database**: PostgreSQL
- **Testing**: Jest
- **Logging**: Pino

## Prerequisites

- Node.js 18+
- PostgreSQL 12+
- Redis 6+
- npm or yarn

## Installation

1. **Clone the repository**
   ```bash
   git clone <repo-url>
   cd order_execution_engine
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Setup environment**
   ```bash
   cp .env.example .env
   # Edit .env with your database and Redis credentials
   ```

4. **Initialize database**
   ```bash
   npm run dev
   # Database tables will be created automatically on startup
   ```

## Running the Application

### Development Mode
```bash
npm run dev
```

### Production Build
```bash
npm run build
npm start
```

### Run Tests
```bash
npm test
npm run test:watch
npm run test:coverage
```

## API Endpoints

### 1. Submit Order
**POST** `/api/orders/execute`

Request:
```json
{
  "type": "market",
  "tokenIn": "SOL",
  "tokenOut": "USDC",
  "amountIn": 100,
  "slippage": 0.01,
  "userId": "user-123"
}
```

Response (202 Accepted):
```json
{
  "orderId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "pending"
}
```

### 2. Get Order Status
**GET** `/api/orders/{orderId}`

Response:
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "type": "market",
  "tokenIn": "SOL",
  "tokenOut": "USDC",
  "amountIn": 100,
  "slippage": 0.01,
  "userId": "user-123",
  "status": "confirmed",
  "selectedDex": "raydium",
  "executedPrice": 98.5,
  "txHash": "0x...",
  "retryCount": 0,
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:15Z"
}
```

### 3. Get User Orders
**GET** `/api/users/{userId}/orders?limit=50`

Response:
```json
{
  "userId": "user-123",
  "count": 5,
  "orders": [...]
}
```

### 4. Queue Statistics
**GET** `/api/queue/stats`

Response:
```json
{
  "active": 2,
  "waiting": 8,
  "completed": 145,
  "failed": 3
}
```

### 5. WebSocket - Order Updates
**WS** `/ws/orders/{orderId}`

Connect to receive real-time status updates:

```javascript
const ws = new WebSocket('ws://localhost:3000/ws/orders/550e8400-e29b-41d4-a716-446655440000');

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log(message);
  // {
  //   "type": "status_update",
  //   "payload": {
  //     "orderId": "550e8400-e29b-41d4-a716-446655440000",
  //     "status": "confirmed",
  //     "timestamp": "2024-01-15T10:30:15Z",
  //     "data": {
  //       "txHash": "0x...",
  //       "executedPrice": 98.5
  //     }
  //   }
  // }
};
```

## Order Lifecycle

```
pending
  ↓
routing (fetching quotes from Raydium & Meteora)
  ↓
building (creating transaction)
  ↓
submitted (sending to network)
  ↓
confirmed (success - includes txHash)
  ↓ (or)
failed (error - includes error message)
```

## DEX Routing Logic

1. **Quote Fetching**: Parallel requests to both DEXs (200ms each)
2. **Price Comparison**: Selects DEX with highest output amount
3. **Execution**: Routes order to selected DEX
4. **Slippage Protection**: Enforces user-specified slippage tolerance

Example routing decision:
```
Raydium: 98.5 USDC per SOL (0.3% fee)
Meteora: 98.2 USDC per SOL (0.2% fee)
→ Selected: Raydium (higher price)
```

## Queue Management

- **Max Concurrent Orders**: 10 (configurable)
- **Retry Strategy**: Exponential backoff (1s, 2s, 4s)
- **Max Retries**: 3 attempts
- **Timeout**: 30 seconds per order

## Configuration

Edit `.env` to customize:

```env
# Server
PORT=3000
LOG_LEVEL=info

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=order_execution
DB_USER=postgres
DB_PASSWORD=postgres

# Order Processing
MAX_CONCURRENT_ORDERS=10
ORDER_TIMEOUT_MS=30000
RETRY_MAX_ATTEMPTS=3
RETRY_BACKOFF_MS=1000

# DEX Simulation
DEX_QUOTE_DELAY_MS=200
DEX_EXECUTION_DELAY_MS=2500
```

## Testing

### Run All Tests
```bash
npm test
```

### Test Coverage
```bash
npm run test:coverage
```

### Test Files
- `src/__tests__/dexRouter.test.ts` - DEX routing logic
- `src/__tests__/orderProcessor.test.ts` - Queue and order processing

## Postman Collection

Import `postman_collection.json` to test all endpoints:

1. Health check
2. Submit market order
3. Submit limit order (for future extension)
4. Submit sniper order (for future extension)
5. Get order status
6. Get user orders
7. Queue statistics
8. WebSocket connection

## Performance Metrics

- **Quote Fetching**: ~200ms per DEX (parallel)
- **Order Processing**: ~3-4 seconds (including execution simulation)
- **Throughput**: 100+ orders/minute with 10 concurrent workers
- **WebSocket Latency**: <100ms for status updates

## Error Handling

Orders fail gracefully with:
- Error message stored in database
- Exponential backoff retries (up to 3 attempts)
- Failed status emitted via WebSocket
- Detailed logging for debugging

Example failure:
```json
{
  "status": "failed",
  "error": "DEX quote fetch timeout",
  "retryCount": 3
}
```

## Extending to Other Order Types

### Limit Orders
Add price threshold check before execution:
```typescript
if (bestQuote.price < order.minPrice) {
  // Wait and retry
} else {
  // Execute
}
```

### Sniper Orders
Add token launch detection:
```typescript
const isLaunched = await checkTokenLaunch(order.tokenOut);
if (isLaunched) {
  // Execute immediately
}
```

## Deployment

### Option 1: Railway.app (Recommended - Free Tier)

**Features**: Free PostgreSQL, Redis, and Node.js hosting

1. **Sign up** at [railway.app](https://railway.app)
2. **Create new project** and connect your GitHub repository
3. **Add services**:
   - PostgreSQL (free tier available)
   - Redis (free tier available)
4. **Configure environment variables** in Railway dashboard:
   ```
   NODE_ENV=production
   PORT=3000
   REDIS_HOST=${{REDIS_HOST}}
   REDIS_PORT=${{REDIS_PORT}}
   DB_HOST=${{POSTGRES_HOST}}
   DB_PORT=${{POSTGRES_PORT}}
   DB_NAME=${{POSTGRES_DB}}
   DB_USER=${{POSTGRES_USER}}
   DB_PASSWORD=${{POSTGRES_PASSWORD}}
   ```
5. **Deploy**: Push to GitHub, Railway auto-deploys
6. **Public URL**: Available in Railway dashboard (e.g., `https://order-engine-prod.up.railway.app`)

### Option 2: Render.com (Free Tier)

**Features**: Free Node.js hosting with PostgreSQL

1. **Sign up** at [render.com](https://render.com)
2. **Create new Web Service** from GitHub
3. **Configure**:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
4. **Add PostgreSQL** (free tier)
5. **Add Redis** via external service (e.g., Redis Cloud free tier)
6. **Public URL**: `https://your-service.onrender.com`

### Option 3: Heroku (Paid, but minimal cost)

**Features**: Simple deployment with CLI

1. **Install Heroku CLI**: `npm install -g heroku`
2. **Login**: `heroku login`
3. **Create app**: `heroku create order-execution-engine`
4. **Add PostgreSQL**: `heroku addons:create heroku-postgresql:hobby-dev`
5. **Add Redis**: `heroku addons:create heroku-redis:premium-0`
6. **Deploy**: 
   ```bash
   git push heroku main
   ```
7. **Public URL**: `https://order-execution-engine.herokuapp.com`

### Option 4: Docker (Self-hosted or Cloud)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

Build and run:
```bash
docker build -t order-execution-engine .
docker run -p 3000:3000 \
  -e DB_HOST=postgres \
  -e REDIS_HOST=redis \
  order-execution-engine
```

### Environment Setup (All Platforms)

1. **Database**: PostgreSQL 12+ (free tier available on most platforms)
2. **Cache**: Redis 6+ (free tier available on most platforms)
3. **Environment variables**: Configure in platform dashboard
4. **Build**: `npm run build`
5. **Start**: `npm start`

### Recommended: Railway.app Setup (Step-by-Step)

```bash
# 1. Push code to GitHub
git add .
git commit -m "Add deployment config"
git push origin main

# 2. Go to railway.app and create new project
# 3. Connect GitHub repository
# 4. Railway auto-detects Node.js and creates services
# 5. Add PostgreSQL and Redis from Railway marketplace
# 6. Environment variables auto-populated from services
# 7. Deploy happens automatically on push

# 8. Access your API
curl https://your-app.up.railway.app/health
```

### Public URL Format

After deployment, your API will be available at:
- **Railway**: `https://order-execution-engine-prod.up.railway.app`
- **Render**: `https://order-execution-engine.onrender.com`
- **Heroku**: `https://order-execution-engine.herokuapp.com`

### Testing Deployed API

```bash
# Health check
curl https://your-public-url/health

# Submit order
curl -X POST https://your-public-url/api/orders/execute \
  -H "Content-Type: application/json" \
  -d '{
    "type": "market",
    "tokenIn": "SOL",
    "tokenOut": "USDC",
    "amountIn": 100,
    "slippage": 0.01,
    "userId": "user-123"
  }'

# Get queue stats
curl https://your-public-url/api/queue/stats

# WebSocket connection
wscat -c wss://your-public-url/ws/orders/{orderId}
```

## Monitoring

Check queue health:
```bash
curl https://your-public-url/api/queue/stats
```

View logs:
```bash
# Development (pretty-printed)
npm run dev

# Production (JSON logs)
npm start
```

## License

MIT