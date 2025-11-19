import { DexQuote, DEX, ExecutionResult } from '../types';
import { config } from '../config';
import { logger } from './logger';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function generateMockTxHash(): string {
  return '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export class DexRouter {
  private basePrice = 100;

  async getRaydiumQuote(tokenIn: string, tokenOut: string, amount: number): Promise<DexQuote> {
    await sleep(config.dex.quoteDelayMs);

    // Simulate price variance (±2%)
    const priceVariance = 0.98 + Math.random() * 0.04;
    const price = this.basePrice * priceVariance;
    const fee = 0.003; // 0.3% fee
    const liquidity = 1000000 + Math.random() * 500000;

    logger.debug(
      { tokenIn, tokenOut, amount, price, fee, liquidity },
      'Raydium quote fetched'
    );

    return {
      dex: 'raydium',
      price,
      fee,
      liquidity,
      estimatedOutput: (amount * price) / (1 + fee),
    };
  }

  async getMeteorQuote(tokenIn: string, tokenOut: string, amount: number): Promise<DexQuote> {
    await sleep(config.dex.quoteDelayMs);

    // Simulate price variance (±2.5%)
    const priceVariance = 0.975 + Math.random() * 0.05;
    const price = this.basePrice * priceVariance;
    const fee = 0.002; // 0.2% fee
    const liquidity = 800000 + Math.random() * 400000;

    logger.debug(
      { tokenIn, tokenOut, amount, price, fee, liquidity },
      'Meteora quote fetched'
    );

    return {
      dex: 'meteora',
      price,
      fee,
      liquidity,
      estimatedOutput: (amount * price) / (1 + fee),
    };
  }

  async getQuotes(
    tokenIn: string,
    tokenOut: string,
    amount: number
  ): Promise<DexQuote[]> {
    logger.info({ tokenIn, tokenOut, amount }, 'Fetching quotes from both DEXs');

    try {
      const [raydiumQuote, meteoraQuote] = await Promise.all([
        this.getRaydiumQuote(tokenIn, tokenOut, amount),
        this.getMeteorQuote(tokenIn, tokenOut, amount),
      ]);

      return [raydiumQuote, meteoraQuote];
    } catch (error) {
      logger.error({ error }, 'Failed to fetch quotes');
      throw error;
    }
  }

  selectBestDex(quotes: DexQuote[]): DexQuote {
    // Select DEX with highest output (best price)
    const best = quotes.reduce((prev, current) =>
      prev.estimatedOutput > current.estimatedOutput ? prev : current
    );

    logger.info(
      { selectedDex: best.dex, price: best.price, estimatedOutput: best.estimatedOutput },
      'Best DEX selected'
    );

    return best;
  }

  async executeSwap(dex: DEX, tokenIn: string, tokenOut: string, amount: number): Promise<ExecutionResult> {
    logger.info({ dex, tokenIn, tokenOut, amount }, 'Executing swap');

    // Simulate execution delay (2-3.5 seconds)
    await sleep(config.dex.executionDelayMs + Math.random() * 1500);

    // Simulate execution price (±1% slippage)
    const executionPrice = this.basePrice * (0.99 + Math.random() * 0.02);
    const amountOut = (amount * executionPrice) * 0.997; // Account for slippage

    const result: ExecutionResult = {
      txHash: generateMockTxHash(),
      executedPrice: executionPrice,
      amountOut,
      dex,
      timestamp: new Date(),
    };

    logger.info(result, 'Swap executed successfully');

    return result;
  }
}

export const dexRouter = new DexRouter();
