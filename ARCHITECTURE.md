# Architecture Documentation

## System Overview

The Order Execution Engine is a production-grade system for processing cryptocurrency orders with automatic DEX routing. It uses a queue-based architecture to handle concurrent orders with real-time WebSocket updates.

## Core Components

### 1. API Layer (Fastify)
- **File**: `src/api/routes.ts`, `src/api/websocket.ts`
- **Responsibilities**:
  - HTTP endpoint for order submission
  - WebSocket connection for real-time updates
  - Queue statistics endpoint
  - Order status retrieval

**Key Endpoints**:
```
POST   /api/orders/execute          - Submit order
GET    /api/orders/{orderId}        - Get order status
GET    /api/users/{userId}/orders   - Get user orders
GET    /api/queue/stats             - Queue statistics
WS     /ws/orders/{orderId}         - Real-time updates
```

### 2. Order Queue (BullMQ + Redis)
- **File**: `src/services/orderProcessor.ts`
- **Responsibilities**:
  - Queue management for concurrent orders
  - Job scheduling and retry logic
  - Worker pool management
  - Status callback routing

**Features**:
- Max 10 concurrent workers (configurable)
- Exponential backoff retry (1s, 2s, 4s)
- Max 3 retry attempts
- 30-second timeout per order

### 3. DEX Router
- **File**: `src/services/dexRouter.ts`
- **Responsibilities**:
  - Fetch quotes from Raydium and Meteora
  - Compare prices and select best DEX
  - Execute swaps with slippage protection
  - Mock implementation with realistic delays

**Routing Logic**:
```
1. Parallel quote requests (200ms each)
2. Price comparison (highest output wins)
3. Slippage validation
4. Swap execution (2.5-4s simulation)
```

### 4. Database Layer (PostgreSQL)
- **File**: `src/services/database.ts`
- **Responsibilities**:
  - Order persistence
  - Status tracking
  - User order history
  - Transaction audit trail

**Schema**:
```sql
orders (
  id VARCHAR(36) PRIMARY KEY,
  type VARCHAR(20),
  token_in VARCHAR(255),
  token_out VARCHAR(255),
  amount_in NUMERIC,
  min_amount_out NUMERIC,
  slippage NUMERIC,
  user_id VARCHAR(255),
  status VARCHAR(20),
  selected_dex VARCHAR(20),
  executed_price NUMERIC,
  tx_hash VARCHAR(255),
  error TEXT,
  retry_count INTEGER,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)
```

### 5. Logging (Pino)
- **File**: `src/services/logger.ts`
- **Features**:
  - Structured logging
  - Development pretty-printing
  - Production JSON output
  - Configurable log levels

## Data Flow

### Order Submission Flow

```
1. Client submits order via POST /api/orders/execute
   ↓
2. API validates request
   ↓
3. Order created in database with "pending" status
   ↓
4. Order added to BullMQ queue
   ↓
5. API returns 202 Accepted with orderId
   ↓
6. Client connects to WebSocket /ws/orders/{orderId}
```

### Order Processing Flow

```
1. Worker picks order from queue
   ↓
2. Status: pending → emit via WebSocket
   ↓
3. Status: routing → fetch quotes from both DEXs (parallel)
   ↓
4. Select best DEX by price
   ↓
5. Status: building → prepare transaction
   ↓
6. Status: submitted → execute swap
   ↓
7. Status: confirmed → emit txHash and price
   ↓ (or)
8. Status: failed → emit error, retry if attempts < 3
```

### WebSocket Message Format

```json
{
  "type": "status_update",
  "payload": {
    "orderId": "550e8400-e29b-41d4-a716-446655440000",
    "status": "confirmed",
    "timestamp": "2024-01-15T10:30:15Z",
    "data": {
      "selectedDex": "raydium",
      "txHash": "0x...",
      "executedPrice": 98.5
    }
  }
}
```

## Concurrency Model

### Queue Processing

```
┌─────────────────────────────────────────┐
│         Order Queue (Redis)              │
│  [Order1] [Order2] [Order3] ... [Order N]│
└─────────────────────────────────────────┘
           ↓
┌─────────────────────────────────────────┐
│      Worker Pool (BullMQ)                │
│  [Worker1] [Worker2] ... [Worker10]      │
│  Processing up to 10 orders concurrently │
└─────────────────────────────────────────┘
```

### Parallel DEX Quotes

```
Order Processing
    ↓
┌─────────────────────────────────────────┐
│   Fetch Quotes (Parallel)                │
│   ├─ Raydium: 200ms                      │
│   └─ Meteora: 200ms                      │
│   Total: ~200ms (not 400ms)              │
└─────────────────────────────────────────┘
    ↓
Select Best Price
    ↓
Execute Swap
```

## Error Handling & Retry Logic

### Retry Strategy

```
Attempt 1: Immediate
    ↓ (if failed)
Attempt 2: Wait 1s, retry
    ↓ (if failed)
Attempt 3: Wait 2s, retry
    ↓ (if failed)
Mark as Failed: Store error, emit failed status
```

### Error Scenarios

1. **Quote Fetch Timeout**: Retry with backoff
2. **Slippage Exceeded**: Fail immediately (no retry)
3. **Network Error**: Retry with backoff
4. **Invalid Order**: Fail immediately (no retry)

## Performance Characteristics

### Throughput
- **Single Worker**: ~20 orders/minute
- **10 Workers**: 100-200 orders/minute
- **Bottleneck**: DEX execution simulation (2.5-4s per order)

### Latency
- **Order Submission**: <100ms
- **Quote Fetching**: ~200ms
- **Total Processing**: 3-4 seconds
- **WebSocket Update**: <100ms

### Resource Usage
- **Memory**: ~50MB base + 5MB per active order
- **Redis**: ~1KB per order in queue
- **PostgreSQL**: ~500B per order record

## Scalability Considerations

### Horizontal Scaling

To handle more orders, deploy multiple instances:

```
┌──────────────────────────────────────────┐
│         Shared Redis (Queue)              │
│         Shared PostgreSQL (DB)            │
└──────────────────────────────────────────┘
    ↓           ↓           ↓
┌────────┐ ┌────────┐ ┌────────┐
│Instance│ │Instance│ │Instance│
│   1    │ │   2    │ │   3    │
│10 jobs │ │10 jobs │ │10 jobs │
└────────┘ └────────┘ └────────┘
```

### Vertical Scaling

Increase `MAX_CONCURRENT_ORDERS` in `.env`:

```env
MAX_CONCURRENT_ORDERS=50  # Handle 50 concurrent orders per instance
```

## Security Considerations

### Input Validation
- Order type validation (market/limit/sniper)
- Slippage bounds (0-1)
- Amount validation (positive numbers)
- User ID validation

### Data Protection
- Order history per user
- No sensitive data in logs
- Transaction hashes only after confirmation

### Rate Limiting (Future Enhancement)
- Per-user order rate limit
- Per-IP connection limit
- Queue backpressure handling

## Testing Strategy

### Unit Tests
- `dexRouter.test.ts`: DEX routing logic
- `orderProcessor.test.ts`: Queue management
- `database.test.ts`: Data persistence

### Integration Tests
- `integration.test.ts`: End-to-end flows
- Concurrent order processing
- Error scenarios

### Test Coverage
- Target: 50%+ coverage
- Focus: Critical paths (routing, execution, persistence)

## Monitoring & Observability

### Metrics to Track
- Orders per minute
- Average processing time
- Queue depth
- Error rate
- WebSocket connection count

### Logging Points
- Order submission
- Quote fetching
- DEX selection
- Execution start/end
- Status updates
- Errors and retries

### Health Checks
```bash
GET /health
```

## Future Enhancements

### 1. Limit Orders
Add price threshold checking:
```typescript
if (bestQuote.price < order.minPrice) {
  // Wait and retry
}
```

### 2. Sniper Orders
Add token launch detection:
```typescript
const isLaunched = await checkTokenLaunch(order.tokenOut);
if (isLaunched) {
  executeSwap();
}
```

### 3. Real Devnet Execution
Replace mock implementation with actual Raydium/Meteora SDKs:
```typescript
const raydium = await Raydium.load({ connection, wallet });
const { txId } = await raydium.cpmm.swap({ ... });
```

### 4. Advanced Features
- Portfolio rebalancing
- Arbitrage detection
- MEV protection
- Flash loan integration
- Multi-hop routing

## Deployment Architecture

### Development
```
npm run dev
→ Single instance with hot reload
→ Local PostgreSQL + Redis
```

### Production
```
Docker Compose / Kubernetes
→ Multiple instances
→ Managed PostgreSQL (RDS/Cloud SQL)
→ Managed Redis (ElastiCache/Memorystore)
→ Load balancer for HTTP
→ Sticky sessions for WebSocket
```

## Configuration Management

### Environment Variables
```env
NODE_ENV=production
PORT=3000
LOG_LEVEL=info

REDIS_HOST=redis.example.com
REDIS_PORT=6379

DB_HOST=postgres.example.com
DB_PORT=5432
DB_NAME=order_execution
DB_USER=postgres
DB_PASSWORD=***

MAX_CONCURRENT_ORDERS=10
ORDER_TIMEOUT_MS=30000
RETRY_MAX_ATTEMPTS=3
RETRY_BACKOFF_MS=1000
```

### Feature Flags (Future)
```typescript
const features = {
  enableLimitOrders: true,
  enableSniperOrders: false,
  enableRealDevnet: false,
  enableArbitrage: false,
};
```

## Troubleshooting

### High Queue Depth
- Increase `MAX_CONCURRENT_ORDERS`
- Scale horizontally with more instances
- Check DEX response times

### Memory Leaks
- Monitor WebSocket connections
- Check for unreleased database connections
- Review callback cleanup

### Database Bottleneck
- Add indexes on frequently queried columns
- Implement connection pooling
- Archive old orders

## References

- BullMQ: https://docs.bullmq.io/
- Fastify: https://www.fastify.io/
- PostgreSQL: https://www.postgresql.org/docs/
- Redis: https://redis.io/documentation
- Pino: https://getpino.io/
