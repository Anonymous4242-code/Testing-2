import type { ActivityItem, MemberInfo } from '../../shared/types';

export type PayoutBasis = 'respect' | 'hits' | 'equal';

export interface PayoutSettings {
  basis: PayoutBasis;
  pool: number;
  minPay: number;
  maxPay: number;
  /** Members need at least this many outgoing hits to qualify. 1 means any hit counts. */
  minHits: number;
}

export const DEFAULT_PAYOUT_SETTINGS: PayoutSettings = {
  basis: 'respect',
  pool: 10_000_000,
  minPay: 0,
  maxPay: 0,
  minHits: 1,
};

export interface WarContribution {
  memberId: number;
  name: string;
  hits: number;
  wins: number;
  respect: number;
}

export interface PayoutRow extends WarContribution {
  share: number;
  payout: number;
}

export interface PayoutResult {
  rows: PayoutRow[];
  totalPaid: number;
  /** Pool minus total paid. A negative value means the minimums cost more than the pool. */
  leftover: number;
  eligible: number;
}

export interface WarFeedSummary {
  contributions: WarContribution[];
  hits: number;
  wins: number;
  respect: number;
}

/** Outgoing attacks from the current activity feed, grouped by member. */
export function summarizeWarFeed(activities: ActivityItem[], members: MemberInfo[]): WarFeedSummary {
  const names = new Map(members.map((member) => [member.id, member.name]));
  const map = new Map<number, WarContribution>();
  let hits = 0;
  let wins = 0;
  let respect = 0;

  for (const item of activities) {
    if (item.kind !== 'attack' || item.tag === 'Defense') continue;
    const id = item.actorIds[0];
    if (!id) continue;
    const gain = Math.max(0, item.respect ?? 0);
    const won = item.tone === 'win';
    const entry = map.get(id) ?? {
      memberId: id,
      name: names.get(id) ?? `Player #${id}`,
      hits: 0,
      wins: 0,
      respect: 0,
    };
    entry.hits += 1;
    if (won) entry.wins += 1;
    entry.respect += gain;
    map.set(id, entry);
    hits += 1;
    if (won) wins += 1;
    respect += gain;
  }

  const contributions = [...map.values()].sort(
    (a, b) => b.respect - a.respect || b.hits - a.hits || a.name.localeCompare(b.name),
  );
  return { contributions, hits, wins, respect: Math.round(respect * 100) / 100 };
}

/**
 * Split a pool across members who reach the minimum hits.
 * Weights follow the basis. When respect share has no respect data, it falls back to hits.
 * Each payout is then raised to the minimum and lowered to the cap, if they are set.
 */
export function calculatePayouts(contributions: WarContribution[], settings: PayoutSettings): PayoutResult {
  const safePool = Math.max(0, Math.floor(settings.pool));
  const safeMin = Math.max(0, Math.floor(settings.minPay));
  const safeMax = Math.max(0, Math.floor(settings.maxPay)); // 0 means no cap
  const safeMinHits = Math.max(1, Math.floor(settings.minHits));
  const eligibleList = contributions.filter((entry) => entry.hits >= safeMinHits);

  const weight = (entry: WarContribution) =>
    settings.basis === 'hits' ? entry.hits : settings.basis === 'respect' ? entry.respect : 1;
  let totalWeight = eligibleList.reduce((sum, entry) => sum + weight(entry), 0);
  let fallBackToHits = false;
  if (!(totalWeight > 0)) {
    fallBackToHits = true;
    totalWeight = eligibleList.reduce((sum, entry) => sum + entry.hits, 0);
  }
  if (eligibleList.length === 0 || totalWeight <= 0) {
    return { rows: [], totalPaid: 0, leftover: safePool, eligible: 0 };
  }

  const rows: PayoutRow[] = eligibleList
    .map((entry) => {
      const share = (fallBackToHits ? entry.hits : weight(entry)) / totalWeight;
      let payout = safePool * share;
      if (payout < safeMin) payout = safeMin;
      if (safeMax > 0 && payout > safeMax) payout = safeMax;
      payout = Math.round(payout);
      return { ...entry, share, payout };
    })
    .sort((a, b) => b.payout - a.payout || a.name.localeCompare(b.name));

  const totalPaid = rows.reduce((sum, row) => sum + row.payout, 0);
  return { rows, totalPaid, leftover: safePool - totalPaid, eligible: rows.length };
}
