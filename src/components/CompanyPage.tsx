import { Fragment, useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  ChevronDown,
  Clock,
  Download,
  Info,
  KeyRound,
  ListChecks,
  LockKeyhole,
  Megaphone,
  Package,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  CompanyEmployeeInfo,
  CompanyInfo,
  CompanyWarning,
  SnapshotSource,
} from '../../shared/types';
import { formatCompact, formatNumber, pluralize, relativeTime } from '../lib/format';
import {
  buildProfitReport,
  buildRecapCsv,
  buildStockHistory,
  COMPANY_WARNING_LABELS,
  companyChecks,
  EFFECTIVENESS_PARTS,
  employeeAddiction,
  FINANCE_RANGES,
  formatDollars,
  formatSignedPercent,
  fullDate,
  rangeDays,
  rangeTitle,
  recapDate,
  shortDate,
  stockStatus,
  summarizeDays,
  timeUntil,
  totalDailyWages,
  type FinanceRange,
  type ProfitReport,
} from '../lib/company';
import { Avatar, EmptyState } from './ui';

interface CompanyPageProps {
  company: CompanyInfo | null;
  warnings: CompanyWarning[];
  source: SnapshotSource;
  nowMs: number;
  onOpenConnect: () => void;
}

function activityKey(status: string): 'online' | 'idle' | 'offline' {
  if (status === 'Online') return 'online';
  if (status === 'Idle') return 'idle';
  return 'offline';
}

function CompanyStatus({ employee }: { employee: CompanyEmployeeInfo }) {
  const key = activityKey(employee.lastAction.status);
  const showState = employee.state !== 'Okay' && employee.state !== 'Abroad';
  return (
    <div className="status-cell">
      <span className={`status-pill status-${key}`}>
        <span className="status-dot" />
        {key === 'online' ? 'Online' : key === 'idle' ? 'Idle' : 'Offline'}
      </span>
      {showState && <span className={`state-tag state-${employee.state.toLowerCase()}`}>{employee.state}</span>}
    </div>
  );
}

function AccessNotice({ warnings, onOpenConnect }: { warnings: CompanyWarning[]; onOpenConnect: () => void }) {
  if (warnings.length === 0) return null;
  return (
    <div className="notice notice-warn" role="status">
      <Info size={18} />
      <div>
        <strong>Some company data needs more access.</strong>
        <ul>
          {warnings.map((warning) => (
            <li key={warning.module}>
              <b>{COMPANY_WARNING_LABELS[warning.module]}:</b> {warning.message}
            </li>
          ))}
        </ul>
        <p>
          Use a Limited Access key from the company director to unlock wages, daily profit, the ad budget, stock and
          applications. Full Access is not required.
        </p>
        <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
          Open API settings <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

/* ---------- Company overview (hero) ---------- */

function CompanyHero({ company, report }: { company: CompanyInfo; report: ProfitReport | null }) {
  const { profile } = company;
  const management = profile.management;
  const wages = totalDailyWages(company.employees);
  const openDesks = Math.max(0, profile.employees.capacity - profile.employees.hired);
  const adShare = management && profile.income.daily > 0 ? (management.adBudget / profile.income.daily) * 100 : null;
  const stockInfo = stockStatus(company.stock);
  const checks = companyChecks(company, report);

  const latest = report?.latest ?? null;
  const previous = report && report.days.length > 1 ? report.days[report.days.length - 2] : null;
  const delta = latest && previous ? latest.profit - previous.profit : null;
  const deltaPercent =
    latest && previous && delta !== null && previous.profit !== 0 ? (delta / Math.abs(previous.profit)) * 100 : null;

  const facts: Array<{ label: string; value: string; sub: string; tone?: 'good' | 'warn' }> = [
    {
      label: 'Daily income',
      value: formatDollars(profile.income.daily, true),
      sub: `Weekly ${formatDollars(profile.income.weekly, true)}`,
    },
    {
      label: 'Daily wages',
      value: wages.missing === 0 ? formatDollars(wages.total, true) : '—',
      sub:
        wages.missing === 0
          ? pluralize(company.employees.length, 'employee')
          : `${wages.missing} of ${company.employees.length} wages hidden`,
    },
    {
      label: 'Ad budget',
      value: management ? formatDollars(management.adBudget, true) : '—',
      sub: management
        ? `${adShare === null ? '—' : `${adShare.toFixed(1)}%`} of daily income`
        : 'Director key needed',
    },
    {
      label: 'Staff desks',
      value: `${formatNumber(profile.employees.hired)} / ${formatNumber(profile.employees.capacity)}`,
      sub: pluralize(openDesks, 'open desk'),
    },
    {
      label: 'Trains banked',
      value: management ? formatNumber(management.trains) : '—',
      sub: management ? 'Management upgrade' : 'Director key needed',
    },
    {
      label: 'Stock',
      value: stockInfo ? stockInfo.label : '—',
      sub: company.stock ? pluralize(company.stock.length, 'product') : 'Director key needed',
      tone: stockInfo && stockInfo.tone !== 'info' ? stockInfo.tone : undefined,
    },
  ];

  return (
    <section className="card company-hero" aria-labelledby="company-hero-title">
      <div className="company-hero-top">
        <div className="company-hero-identity">
          <span className="company-hero-mark" aria-hidden="true">
            <Building2 size={22} />
          </span>
          <div>
            <span className="eyebrow">Company overview</span>
            <h2 id="company-hero-title">{profile.name}</h2>
            <p>
              {profile.typeName} · {profile.rating} / 5 stars · Director {profile.director.name} ·{' '}
              {pluralize(profile.daysOld, 'day')} old
            </p>
          </div>
        </div>

        <div className="company-hero-profit">
          <span className="company-hero-profit-label">
            {latest ? `Profit, ${recapDate(latest.timestamp)}` : 'Est. daily profit'}
          </span>
          <strong
            className={`company-hero-profit-value ${
              latest ? (latest.profit >= 0 ? 'is-positive' : 'is-negative') : ''
            }`}
            title={latest ? formatDollars(latest.profit) : undefined}
          >
            {latest ? formatDollars(latest.profit, true) : '—'}
          </strong>
          {latest ? (
            <span className={`company-hero-delta ${delta === null ? '' : delta >= 0 ? 'is-up' : 'is-down'}`}>
              {delta !== null && (delta >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />)}
              {delta === null
                ? `Margin ${latest.margin.toFixed(1)}%`
                : `${delta >= 0 ? '+' : '-'}${formatDollars(Math.abs(delta), true)} vs previous day${
                    deltaPercent === null
                      ? ''
                      : ` (${deltaPercent >= 0 ? '+' : '-'}${Math.abs(deltaPercent).toFixed(1)}%)`
                  }`}
            </span>
          ) : (
            <span className="company-hero-delta">Director&rsquo;s Limited Access key needed</span>
          )}
        </div>
      </div>

      <dl className="company-hero-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd className={fact.tone ? `is-${fact.tone}` : ''}>
              {fact.value}
              <small>{fact.sub}</small>
            </dd>
          </div>
        ))}
      </dl>

      <div className="company-hero-checks">
        <span className="company-hero-checks-label">
          <ListChecks size={14} aria-hidden="true" /> Check today
        </span>
        {checks.length > 0 ? (
          <ul className="check-list">
            {checks.map((check) => (
              <li key={check.text} className={`check-item is-${check.tone}`}>
                <i aria-hidden="true" />
                {check.text}
              </li>
            ))}
          </ul>
        ) : (
          <span className="check-empty">Nothing needs attention today.</span>
        )}
      </div>
    </section>
  );
}

/* ---------- Daily profit and loss chart ---------- */

const CHART_DESKTOP = { w: 760, h: 250, pad: { top: 16, right: 14, bottom: 28, left: 58 } };
const CHART_MOBILE = { w: 380, h: 250, pad: { top: 14, right: 10, bottom: 26, left: 50 } };

function useCompactChart(): boolean {
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches,
  );
  useEffect(() => {
    const query = window.matchMedia('(max-width: 700px)');
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return compact;
}

const PROFIT_SERIES = [
  { key: 'income', label: 'Income', color: '#4ea6d7' },
  { key: 'stockCost', label: 'Cost of goods', color: '#fcbb00' },
  { key: 'wages', label: 'Wages', color: '#b58cf0' },
  { key: 'ads', label: 'Ad budget', color: '#f2a65a' },
  { key: 'profit', label: 'Profit / loss', color: '#8fe0a5' },
] as const;

type SeriesKey = (typeof PROFIT_SERIES)[number]['key'];

function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.pow(10, Math.floor(Math.log10(value)));
  const fraction = value / exponent;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * exponent;
}

function ProfitAndLossCard({
  report,
  range,
  onRangeChange,
}: {
  report: ProfitReport | null;
  range: FinanceRange;
  onRangeChange: (range: FinanceRange) => void;
}) {
  if (!report) {
    return (
      <section className="card company-finance-card" aria-labelledby="profit-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Daily profit report</span>
            <h2 id="profit-title">Profit and loss, day by day</h2>
          </div>
        </div>
        <EmptyState
          icon={<LockKeyhole size={20} />}
          title="Profit needs director data"
          text="Daily profit uses income, wages, stock cost and the ad budget. All four need a Limited Access key from the company director."
        />
      </section>
    );
  }
  return <ProfitAndLoss report={report} range={range} onRangeChange={onRangeChange} />;
}

function ProfitAndLoss({
  report,
  range,
  onRangeChange,
}: {
  report: ProfitReport;
  range: FinanceRange;
  onRangeChange: (range: FinanceRange) => void;
}) {
  const [hidden, setHidden] = useState<SeriesKey[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const clipId = useId();
  const compact = useCompactChart();
  const CHART_W = compact ? CHART_MOBILE.w : CHART_DESKTOP.w;
  const CHART_H = compact ? CHART_MOBILE.h : CHART_DESKTOP.h;
  const CHART_PAD = compact ? CHART_MOBILE.pad : CHART_DESKTOP.pad;

  const days = rangeDays(report.days, range);
  const summary = summarizeDays(days)!;
  const count = days.length;
  const lastDay = days[count - 1];
  const profitColor = lastDay.profit >= 0 ? '#8fe0a5' : '#ff9a9a';
  const hoverIndex = hover !== null && hover < count ? hover : null;
  const hoveredDay = hoverIndex !== null ? days[hoverIndex] : null;

  const visibleSeries = PROFIT_SERIES.filter(
    (series) => series.key === 'profit' || !hidden.includes(series.key),
  ).map((series) => series.key);

  const values: number[] = [];
  for (const day of days) {
    for (const key of visibleSeries) values.push(day[key]);
  }
  const maxValue = Math.max(0, ...values);
  const minValue = Math.min(0, ...values);
  const yMax = maxValue > 0 ? niceCeil(maxValue) : 1;
  const yMin = minValue < 0 ? -niceCeil(-minValue) : 0;

  const plotW = CHART_W - CHART_PAD.left - CHART_PAD.right;
  const plotH = CHART_H - CHART_PAD.top - CHART_PAD.bottom;
  const xAt = (index: number) => CHART_PAD.left + (count <= 1 ? plotW / 2 : (index / (count - 1)) * plotW);
  const yAt = (value: number) => CHART_PAD.top + (1 - (value - yMin) / (yMax - yMin)) * plotH;

  const gridTicks = [0, 1, 2, 3, 4].map((step) => yMin + ((yMax - yMin) * step) / 4);
  const labelEvery = Math.max(1, Math.ceil((count - 1) / 4));
  const xTicks: number[] = [];
  for (let index = count - 1; index >= 0; index -= labelEvery) xTicks.push(index);
  const firstTick = xTicks[xTicks.length - 1];
  if (firstTick > 0 && firstTick >= Math.ceil(labelEvery / 2)) xTicks.push(0);

  const pathFor = (key: SeriesKey) =>
    days
      .map((day, index) => `${index === 0 ? 'M' : 'L'}${xAt(index).toFixed(1)},${yAt(day[key]).toFixed(1)}`)
      .join(' ');
  const profitArea = `${pathFor('profit')} L${xAt(count - 1).toFixed(1)},${yAt(0).toFixed(1)} L${xAt(0).toFixed(
    1,
  )},${yAt(0).toFixed(1)} Z`;

  const toggleSeries = (key: SeriesKey) => {
    setHidden((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  };

  const handlePointer = (clientX: number, target: SVGSVGElement) => {
    const rect = target.getBoundingClientRect();
    if (rect.width === 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const svgX = ratio * CHART_W;
    const raw = count <= 1 ? 0 : ((svgX - CHART_PAD.left) / plotW) * (count - 1);
    setHover(Math.min(count - 1, Math.max(0, Math.round(raw))));
  };

  const tooltipLeft = hoverIndex !== null ? (xAt(hoverIndex) / CHART_W) * 100 : 0;

  return (
    <section className="card company-finance-card" aria-labelledby="profit-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Daily profit report</span>
          <h2 id="profit-title">Profit and loss, day by day</h2>
        </div>
        <div className="finance-head-right">
          <div className="filter-chips" role="group" aria-label="Profit chart range">
            {FINANCE_RANGES.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`filter-chip ${range === option.id ? 'is-active' : ''}`}
                aria-pressed={range === option.id}
                onClick={() => {
                  setHover(null);
                  onRangeChange(option.id);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="finance-body">
        <div className="finance-chart-wrap">
          <svg
            className="finance-chart"
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            role="img"
            aria-label={`Daily profit and loss for the ${rangeTitle(range, count).toLowerCase()}. Total profit ${formatDollars(
              summary.profit,
            )} on income of ${formatDollars(summary.income)}.`}
            onPointerMove={(event) => handlePointer(event.clientX, event.currentTarget)}
            onPointerDown={(event) => handlePointer(event.clientX, event.currentTarget)}
            onPointerLeave={() => setHover(null)}
            onPointerCancel={() => setHover(null)}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={CHART_PAD.left} y={0} width={plotW} height={CHART_H - CHART_PAD.bottom + 4} />
              </clipPath>
              <linearGradient id={`${clipId}-area`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={profitColor} stopOpacity="0.22" />
                <stop offset="100%" stopColor={profitColor} stopOpacity="0" />
              </linearGradient>
            </defs>

            {gridTicks.map((value) => (
              <g key={value}>
                <line
                  className="finance-grid-line"
                  x1={CHART_PAD.left}
                  x2={CHART_W - CHART_PAD.right}
                  y1={yAt(value)}
                  y2={yAt(value)}
                />
                <text
                  className="finance-axis-label"
                  x={CHART_PAD.left - 8}
                  y={yAt(value) + 3.5}
                  textAnchor="end"
                >
                  {formatDollars(value, true)}
                </text>
              </g>
            ))}

            {yMin < 0 && (
              <line
                className="finance-zero-line"
                x1={CHART_PAD.left}
                x2={CHART_W - CHART_PAD.right}
                y1={yAt(0)}
                y2={yAt(0)}
              />
            )}

            {xTicks.map((index) => (
              <text
                key={index}
                className="finance-axis-label"
                x={xAt(index)}
                y={CHART_H - 8}
                textAnchor={count > 1 && index === 0 ? 'start' : count > 1 && index === count - 1 ? 'end' : 'middle'}
              >
                {shortDate(days[index].timestamp)}
              </text>
            ))}

            <g clipPath={`url(#${clipId})`}>
              <path d={profitArea} fill={`url(#${clipId}-area)`} />
              {PROFIT_SERIES.filter((series) => series.key !== 'profit' && !hidden.includes(series.key)).map(
                (series) => (
                  <path
                    key={series.key}
                    className="finance-series-line"
                    d={pathFor(series.key)}
                    stroke={series.color}
                  />
                ),
              )}
              <path className="finance-series-line is-profit" d={pathFor('profit')} stroke={profitColor} />

              {hoverIndex !== null && (
                <line
                  className="finance-crosshair"
                  x1={xAt(hoverIndex)}
                  x2={xAt(hoverIndex)}
                  y1={CHART_PAD.top}
                  y2={CHART_H - CHART_PAD.bottom}
                />
              )}
              {hoverIndex !== null &&
                visibleSeries.map((key) => {
                  const series = PROFIT_SERIES.find((item) => item.key === key)!;
                  return (
                    <circle
                      key={key}
                      className="finance-dot"
                      cx={xAt(hoverIndex)}
                      cy={yAt(days[hoverIndex][key])}
                      r={key === 'profit' ? 4.5 : 3.2}
                      fill={key === 'profit' ? profitColor : series.color}
                    />
                  );
                })}
            </g>

            <rect
              x={CHART_PAD.left}
              y={CHART_PAD.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              aria-hidden="true"
            />
          </svg>

          {hoveredDay && hoverIndex !== null && (
            <div
              className="finance-tooltip"
              aria-hidden="true"
              style={{
                left: `${tooltipLeft}%`,
                transform: `translateX(${tooltipLeft < 24 ? '0' : tooltipLeft > 76 ? '-100%' : '-50%'})`,
              }}
            >
              <strong className="finance-tooltip-title">{recapDate(hoveredDay.timestamp)}</strong>
              {PROFIT_SERIES.filter((series) => series.key !== 'profit').map((series) => (
                <span className="finance-tooltip-row" key={series.key}>
                  <span>
                    <i style={{ background: series.color }} />
                    {series.label}
                  </span>
                  <b>{formatDollars(hoveredDay[series.key])}</b>
                </span>
              ))}
              <span className="finance-tooltip-row is-profit">
                <span>
                  <i style={{ background: profitColor }} />
                  Profit / loss
                </span>
                <b className={hoveredDay.profit >= 0 ? 'is-positive' : 'is-negative'}>
                  {formatDollars(hoveredDay.profit)}
                </b>
              </span>
            </div>
          )}
        </div>

        <aside className="finance-aside" aria-label="Range summary">
          <div className="finance-aside-head">
            <span>{rangeTitle(range, count)}</span>
            <span>{pluralize(count, 'closed day')}</span>
          </div>

          <div className="finance-series">
            {PROFIT_SERIES.filter((series) => series.key !== 'profit').map((series) => {
              const off = hidden.includes(series.key);
              return (
                <button
                  key={series.key}
                  type="button"
                  className={`finance-series-btn ${off ? 'is-off' : ''}`}
                  aria-pressed={!off}
                  title={off ? `Show the ${series.label} line` : `Hide the ${series.label} line`}
                  onClick={() => toggleSeries(series.key)}
                >
                  <span className="finance-series-dot" style={{ background: series.color }} aria-hidden="true" />
                  <span>{series.label}</span>
                  <strong>{formatDollars(summary[series.key], true)}</strong>
                </button>
              );
            })}
            <div className="finance-series-row is-profit">
              <span className="finance-series-dot" style={{ background: profitColor }} aria-hidden="true" />
              <span>Profit / loss</span>
              <strong className={summary.profit >= 0 ? 'is-positive' : 'is-negative'}>
                {formatDollars(summary.profit, true)}
              </strong>
            </div>
          </div>

          <dl className="finance-totals">
            <div>
              <dt>Per day</dt>
              <dd className={summary.perDay >= 0 ? 'is-positive' : 'is-negative'}>
                {formatDollars(summary.perDay, true)}
              </dd>
            </div>
            <div>
              <dt>Average margin</dt>
              <dd>{summary.averageMargin.toFixed(1)}%</dd>
            </div>
            <div>
              <dt>Best day</dt>
              <dd title={recapDate(summary.best.timestamp)}>
                {formatDollars(summary.best.profit, true)}
              </dd>
            </div>
            <div>
              <dt>Weakest day</dt>
              <dd className={summary.worst.profit >= 0 ? '' : 'is-negative'}>
                {formatDollars(summary.worst.profit, true)}
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      <p className="module-note">
        <Info size={13} /> Estimate: daily income minus current daily wages, stock cost and the ad budget setting.
        Wages and ads use current values because Torn does not return a day-by-day history for them. Tap a legend row
        to hide or show its line.
      </p>
    </section>
  );
}

/* ---------- Stock analysis ---------- */

function StockAnalysisCard({
  company,
  report,
  range,
}: {
  company: CompanyInfo;
  report: ProfitReport | null;
  range: FinanceRange;
}) {
  if (!report) {
    return (
      <section className="card company-finance-card" aria-labelledby="stock-history-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Stock analysis</span>
            <h2 id="stock-history-title">Units sold by product, day by day</h2>
          </div>
        </div>
        <EmptyState
          icon={<LockKeyhole size={20} />}
          title="Stock history needs director data"
          text="Daily product sales come from Torn's income chart, which needs a Limited Access key from the company director."
        />
      </section>
    );
  }
  return <StockAnalysis company={company} report={report} range={range} />;
}

function StockAnalysis({
  company,
  report,
  range,
}: {
  company: CompanyInfo;
  report: ProfitReport;
  range: FinanceRange;
}) {
  const [mode, setMode] = useState<'units' | 'sales'>('units');
  const days = rangeDays(report.days, range);
  const history = useMemo(() => buildStockHistory(days, company.stock), [days, company.stock]);

  if (history.columns.length === 0 || history.rows.length === 0) {
    return (
      <section className="card company-finance-card" aria-labelledby="stock-history-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Stock analysis</span>
            <h2 id="stock-history-title">Units sold by product, day by day</h2>
          </div>
        </div>
        <EmptyState
          icon={<Package size={20} />}
          title="No product sales in this range"
          text="Torn did not return product lines for these days in the income chart."
        />
      </section>
    );
  }

  const rows = [...history.rows].reverse();
  const cells = (units: number, sales: number) =>
    mode === 'units' ? formatNumber(units) : formatDollars(sales, true);

  return (
    <section className="card company-finance-card" aria-labelledby="stock-history-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Stock analysis</span>
          <h2 id="stock-history-title">
            {mode === 'units' ? 'Units sold by product, day by day' : 'Sales by product, day by day'}
          </h2>
        </div>
        <div className="finance-head-right">
          <span className="chip chip-soft">{rangeTitle(range, history.rows.length)}</span>
          <div className="filter-chips" role="group" aria-label="Stock table values">
            <button
              type="button"
              className={`filter-chip ${mode === 'units' ? 'is-active' : ''}`}
              aria-pressed={mode === 'units'}
              onClick={() => setMode('units')}
            >
              Units
            </button>
            <button
              type="button"
              className={`filter-chip ${mode === 'sales' ? 'is-active' : ''}`}
              aria-pressed={mode === 'sales'}
              onClick={() => setMode('sales')}
            >
              Sales
            </button>
          </div>
        </div>
      </div>

      <div className="finance-table-scroll">
        <table className="finance-table stock-history-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              {history.columns.map((column) => (
                <th scope="col" key={column.id}>
                  {column.name}
                </th>
              ))}
              <th scope="col" className="is-total-col">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.timestamp}>
                <td>{recapDate(row.timestamp)}</td>
                {history.columns.map((column, index) => (
                  <td key={column.id}>{cells(row.units[index], row.sales[index])}</td>
                ))}
                <td className="is-total-col">{cells(row.totalUnits, row.totalSales)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Average / day</td>
              {history.columns.map((column, index) => (
                <td key={column.id}>{cells(history.columnAverageUnits[index], history.columnAverageSales[index])}</td>
              ))}
              <td className="is-total-col">{cells(history.averageUnits, history.averageSales)}</td>
            </tr>
            <tr>
              <td>Total</td>
              {history.columns.map((column, index) => (
                <td key={column.id}>{cells(history.columnTotalUnits[index], history.columnTotalSales[index])}</td>
              ))}
              <td className="is-total-col">{cells(history.totalUnits, history.totalSales)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="money-note">
        Units and sales come from Torn&rsquo;s daily income chart for each product. Average / day uses every closed
        day in the range above. Swipe the table sideways on a small screen to see every product.
      </p>
    </section>
  );
}

/* ---------- Daily recap ---------- */

function DailyRecapCard({
  report,
  range,
  companyName,
}: {
  report: ProfitReport | null;
  range: FinanceRange;
  companyName: string;
}) {
  if (!report) {
    return (
      <section className="card company-finance-card" aria-labelledby="recap-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Daily recap</span>
            <h2 id="recap-title">Every closed day in one table</h2>
          </div>
        </div>
        <EmptyState
          icon={<LockKeyhole size={20} />}
          title="Daily recap needs director data"
          text="Income, stock cost, wages and the ad budget come from Torn. All four need a Limited Access key from the company director."
        />
      </section>
    );
  }
  return <DailyRecap report={report} range={range} companyName={companyName} />;
}

function DailyRecap({
  report,
  range,
  companyName,
}: {
  report: ProfitReport;
  range: FinanceRange;
  companyName: string;
}) {
  const days = rangeDays(report.days, range);
  const summary = summarizeDays(days)!;
  const rows = [...days].reverse();

  const downloadCsv = () => {
    const blob = new Blob([buildRecapCsv(days)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug || 'company'}-daily-recap.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card company-finance-card" aria-labelledby="recap-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Daily recap</span>
          <h2 id="recap-title">Every closed day in one table</h2>
        </div>
        <div className="finance-head-right">
          <span className="chip chip-soft">{rangeTitle(range, summary.count)}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={downloadCsv}>
            <Download size={14} aria-hidden="true" /> Download CSV
          </button>
        </div>
      </div>

      <div className="finance-table-scroll">
        <table className="finance-table recap-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Income</th>
              <th scope="col">Cost of goods</th>
              <th scope="col">Wages</th>
              <th scope="col">Ad budget</th>
              <th scope="col">Profit / loss</th>
              <th scope="col">Margin</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((day) => (
              <tr key={day.timestamp}>
                <td>{recapDate(day.timestamp)}</td>
                <td>{formatDollars(day.income)}</td>
                <td>{day.stockCost > 0 ? formatDollars(day.stockCost) : '—'}</td>
                <td>{formatDollars(day.wages)}</td>
                <td>{formatDollars(day.ads)}</td>
                <td className={day.profit >= 0 ? 'is-positive' : 'is-negative'}>{formatDollars(day.profit)}</td>
                <td>{day.margin.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total · {pluralize(summary.count, 'day')}</td>
              <td>{formatDollars(summary.income)}</td>
              <td>{formatDollars(summary.stockCost)}</td>
              <td>{formatDollars(summary.wages)}</td>
              <td>{formatDollars(summary.ads)}</td>
              <td className={summary.profit >= 0 ? 'is-positive' : 'is-negative'}>
                {formatDollars(summary.profit)}
              </td>
              <td title="Average margin over the range">{summary.averageMargin.toFixed(1)}%</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="money-note">
        <Info size={13} /> The total row uses the average margin for the range. Torn does not return a profit total,
        so profit is an estimate from income minus stock cost, wages and the ad budget setting. The CSV holds the rows
        shown here, newest first.
      </p>
    </section>
  );
}

function CompanyFinance({ company, report }: { company: CompanyInfo; report: ProfitReport | null }) {
  const [range, setRange] = useState<FinanceRange>('30d');
  return (
    <>
      <ProfitAndLossCard report={report} range={range} onRangeChange={setRange} />
      <StockAnalysisCard company={company} report={report} range={range} />
      <DailyRecapCard report={report} range={range} companyName={company.profile.name} />
    </>
  );
}

/* ---------- Company health and stock ---------- */

function HealthCard({ company }: { company: CompanyInfo }) {
  const { profile } = company;
  const management = profile.management;

  if (!management) {
    return (
      <section className="card company-health-card" aria-labelledby="health-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">At a glance</span>
            <h2 id="health-title">Company facts</h2>
          </div>
          <span className="chip chip-soft">{profile.rating} / 5 stars</span>
        </div>
        <dl className="health-facts">
          <div>
            <dt>Type</dt>
            <dd>{profile.typeName}</dd>
          </div>
          <div>
            <dt>Rating</dt>
            <dd>{formatNumber(profile.rating)} / 5</dd>
          </div>
          <div>
            <dt>Director</dt>
            <dd>{profile.director.name}</dd>
          </div>
          <div>
            <dt>Staff</dt>
            <dd>
              {profile.employees.hired} of {profile.employees.capacity}
            </dd>
          </div>
          <div>
            <dt>Customers / day</dt>
            <dd>{formatNumber(profile.customers.daily)}</dd>
          </div>
          <div>
            <dt>Customers / week</dt>
            <dd>{formatNumber(profile.customers.weekly)}</dd>
          </div>
          <div>
            <dt>Company age</dt>
            <dd>{formatNumber(profile.daysOld)} days</dd>
          </div>
          <div>
            <dt>Applications</dt>
            <dd>{profile.applicationsAllowed ? 'Open' : 'Closed'}</dd>
          </div>
        </dl>
        <p className="money-note">
          Funds, popularity, efficiency, environment, trains and the ad budget appear here with the director&rsquo;s
          Limited Access key.
        </p>
      </section>
    );
  }

  const staffPercent = profile.employees.capacity > 0 ? (profile.employees.hired / profile.employees.capacity) * 100 : 0;
  const healthRows = [
    { label: 'Popularity', value: `${formatNumber(management.popularity)}%`, percent: management.popularity },
    { label: 'Efficiency', value: `${formatNumber(management.efficiency)}%`, percent: management.efficiency },
    { label: 'Environment', value: `${formatNumber(management.environment)}%`, percent: management.environment },
    { label: 'Trains banked', value: `${formatNumber(management.trains)} / 20`, percent: (management.trains / 20) * 100 },
    {
      label: 'Staff desks',
      value: `${formatNumber(profile.employees.hired)} / ${formatNumber(profile.employees.capacity)}`,
      percent: staffPercent,
    },
  ];

  return (
    <section className="card company-health-card" aria-labelledby="health-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Company health</span>
          <h2 id="health-title">How the company is running</h2>
        </div>
        <span className="chip chip-soft">{profile.rating} / 5 stars</span>
      </div>

      <div className="health-rows">
        {healthRows.map((row) => (
          <div className="health-row" key={row.label}>
            <div className="health-row-top">
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
            <div className="meter health-meter" aria-hidden="true">
              <span style={{ width: `${Math.max(0, Math.min(100, row.percent))}%` }} />
            </div>
          </div>
        ))}
      </div>

      <dl className="health-facts health-facts-compact">
        <div>
          <dt>Funds</dt>
          <dd title={formatDollars(management.funds)}>{formatDollars(management.funds, true)}</dd>
        </div>
        <div>
          <dt>Company value</dt>
          <dd title={formatDollars(management.value)}>{formatDollars(management.value, true)}</dd>
        </div>
        <div>
          <dt>Staff room</dt>
          <dd>{management.upgrades.staffRoom}</dd>
        </div>
        <div>
          <dt>Storage</dt>
          <dd>
            {management.upgrades.storage}
            {management.upgrades.storageCapacity > 0 ? ` (${formatCompact(management.upgrades.storageCapacity)})` : ''}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function StockCard({ company, onOpenConnect }: { company: CompanyInfo; onOpenConnect: () => void }) {
  const stock = company.stock;
  return (
    <section className="card company-stock-card" aria-labelledby="stock-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Products</span>
          <h2 id="stock-title">Stock and shelf prices</h2>
        </div>
        {stock && <span className="chip chip-soft">{pluralize(stock.length, 'product')}</span>}
      </div>

      {!stock ? (
        <div className="company-locked">
          <span className="company-locked-icon">
            <Package size={18} />
          </span>
          <div>
            <strong>Stock needs the director&rsquo;s Limited Access key</strong>
            <p>Stock levels, orders, shelf prices and daily unit sales come from the company stock selection.</p>
            <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
              Open API settings <ArrowRight size={13} />
            </button>
          </div>
        </div>
      ) : stock.length === 0 ? (
        <EmptyState icon={<Package size={20} />} title="No products found" text="Torn returned an empty stock list." />
      ) : (
        <div className="stock-list">
          {stock.map((item) => {
            const margin = item.price - item.cost;
            return (
              <div className="stock-row" key={item.id}>
                <div className="stock-main">
                  <strong>{item.name}</strong>
                  <span>
                    Price {formatDollars(item.price)} · RRP {formatDollars(item.rrp)} · Cost {formatDollars(item.cost)}
                    {margin > 0 ? ` · +${formatDollars(margin)} per sale` : ''}
                  </span>
                </div>
                <div className="stock-cell">
                  <span>In stock</span>
                  <strong>{formatNumber(item.inStock)}</strong>
                </div>
                <div className="stock-cell">
                  <span>On order</span>
                  <strong className={item.onOrder === 0 ? 'muted' : ''}>{formatNumber(item.onOrder)}</strong>
                </div>
                <div className="stock-cell">
                  <span>Sold / day</span>
                  <strong>{formatNumber(item.soldAmount)}</strong>
                </div>
                <div className="stock-cell">
                  <span>Daily sales</span>
                  <strong title={formatDollars(item.soldWorth)}>{formatDollars(item.soldWorth, true)}</strong>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

type EmployeeSort = 'effectiveness' | 'addiction' | 'wage' | 'days' | 'name';

const SORT_OPTIONS: Array<{ id: EmployeeSort; label: string }> = [
  { id: 'effectiveness', label: 'Highest effectiveness' },
  { id: 'addiction', label: 'Highest addiction' },
  { id: 'wage', label: 'Highest wage' },
  { id: 'days', label: 'Longest serving' },
  { id: 'name', label: 'Name (A–Z)' },
];

function sortEmployees(list: CompanyEmployeeInfo[], sort: EmployeeSort): CompanyEmployeeInfo[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sort === 'effectiveness') return (b.effectiveness?.total ?? -1) - (a.effectiveness?.total ?? -1);
    if (sort === 'addiction') return (employeeAddiction(a) ?? 1) - (employeeAddiction(b) ?? 1);
    if (sort === 'wage') return (b.wage ?? -1) - (a.wage ?? -1);
    if (sort === 'days') return b.daysInCompany - a.daysInCompany;
    return a.name.localeCompare(b.name);
  });
  return copy;
}

function EmployeeDetail({ employee }: { employee: CompanyEmployeeInfo }) {
  const eff = employee.effectiveness;
  return (
    <div className="employee-detail">
      <div className="employee-detail-block">
        <span className="detail-label">Effectiveness breakdown</span>
        {eff ? (
          <div className="eff-parts">
            {EFFECTIVENESS_PARTS.map((part) => {
              const value = eff[part.key];
              return (
                <div className={`eff-part ${value < 0 ? 'is-penalty' : ''}`} key={part.key}>
                  <span>{part.label}</span>
                  <strong>{formatSignedPercent(value)}</strong>
                </div>
              );
            })}
            <div className="eff-part is-total">
              <span>Total</span>
              <strong>{eff.total}</strong>
            </div>
          </div>
        ) : (
          <p className="drawer-empty">This key does not include effectiveness numbers.</p>
        )}
      </div>
      <div className="employee-detail-block">
        <span className="detail-label">Staff file</span>
        <dl className="detail-facts">
          <div>
            <dt>Position</dt>
            <dd>{employee.position}</dd>
          </div>
          <div>
            <dt>Joined company</dt>
            <dd>{employee.joinedAt ? fullDate(employee.joinedAt) : 'Not shared with this key'}</dd>
          </div>
          <div>
            <dt>Days in company</dt>
            <dd>{formatNumber(employee.daysInCompany)}</dd>
          </div>
          <div>
            <dt>Daily wage</dt>
            <dd>{employee.wage === null ? 'Hidden with this key' : formatDollars(employee.wage)}</dd>
          </div>
          <div>
            <dt>Daily value</dt>
            <dd>
              {employee.value === null
                ? 'Not available (no secretary or lower key access)'
                : formatDollars(employee.value)}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{employee.statusDescription}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function EmployeesCard({ company }: { company: CompanyInfo }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<EmployeeSort>('effectiveness');
  const [onlyAddiction, setOnlyAddiction] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const { employees } = company;

  const withAddiction = useMemo(
    () => employees.filter((employee) => (employeeAddiction(employee) ?? 0) < 0).length,
    [employees],
  );
  const knownEffectiveness = employees.filter((employee) => employee.effectiveness !== null);
  const avgEffectiveness =
    knownEffectiveness.length > 0
      ? Math.round(
          knownEffectiveness.reduce((sum, employee) => sum + (employee.effectiveness?.total ?? 0), 0) /
            knownEffectiveness.length,
        )
      : null;
  const wages = totalDailyWages(employees);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = employees.filter((employee) => {
      if (onlyAddiction && (employeeAddiction(employee) ?? 0) >= 0) return false;
      if (needle && !`${employee.name} ${employee.position}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    return sortEmployees(list, sort);
  }, [employees, onlyAddiction, query, sort]);

  const filtersActive = query.trim().length > 0 || onlyAddiction;
  const clearFilters = () => {
    setQuery('');
    setOnlyAddiction(false);
  };

  return (
    <section className="card table-card company-employees-card" aria-labelledby="company-employees-title">
      <div className="table-toolbar">
        <div className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or position"
            aria-label="Search employees by name or position"
          />
          {query && (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </div>

        <div className="filter-chips" role="group" aria-label="Filter employees">
          <button
            type="button"
            className={`filter-chip ${onlyAddiction ? '' : 'is-active'}`}
            aria-pressed={!onlyAddiction}
            onClick={() => setOnlyAddiction(false)}
          >
            All staff <span>{employees.length}</span>
          </button>
          <button
            type="button"
            className={`filter-chip ${onlyAddiction ? 'is-active' : ''}`}
            aria-pressed={onlyAddiction}
            onClick={() => setOnlyAddiction(true)}
          >
            With addiction <span>{withAddiction}</span>
          </button>
        </div>

        <label className="sort-field">
          <span>Sort</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as EmployeeSort)}>
            {SORT_OPTIONS.map((option) => (
              <option value={option.id} key={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="table-meta">
        <h2 id="company-employees-title" className="sr-only">
          Company employees
        </h2>
        <span>
          Showing {filtered.length} of {employees.length} employees
          {avgEffectiveness !== null ? ` · average effectiveness ${avgEffectiveness}` : ''}
          {withAddiction > 0 ? ` · ${withAddiction} with addiction` : ''}
          {wages.missing === 0 ? ` · wages ${formatDollars(wages.total, true)} / day` : ''}
        </span>
        {filtersActive && (
          <button type="button" className="card-link" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {employees.length === 0 ? (
        <EmptyState
          icon={<Users size={22} />}
          title="No employees found"
          text="Torn returned an empty employee list for this company. Check that the key owner works at the company, then sync again."
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Search size={22} />} title="No employees match" text="Try another name, position or filter.">
          <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <div className="table-scroll company-table-scroll">
          <table className="member-table company-employee-table">
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Status</th>
                <th scope="col">Effectiveness</th>
                <th scope="col">Addiction</th>
                <th scope="col">Wage / day</th>
                <th scope="col">Working stats</th>
                <th scope="col">
                  <span className="sr-only">Details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((employee) => {
                const eff = employee.effectiveness;
                const addiction = employeeAddiction(employee);
                const open = expandedId === employee.id;
                return (
                  <Fragment key={employee.id}>
                    <tr className={open ? 'is-expanded' : ''}>
                      <td>
                        <div className="member-cell">
                          <Avatar id={employee.id} name={employee.name} size="md" />
                          <span className="member-copy">
                            <strong>{employee.name}</strong>
                            <span>
                              {employee.position} · {formatNumber(employee.daysInCompany)} days
                            </span>
                          </span>
                        </div>
                      </td>
                      <td>
                        <CompanyStatus employee={employee} />
                      </td>
                      <td>
                        {eff ? (
                          <div className="eff-cell">
                            <strong>{eff.total}</strong>
                            <span className="eff-meter" aria-hidden="true">
                              <i style={{ width: `${Math.max(0, Math.min(100, eff.total))}%` }} />
                            </span>
                          </div>
                        ) : (
                          <span className="muted">Hidden</span>
                        )}
                      </td>
                      <td>
                        {addiction === null ? (
                          <span className="muted">Hidden</span>
                        ) : addiction === 0 ? (
                          <span className="addiction-val is-clean">None</span>
                        ) : (
                          <span className={`addiction-val ${addiction < 0 ? 'is-penalty' : ''}`}>
                            {formatSignedPercent(addiction)} <small>pts</small>
                          </span>
                        )}
                      </td>
                      <td>
                        {employee.wage === null ? (
                          <span className="muted">Hidden</span>
                        ) : (
                          <span className="mono">{formatDollars(employee.wage)}</span>
                        )}
                      </td>
                      <td>
                        {employee.stats ? (
                          <span
                            className="stats-cell mono"
                            title={`Manual labor ${formatNumber(employee.stats.manualLabor)} · Intelligence ${formatNumber(employee.stats.intelligence)} · Endurance ${formatNumber(employee.stats.endurance)}`}
                          >
                            <span>M {formatCompact(employee.stats.manualLabor)}</span>
                            <span>I {formatCompact(employee.stats.intelligence)}</span>
                            <span>E {formatCompact(employee.stats.endurance)}</span>
                          </span>
                        ) : (
                          <span className="muted">Hidden</span>
                        )}
                      </td>
                      <td className="employee-expand-cell">
                        <button
                          type="button"
                          className={`icon-btn icon-btn-sm chevron-btn ${open ? 'is-open' : ''}`}
                          aria-expanded={open}
                          aria-controls={`employee-detail-${employee.id}`}
                          aria-label={`${open ? 'Hide' : 'Show'} details for ${employee.name}`}
                          onClick={() => setExpandedId(open ? null : employee.id)}
                        >
                          <ChevronDown size={16} />
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="employee-detail-row" id={`employee-detail-${employee.id}`}>
                        <td colSpan={7}>
                          <EmployeeDetail employee={employee} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="company-table-note">
        <Info size={13} /> Addiction is a penalty on effectiveness. A value of -18 means the employee loses 18 points.
        Open the arrow on a row for the full breakdown. On a small screen, swipe the table sideways to see every
        column. Wage, value and joined date need the director&rsquo;s Limited Access key.
      </p>
    </section>
  );
}

function ApplicationsCard({
  company,
  nowMs,
  onOpenConnect,
}: {
  company: CompanyInfo;
  nowMs: number;
  onOpenConnect: () => void;
}) {
  const applications = company.applications;
  return (
    <section className="card company-apps-card" aria-labelledby="company-apps-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Hiring</span>
          <h2 id="company-apps-title">Applications</h2>
        </div>
        {applications && <span className="chip chip-soft">{pluralize(applications.length, 'applicant')}</span>}
      </div>

      {applications === null ? (
        <div className="company-locked">
          <span className="company-locked-icon">
            <UserCheck size={18} />
          </span>
          <div>
            <strong>Applications need the director&rsquo;s Limited Access key</strong>
            <p>Open applications, working stats and applicant messages load with that key.</p>
            <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
              Open API settings <ArrowRight size={13} />
            </button>
          </div>
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          icon={<UserCheck size={20} />}
          title="No open applications"
          text="When players apply to the company, they will appear here with their working stats."
        />
      ) : (
        <>
          <div className="application-list">
            {applications.map((application) => (
              <div className="application-row" key={application.player.id}>
                <Avatar id={application.player.id} name={application.player.name} size="md" />
                <div className="application-copy">
                  <strong>{application.player.name}</strong>
                  <span>
                    Level {application.player.level} · {application.status} · expires {timeUntil(application.expiresAt, nowMs)}
                  </span>
                  {application.message && <p>&ldquo;{application.message}&rdquo;</p>}
                </div>
                <span
                  className="stats-cell mono application-stats"
                  title={`Manual labor ${formatNumber(application.player.stats.manualLabor)} · Intelligence ${formatNumber(application.player.stats.intelligence)} · Endurance ${formatNumber(application.player.stats.endurance)}`}
                >
                  <span>M {formatCompact(application.player.stats.manualLabor)}</span>
                  <span>I {formatCompact(application.player.stats.intelligence)}</span>
                  <span>E {formatCompact(application.player.stats.endurance)}</span>
                </span>
              </div>
            ))}
          </div>
          <p className="money-note">Accept or decline applicants on Torn. Tornwatch only reads the list.</p>
        </>
      )}
    </section>
  );
}

function NewsCard({ company, nowMs, onOpenConnect }: { company: CompanyInfo; nowMs: number; onOpenConnect: () => void }) {
  const news = company.news;
  return (
    <section className="card company-news-card" aria-labelledby="company-news-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Company log</span>
          <h2 id="company-news-title">Latest company news</h2>
        </div>
        {news && <span className="chip chip-soft">{pluralize(news.length, 'entry', 'entries')}</span>}
      </div>

      {news === null ? (
        <div className="company-locked">
          <span className="company-locked-icon">
            <Megaphone size={18} />
          </span>
          <div>
            <strong>Company news needs the director&rsquo;s Limited Access key</strong>
            <p>Daily reports, budget changes, hires, stock orders and trains show here.</p>
            <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
              Open API settings <ArrowRight size={13} />
            </button>
          </div>
        </div>
      ) : news.length === 0 ? (
        <EmptyState icon={<Megaphone size={20} />} title="No company news yet" text="New company log entries will appear here." />
      ) : (
        <div className="company-news-list">
          {news.slice(0, 12).map((item) => (
            <div className="company-news-row" key={item.id}>
              <Clock size={14} aria-hidden="true" />
              <p>{item.text}</p>
              <time
                dateTime={new Date(item.timestamp * 1000).toISOString()}
                title={fullDate(item.timestamp)}
              >
                {relativeTime(item.timestamp, nowMs)}
              </time>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function CompanyPage({ company, warnings, source, nowMs, onOpenConnect }: CompanyPageProps) {
  if (!company) {
    return (
      <div className="page">
        <div className="page-heading">
          <div>
            <span className="eyebrow">Company</span>
            <h1>
              No company data <em>for this key.</em>
            </h1>
            <p>
              {source === 'live'
                ? 'Torn did not return a company for the player who owns this key.'
                : 'Connect a Torn API key to load your company here.'}
            </p>
          </div>
        </div>

        <AccessNotice warnings={warnings} onOpenConnect={onOpenConnect} />

        <section className="card">
          <EmptyState
            icon={<Building2 size={22} />}
            title="No company linked"
            text="The key owner must work at a company. For wages, profit, stock and the ad budget, use a Limited Access key from the company director."
          >
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenConnect}>
              <KeyRound size={15} /> API settings
            </button>
          </EmptyState>
        </section>
      </div>
    );
  }

  const { profile } = company;
  const management = profile.management;
  const report = buildProfitReport(company);

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Company</span>
          <h1>
            Inside <em>{profile.name}.</em>
          </h1>
          <p>Daily profit, stock flow, staff health and wages in one view.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Briefcase size={12} /> {profile.typeName}
          </span>
          <span className="chip chip-lime-soft">
            <Star size={12} fill="currentColor" /> {profile.rating} / 5 stars
          </span>
          <span className={`chip ${management ? 'chip-good' : 'chip-warn'}`}>
            {management ? 'Director view' : 'Public view'}
          </span>
        </div>
      </div>

      <AccessNotice warnings={warnings} onOpenConnect={onOpenConnect} />

      {!management && (
        <div className="notice notice-warn" role="status">
          <LockKeyhole size={18} />
          <div>
            <strong>Director data is locked for this key.</strong>
            <p>
              To see wages, daily profit, the ad budget, stock, applications and company news, connect a Limited Access
              key from the company director. Full Access is not needed for these views.
            </p>
            <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
              Open API settings <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}

      <CompanyHero company={company} report={report} />

      <CompanyFinance company={company} report={report} />

      <div className="company-grid company-grid-even">
        <HealthCard company={company} />
        <StockCard company={company} onOpenConnect={onOpenConnect} />
      </div>

      <EmployeesCard company={company} />

      <div className="company-grid company-grid-even">
        <ApplicationsCard company={company} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        <NewsCard company={company} nowMs={nowMs} onOpenConnect={onOpenConnect} />
      </div>

      <p className="page-note">
        <Info size={14} /> Company data comes from Torn API v2 for the company of the key owner. A Limited Access key
        from the director shows every panel here; Full Access is not required. Profit and margins are estimates, not
        Torn&rsquo;s official figures.
      </p>
    </div>
  );
}
