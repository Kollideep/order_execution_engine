export type OrderType = 'market' | 'limit' | 'sniper';
export type OrderStatus = 'pending' | 'routing' | 'building' | 'submitted' | 'confirmed' | 'failed';
export type DEX = 'raydium' | 'meteora';

export interface Order {
  id: string;
  type: OrderType;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  minAmountOut?: number;
  slippage: number;
  userId: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
  selectedDex?: DEX;
  executedPrice?: number;
  txHash?: string;
  error?: string;
  retryCount: number;
}

export interface DexQuote {
  dex: DEX;
  price: number;
  fee: number;
  liquidity: number;
  estimatedOutput: number;
}

export interface ExecutionResult {
  txHash: string;
  executedPrice: number;
  amountOut: number;
  dex: DEX;
  timestamp: Date;
}

export interface OrderStatusUpdate {
  orderId: string;
  status: OrderStatus;
  timestamp: Date;
  data?: {
    selectedDex?: DEX;
    price?: number;
    txHash?: string;
    error?: string;
  };
}

export interface WebSocketMessage {
  type: 'status_update' | 'error' | 'heartbeat';
  payload: OrderStatusUpdate | { error: string } | { timestamp: Date };
}
