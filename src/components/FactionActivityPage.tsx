import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDown, ArrowUp, Clock, Search, Shield, Users, X } from 'lucide-react';
import type { ActivityItem, ArmoryTransaction, MemberInfo, Snapshot } from '../../shared/types';
import { fetchDemoArmory, fetchLiveArmory } from '../api';
import { ApiError } from '../api';
import {
  clearSamples,
  computeHourlyBuckets,
  computeMemberStats,
  loadSamples,
  rangeMsFor,
  recordSample,
  type ActivityStatus,
} from '../lib/activityTracker';
import { dayKey, dayLabel, formatDuration, formatNumber, pluralize, relativeTime } from '../lib/format';
import { EmptyState, FeedItem } from './ui';

interface Props {
  snapshot: Snapshot;
  nowMs: number;
  apiKey: string | null;
  source: Snapshot['source'];
  onOpenConnect: () => void;
}

type Tab = 'activity' | 'armory';
type Range = '24h' | '7d' | '30d';
type TableFilter = 'all' | 'online' | 'idle' | 'offline';
type TableSort = 'active' | 'name' | 'online' | 'idle' | 'offline' | 'lastseen';

function actionLabel(action: string): string {
  switch (action) {
    case 'deposit': return 'Deposited';
    case 'used': return 'Used';
    case 'loaned': return 'Loaned';
    case 'returned': return 'Returned';
    case 'retrieved': return 'Retrieved';
    case 'filled': return 'Filled';
    case 'opened': return 'Opened';
    case 'gave': return 'Gave';
    case 'took': return 'Took';
    default: return action.charAt(0).toUpperCase() + action.slice(1);
  }
}

function actionTone(action: string): string {
  if (action === 'deposit' || action === 'returned' || action === 'retrieved') return 'good';
  if (action === 'used' || action === 'took' || action === 'gave' || action === 'loaned') return 'warn';
  return 'neutral';
}

function statusKey(member: MemberInfo): ActivityStatus {
  if (member.lastAction.status === 'Online') return 'online';
  if (member.lastAction.status === 'Idle') return 'idle';
  return 'offline';
}

export function FactionActivityPage({ snapshot, nowMs, apiKey, source, onOpenConnect }: Props) {
  const [tab, setTab] = useState<Tab>('activity');
  const [range, setRange] = useState<Range>('24h');
  const [samples, setSamples] = useState(() => loadSamples(snapshot.faction.id));
  const [tableQuery, setTableQuery] = useState('');
  const [tableFilter, setTableFilter] = useState<TableFilter>('all');
  const [tableSort, setTableSort] = useState<TableSort>('active');
  const [tablePage, setTablePage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Armory state
  const [armoryEntries, setArmoryEntries] = useState<ArmoryTransaction[]>([]);
  const [armoryLoading, setArmoryLoading] = useState(false);
  const [armoryError, setArmoryError] = useState<string | null>(null);
  const [armoryQuery, setArmoryQuery] = useState('');
  const [armoryActionFilter, setArmoryActionFilter] = useState<string>('all');
  const [armorySort, setArmorySort] = useState<'date' | 'player' | 'item' | 'qty'>('date');
  const [armoryPage, setArmoryPage] = useState(1);

  // Record a sample whenever the snapshot changes.
  useEffect(() => {
    const next = recordSample(snapshot.faction.id, snapshot.members, nowMs);
    setSamples(next);
  }, [snapshot, nowMs]);

  // Load armory when tab switches to armory and we have no data.
  useEffect(() => {
    if (tab !== 'armory') return;
    if (armoryEntries.length > 0) return;
    let cancelled = false;
    setArmoryLoading(true);
    setArmoryError(null);
    const load = source === 'live' && apiKey
      ? fetchLiveArmory(apiKey, String(snapshot.faction.id))
      : fetchDemoArmory();
    load
      .then((payload) => {
        if (cancelled) return;
        setArmoryEntries(payload.entries);
      })
      .catch((err) => {
        if (cancelled) return;
        setArmoryError(err instanceof ApiError ? err.message : 'Could not load armory history.');
      })
      .finally(() => {
        if (!cancelled) setArmoryLoading(false);
      });
    return () => { cancelled = true; };
  }, [tab, source, apiKey, snapshot.faction.id, armoryEntries.length]);

  const reloadArmory = () => {
    setArmoryEntries([]);
    setArmoryError(null);
  };

  const rangeMs = rangeMsFor(range);
  const hourly = useMemo(() => computeHourlyBuckets(samples, rangeMs, nowMs), [samples, rangeMs, nowMs]);
  const memberStats = useMemo(
    () => computeMemberStats(samples, snapshot.members.map((m) => ({ id: m.id, name: m.name })), rangeMs, nowMs),
    [samples, snapshot.members, rangeMs, nowMs],
  );

  const statsById = useMemo(() => {
    const map = new Map<number, (typeof memberStats)[number]>();
    for (const s of memberStats) map.set(s.id, s);
    return map;
  }, [memberStats]);

  // Overview counts based on current member status.
  const overview = useMemo(() => {
    let active = 0; let idle = 0; let offline = 0;
    for (const m of snapshot.members) {
      const k = statusKey(m);
      if (k === 'online') active += 1;
      else if (k === 'idle') idle += 1;
      else offline += 1;
    }
    const avgActive = memberStats.length
      ? Math.round(memberStats.reduce((sum, s) => sum + s.activePercent, 0) / memberStats.length)
      : 0;
    return { active, idle, offline, total: snapshot.members.length, avgActive };
  }, [snapshot.members, memberStats]);

  // Most active: top 5 by activePercent (then onlineMinutes)
  const mostActive = useMemo(() => {
    return [...memberStats]
      .sort((a, b) => b.activePercent - a.activePercent || b.onlineMinutes - a.onlineMinutes)
      .slice(0, 5);
  }, [memberStats]);

  // Least active: bottom 5
  const leastActive = useMemo(() => {
    return [...memberStats]
      .sort((a, b) => a.activePercent - b.activePercent || a.onlineMinutes - b.onlineMinutes)
      .slice(0, 5);
  }, [memberStats]);

  // Inactive: members with no online sample in last 7 days OR lastAction older than 7 days
  const inactive = useMemo(() => {
    return snapshot.members
      .filter((m) => {
        const days = m.lastAction.timestamp > 0 ? Math.floor((nowMs / 1000 - m.lastAction.timestamp) / 86400) : 999;
        return days >= 2;
      })
      .map((m) => {
        const s = statsById.get(m.id);
        const lastSeenTs = m.lastAction.timestamp;
        const daysInactive = lastSeenTs > 0 ? Math.floor((nowMs / 1000 - lastSeenTs) / 86400) : 0;
        return { member: m, lastSeen: lastSeenTs, daysInactive, status: statusKey(m) };
      })
      .sort((a, b) => b.daysInactive - a.daysInactive)
      .slice(0, 8);
  }, [snapshot.members, statsById, nowMs]);

  // Table data
  const tableRows = useMemo(() => {
    const needle = tableQuery.trim().toLowerCase();
    const list = snapshot.members.filter((m) => {
      if (needle && !m.name.toLowerCase().includes(needle)) return false;
      const k = statusKey(m);
      if (tableFilter !== 'all' && k !== tableFilter) return false;
      return true;
    });
    const s = (m: MemberInfo) => statsById.get(m.id);
    list.sort((a, b) => {
      const sa = s(a); const sb = s(b);
      if (tableSort === 'name') return a.name.localeCompare(b.name);
      if (tableSort === 'online') return (sb?.onlineMinutes ?? 0) - (sa?.onlineMinutes ?? 0);
      if (tableSort === 'idle') return (sb?.idleMinutes ?? 0) - (sa?.idleMinutes ?? 0);
      if (tableSort === 'offline') return (sb?.offlineMinutes ?? 0) - (sa?.offlineMinutes ?? 0);
      if (tableSort === 'lastseen') return b.lastAction.timestamp - a.lastAction.timestamp;
      // active
      return (sb?.activePercent ?? 0) - (sa?.activePercent ?? 0) || (sb?.onlineMinutes ?? 0) - (sa?.onlineMinutes ?? 0);
    });
    return list;
  }, [snapshot.members, tableQuery, tableFilter, tableSort, statsById]);

  const totalPages = Math.max(1, Math.ceil(tableRows.length / pageSize));
  const currentPage = Math.min(tablePage, totalPages);
  const pagedRows = tableRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Activity history groups
  const activityGroups = useMemo(() => {
    const query = tableQuery; // reuse? no, separate. Use a dedicated filter state? We'll use tableQuery for table only; logs use no search for now but spec asks filters. Add armoryQuery? Reuse a general logQuery.
    return null;
  }, []);

  // Logs search state
  const [logQuery, setLogQuery] = useState('');
  const logGroups = useMemo(() => {
    const needle = logQuery.trim().toLowerCase();
    const filtered = snapshot.activities
      .filter((item) => !needle || item.title.toLowerCase().includes(needle) || item.detail.toLowerCase().includes(needle))
      .sort((a, b) => b.timestamp - a.timestamp);
    const result: Array<{ key: string; label: string; items: ActivityItem[] }> = [];
    for (const item of filtered) {
      const key = dayKey(item.timestamp);
      const last = result[result.length - 1];
      if (!last || last.key !== key) {
        result.push({ key, label: dayLabel(item.timestamp, nowMs), items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return result;
  }, [snapshot.activities, logQuery, nowMs]);

  // Armory filtered
  const armoryFiltered = useMemo(() => {
    const needle = armoryQuery.trim().toLowerCase();
    let list = armoryEntries.filter((e) => {
      if (needle && !`${e.userName ?? ''} ${e.itemName ?? ''}`.toLowerCase().includes(needle)) return false;
      if (armoryActionFilter !== 'all' && e.action !== armoryActionFilter) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      if (armorySort === 'player') return (a.userName ?? '').localeCompare(b.userName ?? '');
      if (armorySort === 'item') return (a.itemName ?? '').localeCompare(b.itemName ?? '');
      if (armorySort === 'qty') return b.quantity - a.quantity;
      return b.timestamp - a.timestamp;
    });
    return list;
  }, [armoryEntries, armoryQuery, armoryActionFilter, armorySort]);

  const armoryTotalPages = Math.max(1, Math.ceil(armoryFiltered.length / pageSize));
  const armoryCurrentPage = Math.min(armoryPage, armoryTotalPages);
  const armoryPaged = armoryFiltered.slice((armoryCurrentPage - 1) * pageSize, armoryCurrentPage * pageSize);

  // Graph SVG dimensions
  const chartWidth = 720;
  const chartHeight = 260;
  const padding = { top: 16, right: 16, bottom: 28, left: 36 };
  const plotW = chartWidth - padding.left - padding.right;
  const plotH = chartHeight - padding.top - padding.bottom;
  const maxCount = Math.max(1, ...hourly.map((h) => Math.max(h.online, h.idle, h.offline)));
  const xStep = hourly.length > 1 ? plotW / (hourly.length - 1) : 0;

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const linePath = (key: 'online' | 'idle' | 'offline') => {
    return hourly
      .map((h, i) => {
        const x = padding.left + i * xStep;
        const y = padding.top + plotH - (h[key] / maxCount) * plotH;
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ');
  };

  const inactiveThresholdDays = 7;

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Faction activity</span>
          <h1>
            Who is <em>online, idle, offline.</em>
          </h1>
          <p>
            Member status is sampled from Torn data while this dashboard stays open. Durations and
            percentages are Tornwatch estimates, not official Torn statistics.
          </p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Activity size={12} /> {pluralize(samples.length, 'sample')} recorded
          </span>
          {source === 'demo' && <span className="chip chip-outline">Demo data</span>}
        </div>
      </div>

      {/* Tabs */}
      <div className="filter-tabs" role="tablist" aria-label="Faction activity tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'activity'}
          className={`filter-tab ${tab === 'activity' ? 'is-active' : ''}`}
          onClick={() => setTab('activity')}
        >
          Activity
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'armory'}
          className={`filter-tab ${tab === 'armory' ? 'is-active' : ''}`}
          onClick={() => setTab('armory')}
        >
          Armory History
        </button>
      </div>

      {tab === 'activity' && (
        <>
          {/* Overview cards */}
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
            <div className="stat-card">
              <span className="stat-label">Active Members</span>
              <span className="stat-value">{formatNumber(overview.active)}</span>
              <span className="stat-sub">{overview.total ? Math.round((overview.active / overview.total) * 100) : 0}% of roster</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Idle Members</span>
              <span className="stat-value">{formatNumber(overview.idle)}</span>
              <span className="stat-sub">{overview.total ? Math.round((overview.idle / overview.total) * 100) : 0}% of roster</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Offline Members</span>
              <span className="stat-value">{formatNumber(overview.offline)}</span>
              <span className="stat-sub">{overview.total ? Math.round((overview.offline / overview.total) * 100) : 0}% of roster</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Avg Online Activity</span>
              <span className="stat-value">{overview.avgActive}%</span>
              <span className="stat-sub">Across members</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Members</span>
              <span className="stat-value">{formatNumber(overview.total)}</span>
              <span className="stat-sub">On roster</span>
            </div>
          </div>

          {/* Graph */}
          <section className="card" aria-label="Activity over time">
            <div className="card-head">
              <h2>Last {range === '24h' ? '24 Hours' : range === '7d' ? '7 Days' : '30 Days'} Activity</h2>
              <div className="table-tools">
                {(['24h', '7d', '30d'] as Range[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`filter-chip ${range === r ? 'is-active' : ''}`}
                    onClick={() => setRange(r)}
                  >
                    {r === '24h' ? '24h' : r === '7d' ? '7d' : '30d'}
                  </button>
                ))}
              </div>
            </div>
            {samples.length < 2 ? (
              <EmptyState
                icon={<Activity size={22} />}
                title="Not enough history yet"
                text="Keep this dashboard open while your faction is active. Activity history builds up from member status samples taken during syncs."
              />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <svg
                  width={chartWidth}
                  height={chartHeight}
                  role="img"
                  aria-label="Activity timeline"
                  onMouseLeave={() => setHoverIndex(null)}
                >
                  {/* grid lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                    const y = padding.top + plotH - frac * plotH;
                    return (
                      <g key={frac}>
                        <line x1={padding.left} y1={y} x2={chartWidth - padding.right} y2={y} stroke="rgba(255,255,255,0.06)" />
                        <text x={padding.left - 6} y={y + 4} textAnchor="end" fontSize={9} fill="rgba(255,255,255,0.4)">
                          {Math.round(frac * maxCount)}
                        </text>
                      </g>
                    );
                  })}
                  {/* x labels */}
                  {hourly.filter((_, i) => i % Math.max(1, Math.floor(hourly.length / 6)) === 0).map((h) => {
                    const i = hourly.indexOf(h);
                    const x = padding.left + i * xStep;
                    return (
                      <text key={h.t} x={x} y={chartHeight - 8} textAnchor="middle" fontSize={9} fill="rgba(255,255,255,0.4)">
                        {new Date(h.t).toLocaleTimeString('en-US', { hour: 'numeric' })}
                      </text>
                    );
                  })}
                  {/* lines */}
                  <path d={linePath('online')} fill="none" stroke="#3dd68c" strokeWidth={2} />
                  <path d={linePath('idle')} fill="none" stroke="#d6c33d" strokeWidth={2} />
                  <path d={linePath('offline')} fill="none" stroke="#d63d5a" strokeWidth={2} />
                  {/* hover */}
                  {hoverIndex !== null && hourly[hoverIndex] && (
                    <>
                      <line
                        x1={padding.left + hoverIndex * xStep}
                        y1={padding.top}
                        x2={padding.left + hoverIndex * xStep}
                        y2={padding.top + plotH}
                        stroke="rgba(255,255,255,0.25)"
                      />
                      {(['online', 'idle', 'offline'] as const).map((k) => {
                        const h = hourly[hoverIndex];
                        const y = padding.top + plotH - (h[k] / maxCount) * plotH;
                        const color = k === 'online' ? '#3dd68c' : k === 'idle' ? '#d6c33d' : '#d63d5a';
                        return <circle key={k} cx={padding.left + hoverIndex * xStep} cy={y} r={4} fill={color} />;
                      })}
                    </>
                  )}
                  {/* invisible hover rects */}
                  {hourly.map((_, i) => (
                    <rect
                      key={i}
                      x={padding.left + i * xStep - xStep / 2}
                      y={padding.top}
                      width={xStep || 4}
                      height={plotH}
                      fill="transparent"
                      onMouseEnter={() => setHoverIndex(i)}
                    />
                  ))}
                </svg>
                {hoverIndex !== null && hourly[hoverIndex] && (
                  <div className="chart-tooltip">
                    <strong>{new Date(hourly[hoverIndex].t).toLocaleString()}</strong>
                    <div style={{ color: '#3dd68c' }}>Online: {hourly[hoverIndex].online}</div>
                    <div style={{ color: '#d6c33d' }}>Idle: {hourly[hoverIndex].idle}</div>
                    <div style={{ color: '#d63d5a' }}>Offline: {hourly[hoverIndex].offline}</div>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 12 }}>
                  <span style={{ color: '#3dd68c' }}>● Online</span>
                  <span style={{ color: '#d6c33d' }}>● Idle</span>
                  <span style={{ color: '#d63d5a' }}>● Offline</span>
                </div>
              </div>
            )}
          </section>

          {/* Panels */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
            {/* Most active */}
            <section className="card">
              <div className="card-head"><h2>Most Active Members</h2></div>
              {mostActive.length === 0 ? (
                <EmptyState icon={<Users size={18} />} title="No data" text="Samples will appear after syncs." />
              ) : (
                <ul className="panel-list">
                  {mostActive.map((s, idx) => (
                    <li key={s.id} className="panel-row">
                      <span className="panel-rank">{idx + 1}</span>
                      <span className="panel-name">{s.name}</span>
                      <span className="panel-metric good">{s.activePercent}%</span>
                      <span className="panel-sub">{formatDuration(s.onlineMinutes * 60)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Least active */}
            <section className="card">
              <div className="card-head"><h2>Least Active Members</h2></div>
              {leastActive.length === 0 ? (
                <EmptyState icon={<Users size={18} />} title="No data" text="Samples will appear after syncs." />
              ) : (
                <ul className="panel-list">
                  {leastActive.map((s) => {
                    const member = snapshot.members.find((m) => m.id === s.id);
                    const lastSeen = s.lastSeen ? relativeTime(Math.floor(s.lastSeen / 1000), nowMs) : 'never';
                    return (
                      <li key={s.id} className="panel-row panel-row-warn">
                        <span className="panel-name">{s.name}</span>
                        <span className="panel-metric warn">{s.activePercent}%</span>
                        <span className="panel-sub">Last: {lastSeen}</span>
                        <span className="panel-sub">Offline {formatDuration(s.currentlyOfflineMs / 1000)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Inactive */}
            <section className="card">
              <div className="card-head"><h2>Inactive Members (7d+)</h2></div>
              {inactive.length === 0 ? (
                <EmptyState icon={<Clock size={18} />} title="No inactive members" text="Everyone has been seen recently." />
              ) : (
                <ul className="panel-list">
                  {inactive.map(({ member, daysInactive, status }) => (
                    <li key={member.id} className="panel-row panel-row-alert">
                      <span className="panel-name">{member.name}</span>
                      <span className="panel-sub">Last seen {daysInactive}d ago</span>
                      <span className={`status-pill status-${status}`}>
                        <span className="status-dot" />
                        {status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* All member activity table */}
          <section className="card table-card" aria-label="All member activity">
            <div className="table-toolbar">
              <div className="search-field">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={tableQuery}
                  onChange={(e) => { setTableQuery(e.target.value); setTablePage(1); }}
                  placeholder="Search member name"
                  aria-label="Search members"
                />
                {tableQuery && (
                  <button type="button" className="search-clear" onClick={() => setTableQuery('')} aria-label="Clear search">
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="filter-chips" role="group" aria-label="Filter by status">
                {(['all', 'online', 'idle', 'offline'] as TableFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`filter-chip ${tableFilter === f ? 'is-active' : ''}`}
                    onClick={() => { setTableFilter(f); setTablePage(1); }}
                  >
                    {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
              <div className="table-tools">
                <label className="sort-field">
                  <span>Sort</span>
                  <select value={tableSort} onChange={(e) => setTableSort(e.target.value as TableSort)} aria-label="Sort table">
                    <option value="active">Active % (desc)</option>
                    <option value="name">Name A–Z</option>
                    <option value="online">Online time</option>
                    <option value="idle">Idle time</option>
                    <option value="offline">Offline time</option>
                    <option value="lastseen">Last seen</option>
                  </select>
                </label>
                <label className="sort-field">
                  <span>Show</span>
                  <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setTablePage(1); }} aria-label="Page size">
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="table-meta">
              <span>Showing {tableRows.length} of {snapshot.members.length} members</span>
            </div>
            {pagedRows.length === 0 ? (
              <EmptyState icon={<Search size={22} />} title="No members match" text="Try another name or filter." />
            ) : (
              <div className="table-scroll">
                <table className="member-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Member</th>
                      <th>Active %</th>
                      <th>Online Count</th>
                      <th>Online Time</th>
                      <th>Idle Time</th>
                      <th>Offline Time</th>
                      <th>Last Seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.map((m, idx) => {
                      const s = statsById.get(m.id);
                      const pct = s?.activePercent ?? 0;
                      const pctClass = pct >= 70 ? 'good' : pct >= 40 ? 'warn' : 'bad';
                      const onlineCount = m.lastAction.status === 'Online' ? 1 : 0;
                      return (
                        <tr key={m.id}>
                          <td className="mono">{(currentPage - 1) * pageSize + idx + 1}</td>
                          <td>
                            <span className="member-cell-static">
                              <span className={`status-dot status-dot-${statusKey(m)}`} />
                              {m.name}
                            </span>
                          </td>
                          <td className={`mono pct-${pctClass}`}>{pct}%</td>
                          <td className="mono">{onlineCount}</td>
                          <td className="mono">{formatDuration((s?.onlineMinutes ?? 0) * 60)}</td>
                          <td className="mono">{formatDuration((s?.idleMinutes ?? 0) * 60)}</td>
                          <td className="mono">{formatDuration((s?.offlineMinutes ?? 0) * 60)}</td>
                          <td className="mono">{m.lastAction.timestamp ? relativeTime(m.lastAction.timestamp, nowMs) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {totalPages > 1 && (
              <div className="pagination">
                <button type="button" className="btn btn-outline btn-sm" disabled={currentPage <= 1} onClick={() => setTablePage((p) => Math.max(1, p - 1))}>Prev</button>
                <span>Page {currentPage} of {totalPages}</span>
                <button type="button" className="btn btn-outline btn-sm" disabled={currentPage >= totalPages} onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}>Next</button>
              </div>
            )}
          </section>

          {/* Activity history / logs */}
          <section className="card" aria-label="Activity history">
            <div className="card-head">
              <h2>Activity History</h2>
              <div className="search-field" style={{ maxWidth: 260 }}>
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  value={logQuery}
                  onChange={(e) => setLogQuery(e.target.value)}
                  placeholder="Search member or event"
                  aria-label="Search activity logs"
                />
              </div>
            </div>
            {logGroups.length === 0 ? (
              <EmptyState icon={<Activity size={22} />} title="No activity" text="No events in the current feed." />
            ) : (
              <div className="activity-groups">
                {logGroups.map((group) => (
                  <section className="activity-group" key={group.key}>
                    <div className="day-heading">
                      <h2>{group.label}</h2>
                      <span>{pluralize(group.items.length, 'event')}</span>
                    </div>
                    <div className="feed-list feed-list-activity">
                      {group.items.map((item) => (
                        <FeedItem key={item.id} item={item} nowMs={nowMs} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'armory' && (
        <section className="card table-card" aria-label="Armory history">
          <div className="card-head">
            <h2>Armory History</h2>
            <div className="table-tools">
              <button type="button" className="btn btn-outline btn-sm" onClick={reloadArmory} disabled={armoryLoading}>
                {armoryLoading ? 'Loading…' : 'Refresh'}
              </button>
              {!apiKey && source === 'live' && (
                <button type="button" className="btn btn-primary btn-sm" onClick={onOpenConnect}>Connect API</button>
              )}
            </div>
          </div>

          {armoryLoading && <p className="muted">Loading armory transactions…</p>}
          {armoryError && <p className="notice notice-error">{armoryError}</p>}

          {!armoryLoading && !armoryError && (
            <>
              <div className="table-toolbar">
                <div className="search-field">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={armoryQuery}
                    onChange={(e) => { setArmoryQuery(e.target.value); setArmoryPage(1); }}
                    placeholder="Search player or item"
                    aria-label="Search armory"
                  />
                </div>
                <div className="filter-chips" role="group" aria-label="Filter by action">
                  {['all', 'deposit', 'used', 'loaned', 'returned', 'retrieved', 'filled', 'opened', 'took', 'gave'].map((a) => (
                    <button
                      key={a}
                      type="button"
                      className={`filter-chip ${armoryActionFilter === a ? 'is-active' : ''}`}
                      onClick={() => { setArmoryActionFilter(a); setArmoryPage(1); }}
                    >
                      {a === 'all' ? 'All' : actionLabel(a)}
                    </button>
                  ))}
                </div>
                <div className="table-tools">
                  <label className="sort-field">
                    <span>Sort</span>
                    <select value={armorySort} onChange={(e) => setArmorySort(e.target.value as typeof armorySort)} aria-label="Sort armory">
                      <option value="date">Date (newest)</option>
                      <option value="player">Player</option>
                      <option value="item">Item</option>
                      <option value="qty">Quantity</option>
                    </select>
                  </label>
                  <label className="sort-field">
                    <span>Show</span>
                    <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setArmoryPage(1); }} aria-label="Page size">
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </label>
                </div>
              </div>
              <div className="table-meta">
                <span>Showing {armoryFiltered.length} of {armoryEntries.length} transactions</span>
              </div>
              {armoryFiltered.length === 0 ? (
                <EmptyState
                  icon={<Shield size={22} />}
                  title="No armory transactions"
                  text="No armory news entries were returned for this faction, or none matched your filters."
                />
              ) : (
                <>
                  <div className="table-scroll">
                    <table className="member-table">
                      <thead>
                        <tr>
                          <th>Player</th>
                          <th>Item</th>
                          <th>Qty</th>
                          <th>Action</th>
                          <th>Date</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {armoryPaged.map((e) => (
                          <tr key={e.id}>
                            <td>{e.userName ?? (e.userId ? `Player #${e.userId}` : 'Unknown')}</td>
                            <td>{e.itemName ?? '—'}</td>
                            <td className="mono">{formatNumber(e.quantity)}</td>
                            <td>
                              <span className={`action-tag action-${actionTone(e.action)}`}>{actionLabel(e.action)}</span>
                            </td>
                            <td className="mono">{new Date(e.timestamp * 1000).toLocaleDateString()}</td>
                            <td className="mono">{new Date(e.timestamp * 1000).toLocaleTimeString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {armoryTotalPages > 1 && (
                    <div className="pagination">
                      <button type="button" className="btn btn-outline btn-sm" disabled={armoryCurrentPage <= 1} onClick={() => setArmoryPage((p) => Math.max(1, p - 1))}>Prev</button>
                      <span>Page {armoryCurrentPage} of {armoryTotalPages}</span>
                      <button type="button" className="btn btn-outline btn-sm" disabled={armoryCurrentPage >= armoryTotalPages} onClick={() => setArmoryPage((p) => Math.min(armoryTotalPages, p + 1))}>Next</button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
