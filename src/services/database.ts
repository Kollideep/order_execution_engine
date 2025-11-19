import { Pool, PoolClient } from 'pg';
import { config } from '../config';
import { logger } from './logger';
import { Order, OrderStatus } from '../types';

export class Database {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      host: config.db.host,
      port: config.db.port,
      database: config.db.database,
      user: config.db.user,
      password: config.db.password,
    });

    this.pool.on('error', (err: Error) => {
      logger.error({ error: err }, 'Unexpected error on idle client');
    });
  }

  async initialize(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS orders (
          id VARCHAR(36) PRIMARY KEY,
          type VARCHAR(20) NOT NULL,
          token_in VARCHAR(255) NOT NULL,
          token_out VARCHAR(255) NOT NULL,
          amount_in NUMERIC NOT NULL,
          min_amount_out NUMERIC,
          slippage NUMERIC NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          status VARCHAR(20) NOT NULL,
          selected_dex VARCHAR(20),
          executed_price NUMERIC,
          tx_hash VARCHAR(255),
          error TEXT,
          retry_count INTEGER DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
      `);

      logger.info('Database initialized successfully');
    } catch (error) {
      logger.error({ error }, 'Failed to initialize database');
      throw error;
    } finally {
      client.release();
    }
  }

  async createOrder(order: Order): Promise<void> {
    const query = `
      INSERT INTO orders (
        id, type, token_in, token_out, amount_in, min_amount_out,
        slippage, user_id, status, retry_count
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `;

    try {
      await this.pool.query(query, [
        order.id,
        order.type,
        order.tokenIn,
        order.tokenOut,
        order.amountIn,
        order.minAmountOut || null,
        order.slippage,
        order.userId,
        order.status,
        order.retryCount,
      ]);

      logger.debug({ orderId: order.id }, 'Order created in database');
    } catch (error) {
      logger.error({ error, orderId: order.id }, 'Failed to create order');
      throw error;
    }
  }

  async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    data?: Partial<Order>
  ): Promise<void> {
    const updates: string[] = ['status = $2', 'updated_at = CURRENT_TIMESTAMP'];
    const values: any[] = [orderId, status];
    let paramCount = 2;

    if (data?.selectedDex) {
      updates.push(`selected_dex = $${++paramCount}`);
      values.push(data.selectedDex);
    }

    if (data?.executedPrice !== undefined) {
      updates.push(`executed_price = $${++paramCount}`);
      values.push(data.executedPrice);
    }

    if (data?.txHash) {
      updates.push(`tx_hash = $${++paramCount}`);
      values.push(data.txHash);
    }

    if (data?.error) {
      updates.push(`error = $${++paramCount}`);
      values.push(data.error);
    }

    if (data?.retryCount !== undefined) {
      updates.push(`retry_count = $${++paramCount}`);
      values.push(data.retryCount);
    }

    const query = `UPDATE orders SET ${updates.join(', ')} WHERE id = $1`;

    try {
      await this.pool.query(query, values);
      logger.debug({ orderId, status }, 'Order status updated');
    } catch (error) {
      logger.error({ error, orderId }, 'Failed to update order status');
      throw error;
    }
  }

  async getOrder(orderId: string): Promise<Order | null> {
    const query = 'SELECT * FROM orders WHERE id = $1';

    try {
      const result = await this.pool.query(query, [orderId]);
      if (result.rows.length === 0) return null;

      return this.mapRowToOrder(result.rows[0]);
    } catch (error) {
      logger.error({ error, orderId }, 'Failed to fetch order');
      throw error;
    }
  }

  async getOrdersByUserId(userId: string, limit = 50): Promise<Order[]> {
    const query = `
      SELECT * FROM orders 
      WHERE user_id = $1 
      ORDER BY created_at DESC 
      LIMIT $2
    `;

    try {
      const result = await this.pool.query(query, [userId, limit]);
      return result.rows.map((row) => this.mapRowToOrder(row));
    } catch (error) {
      logger.error({ error, userId }, 'Failed to fetch user orders');
      throw error;
    }
  }

  async getOrdersByStatus(status: OrderStatus, limit = 100): Promise<Order[]> {
    const query = `
      SELECT * FROM orders 
      WHERE status = $1 
      ORDER BY created_at ASC 
      LIMIT $2
    `;

    try {
      const result = await this.pool.query(query, [status, limit]);
      return result.rows.map((row) => this.mapRowToOrder(row));
    } catch (error) {
      logger.error({ error, status }, 'Failed to fetch orders by status');
      throw error;
    }
  }

  private mapRowToOrder(row: any): Order {
    return {
      id: row.id,
      type: row.type,
      tokenIn: row.token_in,
      tokenOut: row.token_out,
      amountIn: parseFloat(row.amount_in),
      minAmountOut: row.min_amount_out ? parseFloat(row.min_amount_out) : undefined,
      slippage: parseFloat(row.slippage),
      userId: row.user_id,
      status: row.status,
      selectedDex: row.selected_dex,
      executedPrice: row.executed_price ? parseFloat(row.executed_price) : undefined,
      txHash: row.tx_hash,
      error: row.error,
      retryCount: row.retry_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async close(): Promise<void> {
    await this.pool.end();
    logger.info('Database connection closed');
  }
}

export const database = new Database();
