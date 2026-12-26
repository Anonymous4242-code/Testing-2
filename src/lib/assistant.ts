import type { MemberInfo, Snapshot } from '../../shared/types';
import { formatDollars } from './company';
import { formatCountdown, formatNumber, pluralize, relativeTime } from './format';
import { adviseCompany, analyzeWar, hourLabel } from './insights';
import type { PayoutBasis, PayoutResult, PayoutSettings, WarFeedSummary } from './war';

export interface AssistantContext {
  snapshot: Snapshot;
  summary: WarFeedSummary;
  settings: PayoutSettings;
  payout: PayoutResult;
  nowMs: number;
}

export interface AssistantAnswer {
  topic: string;
  text: string;
}

export const ASSISTANT_SUGGESTIONS = [
  'How is the ranked war going?',
  'Who has the most hits?',
  'How is the chain?',
  'Who is inactive?',
  'How does the pool split?',
  'What should we watch?',
];

const BASIS_LABEL: Record<PayoutBasis, string> = {
  respect: 'respect share',
  hits: 'hit share',
  equal: 'equal split',
};

const DAY = 86_400;

function findMember(question: string, members: MemberInfo[]): MemberInfo | null {
  const text = ` ${question.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  let best: MemberInfo | null = null;
  let bestLength = 0;
  for (const member of members) {
    const full = member.name.toLowerCase().trim();
    const parts = full.split(/\s+/).filter((part) => part.length >= 3);
    for (const candidate of [full, ...parts]) {
      if (candidate.length > bestLength && text.includes(` ${candidate} `)) {
        best = member;
        bestLength = candidate.length;
      }
    }
  }
  return best;
}

/**
 * Answer a question about the current snapshot with keyword rules.
 * This is a local helper, not a language model. It reads only the data in the snapshot.
 */
export function answerQuestion(input: string, ctx: AssistantContext): AssistantAnswer {
  const question = input.trim();
  const q = question.toLowerCase();
  const { snapshot, summary, settings, payout, nowMs } = ctx;
  const { faction, members, chain, rankedWar, company, player } = snapshot;
  const nowSec = Math.floor(nowMs / 1000);

  if (!q) {
    return {
      topic: 'Help',
      text: `Ask about ${faction.name}: the ranked war, hits, respect, the chain, inactive members, the payout pool, the company or a member by name. Try one of the suggested questions.`,
    };
  }

  // A member by name.
  const member = findMember(question, members);
  if (member) {
    return {
      topic: 'Member',
      text: `${member.name} is ${member.position}, level ${member.level}, and has been in the faction for ${pluralize(member.daysInFaction, 'day')}. State: ${member.state}. Last action: ${relativeTime(member.lastAction.timestamp, nowMs)} (${member.lastAction.status}). Recent attacks: ${formatNumber(member.recentAttacks)}, wins: ${formatNumber(member.recentWins)}.`,
    };
  }

  if (/\b(help|what can you|how do i use)\b/.test(q)) {
    return {
      topic: 'Help',
      text: `I read the current snapshot with local rules. Ask about the ranked war, hits and respect, the chain, inactive members, the payout pool, the company, or a member by name. For example: "Who has the most hits?"`,
    };
  }

  if (/\b(watch|plan|priorit|advice|advise|todo|to-do|next|what should)\b/.test(q)) {
    const analysis = analyzeWar(snapshot, summary, settings, payout, nowMs);
    const top = analysis.insights.slice(0, 3);
    return {
      topic: 'Priorities',
      text: top.map((insight, index) => `${index + 1}. ${insight.title} ${insight.detail}`).join(' '),
    };
  }

  if (/\b(war|ranked|opponent|score)\b/.test(q)) {
    if (!rankedWar) {
      return { topic: 'Ranked war', text: 'Torn did not report a ranked war for this faction with the current key.' };
    }
    const opponent = rankedWar.opponent?.name ?? 'the other faction';
    const result =
      rankedWar.won === null ? 'still open' : rankedWar.won ? 'a win' : 'a loss';
    return {
      topic: 'Ranked war',
      text: `The last ranked war against ${opponent} is ${result}. Score: ${formatNumber(rankedWar.ourScore)} to ${formatNumber(rankedWar.theirScore)}. Mode: ${rankedWar.mode ?? 'not shared with this key'}.`,
    };
  }

  if (/\b(chain|timeout)\b/.test(q)) {
    if (chain.current > 0) {
      return {
        topic: 'Chain',
        text: `The chain is running at ${formatNumber(chain.current)} hits with ${formatCountdown(chain.timeout)} left. The faction record is ${formatNumber(faction.bestChain)} hits.`,
      };
    }
    return {
      topic: 'Chain',
      text: `No chain is running right now. The faction record is ${formatNumber(faction.bestChain)} hits. Turn on chain alerts in Trackers to get a warning before the timer ends.`,
    };
  }

  if (/\b(inactive|idle|activity|online|offline|away)\b/.test(q)) {
    const inactive = members.filter(
      (entry) => entry.lastAction.timestamp > 0 && nowSec - entry.lastAction.timestamp >= 7 * DAY,
    );
    const online = members.filter((entry) => entry.lastAction.status === 'Online').length;
    const idle = members.filter((entry) => entry.lastAction.status === 'Idle').length;
    const inactiveText =
      inactive.length === 0
        ? 'No member has been idle for 7 days or more.'
        : `${pluralize(inactive.length, 'member')} idle for 7 days or more: ${inactive
            .slice()
            .sort((a, b) => a.lastAction.timestamp - b.lastAction.timestamp)
            .slice(0, 5)
            .map((entry) => entry.name)
            .join(', ')}${inactive.length > 5 ? ` and ${inactive.length - 5} more` : ''}.`;
    return {
      topic: 'Activity',
      text: `${inactiveText} Right now: ${online} online, ${idle} idle, ${members.length - online - idle} offline, out of ${pluralize(members.length, 'member')}.`,
    };
  }

  if (/\b(pool|payout|pay|paid|split|calculator)\b/.test(q)) {
    if (payout.rows.length === 0) {
      return {
        topic: 'Payout',
        text: `The payout calculator has a pool of ${formatNumber(settings.pool)} and no qualified members yet. A member needs at least ${pluralize(settings.minHits, 'outgoing hit')} to qualify.`,
      };
    }
    const balance =
      payout.leftover < 0
        ? `It is short by ${formatNumber(-payout.leftover)}.`
        : payout.leftover > 0
          ? `${formatNumber(payout.leftover)} stays in the pool.`
          : 'The pool is fully paid.';
    return {
      topic: 'Payout',
      text: `War room payout: pool ${formatNumber(settings.pool)}, basis ${BASIS_LABEL[settings.basis]}, minimum ${formatNumber(settings.minPay)} per member${settings.maxPay > 0 ? `, cap ${formatNumber(settings.maxPay)}` : ', no cap'}, at least ${pluralize(settings.minHits, 'hit')} to qualify. ${formatNumber(payout.eligible)} members get ${formatNumber(payout.totalPaid)} in total. ${balance} Change these values in War room, or describe the rule in the payout planner.`,
    };
  }

  if (/\brespect\b/.test(q)) {
    if (summary.hits === 0) {
      return { topic: 'Respect', text: 'There are no outgoing hits in the feed yet, so I have no respect to add up.' };
    }
    const top = summary.contributions[0];
    return {
      topic: 'Respect',
      text: `The feed holds ${formatNumber(summary.respect)} respect from ${pluralize(summary.hits, 'outgoing hit')}. Top earner: ${top.name} with ${top.respect.toFixed(1)} respect from ${pluralize(top.hits, 'hit')}.`,
    };
  }

  if (/\b(hit|hits|attack|attacks|win rate|wins?|feed|top|best|most)\b/.test(q)) {
    if (summary.hits === 0) {
      return {
        topic: 'Hits',
        text: 'There are no outgoing hits in the feed yet. Sync again after your faction hits a target.',
      };
    }
    const winRate = Math.round((summary.wins / summary.hits) * 100);
    const top = summary.contributions
      .slice(0, 3)
      .map((entry) => `${entry.name} (${entry.hits})`)
      .join(', ');
    return {
      topic: 'Hits',
      text: `${summary.wins} of ${pluralize(summary.hits, 'outgoing hit')} won (${winRate}%). Top attackers: ${top}${summary.contributions.length > 3 ? ` and ${summary.contributions.length - 3} more` : ''}. This covers the latest feed only, not a whole war.`,
    };
  }

  if (/\b(company|staff|employee|employees|wage|wages|profit|desk|desks|boss)\b/.test(q)) {
    if (!company) {
      return {
        topic: 'Company',
        text: 'Torn did not return a company for the player who owns this key, so I have no company facts.',
      };
    }
    const { profile } = company;
    const advice = adviseCompany(company, nowMs)[0];
    return {
      topic: 'Company',
      text: `${profile.name} (${profile.typeName}): ${formatNumber(profile.employees.hired)} of ${formatNumber(profile.employees.capacity)} desks filled, ${profile.rating} of 5 stars, daily income ${formatDollars(profile.income.daily)}. Top tip: ${advice.title} ${advice.detail}`,
    };
  }

  if (/\b(member|members|roster|headcount|capacity)\b/.test(q)) {
    const online = members.filter((entry) => entry.lastAction.status === 'Online').length;
    return {
      topic: 'Roster',
      text: `${faction.name} has ${formatNumber(faction.memberCount || members.length)} members with room for ${formatNumber(faction.capacity)}. ${online} ${online === 1 ? 'is' : 'are'} online right now. Faction rank: ${faction.rankName} (division ${faction.rankDivision}).`,
    };
  }

  if (/\b(player|profile|my level|my money|net ?worth|wallet|money)\b/.test(q)) {
    if (!player) {
      return {
        topic: 'Player',
        text: 'Torn did not return player data for the key owner. Check the key access in API settings.',
      };
    }
    const { profile } = player;
    const wallet = player.money ? ` Wallet: ${formatDollars(player.money.wallet)}.` : '';
    return {
      topic: 'Player',
      text: `${profile.name} is level ${formatNumber(profile.level)}, rank ${profile.rank}, ${pluralize(profile.age, 'day')} old.${wallet}`,
    };
  }

  // Best hours and other analysis words.
  if (/\b(hour|hours|window|time|when)\b/.test(q)) {
    const analysis = analyzeWar(snapshot, summary, settings, payout, nowMs);
    if (!analysis.bestWindow) {
      return {
        topic: 'Best hours',
        text: 'I need outgoing hits in the feed to find a good hit window. Sync again after some hits.',
      };
    }
    return {
      topic: 'Best hours',
      text: `Most outgoing hits in the feed fall between ${hourLabel(analysis.bestWindow.start)} and ${hourLabel(analysis.bestWindow.end)} TCT (${formatNumber(analysis.bestWindow.hits)} of ${pluralize(summary.hits, 'hit')}). Torn City Time is UTC-6 all year.`,
    };
  }

  return {
    topic: 'No match',
    text: 'I do not have a rule for that question yet. Try one of the suggested questions, or ask about the war, hits, respect, the chain, inactive members, the pool, the company or a member by name.',
  };
}
