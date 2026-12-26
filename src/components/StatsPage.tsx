import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarDays,
  Check,
  CircleAlert,
  Download,
  Info,
  RefreshCw,
  Search,
  Sigma,
  X,
} from 'lucide-react';
import type { FactionStatsMember, FactionStatsPayload, Snapshot, SnapshotSource } from '../../shared/types';
import { fetchDemoStats, fetchLiveStats } from '../api';
import { downloadText } from '../lib/export';
import { formatNumber, pluralize } from '../lib/format';
import {
  buildLeaderboard,
  buildPace,
  buildStatCatalog,
  buildStatsCsv,
  catalogList,
  DEFAULT_STAT_COLUMNS,
  formatDayKey,
  formatDayKeyLong,
  formatStatRate,
  formatStatValue,
  historyFromPayload,
  historyStatKeys,
  MAX_STAT_COLUMNS,
  normalizeColumns,
  resolveStatsWindow,
  shiftDayKey,
  STAT_PERIODS,
  STAT_PRESETS,
  statsDayKey,
  statsWindowRange,
  trimHistory,
  type StatMeta,
  type StatsHistory,
  type StatsPeriod,
  type StatsSortDir,
} from '../lib/factionStats';
import { readStore, STORAGE_KEYS, writeStore } from '../lib/storage';
import { Avatar, EmptyState } from './ui';

interface StatsPageProps {
  snapshot: Snapshot;
  apiKey: string | null;
  source: SnapshotSource;
  onOpenMember: (memberId: number) => void;
  onOpenConnect: () => void;
}

/* ---------- Saved history and settings ---------- */

const HISTORY_DAYS = 45;
const MAX_STORED_FACTIONS = 3;

type StoredHistories = Record<string, StatsHistory>;

const EMPTY_HISTORY: StatsHistory = { factionId: 0, members: [], days: [], series: {} };

function readHistories(): StoredHistories {
  const saved = readStore<StoredHistories>(STORAGE_KEYS.statsHistory, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

function readStoredHistory(factionId: number): StatsHistory | null {
  const history = readHistories()[String(factionId)];
  if (!history || !Array.isArray(history.days) || !history.series || typeof history.series !== 'object') return null;
  return history;
}

function storeHistory(history: StatsHistory): void {
  const all = readHistories();
  all[String(history.factionId)] = trimHistory(history, HISTORY_DAYS);
  const keys = Object.keys(all);
  if (keys.length > MAX_STORED_FACTIONS) {
    for (const key of keys.slice(0, keys.length - MAX_STORED_FACTIONS)) delete all[key];
  }
  writeStore(STORAGE_KEYS.statsHistory, all);
}

interface StatsPrefs {
  period: StatsPeriod;
  customFrom: string;
  customTo: string;
  columns: string[];
  active: string;
  dir: StatsSortDir;
  totals: boolean;
}

const DEFAULT_PREFS: StatsPrefs = {
  period: '30d',
  customFrom: '',
  customTo: '',
  columns: DEFAULT_STAT_COLUMNS,
  active: DEFAULT_STAT_COLUMNS[0],
  dir: 'desc',
  totals: true,
};

function readPrefs(): StatsPrefs {
  const saved = readStore<Partial<StatsPrefs>>(STORAGE_KEYS.statsPrefs, {});
  const period = STAT_PERIODS.some((item) => item.id === saved.period)
    ? (saved.period as StatsPeriod)
    : DEFAULT_PREFS.period;
  const columns =
    Array.isArray(saved.columns) && saved.columns.every((item) => typeof item === 'string')
      ? saved.columns
      : DEFAULT_PREFS.columns;
  return {
    period,
    customFrom: typeof saved.customFrom === 'string' ? saved.customFrom : '',
    customTo: typeof saved.customTo === 'string' ? saved.customTo : '',
    columns,
    active: typeof saved.active === 'string' && saved.active ? saved.active : DEFAULT_PREFS.active,
    dir: saved.dir === 'asc' ? 'asc' : 'desc',
    totals: typeof saved.totals === 'boolean' ? saved.totals : true,
  };
}

/* ---------- Column picker ---------- */

function StatPicker({
  open,
  onClose,
  list,
  columns,
  activeKey,
  onToggle,
  onPreset,
}: {
  open: boolean;
  onClose: () => void;
  list: StatMeta[];
  columns: string[];
  activeKey: string;
  onToggle: (key: string) => void;
  onPreset: (columns: string[]) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const needle = query.trim().toLowerCase();
  const picked = new Set(columns);
  const atLimit = columns.length >= MAX_STAT_COLUMNS;
  const groups: Array<{ label: string; items: StatMeta[] }> = [];
  for (const item of list) {
    if (needle && !`${item.label} ${item.key} ${item.group}`.toLowerCase().includes(needle)) continue;
    const last = groups[groups.length - 1];
    if (!last || last.label !== item.group) groups.push({ label: item.group, items: [item] });
    else last.items.push(item);
  }

  return (
    <div
      className="stats-picker-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="stats-picker-panel" role="dialog" aria-modal="true" aria-labelledby="stats-picker-title">
        <div className="stats-picker-head">
          <div>
            <span className="eyebrow">Table columns</span>
            <h2 id="stats-picker-title">Pick the stats you watch</h2>
            <p>
              {formatNumber(list.length)} tracked stats · up to {MAX_STAT_COLUMNS} columns. Click a column header to show
              that stat in the cards above.
            </p>
          </div>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Close stat picker">
            <X size={16} />
          </button>
        </div>

        <label className="stats-search stats-picker-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search stats, like xanax, attacks or crimes"
            aria-label="Search stats"
            autoFocus
          />
        </label>

        <div className="stats-presets" role="group" aria-label="Column presets">
          <span>Presets</span>
          {STAT_PRESETS.map((preset) => (
            <button key={preset.id} type="button" className="filter-chip" onClick={() => onPreset(preset.columns)}>
              {preset.label}
            </button>
          ))}
        </div>

        <div className="stats-picker-list">
          {groups.length === 0 ? (
            <p className="stats-picker-empty">No stat matches &ldquo;{query.trim()}&rdquo;. Try another name.</p>
          ) : (
            groups.map((group) => (
              <section key={group.label} className="stats-picker-group" aria-label={group.label}>
                <h3>{group.label}</h3>
                <div className="stats-picker-grid">
                  {group.items.map((item) => {
                    const checked = picked.has(item.key);
                    const disabled = !checked && atLimit;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        disabled={disabled}
                        className={`stats-option ${checked ? 'is-checked' : ''}`}
                        title={disabled ? `Remove a column first (limit ${MAX_STAT_COLUMNS})` : item.key}
                        onClick={() => onToggle(item.key)}
                      >
                        <span className="stats-option-box" aria-hidden="true">
                          {checked && <Check size={12} />}
                        </span>
                        <span className="stats-option-label">{item.label}</span>
                        {item.key === activeKey && <span className="stats-option-live">Shown</span>}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        <div className="stats-picker-foot">
          <span>
            {columns.length} of {MAX_STAT_COLUMNS} columns picked
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

export function StatsPage({ snapshot, apiKey, source, onOpenMember, onOpenConnect }: StatsPageProps) {
  const factionId = snapshot.faction.id;
  const ownerId = snapshot.player?.profile.id ?? null;

  const membersRef = useRef<FactionStatsMember[]>([]);
  membersRef.current = snapshot.members.map((member) => ({
    id: member.id,
    name: member.name,
    position: member.position,
    level: member.level,
  }));

  const [prefs, setPrefs] = useState<StatsPrefs>(readPrefs);
  const [history, setHistory] = useState<StatsHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [capturedAt, setCapturedAt] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const requestRef = useRef(0);
  const busyRef = useRef(false);

  const capture = useCallback(
    async (manual: boolean) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      if (manual) setCapturing(true);
      else setLoading(true);
      try {
        let payload: FactionStatsPayload;
        if (source === 'live') {
          if (!apiKey) throw new Error('No live key is active. Connect your Torn API key, then capture again.');
          payload = await fetchLiveStats(apiKey, factionId, membersRef.current);
        } else {
          payload = await fetchDemoStats();
        }
        if (requestRef.current !== requestId) return;
        setWarnings(payload.warnings);
        setCapturedAt(payload.capturedAt);
        setError(null);
        if (source === 'live') {
          const merged = historyFromPayload(payload, readStoredHistory(factionId));
          try {
            storeHistory(merged);
          } catch {
            // If storage is full or blocked, the history still works for this visit.
          }
          setHistory(merged);
        } else {
          setHistory(historyFromPayload(payload, null));
        }
      } catch (caught) {
        if (requestRef.current !== requestId) return;
        setError(caught instanceof Error ? caught.message : 'Could not load member stats. Try again.');
      } finally {
        busyRef.current = false;
        if (requestRef.current === requestId) {
          setLoading(false);
          setCapturing(false);
        }
      }
    },
    [apiKey, factionId, source],
  );

  useEffect(() => {
    setError(null);
    setWarnings([]);
    setCapturedAt(null);
    setQuery('');
    setPickerOpen(false);
    setHistory(source === 'live' ? readStoredHistory(factionId) : null);
    void capture(false);
    return () => {
      requestRef.current += 1;
    };
  }, [capture, factionId, source]);

  const statKeys = useMemo(() => historyStatKeys(history), [history]);
  const catalog = useMemo(() => buildStatCatalog(statKeys), [statKeys]);
  const available = useMemo(() => new Set(statKeys), [statKeys]);
  const list = useMemo(() => catalogList(catalog), [catalog]);

  const columns = useMemo(() => normalizeColumns(prefs.columns, available, catalog), [prefs.columns, available, catalog]);
  const activeKey = columns.includes(prefs.active) ? prefs.active : columns[0] ?? '';
  const activeLabel = catalog.get(activeKey)?.label ?? activeKey;

  const todayKey =
    history && history.days.length > 0
      ? statsDayKey(history.days[history.days.length - 1])
      : statsDayKey(Math.floor(Date.now() / 1000));
  const firstKey = history && history.days.length > 0 ? statsDayKey(history.days[0]) : todayKey;
  const customFrom = prefs.customFrom || shiftDayKey(todayKey, -6);
  const customTo = prefs.customTo || todayKey;

  const win = useMemo(
    () => resolveStatsWindow(history ?? EMPTY_HISTORY, prefs.period, customFrom, customTo),
    [history, prefs.period, customFrom, customTo],
  );

  const board = useMemo(
    () => buildLeaderboard(history ?? EMPTY_HISTORY, win, columns, activeKey, prefs.dir, query, ownerId),
    [history, win, columns, activeKey, prefs.dir, query, ownerId],
  );

  const pace = useMemo(
    () => (history ? buildPace(history, activeKey, win) : []),
    [history, activeKey, win],
  );

  useEffect(() => {
    writeStore(STORAGE_KEYS.statsPrefs, { ...prefs, columns, active: activeKey });
  }, [prefs, columns, activeKey]);

  const changePeriod = (period: StatsPeriod) => {
    setPrefs((prev) => {
      if (period !== 'custom') return { ...prev, period };
      return {
        ...prev,
        period,
        customFrom: prev.customFrom || shiftDayKey(todayKey, -6),
        customTo: prev.customTo || todayKey,
      };
    });
  };

  const pickSort = (key: string) => {
    setPrefs((prev) => ({
      ...prev,
      active: key,
      dir: key === activeKey ? (prev.dir === 'desc' ? 'asc' : 'desc') : 'desc',
    }));
  };

  const toggleColumn = (key: string) => {
    setPrefs((prev) => {
      const current = normalizeColumns(prev.columns, available, catalog);
      const activeNow = current.includes(prev.active) ? prev.active : current[0] ?? '';
      if (current.includes(key)) {
        if (current.length <= 1) return prev;
        const next = current.filter((item) => item !== key);
        return { ...prev, columns: next, active: key === activeNow ? next[0] : activeNow };
      }
      if (current.length >= MAX_STAT_COLUMNS) return prev;
      return { ...prev, columns: [...current, key] };
    });
  };

  const applyPreset = (picked: string[]) => {
    setPrefs((prev) => {
      const next = normalizeColumns(picked, available, catalog);
      return { ...prev, columns: next, active: next.includes(prev.active) ? prev.active : next[0] ?? prev.active };
    });
  };

  const exportCsv = () => {
    if (!history || board.rows.length === 0) return;
    const csv = buildStatsCsv(win, columns, board.rows, catalog, activeKey);
    const stamp = new Date().toISOString().slice(0, 10);
    const slug =
      snapshot.faction.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'faction';
    downloadText(
      `tornwatch-${slug}-${activeKey.replace(/\./g, '-')}-${stamp}.csv`,
      `\uFEFF${csv}`,
      'text/csv;charset=utf-8',
    );
  };

  /* ---------- Summary numbers ---------- */

  const daysCount = history?.days.length ?? 0;
  const statsCount = statKeys.length;
  const you = board.owner;
  const youDelta = you?.deltas[activeKey] ?? null;
  const youRate = you?.rates[activeKey] ?? null;
  const youAllTime = you?.allTime[activeKey] ?? null;
  const youHasDelta = youDelta !== null;
  const youRank = youHasDelta && you ? you.rank : null;
  const avgDelta = board.memberCount > 0 && win.hasBaseline ? board.activeTotal / board.memberCount : null;
  const avgRate = avgDelta === null ? null : avgDelta / Math.max(1, win.observedDays);
  const youVsAvg =
    youRate !== null && avgRate !== null && avgRate > 0 ? Math.round((youRate / avgRate - 1) * 100) : null;
  const change =
    board.previousTotal !== null && board.previousTotal > 0
      ? (board.activeTotal - board.previousTotal) / board.previousTotal
      : null;
  const top = board.top;
  const topValue = top ? top.deltas[activeKey] : null;
  const topRate = top ? top.rates[activeKey] : null;
  const topShare = top && topValue !== null && board.activeTotal > 0 ? Math.round((topValue / board.activeTotal) * 100) : null;

  const paceGains = pace.filter((bar) => bar.gain !== null);
  const paceMax = Math.max(1, ...paceGains.map((bar) => Math.max(0, bar.gain ?? 0)));
  const bestBar = paceGains.reduce<{ key: string; gain: number } | null>((best, bar) => {
    const gain = bar.gain ?? 0;
    return !best || gain > best.gain ? { key: bar.key, gain } : best;
  }, null);
  const paceStep = Math.max(1, Math.ceil(pace.length / 8));
  const baselineKey = win.baseIdx !== null && history ? statsDayKey(history.days[win.baseIdx]) : null;
  const rangeText = statsWindowRange(win);

  let changeLabel: string;
  let changeTone = 'is-flat';
  if (change === null) changeLabel = 'No previous period to compare';
  else if (change > 0) {
    changeLabel = `${change >= 0.1 ? '▲' : '+'}${Math.abs(change * 100).toFixed(1)}% vs previous period`;
    changeTone = 'is-up';
  } else if (change < 0) {
    changeLabel = `▼${Math.abs(change * 100).toFixed(1)}% vs previous period`;
    changeTone = 'is-down';
  } else changeLabel = 'Same as previous period';

  const loadingBlock = (
    <section className="card stats-loading" role="status" aria-live="polite">
      <RefreshCw size={20} className="spin" />
      <div>
        <strong>Reading member stats&hellip;</strong>
        <p>
          {source === 'live'
            ? 'Tornwatch reads every member\u2019s public stats from Torn. This can take a few seconds for a full roster.'
            : 'Building the demo history: 31 daily snapshots for every demo member.'}
        </p>
      </div>
    </section>
  );

  return (
    <div className="page stats-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Faction stats</span>
          <h1>
            Every stat. <em>Every day.</em>
          </h1>
          <p>
            Daily snapshots of every member&rsquo;s public stats. Tornwatch turns the gap between days into totals,
            daily pace and one leaderboard.
          </p>
        </div>
        <div className="heading-aside">
          {history && (
            <>
              <span className="chip chip-soft">
                <BarChart3 size={12} /> {formatNumber(statsCount)} stats tracked
              </span>
              <span className="chip chip-outline">{pluralize(daysCount, 'daily snapshot')}</span>
            </>
          )}
          {source === 'demo' && <span className="chip chip-soft">Demo data</span>}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void capture(true)}
            disabled={loading || capturing || !history}
          >
            <RefreshCw size={14} className={capturing ? 'spin' : undefined} /> {capturing ? 'Capturing…' : 'Capture now'}
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
          <button type="button" className="card-link" onClick={() => void capture(history !== null)} disabled={loading}>
            Try again
          </button>
          {source === 'live' && (
            <button type="button" className="card-link" onClick={onOpenConnect}>
              API settings
            </button>
          )}
        </div>
      )}

      {!history && loading && loadingBlock}

      {history && statKeys.length === 0 && (
        <section className="card stats-empty-card">
          <EmptyState
            icon={<BarChart3 size={22} />}
            title="No stats in this capture"
            text="Torn did not return public personal stats for the members in this faction. Capture again in a moment, or check your key."
          >
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void capture(true)}>
              Capture now
            </button>
          </EmptyState>
        </section>
      )}

      {history && statKeys.length > 0 && (
        <>
          {warnings.length > 0 && (
            <div className="notice notice-warn" role="status">
              <Info size={17} />
              <div>
                <strong>Some members did not return stats.</strong>
                <ul>
                  {warnings.slice(0, 6).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
                {warnings.length > 6 && <p>And {warnings.length - 6} more members. Capture again to retry.</p>}
              </div>
            </div>
          )}

          {daysCount < 2 && (
            <div className="notice notice-warn" role="status">
              <Info size={17} />
              <div>
                <strong>Tracking starts with this capture.</strong>
                <p>
                  Tornwatch saves a snapshot per day in this browser. Open the page or press Capture now each day to
                  add one. Period totals need a snapshot from before the period starts.
                </p>
              </div>
            </div>
          )}
          {daysCount > 1 && daysCount < 8 && (
            <div className="notice notice-info" role="status">
              <Info size={17} />
              <div>
                <strong>{pluralize(daysCount, 'daily snapshot')} saved so far.</strong>
                <p>
                  30-day and 7-day totals use every day tracked since {formatDayKeyLong(firstKey)}. Keep capturing each
                  day to fill the full range.
                </p>
              </div>
            </div>
          )}

          <div className="stats-toolbar">
            <div className="filter-chips" role="group" aria-label="Stats period">
              {STAT_PERIODS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`filter-chip ${prefs.period === item.id ? 'is-active' : ''}`}
                  aria-pressed={prefs.period === item.id}
                  onClick={() => changePeriod(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {prefs.period === 'custom' && (
              <div className="stats-custom-range">
                <label>
                  <span>From</span>
                  <input
                    type="date"
                    value={customFrom}
                    min={firstKey}
                    max={customTo}
                    onChange={(event) => setPrefs((prev) => ({ ...prev, customFrom: event.target.value }))}
                  />
                </label>
                <label>
                  <span>To</span>
                  <input
                    type="date"
                    value={customTo}
                    min={customFrom}
                    max={todayKey}
                    onChange={(event) => setPrefs((prev) => ({ ...prev, customTo: event.target.value }))}
                  />
                </label>
              </div>
            )}

            <span className="stats-toolbar-note">
              <CalendarDays size={13} aria-hidden="true" /> {win.label} · {rangeText} · {activeLabel}
              {win.partial && daysCount > 1 ? ' · from the first snapshot' : ''}
            </span>
          </div>

          <div className="stats-hero-grid">
            <article className="stats-hero-card is-main">
              <span className="stats-hero-label">
                {win.label} · {activeLabel}
              </span>
              <strong className="stats-hero-value">{win.hasBaseline ? formatStatValue(activeKey, board.activeTotal) : '—'}</strong>
              <span className={`stats-hero-change ${changeTone}`}>{changeLabel}</span>
              <div className="stats-hero-foot">
                <span>
                  You{' '}
                  <b>{youHasDelta ? formatStatValue(activeKey, youDelta) : daysCount > 1 && !win.hasBaseline ? '—' : '0'}</b>
                </span>
                <span>{board.activeRate === null ? '—' : `${formatStatRate(activeKey, board.activeRate)}/day`}</span>
              </div>
            </article>

            <article className="stats-hero-card">
              <span className="stats-hero-label">Avg per member</span>
              <strong className="stats-hero-value">{avgDelta === null ? '—' : formatStatValue(activeKey, avgDelta)}</strong>
              <span className="stats-hero-sub">
                {avgRate === null ? 'No gain to average yet' : `≈ ${formatStatRate(activeKey, avgRate)}/day`}
              </span>
              <div className="stats-hero-foot">
                <span>
                  You{' '}
                  <b>
                    {youRate === null || !youHasDelta ? '—' : `≈ ${formatStatRate(activeKey, youRate)}/day`}
                  </b>
                </span>
                <span className={youVsAvg === null ? '' : youVsAvg >= 0 ? 'is-up' : 'is-down'}>
                  {youVsAvg === null ? '—' : `${youVsAvg >= 0 ? '+' : ''}${youVsAvg}% vs avg`}
                </span>
              </div>
            </article>

            <article className="stats-hero-card">
              <span className="stats-hero-label">Top contributor</span>
              {top && topValue !== null ? (
                <button
                  type="button"
                  className="stats-hero-name"
                  onClick={() => onOpenMember(top.member.id)}
                  title={`Open details for ${top.member.name}`}
                >
                  {top.member.name}
                </button>
              ) : (
                <strong className="stats-hero-value">—</strong>
              )}
              <span className="stats-hero-sub">
                {top && topValue !== null
                  ? `${formatStatValue(activeKey, topValue)} · ${formatStatRate(activeKey, topRate)}/day`
                  : 'No gain in this period'}
              </span>
              <div className="stats-hero-foot">
                <span>
                  You <b>{youRank === null ? '—' : `#${youRank} of ${board.memberCount}`}</b>
                </span>
                <span>{topShare === null ? `${board.memberCount} members` : `${topShare}% of the total`}</span>
              </div>
            </article>

            <article className="stats-hero-card">
              <span className="stats-hero-label">Faction total (all time)</span>
              <strong className="stats-hero-value">{formatStatValue(activeKey, board.allTimeTotal)}</strong>
              <span className="stats-hero-sub">
                {pluralize(daysCount, 'day')} tracked · since {formatDayKey(firstKey)}
              </span>
              <div className="stats-hero-foot">
                <span>
                  You <b>{formatStatValue(activeKey, youAllTime)}</b>
                </span>
                <span>{formatNumber(statsCount)} stats tracked</span>
              </div>
            </article>
          </div>

          <section className="card stats-pace-card" aria-labelledby="stats-pace-title">
            <div className="card-head">
              <div>
                <span className="eyebrow">Day by day</span>
                <h2 id="stats-pace-title">Daily faction gain · {activeLabel}</h2>
              </div>
              <div className="stats-pace-aside">
                <span className="chip chip-soft">{win.label}</span>
                {bestBar && (
                  <span className="chip chip-lime-soft">
                    Best day {formatDayKey(bestBar.key)} · +{formatStatValue(activeKey, bestBar.gain)}
                  </span>
                )}
              </div>
            </div>

            {pace.length === 0 ? (
              <p className="stats-pace-empty">
                No two snapshots to compare yet. The first bar appears after the next daily capture.
              </p>
            ) : (
              <div
                className="stats-pace-chart"
                role="img"
                aria-label={`Daily faction gain in ${activeLabel} for ${win.label}: ${pace.length} days, best day ${bestBar ? formatDayKey(bestBar.key) : 'none'}.`}
              >
                {pace.map((bar, index) => {
                  const gain = bar.gain;
                  const height = gain === null || gain <= 0 ? 0 : Math.max(3, (gain / paceMax) * 100);
                  const showLabel = (pace.length - 1 - index) % paceStep === 0;
                  return (
                    <div
                      className="stats-pace-col"
                      key={bar.key}
                      title={`${formatDayKey(bar.key)}: ${gain === null ? 'no earlier snapshot' : `+${formatStatValue(activeKey, gain)}`}`}
                    >
                      <div className="stats-pace-track">
                        <span
                          className={`stats-pace-bar ${bestBar && bar.key === bestBar.key ? 'is-best' : ''} ${
                            gain === null || gain === 0 ? 'is-zero' : ''
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                      <span className="stats-pace-day">{showLabel ? formatDayKey(bar.key) : ''}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="module-note">
              <Info size={13} /> Each bar is the faction gain in {activeLabel} since the snapshot before it. A day needs
              an earlier snapshot to show a bar. Hover or tap a bar for its value.
            </p>
          </section>

          <section className="card stats-board-card" aria-labelledby="stats-board-title">
            <div className="card-head">
              <div>
                <span className="eyebrow">Leaderboard</span>
                <h2 id="stats-board-title">
                  {activeLabel} · {win.label}
                </h2>
              </div>
              <span className={`chip ${prefs.dir === 'desc' ? 'chip-soft' : 'chip-outline'}`}>
                {prefs.dir === 'desc' ? 'Highest first' : 'Lowest first'}
              </span>
            </div>

            <div className="stats-controls">
              <label className="stats-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by name or ID"
                  aria-label="Search members by name or ID"
                />
                {query && (
                  <button type="button" className="stats-search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                    <X size={13} />
                  </button>
                )}
              </label>

              <button
                type="button"
                className="btn btn-outline btn-sm stats-picker-btn"
                onClick={() => setPickerOpen(true)}
                aria-haspopup="dialog"
              >
                <BarChart3 size={14} /> Stats <span className="stats-picker-count">{columns.length}</span>
              </button>

              <button
                type="button"
                className={`filter-chip stats-totals-btn ${prefs.totals ? 'is-active' : ''}`}
                aria-pressed={prefs.totals}
                onClick={() => setPrefs((prev) => ({ ...prev, totals: !prev.totals }))}
              >
                <Sigma size={13} /> Totals
              </button>

              <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv} disabled={board.rows.length === 0}>
                <Download size={14} /> Export CSV
              </button>

              <span className="stats-controls-meta">
                {board.matchingCount} / {board.memberCount} members
              </span>
            </div>

            <p className="stats-board-note">
              <Info size={13} />{' '}
              {win.hasBaseline && baselineKey ? (
                <>
                  Values are the gain since {formatDayKey(baselineKey)} (the snapshot before this period). Headers sort
                  the table and pick the stat for the cards above.
                </>
              ) : (
                <>
                  A period gain compares two snapshots: one before the period and the latest one. This period has no
                  snapshot from before it yet.
                </>
              )}
            </p>

            {board.rows.length === 0 ? (
              <EmptyState
                icon={<Search size={22} />}
                title="No member matches"
                text={`No member name or ID matches "${query.trim()}". Clear the search to see the full leaderboard.`}
              >
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setQuery('')}>
                  Clear search
                </button>
              </EmptyState>
            ) : (
              <div className="stats-table-scroll">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th scope="col" className="stats-col-rank">
                        #
                      </th>
                      <th scope="col" className="stats-col-member">
                        Member
                      </th>
                      {columns.map((key) => {
                        const isActive = key === activeKey;
                        return (
                          <th
                            key={key}
                            scope="col"
                            className={isActive ? 'is-active' : undefined}
                            aria-sort={isActive ? (prefs.dir === 'desc' ? 'descending' : 'ascending') : 'none'}
                          >
                            <button
                              type="button"
                              className={`stats-sort-btn ${isActive ? 'is-active' : ''}`}
                              onClick={() => pickSort(key)}
                              title={`Show ${catalog.get(key)?.label ?? key} in the cards and sort by it`}
                            >
                              <span>{catalog.get(key)?.label ?? key}</span>
                              {isActive &&
                                (prefs.dir === 'desc' ? (
                                  <ArrowDown size={12} aria-hidden="true" />
                                ) : (
                                  <ArrowUp size={12} aria-hidden="true" />
                                ))}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {board.rows.map((row) => {
                      const rowValue = row.deltas[activeKey];
                      const move =
                        row.prevRank !== null && rowValue !== null && row.deltas[activeKey] !== null
                          ? row.prevRank - row.rank
                          : 0;
                      return (
                        <tr
                          key={row.member.id}
                          className={`${row.isOwner ? 'is-owner' : ''} ${row.rank === 1 && rowValue !== null ? 'is-top' : ''}`}
                        >
                          <td className="stats-col-rank">
                            <span className="stats-rank">{row.rank}</span>
                            {move !== 0 && (
                              <span
                                className={`stats-move ${move > 0 ? 'is-up' : 'is-down'}`}
                                title={`${Math.abs(move)} ${Math.abs(move) === 1 ? 'place' : 'places'} ${
                                  move > 0 ? 'up' : 'down'
                                } vs the previous period`}
                              >
                                {move > 0 ? '▲' : '▼'}
                                {Math.abs(move)}
                              </span>
                            )}
                          </td>
                          <td className="stats-col-member">
                            <button
                              type="button"
                              className="member-cell stats-member"
                              onClick={() => onOpenMember(row.member.id)}
                              aria-label={`Open details for ${row.member.name}`}
                            >
                              <Avatar id={row.member.id} name={row.member.name} size="sm" />
                              <span className="member-copy">
                                <strong>
                                  {row.member.name}
                                  {row.isOwner && <span className="stats-you">You</span>}
                                </strong>
                                <span>
                                  {row.member.position} · Lv {row.member.level}
                                </span>
                              </span>
                            </button>
                          </td>
                          {columns.map((key) => {
                            const delta = row.deltas[key];
                            const rate = row.rates[key];
                            const allTime = row.allTime[key];
                            const hint =
                              delta === null ? (allTime === null ? 'no data' : win.hasBaseline ? 'new in period' : 'no baseline') : null;
                            return (
                              <td key={key} className={key === activeKey ? 'is-active' : undefined}>
                                <strong className={delta === null ? 'stats-nodata' : undefined}>
                                  {formatStatValue(key, delta)}
                                </strong>
                                <span className="stats-rate">{hint ?? `${formatStatRate(key, rate)}/day`}</span>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                  {prefs.totals && (
                    <tfoot>
                      <tr>
                        <td className="stats-col-rank" />
                        <td className="stats-col-member">
                          Faction total
                          <span className="stats-rate">
                            {win.observedDays} {win.observedDays === 1 ? 'day' : 'days'}
                          </span>
                        </td>
                        {columns.map((key) => (
                          <td key={key} className={key === activeKey ? 'is-active' : undefined}>
                            <strong>{formatStatValue(key, board.totalDeltas[key])}</strong>
                            <span className="stats-rate">
                              {board.totalRates[key] === null ? '—' : `${formatStatRate(key, board.totalRates[key])}/day`}
                            </span>
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            <p className="module-note">
              <Info size={13} />{' '}
              {source === 'live'
                ? `Each capture reads every member's public personal stats once. The server reuses a capture for 5 minutes. History is saved in this browser (last ${HISTORY_DAYS} days).`
                : 'Demo history holds 31 daily snapshots for 24 fictional members. Every real capture saves to this browser only.'}{' '}
              {capturedAt
                ? `Last capture: ${new Intl.DateTimeFormat('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  }).format(new Date(capturedAt * 1000))}.`
                : ''}
            </p>
          </section>

          <StatPicker
            open={pickerOpen}
            onClose={() => setPickerOpen(false)}
            list={list}
            columns={columns}
            activeKey={activeKey}
            onToggle={toggleColumn}
            onPreset={applyPreset}
          />
        </>
      )}

      {history && loading && loadingBlock}
    </div>
  );
}
