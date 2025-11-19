import { Queue, Worker } from 'bullmq';
import { config } from '../config';
import { logger } from './logger';
import { database } from './database';
import { dexRouter } from './dexRouter';
import { Order, OrderStatus } from '../types';

type OrderStatusCallback = (orderId: string, status: OrderStatus, data?: any) => void;

export class OrderProcessor {
  private queue: Queue;
  private worker: Worker;
  private redis: any;
  private statusCallbacks: Map<string, OrderStatusCallback> = new Map();

  constructor(redisClient: any) {
    this.redis = redisClient;
    this.queue = new Queue('orders', {
      connection: {
        host: config.redis.host,
        port: config.redis.port,
        db: config.redis.db,
      },
    });

    this.worker = new Worker('orders', (job) => this.processOrder(job.data), {
      connection: {
        host: config.redis.host,
        port: config.redis.port,
        db: config.redis.db,
      },
      concurrency: config.order.maxConcurrent,
    });

    this.setupWorkerEvents();
  }

  private setupWorkerEvents(): void {
    this.worker.on('completed', (job) => {
      logger.info({ jobId: job.id }, 'Order job completed');
    });

    this.worker.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, error: err }, 'Order job failed');
    });

    this.worker.on('error', (err) => {
      logger.error({ error: err }, 'Worker error');
    });
  }

  registerStatusCallback(orderId: string, callback: OrderStatusCallback): void {
    this.statusCallbacks.set(orderId, callback);
  }

  unregisterStatusCallback(orderId: string): void {
    this.statusCallbacks.delete(orderId);
  }

  private async emitStatus(
    orderId: string,
    status: OrderStatus,
    data?: any
  ): Promise<void> {
    const callback = this.statusCallbacks.get(orderId);
    if (callback) {
      callback(orderId, status, data);
    }
  }

  async submitOrder(order: Order): Promise<void> {
    try {
      // Create order in database
      await database.createOrder(order);

      // Add to queue
      await this.queue.add('execute', order, {
        jobId: order.id,
        attempts: config.order.retryMaxAttempts,
        backoff: {
          type: 'exponential',
          delay: config.order.retryBackoffMs,
        },
        removeOnComplete: true,
        removeOnFail: false,
      });

      logger.info({ orderId: order.id }, 'Order submitted to queue');
    } catch (error) {
      logger.error({ error, orderId: order.id }, 'Failed to submit order');
      throw error;
    }
  }

  private async processOrder(order: Order): Promise<void> {
    const orderId = order.id;

    try {
      // Step 1: Pending
      await this.updateOrderStatus(orderId, 'pending');
      await this.emitStatus(orderId, 'pending');

      // Step 2: Routing - Get quotes from both DEXs
      await this.updateOrderStatus(orderId, 'routing');
      await this.emitStatus(orderId, 'routing');

      const quotes = await dexRouter.getQuotes(
        order.tokenIn,
        order.tokenOut,
        order.amountIn
      );

      const bestQuote = dexRouter.selectBestDex(quotes);

      // Step 3: Building
      await this.updateOrderStatus(orderId, 'building', {
        selectedDex: bestQuote.dex,
        executedPrice: bestQuote.price,
      });
      await this.emitStatus(orderId, 'building', {
        selectedDex: bestQuote.dex,
        price: bestQuote.price,
      });

      // Step 4: Submitted
      await this.updateOrderStatus(orderId, 'submitted');
      await this.emitStatus(orderId, 'submitted');

      // Step 5: Execute swap
      const result = await dexRouter.executeSwap(
        bestQuote.dex,
        order.tokenIn,
        order.tokenOut,
        order.amountIn
      );

      // Step 6: Confirmed
      await this.updateOrderStatus(orderId, 'confirmed', {
        executedPrice: result.executedPrice,
        txHash: result.txHash,
      });
      await this.emitStatus(orderId, 'confirmed', {
        txHash: result.txHash,
        executedPrice: result.executedPrice,
      });

      logger.info(
        { orderId, dex: bestQuote.dex, txHash: result.txHash },
        'Order execution completed successfully'
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      logger.error({ orderId, error: errorMessage }, 'Order execution failed');

      await this.updateOrderStatus(orderId, 'failed', {
        error: errorMessage,
        retryCount: (await database.getOrder(orderId))?.retryCount || 0,
      });

      await this.emitStatus(orderId, 'failed', {
        error: errorMessage,
      });

      throw error;
    }
  }

  private async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    data?: any
  ): Promise<void> {
    await database.updateOrderStatus(orderId, status, data);
  }

  async getQueueStats(): Promise<{
    active: number;
    waiting: number;
    completed: number;
    failed: number;
  }> {
    const [active, waiting, completed, failed] = await Promise.all([
      this.queue.getActiveCount(),
      this.queue.getWaitingCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
    ]);

    return { active, waiting, completed, failed };
  }

  async close(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
    logger.info('Order processor closed');
  }
}

// Export a singleton instance (will be initialized in index.ts)
export let orderProcessor: OrderProcessor | null = null;

export function initializeOrderProcessor(redisClient: any): OrderProcessor {
  orderProcessor = new OrderProcessor(redisClient);
  return orderProcessor;
}
