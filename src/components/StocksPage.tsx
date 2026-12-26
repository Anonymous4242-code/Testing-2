import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, Gift, RefreshCw, Search, TrendingUp, TrendingDown } from 'lucide-react';
import type { Snapshot, SnapshotSource, StocksPayload } from '../../shared/types';
import { fetchDemoStocks, fetchLiveStocks } from '../api';
import { formatNumber } from '../lib/format';
import {
  activeAlert,
  avgRoiOwned,
  bestNextTier,
  formatPct,
  holdingFor,
  investedFor,
  marketValueFor,
  roiFor,
  totalInvested,
  totalMarketValue,
  totalOwnedShares,
} from '../lib/stocks';
import { Avatar, EmptyState } from './ui';

interface StocksPageProps {
  snapshot: Snapshot;
  apiKey: string | null;
  source: SnapshotSource;
  onOpenConnect: () => void;
}

const CHART_W = 260;
const CHART_H = 64;
const CHART_PAD = { top: 6, right: 4, bottom: 6, left: 4 };

function MiniChart({ points }: { points: { price: number; timestamp: number }[] }) {
  if (!points || points.length < 2) {
    return <div className="stocks-chart-empty">No chart data</div>;
  }
  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const plotW = CHART_W - CHART_PAD.left - CHART_PAD.right;
  const plotH = CHART_H - CHART_PAD.top - CHART_PAD.bottom;
  const xAt = (i: number) => CHART_PAD.left + (i / (points.length - 1)) * plotW;
  const yAt = (v: number) => CHART_PAD.top + (1 - (v - min) / range) * plotH;
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.price).toFixed(1)}`).join(' ');
  const up = prices[prices.length - 1] >= prices[0];
  return (
    <svg className="stocks-chart" viewBox={`0 0 ${CHART_W} ${CHART_H}`} role="img" aria-label="Price chart">
      <path d={d} fill="none" stroke={up ? 'var(--lime)' : 'var(--red)'} strokeWidth={1.6} />
    </svg>
  );
}

function logoSrc(logo: string): string {
  const value = (logo || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  // Torn returns relative paths for some images; resolve against torn.com.
  const path = value.startsWith('/') ? value : `/${value}`;
  return `https://www.torn.com${path}`;
}

function StockLogo({ stock }: { stock: { id: number; acronym: string; name: string; logo: string } }) {
  const src = logoSrc(stock.logo);
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className="stocks-logo stocks-logo-fallback" aria-hidden="true">
        {stock.acronym ? stock.acronym.slice(0, 3) : stock.name.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      className="stocks-logo"
      src={src}
      alt={`${stock.name} logo`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export function StocksPage({ snapshot, apiKey, source, onOpenConnect }: StocksPageProps) {
  const [payload, setPayload] = useState<StocksPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const requestRef = useRef(0);

  const load = useCallback(
    async (manual: boolean) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      if (manual) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        let data: StocksPayload;
        if (source === 'live') {
          if (!apiKey) throw new Error('No live key is active. Connect your Torn API key.');
          data = await fetchLiveStocks(apiKey);
        } else {
          data = await fetchDemoStocks();
        }
        if (requestRef.current !== requestId) return;
        setPayload(data);
      } catch (caught) {
        if (requestRef.current !== requestId) return;
        setError(caught instanceof Error ? caught.message : 'Could not load the stock market.');
      } finally {
        if (requestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiKey, source],
  );

  useEffect(() => {
    setPayload(null);
    setError(null);
    void load(false);
    return () => {
      requestRef.current += 1;
    };
  }, [load, source]);

  const invested = payload ? totalInvested(payload) : 0;
  const marketValue = payload ? totalMarketValue(payload) : 0;
  const roiTotal = invested > 0 ? ((marketValue - invested) / invested) * 100 : null;
  const levelsOwned = payload ? payload.holdings.length : 0;
  const avgRoi = payload ? avgRoiOwned(payload) : null;
  const best = payload ? bestNextTier(payload) : null;
  const alert = payload ? activeAlert(payload) : '';
  const ownedShares = payload ? totalOwnedShares(payload) : 0;

  const filtered = payload
    ? payload.stocks.filter((s) => {
        const needle = query.trim().toLowerCase();
        if (!needle) return true;
        return `${s.name} ${s.acronym}`.toLowerCase().includes(needle);
      })
    : [];

  const loadingBlock = (
    <section className="card stocks-loading" role="status" aria-live="polite">
      <RefreshCw size={20} className="spin" />
      <div>
        <strong>Reading the stock market…</strong>
        <p>{source === 'live' ? 'Fetching all stocks and your holdings from Torn.' : 'Building demo stocks.'}</p>
      </div>
    </section>
  );

  return (
    <div className="page stocks-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Stock market</span>
          <h1>
            All stocks. <em>Your book.</em>
          </h1>
          <p>Live prices, your holdings, and the return on each position.</p>
        </div>
        <div className="heading-aside">
          {payload && <span className="chip chip-soft">{formatNumber(payload.stocks.length)} stocks</span>}
          {source === 'demo' && <span className="chip chip-soft">Demo data</span>}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void load(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : undefined} /> {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <AlertTriangle size={17} />
          <span>{error}</span>
          <button type="button" className="card-link" onClick={() => void load(payload !== null)}>
            Try again
          </button>
          {source === 'live' && (
            <button type="button" className="card-link" onClick={onOpenConnect}>
              API settings
            </button>
          )}
        </div>
      )}

      {!payload && loading && loadingBlock}

      {payload && (
        <>
          <div className="stocks-kpi-grid">
            <article className="stocks-kpi">
              <span className="stocks-kpi-label">Total invested</span>
              <strong className="stocks-kpi-value">${formatNumber(Math.round(invested))}</strong>
              <span className="stocks-kpi-sub">Cost basis of owned positions</span>
            </article>
            <article className="stocks-kpi">
              <span className="stocks-kpi-label">Live market value</span>
              <strong className="stocks-kpi-value">${formatNumber(Math.round(marketValue))}</strong>
              <span className={`stocks-kpi-sub ${roiTotal !== null && roiTotal >= 0 ? 'is-up' : 'is-down'}`}>
                {roiTotal === null ? '—' : `${roiTotal >= 0 ? '+' : ''}${roiTotal.toFixed(2)}% total ROI`}
              </span>
            </article>
            <article className="stocks-kpi">
              <span className="stocks-kpi-label">Levels owned</span>
              <strong className="stocks-kpi-value">{levelsOwned}</strong>
              <span className="stocks-kpi-sub">{formatNumber(ownedShares)} shares held</span>
            </article>
            <article className="stocks-kpi">
              <span className="stocks-kpi-label">Best next tier</span>
              <strong className="stocks-kpi-value">{best ? best.stock.acronym || best.stock.name : '—'}</strong>
              <span className="stocks-kpi-sub">
                {best ? `${(best.progress * 100).toFixed(0)}% to bonus` : 'No pending bonus'}
              </span>
            </article>
            <article className="stocks-kpi">
              <span className="stocks-kpi-label">Avg ROI (owned)</span>
              <strong className={`stocks-kpi-value ${avgRoi !== null && avgRoi >= 0 ? 'is-up' : 'is-down'}`}>
                {avgRoi === null ? '—' : `${avgRoi >= 0 ? '+' : ''}${avgRoi.toFixed(2)}%`}
              </strong>
              <span className="stocks-kpi-sub">Across owned positions</span>
            </article>
            <article className="stocks-kpi">
              <span className="stocks-kpi-label">Active alert</span>
              <strong className="stocks-kpi-value stocks-kpi-alert">{alert}</strong>
              <span className="stocks-kpi-sub">Based on your book</span>
            </article>
          </div>

          <div className="stocks-toolbar">
            <label className="stats-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search stocks by name or ticker"
                aria-label="Search stocks"
              />
            </label>
            <span className="stocks-toolbar-meta">{filtered.length} of {payload.stocks.length} stocks</span>
          </div>

          <div className="stocks-list">
            {filtered.map((stock) => {
              const holding = holdingFor(payload, stock.id);
              const r = holding ? roiFor(stock, holding) : null;
              const dayPct = stock.performance.lastDay.changePercentage;
              const weekPct = stock.performance.lastWeek.changePercentage;
              return (
                <article key={stock.id} className="card stocks-card">
                  <div className="stocks-card-head">
                    <div className="stocks-card-id">
                      <StockLogo stock={stock} />
                      <div className="stocks-card-name">
                        <span className="stocks-ticker">{stock.acronym || `#${stock.id}`}</span>
                        <strong className="stocks-name">{stock.name}</strong>
                      </div>
                    </div>
                    <div className="stocks-price">
                      <strong>${stock.price.toFixed(2)}</strong>
                      <span className={dayPct >= 0 ? 'is-up' : 'is-down'}>
                        {dayPct >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {formatPct(dayPct)}
                      </span>
                    </div>
                  </div>

                  <div className="stocks-chart-wrap">
                    <MiniChart points={stock.history} />
                  </div>

                  <div className="stocks-metrics">
                    <div>
                      <span>24h</span>
                      <strong className={dayPct >= 0 ? 'is-up' : 'is-down'}>{formatPct(dayPct)}</strong>
                    </div>
                    <div>
                      <span>7d</span>
                      <strong className={weekPct >= 0 ? 'is-up' : 'is-down'}>{formatPct(weekPct)}</strong>
                    </div>
                    <div>
                      <span>Cap</span>
                      <strong>${formatNumber(Math.round(stock.cap))}</strong>
                    </div>
                    <div>
                      <span>Investors</span>
                      <strong>{formatNumber(stock.investors)}</strong>
                    </div>
                  </div>

                  <div className="stocks-benefit">
                    <Gift size={13} aria-hidden="true" />
                    <div className="stocks-benefit-copy">
                      <span className="stocks-benefit-type">
                        {stock.bonus.passive ? 'Passive' : 'Active'} benefit
                        {!stock.bonus.passive && stock.bonus.frequency > 0
                          ? ` · every ${stock.bonus.frequency} day${stock.bonus.frequency === 1 ? '' : 's'}`
                          : ''}
                        {stock.bonus.requirement > 0 ? ` · ${formatNumber(stock.bonus.requirement)} shares per block` : ''}
                      </span>
                      <strong className="stocks-benefit-desc">
                        {stock.bonus.description || 'No benefit listed'}
                      </strong>
                    </div>
                  </div>

                  {holding ? (
                    <div className="stocks-holding">
                      <div className="stocks-holding-head">
                        <span className="eyebrow">Your position</span>
                        <strong>{formatNumber(holding.shares)} shares</strong>
                      </div>
                      <div className="stocks-holding-grid">
                        <div>
                          <span>Invested</span>
                          <strong>${formatNumber(Math.round(r!.invested))}</strong>
                        </div>
                        <div>
                          <span>Market value</span>
                          <strong>${formatNumber(Math.round(r!.marketValue))}</strong>
                        </div>
                        <div>
                          <span>ROI</span>
                          <strong className={r!.roi !== null && r!.roi >= 0 ? 'is-up' : 'is-down'}>
                            {r!.roi === null ? '—' : `${r!.roi >= 0 ? '+' : ''}${r!.roi.toFixed(2)}%`}
                          </strong>
                        </div>
                        <div>
                          <span>Bonus</span>
                          <strong>{holding.bonus.available ? 'Ready' : `${(holding.bonus.progress * 100).toFixed(0)}%`}</strong>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="stocks-no-holding">Not owned</div>
                  )}
                </article>
              );
            })}
            {filtered.length === 0 && (
              <EmptyState icon={<Activity size={22} />} title="No stock matches" text="Try another name or ticker." />
            )}
          </div>
        </>
      )}

      {payload && loading && loadingBlock}
    </div>
  );
}
