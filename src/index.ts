import Fastify from 'fastify';
import fastifyWebsocket from '@fastify/websocket';
import { createClient } from 'redis';
import { config } from './config';
import { logger } from './services/logger';
import { database } from './services/database';
import { initializeOrderProcessor, orderProcessor } from './services/orderProcessor';
import { registerRoutes } from './api/routes';
import { registerWebSocket } from './api/websocket';

async function start(): Promise<void> {
  try {
    // Initialize database
    logger.info('Initializing database...');
    await database.initialize();

    // Initialize Redis
    logger.info('Connecting to Redis...');
    const redis = createClient({
      socket: {
        host: config.redis.host,
        port: config.redis.port,
      },
      database: config.redis.db,
    });

    redis.on('error', (err) => logger.error({ error: err }, 'Redis error'));
    redis.on('connect', () => logger.info('Redis connected'));

    await redis.connect();

    // Initialize order processor
    logger.info('Initializing order processor...');
    initializeOrderProcessor(redis);

    // Initialize Fastify
    const fastify = Fastify({
      logger: {
        level: config.logLevel,
        transport:
          config.env === 'development'
            ? {
                target: 'pino-pretty',
                options: {
                  colorize: true,
                  translateTime: 'SYS:standard',
                  ignore: 'pid,hostname',
                },
              }
            : undefined,
      },
    });

    // Register WebSocket plugin
    await fastify.register(fastifyWebsocket);

    // Register routes
    await registerRoutes(fastify);
    await registerWebSocket(fastify);

    // Start server
    await fastify.listen({ port: config.port, host: '0.0.0.0' });

    logger.info(`Server running at http://0.0.0.0:${config.port}`);

    // Graceful shutdown
    const signals = ['SIGINT', 'SIGTERM'];
    signals.forEach((signal) => {
      process.on(signal, async () => {
        logger.info(`Received ${signal}, shutting down gracefully...`);

        try {
          await fastify.close();
          if (orderProcessor) {
            await orderProcessor.close();
          }
          await redis.quit();
          await database.close();

          logger.info('Shutdown complete');
          process.exit(0);
        } catch (error) {
          logger.error({ error }, 'Error during shutdown');
          process.exit(1);
        }
      });
    });
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

start();
