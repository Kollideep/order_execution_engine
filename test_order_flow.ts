/**
 * Order Flow Test Script
 * 
 * This script demonstrates:
 * 1. Submitting 3-5 orders simultaneously
 * 2. WebSocket status updates (pending → routing → confirmed)
 * 3. DEX routing decisions in logs
 * 4. Queue processing multiple orders
 * 
 * Usage: npx ts-node test_order_flow.ts
 */

import WebSocket from 'ws';

const API_BASE = 'http://localhost:3000';
const WS_BASE = 'ws://localhost:3000';

interface OrderResponse {
  orderId: string;
  status: string;
}

interface OrderStatus {
  id: string;
  status: string;
  selectedDex?: string;
  executedPrice?: number;
  txHash?: string;
  error?: string;
}

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(color: string, ...args: any[]) {
  console.log(`${color}${new Date().toISOString()}${colors.reset}`, ...args);
}

async function submitOrder(userId: string, amount: number): Promise<OrderResponse> {
  const response = await fetch(`${API_BASE}/api/orders/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'market',
      tokenIn: 'SOL',
      tokenOut: 'USDC',
      amountIn: amount,
      slippage: 0.01,
      userId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to submit order: ${response.statusText}`);
  }

  return response.json() as Promise<OrderResponse>;
}

async function getOrderStatus(orderId: string): Promise<OrderStatus> {
  const response = await fetch(`${API_BASE}/api/orders/${orderId}`);

  if (!response.ok) {
    throw new Error(`Failed to get order status: ${response.statusText}`);
  }

  return response.json() as Promise<OrderStatus>;
}

async function getQueueStats() {
  const response = await fetch(`${API_BASE}/api/queue/stats`);

  if (!response.ok) {
    throw new Error(`Failed to get queue stats: ${response.statusText}`);
  }

  return response.json();
}

function watchOrderStatus(orderId: string): Promise<OrderStatus> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws/orders/${orderId}`);
    let finalStatus: OrderStatus | null = null;

    ws.on('open', () => {
      log(colors.cyan, `[WS] Connected to order ${orderId}`);
    });

    ws.on('message', (data: string) => {
      try {
        const message = JSON.parse(data);
        log(colors.blue, `[WS] ${orderId}:`, message);

        if (message.type === 'status_update') {
          const { payload } = message;
          finalStatus = {
            id: payload.orderId,
            status: payload.status,
            selectedDex: payload.data?.selectedDex,
            executedPrice: payload.data?.price,
            txHash: payload.data?.txHash,
            error: payload.data?.error,
          };

          // Resolve when order is confirmed or failed
          if (payload.status === 'confirmed' || payload.status === 'failed') {
            ws.close();
            resolve(finalStatus);
          }
        }
      } catch (error) {
        log(colors.yellow, `[WS] Parse error:`, error);
      }
    });

    ws.on('error', (error) => {
      log(colors.yellow, `[WS] Error for ${orderId}:`, error);
      reject(error);
    });

    ws.on('close', () => {
      log(colors.cyan, `[WS] Disconnected from order ${orderId}`);
      if (finalStatus) {
        resolve(finalStatus);
      }
    });

    // Timeout after 60 seconds
    setTimeout(() => {
      ws.close();
      if (finalStatus) {
        resolve(finalStatus);
      } else {
        reject(new Error('WebSocket timeout'));
      }
    }, 60000);
  });
}

async function main() {
  try {
    log(colors.bright + colors.green, '\n=== ORDER EXECUTION ENGINE TEST ===\n');

    // Check health
    log(colors.cyan, 'Checking server health...');
    const healthResponse = await fetch(`${API_BASE}/health`);
    if (!healthResponse.ok) {
      throw new Error('Server is not running. Start it with: npm run dev');
    }
    log(colors.green, '✓ Server is healthy\n');

    // Submit 5 orders simultaneously
    log(colors.bright + colors.yellow, 'STEP 1: Submitting 5 orders simultaneously...\n');

    const orderPromises = Array.from({ length: 5 }, (_, i) =>
      submitOrder(`user-${i}`, 100 + i * 20)
    );

    const orders = await Promise.all(orderPromises);

    orders.forEach((order, i) => {
      log(colors.green, `✓ Order ${i + 1} submitted:`, order.orderId);
    });

    log(colors.cyan, '\nInitial queue stats:');
    const initialStats = await getQueueStats();
    log(colors.blue, JSON.stringify(initialStats, null, 2));

    // Watch all orders for status updates
    log(colors.bright + colors.yellow, '\nSTEP 2: Watching order status updates via WebSocket...\n');

    const statusPromises = orders.map((order) => watchOrderStatus(order.orderId));

    const results = await Promise.all(statusPromises);

    log(colors.bright + colors.green, '\n=== FINAL RESULTS ===\n');

    results.forEach((result, i) => {
      log(colors.green, `Order ${i + 1}:`);
      log(colors.blue, `  ID: ${result.id}`);
      log(colors.blue, `  Status: ${result.status}`);
      log(colors.blue, `  DEX: ${result.selectedDex || 'N/A'}`);
      log(colors.blue, `  Price: ${result.executedPrice || 'N/A'}`);
      log(colors.blue, `  TxHash: ${result.txHash || 'N/A'}`);
      if (result.error) {
        log(colors.yellow, `  Error: ${result.error}`);
      }
      log(colors.reset, '');
    });

    // Final queue stats
    log(colors.cyan, 'Final queue stats:');
    const finalStats = await getQueueStats();
    log(colors.blue, JSON.stringify(finalStats, null, 2));

    // Summary
    const confirmed = results.filter((r) => r.status === 'confirmed').length;
    const failed = results.filter((r) => r.status === 'failed').length;

    log(colors.bright + colors.green, '\n=== SUMMARY ===');
    log(colors.green, `✓ Confirmed: ${confirmed}/${results.length}`);
    log(colors.yellow, `✗ Failed: ${failed}/${results.length}`);
    log(colors.cyan, `Total processed: ${results.length}`);

    // Design decisions
    log(colors.bright + colors.cyan, '\n=== DESIGN DECISIONS ===\n');
    log(colors.blue, `
1. CONCURRENT ORDER PROCESSING
   - All 5 orders submitted simultaneously to demonstrate parallel handling
   - BullMQ queue manages up to 10 concurrent workers
   - Each order processes independently with exponential backoff retry

2. DEX ROUTING LOGIC
   - Parallel quote fetching from Raydium and Meteora (~200ms each)
   - Best DEX selected based on highest output amount
   - Routing decision logged and emitted via WebSocket

3. ORDER LIFECYCLE
   - pending → routing → building → submitted → confirmed/failed
   - Each status change emitted in real-time via WebSocket
   - Database persists all state changes for recovery

4. QUEUE MANAGEMENT
   - Max 10 concurrent orders (configurable)
   - Exponential backoff: 1s, 2s, 4s (3 max attempts)
   - Failed orders tracked with retry count and error messages

5. WEBSOCKET UPDATES
   - Real-time status streaming with <100ms latency
   - Heartbeat mechanism to keep connections alive
   - Graceful reconnection handling

6. ERROR HANDLING
   - Slippage protection enforced
   - Quote fetch timeouts handled
   - Failed orders stored for analysis
    `);

    log(colors.bright + colors.green, '\n=== TEST COMPLETE ===\n');
  } catch (error) {
    log(colors.yellow, 'Error:', error);
    process.exit(1);
  }
}

main();
