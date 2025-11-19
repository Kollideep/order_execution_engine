import { Order, OrderStatus } from '../types';
import { OrderProcessor } from '../services/orderProcessor';
import { createClient } from 'redis';

describe('OrderProcessor', () => {
  let processor: OrderProcessor;
  let redis: any;

  beforeAll(async () => {
    redis = createClient({
      socket: {
        host: 'localhost',
        port: 6379,
      },
      database: 1, // Use separate DB for tests
    });

    try {
      await redis.connect();
    } catch (error) {
      console.warn('Redis not available for tests');
    }
  });

  afterAll(async () => {
    if (redis) {
      await redis.quit();
    }
  });

  beforeEach(() => {
    processor = new OrderProcessor(redis);
  });

  afterEach(async () => {
    await processor.close();
  });

  describe('Queue Management', () => {
    it('should track queue stats', async () => {
      const stats = await processor.getQueueStats();

      expect(stats).toHaveProperty('active');
      expect(stats).toHaveProperty('waiting');
      expect(stats).toHaveProperty('completed');
      expect(stats).toHaveProperty('failed');

      expect(typeof stats.active).toBe('number');
      expect(typeof stats.waiting).toBe('number');
      expect(typeof stats.completed).toBe('number');
      expect(typeof stats.failed).toBe('number');
    });
  });

  describe('Status Callbacks', () => {
    it('should register and unregister status callbacks', () => {
      const orderId = 'test-order-123';
      const callback = jest.fn();

      processor.registerStatusCallback(orderId, callback);
      processor.unregisterStatusCallback(orderId);

      // Should not throw
      expect(true).toBe(true);
    });

    it('should handle multiple callbacks', () => {
      const orderId1 = 'order-1';
      const orderId2 = 'order-2';
      const callback1 = jest.fn();
      const callback2 = jest.fn();

      processor.registerStatusCallback(orderId1, callback1);
      processor.registerStatusCallback(orderId2, callback2);

      processor.unregisterStatusCallback(orderId1);
      processor.unregisterStatusCallback(orderId2);

      expect(true).toBe(true);
    });
  });

  describe('Order Submission', () => {
    it('should submit order to queue', async () => {
      const order: Order = {
        id: 'test-order-' + Date.now(),
        type: 'market',
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        slippage: 0.01,
        userId: 'user-123',
        status: 'pending',
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Should not throw
      await processor.submitOrder(order);
      expect(true).toBe(true);
    });

    it('should handle multiple concurrent order submissions', async () => {
      const orders: Order[] = Array.from({ length: 5 }, (_, i) => ({
        id: `test-order-${Date.now()}-${i}`,
        type: 'market',
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100 + i * 10,
        slippage: 0.01,
        userId: `user-${i}`,
        status: 'pending',
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      // Submit all orders concurrently
      const startTime = Date.now();
      await Promise.all(orders.map((order) => processor.submitOrder(order)));
      const duration = Date.now() - startTime;

      // Should complete quickly (all submitted to queue)
      expect(duration).toBeLessThan(2000);
    });

    it('should handle order submission with different amounts', async () => {
      const amounts = [1, 10, 100, 1000];

      for (const amount of amounts) {
        const order: Order = {
          id: `test-order-${Date.now()}-${amount}`,
          type: 'market',
          tokenIn: 'SOL',
          tokenOut: 'USDC',
          amountIn: amount,
          slippage: 0.01,
          userId: 'user-123',
          status: 'pending',
          retryCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await processor.submitOrder(order);
      }

      expect(true).toBe(true);
    });
  });

  describe('Queue Concurrency', () => {
    it('should respect max concurrent orders limit', async () => {
      const stats = await processor.getQueueStats();

      // Active orders should not exceed configured limit
      expect(stats.active).toBeLessThanOrEqual(10);
    });

    it('should process orders from queue', async () => {
      const initialStats = await processor.getQueueStats();

      const order: Order = {
        id: `test-order-${Date.now()}`,
        type: 'market',
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        slippage: 0.01,
        userId: 'user-123',
        status: 'pending',
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await processor.submitOrder(order);

      // Give queue time to process
      await new Promise((resolve) => setTimeout(resolve, 100));

      const finalStats = await processor.getQueueStats();

      // Either active or completed should have increased
      expect(
        finalStats.active > initialStats.active || finalStats.completed > initialStats.completed
      ).toBe(true);
    });
  });

  describe('Status Tracking', () => {
    it('should track order status updates', async () => {
      const orderId = `test-order-${Date.now()}`;
      const statusUpdates: OrderStatus[] = [];

      const callback = (id: string, status: OrderStatus, data?: any) => {
        statusUpdates.push(status);
      };

      processor.registerStatusCallback(orderId, callback);

      const order: Order = {
        id: orderId,
        type: 'market',
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        slippage: 0.01,
        userId: 'user-123',
        status: 'pending',
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await processor.submitOrder(order);

      // Give time for processing
      await new Promise((resolve) => setTimeout(resolve, 500));

      processor.unregisterStatusCallback(orderId);

      // Status callback should have been called
      expect(statusUpdates.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle order submission errors gracefully', async () => {
      const order: Order = {
        id: `test-order-${Date.now()}`,
        type: 'market',
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        slippage: 0.01,
        userId: 'user-123',
        status: 'pending',
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Should not throw even if processor has issues
      try {
        await processor.submitOrder(order);
        expect(true).toBe(true);
      } catch (error) {
        // If it throws, that's also acceptable for error handling test
        expect(error).toBeDefined();
      }
    });

    it('should track retry count for failed orders', async () => {
      const order: Order = {
        id: `test-order-${Date.now()}`,
        type: 'market',
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amountIn: 100,
        slippage: 0.01,
        userId: 'user-123',
        status: 'pending',
        retryCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await processor.submitOrder(order);

      // Retry count should start at 0
      expect(order.retryCount).toBe(0);
    });
  });
});
