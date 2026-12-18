// Cached CoinGecko proxy for GET /api/market/prices.
// Registered before routes.ts so the DOGS market id (used by the Wallet
// Balance Dashboard valuation) is part of the existing market-price source.
// Same upstream shape and same 120s server-side cache as the original proxy.
import type { Express } from 'express';
import { authenticateTelegram } from './auth';

const marketCache = new Map<string, { at: number; data: any }>();

async function cachedMarketFetch<T>(key: string, ttlMs: number, url: string, parse: (json: any) => T): Promise<T> {
  const hit = marketCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`upstream ${r.status}`);
    const data = parse(await r.json());
    marketCache.set(key, { at: Date.now(), data });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export function registerMarketPrices(app: Express) {
  app.get('/api/market/prices', authenticateTelegram, async (_req: any, res) => {
    try {
      const rows = await cachedMarketFetch('prices', 120_000,
        'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=kaspa,bitcoin,ethereum,usd-coin,binancecoin,dogs&price_change_percentage=24h',
        (j: any) => (Array.isArray(j) ? j : []).map((c: any) => ({
          id: c.id, name: c.name, symbol: String(c.symbol || '').toUpperCase(),
          rank: c.market_cap_rank ?? null,
          priceUsd: Number(c.current_price || 0),
          change24h: Number(c.price_change_percentage_24h || 0),
        })));
      res.json({ success: true, coins: rows, fetchedAt: new Date().toISOString() });
    } catch (error) {
      console.error('Market prices unavailable:', error);
      res.status(502).json({ success: false, message: 'Market data unavailable' });
    }
  });
}
