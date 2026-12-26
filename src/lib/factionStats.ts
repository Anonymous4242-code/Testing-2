import type { FactionStatsMember, FactionStatsPayload } from '../../shared/types';
import { toCsv } from './export';
import { formatCompact, formatDuration, formatNumber } from './format';

/* ---------- Periods, presets and settings ---------- */

export type StatsPeriod = 'today' | '7d' | '30d' | 'since' | 'custom';
export type StatsSortDir = 'desc' | 'asc';

export const STAT_PERIODS: Array<{ id: StatsPeriod; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: 'since', label: 'Since tracking' },
  { id: 'custom', label: 'Custom' },
];

export const MAX_STAT_COLUMNS = 12;

// The stat shown first: the same mix as a daily faction tracker, mapped to
// Torn's public personal stat keys.
export const DEFAULT_STAT_COLUMNS = [
  'drugs.xanax',
  'drugs.overdoses',
  'items.used.boosters',
  'items.used.energy_drinks',
  'hospital.blood_withdrawn',
  'attacking.attacks.won',
  'attacking.attacks.lost',
  'attacking.faction.retaliations',
  'attacking.faction.ranked_war_hits',
  'other.activity.time',
  'crimes.offenses.total',
  'missions.credits',
];

export const STAT_PRESETS: Array<{ id: string; label: string; columns: string[] }> = [
  { id: 'daily', label: 'Daily use', columns: DEFAULT_STAT_COLUMNS },
  {
    id: 'combat',
    label: 'Combat',
    columns: [
      'attacking.attacks.won',
      'attacking.attacks.lost',
      'attacking.defends.won',
      'attacking.faction.retaliations',
      'attacking.faction.ranked_war_hits',
      'attacking.faction.respect',
      'attacking.hits.success',
      'attacking.hits.critical',
      'attacking.damage.total',
      'attacking.killstreak.best',
      'attacking.elo',
      'hospital.reviving.revives',
    ],
  },
  {
    id: 'items',
    label: 'Items',
    columns: [
      'drugs.xanax',
      'drugs.overdoses',
      'drugs.total',
      'items.used.boosters',
      'items.used.energy_drinks',
      'items.used.candy',
      'items.used.alcohol',
      'items.used.stat_enhancers',
      'items.used.books',
      'hospital.medical_items_used',
      'hospital.blood_withdrawn',
      'hospital.times_hospitalized',
    ],
  },
  {
    id: 'crimes',
    label: 'Crimes & missions',
    columns: [
      'crimes.offenses.total',
      'crimes.offenses.theft',
      'crimes.offenses.fraud',
      'crimes.offenses.organized_crimes',
      'missions.missions',
      'missions.contracts.total',
      'missions.credits',
      'jail.times_jailed',
      'jail.busts.success',
      'travel.total',
      'travel.items_bought',
      'racing.races.won',
    ],
  },
];

/* ---------- History shape and day helpers ---------- */

export interface StatsHistory {
  factionId: number;
  members: FactionStatsMember[];
  days: number[];
  series: Record<string, Record<string, Array<number | null>>>;
}

/** Local calendar day (YYYY-MM-DD) of a capture timestamp. */
export function statsDayKey(timestampSeconds: number): string {
  const date = new Date(timestampSeconds * 1000);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dayToUtc(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function keyFromUtc(ms: number): string {
  const date = new Date(ms);
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

export function shiftDayKey(key: string, offset: number): string {
  return keyFromUtc(dayToUtc(key) + offset * 86_400_000);
}

export function daysBetweenKeys(from: string, to: string): number {
  return Math.round((dayToUtc(to) - dayToUtc(from)) / 86_400_000);
}

export function formatDayKey(key: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(dayToUtc(key)),
  );
}

export function formatDayKeyLong(key: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(dayToUtc(key)));
}

/**
 * Add one capture to a history. A capture made on a day that is already in the
 * history replaces that day's values; another day is added as a new column set.
 */
export function historyFromPayload(payload: FactionStatsPayload, existing: StatsHistory | null): StatsHistory {
  const useExisting = existing && existing.factionId === payload.factionId ? existing : null;
  const entries = new Map<string, { ts: number; values: Record<string, Record<string, number>> }>();

  const put = (
    ts: number,
    dayIndex: number,
    series: Record<string, Record<string, Array<number | null>>>,
  ) => {
    const key = statsDayKey(ts);
    const entry = entries.get(key) ?? { ts, values: {} };
    entry.ts = Math.max(entry.ts, ts);
    for (const [memberId, stats] of Object.entries(series)) {
      for (const [statKey, column] of Object.entries(stats)) {
        const value = column[dayIndex];
        if (value === null || value === undefined) continue;
        (entry.values[memberId] ??= {})[statKey] = value;
      }
    }
    entries.set(key, entry);
  };

  if (useExisting) {
    useExisting.days.forEach((ts, index) => put(ts, index, useExisting.series));
  }
  payload.days.forEach((ts, index) => put(ts, index, payload.series));

  const sorted = [...entries.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const days = sorted.map(([, entry]) => entry.ts);
  const series: StatsHistory['series'] = {};
  sorted.forEach(([, entry], dayIndex) => {
    for (const [memberId, stats] of Object.entries(entry.values)) {
      const target = (series[memberId] ??= {});
      for (const [statKey, value] of Object.entries(stats)) {
        const column = (target[statKey] ??= new Array<number | null>(sorted.length).fill(null));
        column[dayIndex] = value;
      }
    }
  });

  const members: FactionStatsMember[] = [...payload.members];
  for (const member of useExisting?.members ?? []) {
    if (!members.some((item) => item.id === member.id)) members.push(member);
  }

  return {
    factionId: payload.factionId,
    members: members.filter((member) => series[String(member.id)]),
    days,
    series,
  };
}

export function trimHistory(history: StatsHistory, maxDays: number): StatsHistory {
  const extra = history.days.length - maxDays;
  if (extra <= 0) return history;
  const series: StatsHistory['series'] = {};
  for (const [memberId, stats] of Object.entries(history.series)) {
    const next: Record<string, Array<number | null>> = {};
    for (const [statKey, column] of Object.entries(stats)) next[statKey] = column.slice(extra);
    series[memberId] = next;
  }
  return { ...history, days: history.days.slice(extra), series };
}

/** Every stat key that has at least one value in this history. */
export function historyStatKeys(history: StatsHistory | null): string[] {
  if (!history) return [];
  const keys = new Set<string>();
  for (const stats of Object.values(history.series)) {
    for (const statKey of Object.keys(stats)) keys.add(statKey);
  }
  return [...keys];
}

/* ---------- Stat labels ---------- */

export interface StatMeta {
  key: string;
  label: string;
  group: string;
  groupRank: number;
}

const STAT_GROUPS: Record<string, { label: string; rank: number }> = {
  attacking: { label: 'Combat', rank: 0 },
  drugs: { label: 'Drugs', rank: 1 },
  items: { label: 'Items', rank: 2 },
  hospital: { label: 'Hospital', rank: 3 },
  crimes: { label: 'Crimes', rank: 4 },
  missions: { label: 'Missions', rank: 5 },
  jail: { label: 'Jail', rank: 6 },
  finishing_hits: { label: 'Finishing hits', rank: 7 },
  other: { label: 'Other', rank: 8 },
  jobs: { label: 'Jobs', rank: 9 },
  trading: { label: 'Trading', rank: 10 },
  travel: { label: 'Travel', rank: 11 },
  racing: { label: 'Racing', rank: 12 },
  bounties: { label: 'Bounties', rank: 13 },
  communication: { label: 'Communication', rank: 14 },
  networth: { label: 'Net worth', rank: 15 },
};

// Plain names for the stats people watch most. Other keys get a readable name
// built from the key path, so all tracked stats can be picked as columns.
const STAT_LABELS: Record<string, string> = {
  'drugs.xanax': 'Xanax',
  'drugs.overdoses': 'Overdoses',
  'drugs.total': 'Drugs used (all)',
  'drugs.rehabilitations.amount': 'Rehabs',
  'drugs.rehabilitations.fees': 'Rehab fees',
  'hospital.medical_items_used': 'Medical items used',
  'hospital.blood_withdrawn': 'Blood withdrawn',
  'hospital.times_hospitalized': 'Times hospitalized',
  'hospital.reviving.revives': 'Revives',
  'hospital.reviving.revives_received': 'Revives received',
  'hospital.reviving.skill': 'Revive skill',
  'items.used.boosters': 'Boosters',
  'items.used.energy_drinks': 'Energy drinks',
  'items.used.stat_enhancers': 'Stat enhancers',
  'items.used.candy': 'Candy used',
  'items.used.alcohol': 'Alcohol used',
  'items.used.books': 'Books used',
  'items.used.consumables': 'Consumables used',
  'items.trashed': 'Items trashed',
  'other.activity.time': 'Time played',
  'other.activity.streak.best': 'Best activity streak',
  'other.activity.streak.current': 'Activity streak',
  'other.ranked_war_wins': 'Ranked wars won',
  'other.refills.energy': 'Energy refills',
  'other.refills.nerve': 'Nerve refills',
  'other.refills.token': 'Token refills',
  'other.merits_bought': 'Merits bought',
  'other.donator_days': 'Donator days',
  'other.awards': 'Honors earned',
  'attacking.attacks.won': 'Attacks won',
  'attacking.attacks.lost': 'Attacks lost',
  'attacking.attacks.stalemate': 'Attacks stalemated',
  'attacking.attacks.assist': 'Assists',
  'attacking.attacks.stealth': 'Stealthed attacks',
  'attacking.defends.won': 'Defends won',
  'attacking.defends.lost': 'Defends lost',
  'attacking.defends.stalemate': 'Defends stalemated',
  'attacking.defends.total': 'Defends total',
  'attacking.faction.retaliations': 'Retaliations',
  'attacking.faction.ranked_war_hits': 'Ranked war hits',
  'attacking.faction.raid_hits': 'Raid hits',
  'attacking.faction.respect': 'Respect gained',
  'attacking.faction.territory.wall_joins': 'Wall joins',
  'attacking.faction.territory.wall_clears': 'Wall clears',
  'attacking.faction.territory.wall_time': 'Wall time',
  'attacking.killstreak.best': 'Best killstreak',
  'attacking.hits.success': 'Hits landed',
  'attacking.hits.miss': 'Hits missed',
  'attacking.hits.critical': 'Critical hits',
  'attacking.hits.one_hit_kills': 'One-hit kills',
  'attacking.damage.total': 'Total damage',
  'attacking.damage.best': 'Best hit damage',
  'attacking.networth.money_mugged': 'Money mugged',
  'attacking.networth.items_looted': 'Items looted',
  'attacking.networth.largest_mug': 'Largest mug',
  'attacking.ammunition.total': 'Ammo used',
  'attacking.highest_level_beaten': 'Highest level beaten',
  'attacking.elo': 'ELO',
  'attacking.unarmored_wins': 'Unarmored wins',
  'attacking.escapes.player': 'Escapes',
  'attacking.escapes.foes': 'Foes escaped',
  'crimes.offenses.total': 'Total crimes',
  'crimes.total': 'Total crimes',
  'crimes.offenses.theft': 'Theft',
  'crimes.offenses.fraud': 'Fraud',
  'crimes.offenses.vandalism': 'Vandalism',
  'crimes.offenses.cybercrime': 'Cybercrime',
  'crimes.offenses.extortion': 'Extortion',
  'crimes.offenses.counterfeiting': 'Counterfeiting',
  'crimes.offenses.illegal_production': 'Illegal production',
  'crimes.offenses.illicit_services': 'Illicit services',
  'crimes.offenses.organized_crimes': 'Organized crimes',
  'missions.credits': 'Mission credits',
  'missions.missions': 'Missions done',
  'missions.contracts.total': 'Contracts done',
  'missions.contracts.duke': 'Duke contracts',
  'jail.times_jailed': 'Times jailed',
  'jail.busts.success': 'Busts',
  'jail.busts.fails': 'Failed busts',
  'jail.bails.amount': 'Bail paid',
  'jail.bails.fees': 'Bail fees',
  'jobs.job_points_used': 'Job points used',
  'jobs.trains_received': 'Trains received',
  'networth.total': 'Net worth',
  'travel.total': 'Trips taken',
  'travel.time_spent': 'Time travelling',
  'travel.items_bought': 'Items bought abroad',
  'travel.attacks_won': 'Travel attacks won',
  'travel.defends_lost': 'Travel defends lost',
  'travel.hunting.skill': 'Hunting skill',
  'trading.trades': 'Trades',
  'trading.items.bought.market': 'Items bought (market)',
  'trading.items.bought.shops': 'Items bought (shops)',
  'trading.items.sent': 'Items sent',
  'trading.bazaar.sales': 'Bazaar sales',
  'trading.bazaar.customers': 'Bazaar customers',
  'trading.bazaar.profit': 'Bazaar profit',
  'trading.item_market.sales': 'Item market sales',
  'trading.item_market.customers': 'Item market customers',
  'trading.item_market.revenue': 'Item market revenue',
  'trading.item_market.fees': 'Item market fees',
  'trading.points.bought': 'Points bought',
  'trading.points.sold': 'Points sold',
  'trading.items.auctions.won': 'Auctions won',
  'trading.items.auctions.sold': 'Auctions sold',
  'racing.races.entered': 'Races entered',
  'racing.races.won': 'Races won',
  'racing.points': 'Racing points',
  'racing.skill': 'Racing skill',
  'communication.mails_sent.total': 'Mails sent',
  'communication.classified_ads': 'Classified ads',
  'communication.personals': 'Personals',
  'bounties.placed.amount': 'Bounties placed',
  'bounties.placed.value': 'Bounty value placed',
  'bounties.collected.amount': 'Bounties collected',
  'bounties.collected.value': 'Bounty value collected',
};

const SMALL_WORDS = new Set(['and', 'of', 'the', 'to', 'in', 'on']);
const ACRONYMS: Record<string, string> = { elo: 'ELO', pcp: 'PCP', lsd: 'LSD' };

function humanize(key: string): string {
  return key
    .replace(/[._]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (ACRONYMS[lower]) return ACRONYMS[lower];
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

export function buildStatCatalog(keys: string[]): Map<string, StatMeta> {
  const unique = [...new Set(keys)].sort();
  const baseLabel = (key: string) => STAT_LABELS[key] ?? humanize(key.split('.').slice(-1)[0] ?? key);
  const counts = new Map<string, number>();
  for (const key of unique) {
    const label = baseLabel(key);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const meta = new Map<string, StatMeta>();
  for (const key of unique) {
    let label = baseLabel(key);
    if (!STAT_LABELS[key] && (counts.get(label) ?? 0) > 1) {
      const parts = key.split('.');
      if (parts.length >= 2) label = humanize(`${parts[parts.length - 2]} ${parts[parts.length - 1]}`);
      if ((counts.get(label) ?? 0) > 1) label = humanize(key);
    }
    const groupKey = key.split('.')[0];
    const group = STAT_GROUPS[groupKey] ?? { label: humanize(groupKey), rank: 90 };
    meta.set(key, { key, label, group: group.label, groupRank: group.rank });
  }
  return meta;
}

/** Sort all tracked stats by group, then name, for the column picker. */
export function catalogList(meta: Map<string, StatMeta>): StatMeta[] {
  return [...meta.values()].sort((a, b) => a.groupRank - b.groupRank || a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
}

/**
 * Keep picked columns that exist in the data, map the Crimes 2.0 total to the
 * Crimes 1.0 key when needed, and fall back to the defaults when nothing fits.
 */
export function normalizeColumns(picked: string[], available: Set<string>, meta: Map<string, StatMeta>): string[] {
  const map: Record<string, string> = {
    'crimes.offenses.total': available.has('crimes.offenses.total') ? 'crimes.offenses.total' : 'crimes.total',
    'crimes.total': available.has('crimes.total') ? 'crimes.total' : 'crimes.offenses.total',
  };
  const out: string[] = [];
  for (const raw of picked) {
    const key = map[raw] ?? raw;
    if (!available.has(key) || out.includes(key)) continue;
    out.push(key);
    if (out.length >= MAX_STAT_COLUMNS) break;
  }
  if (out.length > 0) return out;
  const fallback = DEFAULT_STAT_COLUMNS.map((raw) => map[raw] ?? raw).filter((key) => available.has(key));
  if (fallback.length > 0) return fallback.slice(0, MAX_STAT_COLUMNS);
  return catalogList(meta)
    .slice(0, MAX_STAT_COLUMNS)
    .map((item) => item.key);
}

/* ---------- Value formatting ---------- */

export function isDurationStat(key: string): boolean {
  return (
    key === 'other.activity.time' ||
    key === 'travel.time_spent' ||
    key === 'attacking.faction.territory.wall_time'
  );
}

export function isMoneyStat(key: string): boolean {
  return (
    key === 'networth.total' ||
    key === 'attacking.networth.money_mugged' ||
    key === 'attacking.networth.largest_mug' ||
    key === 'jail.bails.amount' ||
    key.endsWith('.fees') ||
    key.endsWith('.profit') ||
    key.endsWith('.revenue') ||
    key.endsWith('.value')
  );
}

export function formatStatValue(key: string, value: number | null): string {
  if (value === null) return '—';
  if (isDurationStat(key)) return formatDuration(value);
  if (isMoneyStat(key)) return `$${formatCompact(value)}`;
  return formatNumber(value);
}

/** Per-day number without the '/day' suffix, so a duration can read '4.5h/day'. */
export function formatStatRate(key: string, rate: number | null): string {
  if (rate === null) return '—';
  const abs = Math.abs(rate);
  if (isDurationStat(key)) {
    if (abs >= 3600) return `${(rate / 3600).toFixed(1)}h`;
    return `${Math.max(1, Math.round(rate / 60))}m`;
  }
  if (isMoneyStat(key)) {
    if (abs > 0 && abs < 10) return `$${rate.toFixed(2)}`;
    return `$${formatCompact(rate)}`;
  }
  if (abs >= 1000) return formatCompact(rate);
  if (abs === 0) return '0';
  if (abs >= 10) return rate.toFixed(0);
  if (abs >= 1) return rate.toFixed(1);
  return rate.toFixed(2);
}

/* ---------- Period window ---------- */

export interface StatsWindow {
  period: StatsPeriod;
  label: string;
  startKey: string;
  endKey: string;
  spanDays: number;
  /** Calendar days in the period that have data to measure. */
  observedDays: number;
  endIdx: number | null;
  baseIdx: number | null;
  prevEndIdx: number | null;
  prevBaseIdx: number | null;
  /** True when tracking began inside the period, so the gain covers fewer days. */
  partial: boolean;
  /** True when a baseline snapshot exists for this period. */
  hasBaseline: boolean;
}

export function resolveStatsWindow(
  history: StatsHistory,
  period: StatsPeriod,
  customFrom = '',
  customTo = '',
): StatsWindow {
  const n = history.days.length;
  const keys = history.days.map(statsDayKey);
  const todayKey = keys[n - 1] ?? statsDayKey(Math.floor(Date.now() / 1000));
  const firstKey = keys[0] ?? todayKey;
  const lastIdx = n > 0 ? n - 1 : null;

  const idxOnOrBefore = (key: string): number | null => {
    let found: number | null = null;
    for (let index = 0; index < n; index += 1) {
      if (keys[index] <= key) found = index;
      else break;
    }
    return found;
  };

  let label: string;
  let startKey: string;
  let endKey: string;
  let span: number;
  let endIdx: number | null;
  let baseIdx: number | null;
  let partial = false;

  if (period === 'since') {
    label = 'Since tracking';
    startKey = firstKey;
    endKey = todayKey;
    endIdx = lastIdx;
    baseIdx = n > 0 ? 0 : null;
    span = Math.max(1, daysBetweenKeys(startKey, endKey));
  } else if (period === 'today') {
    label = 'Today';
    startKey = todayKey;
    endKey = todayKey;
    span = 1;
    endIdx = lastIdx;
    baseIdx = idxOnOrBefore(shiftDayKey(todayKey, -1));
  } else if (period === 'custom') {
    label = 'Custom range';
    endKey = customTo && customTo >= firstKey ? (customTo <= todayKey ? customTo : todayKey) : todayKey;
    startKey = customFrom && customFrom >= firstKey ? (customFrom <= endKey ? customFrom : endKey) : firstKey;
    span = Math.max(1, daysBetweenKeys(startKey, endKey) + 1);
    endIdx = idxOnOrBefore(endKey);
    baseIdx = idxOnOrBefore(shiftDayKey(startKey, -1));
    if (baseIdx === null) {
      baseIdx = n > 0 ? 0 : null;
      partial = true;
    }
  } else {
    span = period === '7d' ? 7 : 30;
    label = period === '7d' ? 'Last 7 days' : 'Last 30 days';
    endKey = todayKey;
    endIdx = lastIdx;
    startKey = shiftDayKey(todayKey, -(span - 1));
    baseIdx = idxOnOrBefore(shiftDayKey(todayKey, -span));
    if (baseIdx === null) {
      baseIdx = n > 0 ? 0 : null;
      partial = true;
    }
  }

  if (startKey < firstKey) {
    startKey = firstKey;
    if (period !== 'since' && baseIdx === 0) partial = true;
  }

  // The previous period is the same number of days just before this one.
  const prevEndKey = shiftDayKey(startKey, -1);
  const prevEndIdx = idxOnOrBefore(prevEndKey);
  const prevBaseIdx = prevEndIdx === null ? null : idxOnOrBefore(shiftDayKey(prevEndKey, -span));

  const hasBaseline = endIdx !== null && baseIdx !== null && endIdx > baseIdx;
  let observedDays = span;
  if (baseIdx !== null && endIdx !== null) {
    if (period === 'since') observedDays = Math.max(1, daysBetweenKeys(keys[baseIdx], keys[endIdx]));
    else if (partial) observedDays = Math.max(1, daysBetweenKeys(keys[baseIdx], endKey));
  }

  return {
    period,
    label,
    startKey,
    endKey,
    spanDays: span,
    observedDays,
    endIdx,
    baseIdx,
    prevEndIdx,
    prevBaseIdx,
    partial,
    hasBaseline,
  };
}

/* ---------- Leaderboard ---------- */

export interface StatsRow {
  member: FactionStatsMember;
  rank: number;
  prevRank: number | null;
  isOwner: boolean;
  deltas: Record<string, number | null>;
  rates: Record<string, number | null>;
  allTime: Record<string, number | null>;
}

export interface Leaderboard {
  /** Rows that match the search, already sorted. Ranks count every member. */
  rows: StatsRow[];
  totalDeltas: Record<string, number>;
  totalRates: Record<string, number | null>;
  activeTotal: number;
  activeRate: number | null;
  allTimeTotal: number | null;
  top: StatsRow | null;
  owner: StatsRow | null;
  previousTotal: number | null;
  memberCount: number;
  matchingCount: number;
}

function columnDelta(
  history: StatsHistory,
  memberId: number,
  statKey: string,
  endIdx: number | null,
  baseIdx: number | null,
): number | null {
  if (endIdx === null || baseIdx === null || endIdx <= baseIdx) return null;
  const column = history.series[String(memberId)]?.[statKey];
  if (!column) return null;
  const end = column[endIdx];
  const base = column[baseIdx];
  if (end === null || end === undefined || base === null || base === undefined) return null;
  return end - base;
}

function columnValue(history: StatsHistory, memberId: number, statKey: string): number | null {
  const lastIdx = history.days.length - 1;
  if (lastIdx < 0) return null;
  const value = history.series[String(memberId)]?.[statKey]?.[lastIdx];
  return value === null || value === undefined ? null : value;
}

export function buildLeaderboard(
  history: StatsHistory,
  win: StatsWindow,
  columns: string[],
  activeKey: string,
  dir: StatsSortDir,
  query: string,
  ownerId: number | null,
): Leaderboard {
  const observed = win.observedDays > 0 ? win.observedDays : 1;

  const rawRows: StatsRow[] = history.members.map((member) => {
    const deltas: Record<string, number | null> = {};
    const rates: Record<string, number | null> = {};
    const allTime: Record<string, number | null> = {};
    for (const key of columns) {
      const delta = columnDelta(history, member.id, key, win.endIdx, win.baseIdx);
      deltas[key] = delta;
      rates[key] = delta === null ? null : delta / observed;
      allTime[key] = columnValue(history, member.id, key);
    }
    return {
      member,
      rank: 0,
      prevRank: null,
      isOwner: ownerId !== null && member.id === ownerId,
      deltas,
      rates,
      allTime,
    };
  });

  // Rank on the previous period first, so the table can show who moved up.
  const hasPrevious = win.prevEndIdx !== null && win.prevBaseIdx !== null && win.prevEndIdx > win.prevBaseIdx;
  if (hasPrevious) {
    const prevOrder = history.members
      .map((member) => ({
        id: member.id,
        delta: columnDelta(history, member.id, activeKey, win.prevEndIdx, win.prevBaseIdx),
      }))
      .filter((item): item is { id: number; delta: number } => item.delta !== null)
      .sort((a, b) => b.delta - a.delta);
    prevOrder.forEach((item, index) => {
      const row = rawRows.find((candidate) => candidate.member.id === item.id);
      if (row) row.prevRank = index + 1;
    });
  }

  rawRows.sort((a, b) => {
    const av = a.deltas[activeKey];
    const bv = b.deltas[activeKey];
    if (av === null && bv === null) {
      const byAllTime = (b.allTime[activeKey] ?? -1) - (a.allTime[activeKey] ?? -1);
      return byAllTime !== 0 ? byAllTime : a.member.name.localeCompare(b.member.name);
    }
    if (av === null) return 1;
    if (bv === null) return -1;
    const byValue = dir === 'asc' ? av - bv : bv - av;
    if (byValue !== 0) return byValue;
    const byAllTime = (b.allTime[activeKey] ?? 0) - (a.allTime[activeKey] ?? 0);
    return byAllTime !== 0 ? byAllTime : a.member.name.localeCompare(b.member.name);
  });
  rawRows.forEach((row, index) => {
    row.rank = index + 1;
  });

  const totalDeltas: Record<string, number> = {};
  const totalRates: Record<string, number | null> = {};
  for (const key of columns) {
    let sum = 0;
    let any = false;
    for (const row of rawRows) {
      const delta = row.deltas[key];
      if (delta === null) continue;
      sum += delta;
      any = true;
    }
    totalDeltas[key] = sum;
    totalRates[key] = any ? sum / observed : null;
  }

  let previousTotal: number | null = null;
  if (hasPrevious) {
    for (const member of history.members) {
      const delta = columnDelta(history, member.id, activeKey, win.prevEndIdx, win.prevBaseIdx);
      if (delta === null) continue;
      previousTotal = (previousTotal ?? 0) + delta;
    }
  }

  const needle = query.trim().toLowerCase();
  const rows = needle
    ? rawRows.filter(
        (row) => row.member.name.toLowerCase().includes(needle) || String(row.member.id).includes(needle),
      )
    : rawRows;

  const top = rawRows.find((row) => row.deltas[activeKey] !== null) ?? null;
  const owner = ownerId === null ? null : rawRows.find((row) => row.member.id === ownerId) ?? null;

  let allTimeTotal: number | null = null;
  for (const row of rawRows) {
    const value = row.allTime[activeKey];
    if (value === null) continue;
    allTimeTotal = (allTimeTotal ?? 0) + value;
  }

  return {
    rows,
    totalDeltas,
    totalRates,
    activeTotal: totalDeltas[activeKey] ?? 0,
    activeRate: totalRates[activeKey] ?? null,
    allTimeTotal,
    top,
    owner,
    previousTotal,
    memberCount: rawRows.length,
    matchingCount: rows.length,
  };
}

/* ---------- Daily pace bars ---------- */

export interface PaceBar {
  key: string;
  gain: number | null;
}

/**
 * Faction gain for each snapshot day in the period, measured against the
 * snapshot before it. A day with no earlier snapshot has gain null.
 */
export function buildPace(history: StatsHistory, statKey: string, win: StatsWindow): PaceBar[] {
  if (win.endIdx === null) return [];
  const startIdx = win.baseIdx === null ? 0 : win.baseIdx + 1;
  const bars: PaceBar[] = [];
  for (let index = Math.max(1, startIdx); index <= win.endIdx; index += 1) {
    const key = statsDayKey(history.days[index]);
    let gain: number | null = null;
    for (const member of history.members) {
      const column = history.series[String(member.id)]?.[statKey];
      if (!column) continue;
      const current = column[index];
      const before = column[index - 1];
      if (current === null || current === undefined || before === null || before === undefined) continue;
      gain = (gain ?? 0) + (current - before);
    }
    bars.push({ key, gain });
  }
  return bars;
}

/* ---------- CSV export ---------- */

export function buildStatsCsv(
  win: StatsWindow,
  columns: string[],
  rows: StatsRow[],
  catalog: Map<string, StatMeta>,
  activeKey: string,
): string {
  const headers = ['Rank', 'Member', 'Member ID'];
  for (const key of columns) {
    const label = catalog.get(key)?.label ?? key;
    headers.push(label, `${label} / day`);
  }
  headers.push(`${catalog.get(activeKey)?.label ?? activeKey} (all time)`);

  const body = rows.map((row) => {
    const cells = [String(row.rank), row.member.name, String(row.member.id)];
    for (const key of columns) {
      const delta = row.deltas[key];
      const rate = row.rates[key];
      cells.push(delta === null ? '' : String(delta));
      cells.push(rate === null ? '' : rate.toFixed(2));
    }
    const allTime = row.allTime[activeKey];
    cells.push(allTime === null ? '' : String(allTime));
    return cells;
  });

  return toCsv(headers, body);
}

export function statsWindowRange(win: StatsWindow): string {
  return win.startKey === win.endKey
    ? formatDayKeyLong(win.endKey)
    : `${formatDayKey(win.startKey)} – ${formatDayKey(win.endKey)}`;
}

export type { FactionStatsMember, FactionStatsPayload };
