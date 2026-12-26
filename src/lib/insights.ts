import type { CompanyInfo, RankedWarInfo, Snapshot } from '../../shared/types';
import { buildProfitReport, formatDollars, totalDailyWages } from './company';
import { formatCountdown, formatNumber, pluralize } from './format';
import type { PayoutResult, PayoutSettings, WarFeedSummary } from './war';

export type InsightTone = 'good' | 'info' | 'warn' | 'bad';

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  detail: string;
}

export interface HourBucket {
  hour: number;
  hits: number;
  wins: number;
}

export interface WarAnalysis {
  insights: Insight[];
  /** Outgoing hits in the feed, in 24 Torn City Time hour buckets (UTC-6). */
  hours: HourBucket[];
  bestWindow: { start: number; end: number; hits: number } | null;
}

const DAY = 86_400;
const TONE_ORDER: Record<InsightTone, number> = { bad: 0, warn: 1, good: 2, info: 3 };

function byTone(list: Insight[]): Insight[] {
  return [...list].sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone]);
}

/** Hour of the day in Torn City Time. Torn City Time is UTC-6 all year. */
export function tctHour(timestampSeconds: number): number {
  return Math.floor((((timestampSeconds - 6 * 3600) % DAY) + DAY) % DAY / 3600);
}

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function hourRange(start: number, end: number): string {
  return `${hourLabel(start)}–${hourLabel(end)} TCT`;
}

function warInsights(snapshot: Snapshot, war: RankedWarInfo): Insight[] {
  const out: Insight[] = [];
  if (war.won === null) {
    out.push({
      id: 'war-live',
      tone: 'info',
      title: 'The ranked war is still open.',
      detail: `Score is ${formatNumber(war.ourScore)} to ${formatNumber(war.theirScore)} against ${
        war.opponent?.name ?? 'the other faction'
      }. Sync again for fresh numbers.`,
    });
  } else if (war.won) {
    const margin = war.ourScore - war.theirScore;
    out.push({
      id: 'war-win',
      tone: 'good',
      title: `Victory over ${war.opponent?.name ?? 'the other faction'}.`,
      detail: `Final score ${formatNumber(war.ourScore)} to ${formatNumber(war.theirScore)}${
        margin > 0 ? ` (a lead of ${formatNumber(margin)})` : ''
      }. Mode: ${war.mode ?? 'not shared with this key'}.`,
    });
  } else {
    const gap = war.theirScore - war.ourScore;
    out.push({
      id: 'war-loss',
      tone: 'warn',
      title: `Defeat against ${war.opponent?.name ?? 'the other faction'}.`,
      detail: `Final score ${formatNumber(war.ourScore)} to ${formatNumber(war.theirScore)}${
        gap > 0 ? ` (down by ${formatNumber(gap)})` : ''
      }. Review the hit feed below to find the quiet members.`,
    });
  }
  return out;
}

/**
 * Read the current snapshot for the war room: ranked war, outgoing hits, TCT hour pattern,
 * member activity, chain state and the payout balance. Local rules only, no AI service.
 */
export function analyzeWar(
  snapshot: Snapshot,
  summary: WarFeedSummary,
  settings: PayoutSettings,
  payout: PayoutResult,
  nowMs: number,
): WarAnalysis {
  const nowSec = Math.floor(nowMs / 1000);
  const insights: Insight[] = [];

  if (snapshot.rankedWar) insights.push(...warInsights(snapshot, snapshot.rankedWar));
  else
    insights.push({
      id: 'war-none',
      tone: 'info',
      title: 'No ranked war on record.',
      detail: 'Torn did not report a ranked war for this faction with the current key.',
    });

  // Hits by TCT hour, using the same filter as summarizeWarFeed.
  const hours: HourBucket[] = Array.from({ length: 24 }, (_, hour) => ({ hour, hits: 0, wins: 0 }));
  for (const item of snapshot.activities) {
    if (item.kind !== 'attack' || item.tag === 'Defense') continue;
    if (!item.actorIds[0]) continue;
    const bucket = hours[tctHour(item.timestamp)];
    bucket.hits += 1;
    if (item.tone === 'win') bucket.wins += 1;
  }

  let bestWindow: WarAnalysis['bestWindow'] = null;
  if (summary.hits > 0) {
    for (let start = 0; start < 24; start += 1) {
      const hits = hours[start].hits + hours[(start + 1) % 24].hits;
      if (!bestWindow || hits > bestWindow.hits) {
        bestWindow = { start, end: (start + 2) % 24, hits };
      }
    }
    if (bestWindow && bestWindow.hits === 0) bestWindow = null;
  }

  const attacksUnavailable = snapshot.warnings.some((warning) => warning.module === 'attacks');

  if (summary.hits > 0) {
    const winRate = Math.round((summary.wins / summary.hits) * 100);
    if (winRate >= 90) {
      insights.push({
        id: 'hits-rate',
        tone: 'good',
        title: `Hit rate is strong at ${winRate}%.`,
        detail: `${summary.wins} of ${summary.hits} outgoing hits won. Keep the same targets and check for missed attacks.`,
      });
    } else if (winRate >= 75) {
      insights.push({
        id: 'hits-rate',
        tone: 'info',
        title: `Hit rate is ${winRate}%.`,
        detail: `${summary.wins} of ${summary.hits} outgoing hits won. Pick targets with lower defense to lift it.`,
      });
    } else {
      insights.push({
        id: 'hits-rate',
        tone: 'warn',
        title: `Hit rate is low at ${winRate}%.`,
        detail: `${summary.wins} of ${summary.hits} outgoing hits won. Check that members pick targets in their range.`,
      });
    }

    const top = summary.contributions[0];
    if (top && summary.contributions.length >= 3) {
      const topWeight = summary.respect > 0 ? top.respect / summary.respect : top.hits / summary.hits;
      const topShare = Math.round(topWeight * 100);
      if (topShare >= 50) {
        insights.push({
          id: 'hits-top',
          tone: 'warn',
          title: `${top.name} carries the feed.`,
          detail: `${topShare}% of ${summary.respect > 0 ? 'respect' : 'hits'} in this feed comes from one member (${top.hits} hits). Spread the hits to lower the risk.`,
        });
      }
    }

    const quiet = snapshot.members.length - summary.contributions.length;
    if (quiet > 0 && summary.contributions.length > 0) {
      const share = quiet / snapshot.members.length;
      insights.push({
        id: 'hits-quiet',
        tone: share >= 0.5 ? 'warn' : 'info',
        title: `${pluralize(quiet, 'member')} ${quiet === 1 ? 'has' : 'have'} no hits in this feed.`,
        detail: `${summary.contributions.length} of ${snapshot.members.length} members appear as attackers. The feed only holds recent attacks, so this is not a full war count.`,
      });
    }
  } else if (attacksUnavailable) {
    insights.push({
      id: 'hits-locked',
      tone: 'info',
      title: 'The attack feed needs more key access.',
      detail: 'Give the key Faction API access to read attacks. The hit facts and the hour pattern fill in when attacks load.',
    });
  } else {
    insights.push({
      id: 'hits-none',
      tone: 'info',
      title: 'No outgoing hits in the feed yet.',
      detail: 'Sync again after your faction hits a target. The analyzer reads only the current snapshot.',
    });
  }

  if (bestWindow && summary.hits > 0) {
    const share = Math.round((bestWindow.hits / summary.hits) * 100);
    insights.push({
      id: 'hits-hours',
      tone: 'info',
      title: `Best hit window: ${hourRange(bestWindow.start, bestWindow.end)}.`,
      detail: `${bestWindow.hits} of ${summary.hits} hits (${share}%) fall in these two TCT hours. Plan war hits or watch duty in this window.`,
    });
  }

  // Members that have not acted for 7 days or more.
  const inactive = snapshot.members.filter(
    (member) => member.lastAction.timestamp > 0 && nowSec - member.lastAction.timestamp >= 7 * DAY,
  );
  if (inactive.length > 0) {
    const names = inactive
      .slice()
      .sort((a, b) => a.lastAction.timestamp - b.lastAction.timestamp)
      .slice(0, 3)
      .map((member) => member.name);
    insights.push({
      id: 'member-inactive',
      tone: inactive.length >= Math.max(3, snapshot.members.length * 0.2) ? 'warn' : 'info',
      title: `${pluralize(inactive.length, 'member')} idle for 7 days or more.`,
      detail: `Oldest: ${names.join(', ')}${inactive.length > 3 ? ` and ${inactive.length - 3} more` : ''}. Check the Activity page and the member list.`,
    });
  }

  const held = snapshot.members.filter((member) =>
    ['Hospital', 'Jail', 'Federal'].includes(member.state),
  );
  if (held.length > 0) {
    insights.push({
      id: 'member-state',
      tone: 'info',
      title: `${pluralize(held.length, 'member')} in hospital or jail right now.`,
      detail: `Unavailable: ${held
        .slice(0, 4)
        .map((member) => `${member.name} (${member.state})`)
        .join(', ')}${held.length > 4 ? ` and ${held.length - 4} more` : ''}.`,
    });
  }

  const chain = snapshot.chain;
  if (chain.current > 0) {
    insights.push({
      id: 'chain',
      tone: 'good',
      title: `Chain is running at ${formatNumber(chain.current)} hits.`,
      detail: `${formatCountdown(chain.timeout)} left on the chain timer.`,
    });
  } else {
    insights.push({
      id: 'chain',
      tone: 'info',
      title: 'No chain is running right now.',
      detail: `Best chain on record: ${formatNumber(snapshot.faction.bestChain)} hits. Chain alerts live in Trackers.`,
    });
  }

  if (settings.pool > 0 && payout.rows.length > 0 && payout.leftover < 0) {
    insights.push({
      id: 'payout-short',
      tone: 'warn',
      title: `The payout pool is short by ${formatNumber(-payout.leftover)}.`,
      detail: `Minimums and caps push the total to ${formatNumber(payout.totalPaid)} against a pool of ${formatNumber(settings.pool)}. Raise the pool or lower the minimum in War room.`,
    });
  }

  return { insights: byTone(insights), hours, bestWindow };
}

/**
 * Read the company snapshot for practical next steps: open desks, effectiveness,
 * addiction, profit, ad budget and stock gaps. Local rules only, no AI service.
 */
export function adviseCompany(company: CompanyInfo | null, nowMs: number): Insight[] {
  if (!company) {
    return [
      {
        id: 'co-none',
        tone: 'info',
        title: 'No company data for this key.',
        detail: 'Connect a key from a player who works at a company to see advice for that company.',
      },
    ];
  }

  const out: Insight[] = [];
  const { profile, employees } = company;
  const management = profile.management;
  const openDesks = Math.max(0, profile.employees.capacity - profile.employees.hired);

  if (openDesks > 0) {
    out.push({
      id: 'co-desks',
      tone: 'warn',
      title: `${pluralize(openDesks, 'staff desk')} ${openDesks === 1 ? 'is' : 'are'} open.`,
      detail: `Hired ${formatNumber(profile.employees.hired)} of ${formatNumber(profile.employees.capacity)}. Each empty desk is lost income. Hire staff or accept an application.`,
    });
  } else if (profile.employees.hired > 0) {
    out.push({
      id: 'co-desks',
      tone: 'good',
      title: 'Every staff desk is filled.',
      detail: `${formatNumber(profile.employees.hired)} of ${formatNumber(profile.employees.capacity)} desks are in use.`,
    });
  }

  const withEffectiveness = employees.filter((employee) => employee.effectiveness !== null);
  if (withEffectiveness.length > 0) {
    const avg = Math.round(
      withEffectiveness.reduce((sum, employee) => sum + (employee.effectiveness?.total ?? 0), 0) /
        withEffectiveness.length,
    );
    out.push({
      id: 'co-eff',
      tone: avg < 80 ? 'warn' : 'good',
      title: `Average effectiveness is ${avg}.`,
      detail:
        avg < 80
          ? `Mean of ${pluralize(withEffectiveness.length, 'employee')} with visible effectiveness. Check settled-in time, merits and addiction on the staff table.`
          : `Mean of ${pluralize(withEffectiveness.length, 'employee')} with visible effectiveness. Keep the settled-in staff in place.`,
    });
  }

  const addicted = employees.filter((employee) => (employee.effectiveness?.addiction ?? 0) < 0);
  if (addicted.length > 0) {
    out.push({
      id: 'co-addiction',
      tone: 'warn',
      title: `${pluralize(addicted.length, 'employee')} ${addicted.length === 1 ? 'loses' : 'lose'} points to addiction.`,
      detail: `Addiction is a penalty on effectiveness. Filter "With addiction" in the staff table to review: ${addicted
        .slice(0, 3)
        .map((employee) => employee.name)
        .join(', ')}${addicted.length > 3 ? ` and ${addicted.length - 3} more` : ''}.`,
    });
  }

  const report = buildProfitReport(company);
  if (report) {
    const latest = report.latest;
    if (latest.profit < 0) {
      out.push({
        id: 'co-profit',
        tone: 'bad',
        title: `Latest closed day lost ${formatDollars(latest.profit)}.`,
        detail: `Income was ${formatDollars(latest.income)}; wages, stock cost and ads cost more than that. Check the ad budget, wages and low sellers first.`,
      });
    } else if (latest.margin < 10) {
      out.push({
        id: 'co-profit',
        tone: 'warn',
        title: `Latest margin is ${latest.margin.toFixed(1)}%.`,
        detail: `Latest closed day made ${formatDollars(latest.profit)} on ${formatDollars(latest.income)} income. A thin margin leaves little room for a slow day.`,
      });
    } else {
      out.push({
        id: 'co-profit',
        tone: 'good',
        title: `Latest closed day made ${formatDollars(latest.profit)}.`,
        detail: `Margin ${latest.margin.toFixed(1)}% on ${formatDollars(latest.income)} income (${pluralize(report.days.length, 'closed day')} in the report).`,
      });
    }
  }

  if (management && profile.income.daily > 0) {
    const adShare = (management.adBudget / profile.income.daily) * 100;
    if (adShare > 15) {
      out.push({
        id: 'co-ads',
        tone: 'warn',
        title: `Ad budget takes ${adShare.toFixed(1)}% of daily income.`,
        detail: `${formatDollars(management.adBudget)} a day against ${formatDollars(profile.income.daily)} income. Lower it if customers do not follow.`,
      });
    } else if (management.adBudget === 0) {
      out.push({
        id: 'co-ads',
        tone: 'info',
        title: 'Ad budget is $0.',
        detail: 'Torn uses the ad budget to raise popularity. A small daily budget can help fill open desks and lift sales.',
      });
    }
  }

  const wages = totalDailyWages(employees);
  if (wages.missing > 0) {
    out.push({
      id: 'co-wages',
      tone: 'info',
      title: `Wages are hidden for ${wages.missing} of ${pluralize(employees.length, 'employee')}.`,
      detail: "A Limited Access key from the company director shows wages, the ad budget, stock and daily profit.",
    });
  }

  const stock = company.stock ?? [];
  const empty = stock.filter((item) => item.inStock === 0);
  if (empty.length > 0) {
    out.push({
      id: 'co-stock',
      tone: 'warn',
      title: `${pluralize(empty.length, 'product')} out of stock.`,
      detail: `Sold out: ${empty
        .slice(0, 3)
        .map((item) => item.name)
        .join(', ')}${empty.length > 3 ? ` and ${empty.length - 3} more` : ''}. Order more${empty.some((item) => item.onOrder > 0) ? ' (some are already on order)' : ''}.`,
    });
  }

  const applications = company.applications ?? [];
  if (applications.length > 0) {
    out.push({
      id: 'co-apps',
      tone: 'info',
      title: `${pluralize(applications.length, 'open application')} ${applications.length === 1 ? 'is' : 'are'} waiting.`,
      detail: 'Review working stats and messages in the Applications card. Tornwatch only reads the list.',
    });
  }

  void nowMs;
  return byTone(out);
}
