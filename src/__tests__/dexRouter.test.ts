import { DexRouter } from '../services/dexRouter';

describe('DexRouter', () => {
  let router: DexRouter;

  beforeEach(() => {
    router = new DexRouter();
  });

  describe('getRaydiumQuote', () => {
    it('should return a valid quote with expected fields', async () => {
      const quote = await router.getRaydiumQuote('SOL', 'USDC', 100);

      expect(quote).toHaveProperty('dex', 'raydium');
      expect(quote).toHaveProperty('price');
      expect(quote).toHaveProperty('fee', 0.003);
      expect(quote).toHaveProperty('liquidity');
      expect(quote).toHaveProperty('estimatedOutput');

      expect(quote.price).toBeGreaterThan(0);
      expect(quote.liquidity).toBeGreaterThan(0);
      expect(quote.estimatedOutput).toBeGreaterThan(0);
    });

    it('should have price within expected variance', async () => {
      const basePrice = 100;
      const quote = await router.getRaydiumQuote('SOL', 'USDC', 100);

      // Price should be within ±2% of base price
      expect(quote.price).toBeGreaterThanOrEqual(basePrice * 0.98);
      expect(quote.price).toBeLessThanOrEqual(basePrice * 1.02);
    });
  });

  describe('getMeteorQuote', () => {
    it('should return a valid quote with expected fields', async () => {
      const quote = await router.getMeteorQuote('SOL', 'USDC', 100);

      expect(quote).toHaveProperty('dex', 'meteora');
      expect(quote).toHaveProperty('price');
      expect(quote).toHaveProperty('fee', 0.002);
      expect(quote).toHaveProperty('liquidity');
      expect(quote).toHaveProperty('estimatedOutput');

      expect(quote.price).toBeGreaterThan(0);
      expect(quote.liquidity).toBeGreaterThan(0);
      expect(quote.estimatedOutput).toBeGreaterThan(0);
    });

    it('should have lower fee than Raydium', async () => {
      const raydiumQuote = await router.getRaydiumQuote('SOL', 'USDC', 100);
      const meteoraQuote = await router.getMeteorQuote('SOL', 'USDC', 100);

      expect(meteoraQuote.fee).toBeLessThan(raydiumQuote.fee);
    });
  });

  describe('getQuotes', () => {
    it('should return quotes from both DEXs', async () => {
      const quotes = await router.getQuotes('SOL', 'USDC', 100);

      expect(quotes).toHaveLength(2);
      expect(quotes.map((q) => q.dex)).toContain('raydium');
      expect(quotes.map((q) => q.dex)).toContain('meteora');
    });

    it('should return valid quotes in parallel', async () => {
      const startTime = Date.now();
      const quotes = await router.getQuotes('SOL', 'USDC', 100);
      const duration = Date.now() - startTime;

      // Should complete in roughly 200ms (parallel), not 400ms (sequential)
      expect(duration).toBeLessThan(500);
      expect(quotes).toHaveLength(2);
    });
  });

  describe('selectBestDex', () => {
    it('should select DEX with highest output', async () => {
      const quotes = await router.getQuotes('SOL', 'USDC', 100);
      const best = router.selectBestDex(quotes);

      const maxOutput = Math.max(...quotes.map((q) => q.estimatedOutput));
      expect(best.estimatedOutput).toBe(maxOutput);
    });
  });

  describe('executeSwap', () => {
    it('should return valid execution result', async () => {
      const result = await router.executeSwap('raydium', 'SOL', 'USDC', 100);

      expect(result).toHaveProperty('txHash');
      expect(result).toHaveProperty('executedPrice');
      expect(result).toHaveProperty('amountOut');
      expect(result).toHaveProperty('dex', 'raydium');
      expect(result).toHaveProperty('timestamp');

      expect(result.txHash).toMatch(/^0x[a-f0-9]{64}$/);
      expect(result.executedPrice).toBeGreaterThan(0);
      expect(result.amountOut).toBeGreaterThan(0);
    });

    it('should simulate execution delay', async () => {
      const startTime = Date.now();
      await router.executeSwap('raydium', 'SOL', 'USDC', 100);
      const duration = Date.now() - startTime;

      // Should take at least 2.5 seconds (with some variance)
      expect(duration).toBeGreaterThanOrEqual(2400);
    });
  });
});
