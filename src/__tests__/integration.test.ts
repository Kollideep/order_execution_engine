import { Order, OrderStatus } from '../types';
import { DexRouter } from '../services/dexRouter';

describe('Integration Tests', () => {
  let router: DexRouter;

  beforeEach(() => {
    router = new DexRouter();
  });

  describe('End-to-End Order Flow', () => {
    it('should complete full order execution flow', async () => {
      // Step 1: Get quotes from both DEXs
      const quotes = await router.getQuotes('SOL', 'USDC', 100);
      expect(quotes).toHaveLength(2);

      // Step 2: Select best DEX
      const bestQuote = router.selectBestDex(quotes);
      expect(bestQuote).toBeDefined();
      expect(['raydium', 'meteora']).toContain(bestQuote.dex);

      // Step 3: Execute swap
      const result = await router.executeSwap(
        bestQuote.dex,
        'SOL',
        'USDC',
        100
      );

      expect(result.txHash).toBeDefined();
      expect(result.executedPrice).toBeGreaterThan(0);
      expect(result.amountOut).toBeGreaterThan(0);
      expect(result.dex).toBe(bestQuote.dex);
    });

    it('should handle multiple concurrent orders', async () => {
      const orders = Array.from({ length: 5 }, (_, i) => ({
        tokenIn: 'SOL',
        tokenOut: 'USDC',
        amount: 100 + i * 10,
      }));

      const startTime = Date.now();

      const results = await Promise.all(
        orders.map((order) =>
          router.executeSwap('raydium', order.tokenIn, order.tokenOut, order.amount)
        )
      );

      const duration = Date.now() - startTime;

      expect(results).toHaveLength(5);
      results.forEach((result) => {
        expect(result.txHash).toBeDefined();
        expect(result.executedPrice).toBeGreaterThan(0);
      });

      // All should complete in roughly 3-4 seconds (parallel execution)
      expect(duration).toBeLessThan(5000);
    });

    it('should select best DEX consistently', async () => {
      const selections = [];

      for (let i = 0; i < 3; i++) {
        const quotes = await router.getQuotes('SOL', 'USDC', 100);
        const best = router.selectBestDex(quotes);
        selections.push(best.dex);
      }

      // Each selection should be valid
      selections.forEach((dex) => {
        expect(['raydium', 'meteora']).toContain(dex);
      });
    });

    it('should handle different token pairs', async () => {
      const pairs = [
        { tokenIn: 'SOL', tokenOut: 'USDC' },
        { tokenIn: 'ETH', tokenOut: 'USDT' },
        { tokenIn: 'BTC', tokenOut: 'USDC' },
      ];

      for (const pair of pairs) {
        const quotes = await router.getQuotes(pair.tokenIn, pair.tokenOut, 100);
        expect(quotes).toHaveLength(2);

        const best = router.selectBestDex(quotes);
        expect(best.price).toBeGreaterThan(0);
      }
    });

    it('should handle various order amounts', async () => {
      const amounts = [1, 10, 100, 1000, 10000];

      for (const amount of amounts) {
        const quotes = await router.getQuotes('SOL', 'USDC', amount);
        expect(quotes).toHaveLength(2);

        quotes.forEach((quote) => {
          expect(quote.estimatedOutput).toBeGreaterThan(0);
          expect(quote.estimatedOutput).toBeLessThan(amount * 200); // Sanity check
        });
      }
    });
  });

  describe('Error Scenarios', () => {
    it('should handle quote fetch with various inputs', async () => {
      // Should not throw even with unusual inputs
      const quote = await router.getRaydiumQuote('UNKNOWN', 'TOKEN', 0.001);
      expect(quote.price).toBeGreaterThan(0);
    });

    it('should maintain quote consistency', async () => {
      const quote1 = await router.getRaydiumQuote('SOL', 'USDC', 100);
      const quote2 = await router.getRaydiumQuote('SOL', 'USDC', 100);

      // Both should be valid (exact values may differ due to randomness)
      expect(quote1.price).toBeGreaterThan(0);
      expect(quote2.price).toBeGreaterThan(0);
      expect(quote1.fee).toBe(quote2.fee); // Fee should be consistent
    });
  });

  describe('Performance', () => {
    it('should fetch quotes within acceptable time', async () => {
      const startTime = Date.now();
      await router.getQuotes('SOL', 'USDC', 100);
      const duration = Date.now() - startTime;

      // Should complete in ~200ms (parallel requests)
      expect(duration).toBeLessThan(500);
    });

    it('should execute swaps within acceptable time', async () => {
      const startTime = Date.now();
      await router.executeSwap('raydium', 'SOL', 'USDC', 100);
      const duration = Date.now() - startTime;

      // Should complete in ~2.5-4 seconds
      expect(duration).toBeGreaterThanOrEqual(2400);
      expect(duration).toBeLessThan(5000);
    });
  });
});
