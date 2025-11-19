import { FastifyInstance, FastifyRequest } from 'fastify';
// @ts-ignore
import type { SocketStream } from '@fastify/websocket';
import { logger } from '../services/logger';
import { orderProcessor } from '../services/orderProcessor';
import { OrderStatus, WebSocketMessage } from '../types';

interface WebSocketQuery {
  orderId: string;
}

export async function registerWebSocket(fastify: FastifyInstance): Promise<void> {
  fastify.get<{ Querystring: WebSocketQuery }>(
    '/ws/orders/:orderId',
    { websocket: true },
    async (socket: SocketStream, request: FastifyRequest<{ Querystring: WebSocketQuery }>) => {
      const { orderId } = request.params as { orderId: string };

      logger.info({ orderId }, 'WebSocket connection established');

      // Register status callback
      const statusCallback = (id: string, status: OrderStatus, data?: any) => {
        if (id === orderId) {
          const message: WebSocketMessage = {
            type: 'status_update',
            payload: {
              orderId,
              status,
              timestamp: new Date(),
              data,
            },
          };

          socket.send(JSON.stringify(message));
          logger.debug({ orderId, status }, 'Status update sent via WebSocket');
        }
      };

      if (!orderProcessor) {
        logger.error({ orderId }, 'Order processor not initialized');
        socket.close();
        return;
      }
      orderProcessor.registerStatusCallback(orderId, statusCallback);

      // Send heartbeat every 30 seconds
      const heartbeatInterval = setInterval(() => {
        const message: WebSocketMessage = {
          type: 'heartbeat',
          payload: {
            timestamp: new Date(),
          },
        };

        try {
          socket.send(JSON.stringify(message));
        } catch (error) {
          logger.debug({ orderId }, 'Failed to send heartbeat');
        }
      }, 30000);

      // Handle incoming messages
      socket.on('message', (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());
          logger.debug({ orderId, message }, 'Received message from client');

          // Echo back or handle specific commands
          if (message.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong', timestamp: new Date() }));
          }
        } catch (error) {
          logger.error({ error, orderId }, 'Failed to parse WebSocket message');
        }
      });

      // Handle disconnection
      socket.on('close', () => {
        clearInterval(heartbeatInterval);
        if (orderProcessor) {
          orderProcessor.unregisterStatusCallback(orderId);
        }
        logger.info({ orderId }, 'WebSocket connection closed');
      });

      // Handle errors
      socket.on('error', (error: Error) => {
        logger.error({ error, orderId }, 'WebSocket error');
        clearInterval(heartbeatInterval);
        if (orderProcessor) {
          orderProcessor.unregisterStatusCallback(orderId);
        }
      });
    }
  );
}
