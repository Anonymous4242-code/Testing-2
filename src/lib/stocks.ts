import type { StockHolding, StockMarketItem, StocksPayload } from '../../shared/types';

export interface StockRoi {
  invested: number;
  marketValue: number;
  roi: number | null;
}

export function investedFor(holding: StockHolding): number {
  return holding.transactions.reduce((sum, t) => sum + t.shares * t.price, 0);
}

export function marketValueFor(stock: StockMarketItem, holding: StockHolding): number {
  return holding.shares * stock.price;
}

export function roiFor(stock: StockMarketItem, holding: StockHolding): StockRoi {
  const invested = investedFor(holding);
  const marketValue = marketValueFor(stock, holding);
  const roi = invested > 0 ? ((marketValue - invested) / invested) * 100 : null;
  return { invested, marketValue, roi };
}

export function totalInvested(payload: StocksPayload): number {
  return payload.holdings.reduce((sum, h) => sum + investedFor(h), 0);
}

export function totalMarketValue(payload: StocksPayload): number {
  const byId = new Map(payload.stocks.map((s) => [s.id, s]));
  return payload.holdings.reduce((sum, h) => {
    const stock = byId.get(h.id);
    return sum + (stock ? marketValueFor(stock, h) : 0);
  }, 0);
}

export function totalOwnedShares(payload: StocksPayload): number {
  return payload.holdings.reduce((sum, h) => sum + h.shares, 0);
}

export function ownedStocks(payload: StocksPayload): StockMarketItem[] {
  const ids = new Set(payload.holdings.map((h) => h.id));
  return payload.stocks.filter((s) => ids.has(s.id));
}

export function holdingFor(payload: StocksPayload, id: number): StockHolding | undefined {
  return payload.holdings.find((h) => h.id === id);
}

export function avgRoiOwned(payload: StocksPayload): number | null {
  const owned = ownedStocks(payload);
  if (owned.length === 0) return null;
  const rois = owned.map((s) => {
    const h = holdingFor(payload, s.id);
    if (!h) return null;
    return roiFor(s, h).roi;
  }).filter((v): v is number => v !== null);
  if (rois.length === 0) return null;
  return rois.reduce((a, b) => a + b, 0) / rois.length;
}

// Best next tier: among owned holdings with bonus progress, pick the one closest to completion.
export function bestNextTier(payload: StocksPayload): { stock: StockMarketItem; holding: StockHolding; progress: number } | null {
  let best: { stock: StockMarketItem; holding: StockHolding; progress: number } | null = null;
  for (const h of payload.holdings) {
    if (!h.bonus.available && h.bonus.progress < 1) {
      // still consider progress
    }
    const stock = payload.stocks.find((s) => s.id === h.id);
    if (!stock) continue;
    const progress = h.bonus.progress;
    if (progress >= 1) continue;
    if (!best || progress > best.progress) {
      best = { stock, holding: h, progress };
    }
  }
  return best;
}

export function activeAlert(payload: StocksPayload): string {
  const alerts: string[] = [];
  for (const h of payload.holdings) {
    const stock = payload.stocks.find((s) => s.id === h.id);
    if (!stock) continue;
    const r = roiFor(stock, h).roi;
    if (r !== null && r < -10) alerts.push(`${stock.acronym || stock.name}: ROI ${r.toFixed(1)}%`);
  }
  if (alerts.length > 0) return alerts[0];
  const best = bestNextTier(payload);
  if (best) return `Next bonus tier close on ${best.stock.acronym || best.stock.name}`;
  return 'No alerts';
}

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}
