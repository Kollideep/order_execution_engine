import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
// @ts-ignore
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../services/logger';
import { database } from '../services/database';
import { orderProcessor } from '../services/orderProcessor';
import { Order, OrderType } from '../types';

interface ExecuteOrderRequest {
  type: OrderType;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  minAmountOut?: number;
  slippage: number;
  userId: string;
}

interface ExecuteOrderResponse {
  orderId: string;
  status: string;
}

export async function registerRoutes(fastify: FastifyInstance): Promise<void> {
  // Health check
  fastify.get('/health', async (request, reply) => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  // Submit order
  fastify.post<{ Body: ExecuteOrderRequest }>(
    '/api/orders/execute',
    async (request: FastifyRequest<{ Body: ExecuteOrderRequest }>, reply: FastifyReply) => {
      try {
        const { type, tokenIn, tokenOut, amountIn, minAmountOut, slippage, userId } =
          request.body;

        // Validate request
        if (!type || !tokenIn || !tokenOut || !amountIn || slippage === undefined || !userId) {
          return reply.status(400).send({
            error: 'Missing required fields',
          });
        }

        if (!['market', 'limit', 'sniper'].includes(type)) {
          return reply.status(400).send({
            error: 'Invalid order type',
          });
        }

        if (slippage < 0 || slippage > 1) {
          return reply.status(400).send({
            error: 'Slippage must be between 0 and 1',
          });
        }

        // Create order
        const orderId = uuidv4();
        const order: Order = {
          id: orderId,
          type,
          tokenIn,
          tokenOut,
          amountIn,
          minAmountOut,
          slippage,
          userId,
          status: 'pending',
          retryCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        // Submit to processor
        if (!orderProcessor) {
          throw new Error('Order processor not initialized');
        }
        await orderProcessor.submitOrder(order);

        logger.info({ orderId, userId }, 'Order submitted');

        return reply.status(202).send({
          orderId,
          status: 'pending',
        } as ExecuteOrderResponse);
      } catch (error) {
        logger.error({ error }, 'Failed to execute order');
        return reply.status(500).send({
          error: 'Failed to execute order',
        });
      }
    }
  );

  // Get order status
  fastify.get<{ Params: { orderId: string } }>(
    '/api/orders/:orderId',
    async (request: FastifyRequest<{ Params: { orderId: string } }>, reply: FastifyReply) => {
      try {
        const { orderId } = request.params;

        const order = await database.getOrder(orderId);
        if (!order) {
          return reply.status(404).send({
            error: 'Order not found',
          });
        }

        return reply.send(order);
      } catch (error) {
        logger.error({ error }, 'Failed to fetch order');
        return reply.status(500).send({
          error: 'Failed to fetch order',
        });
      }
    }
  );

  // Get user orders
  fastify.get<{ Params: { userId: string }; Querystring: { limit?: string } }>(
    '/api/users/:userId/orders',
    async (
      request: FastifyRequest<{ Params: { userId: string }; Querystring: { limit?: string } }>,
      reply: FastifyReply
    ) => {
      try {
        const { userId } = request.params;
        const limit = request.query.limit ? parseInt(request.query.limit, 10) : 50;

        const orders = await database.getOrdersByUserId(userId, limit);

        return reply.send({
          userId,
          count: orders.length,
          orders,
        });
      } catch (error) {
        logger.error({ error }, 'Failed to fetch user orders');
        return reply.status(500).send({
          error: 'Failed to fetch user orders',
        });
      }
    }
  );

  // Get queue stats
  fastify.get('/api/queue/stats', async (request, reply) => {
    try {
      if (!orderProcessor) {
        throw new Error('Order processor not initialized');
      }
      const stats = await orderProcessor.getQueueStats();
      return reply.send(stats);
    } catch (error) {
      logger.error({ error }, 'Failed to fetch queue stats');
      return reply.status(500).send({
        error: 'Failed to fetch queue stats',
      });
    }
  });
}
