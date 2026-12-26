import { formatNumber, pluralize } from './format';
import { DEFAULT_PAYOUT_SETTINGS, type PayoutBasis, type PayoutSettings } from './war';

export interface PayoutPlan {
  settings: PayoutSettings;
  /** One short line for each rule the planner found in the words. */
  changes: string[];
}

export const PLAN_EXAMPLE =
  'Split a 20m pool by respect. Minimum 100k per member, cap at 1m. Only members with 5 hits qualify.';

const BASIS_LABEL: Record<PayoutBasis, string> = {
  respect: 'respect share',
  hits: 'hit share',
  equal: 'equal split',
};

const MULTIPLIER: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  m: 1_000_000,
  mn: 1_000_000,
  million: 1_000_000,
  b: 1_000_000_000,
  bn: 1_000_000_000,
  billion: 1_000_000_000,
};

const MIN_LEFT =
  /\b(?:min(?:imum)?|at\s+least|floor|low(?:est)?|no\s+less\s+than)\b(?:\s+(?:pay(?:out)?|per\s+member|each|of|a|an|is|are|set\s+to|to|at))*\s*[:=]?\s*$/;
const MIN_RIGHT = /^\s*(?:min(?:imum)?(?:\s+pay(?:out)?)?|floor)\b/;
const MAX_LEFT =
  /\b(?:max(?:imum)?|cap(?:ped)?(?:\s+at)?|at\s+most|up\s+to|no\s+more\s+than|limit(?:ed)?(?:\s+to)?|ceiling)\b(?:\s+(?:pay(?:out)?|per\s+member|each|of|a|an|is|are|set\s+to|to|at))*\s*[:=]?\s*$/;
const MAX_RIGHT = /^\s*(?:max(?:imum)?|cap(?:ped)?|ceiling|limit)\b/;
const POOL_LEFT =
  /\b(?:pool|budget|split|reward|prize|payout|pay|total|pot|bank)\b(?:\s+(?:of|is|at|to|the|a|an|size))*\s*[:=]?\s*$/;
const POOL_RIGHT = /^\s*(?:pool|budget|pot|total|reward|prize|to\s+split|in\s+the\s+pool|in\s+total)\b/;

const HIT_RULES: RegExp[] = [
  /(?:at\s+least|min(?:imum)?(?:\s+of)?)\s+(\d+)\s*(?:hits?|attacks?)\b/gi,
  /(\d+)\s*\+\s*(?:hits?|attacks?)\b/gi,
  /(\d+)\s*or\s+more\s+(?:hits?|attacks?)\b/gi,
  /(?:with|who\s+have|having)\s+(\d+)\s*(?:hits?|attacks?)\b/gi,
  /(\d+)\s*(?:hits?|attacks?)\s*(?:min(?:imum)?|or\s+more|needed|to\s+qualify)\b/gi,
];

interface AmountMatch {
  value: number;
  start: number;
  end: number;
}

function scanAmounts(text: string, excluded: Array<[number, number]>): AmountMatch[] {
  const out: AmountMatch[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|million|mn|m|billion|bn|b)?(?![a-z])/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (excluded.some(([a, b]) => start < b && end > a)) continue;
    // A percentage is not a cash amount.
    if (/^\s*%/.test(text.slice(end, end + 4))) continue;
    const base = Number(match[1].replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const suffix = (match[2] ?? '').toLowerCase();
    out.push({ value: Math.round(base * (MULTIPLIER[suffix] ?? 1)), start, end });
  }
  return out;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Turn a payout rule written in plain words into calculator settings.
 * The planner uses local text rules only. It does not call an AI service.
 * Parts that the text does not mention keep the value from `base`.
 */
export function parsePayoutRule(raw: string, base: PayoutSettings = DEFAULT_PAYOUT_SETTINGS): PayoutPlan {
  const text = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  const changes: string[] = [];
  if (!text) return { settings: { ...base }, changes };

  // 1. Qualifying hits, for example "minimum 5 hits" or "5+ attacks" or "only members with 5 hits".
  const excluded: Array<[number, number]> = [];
  let minHits: number | null = null;
  for (const rule of HIT_RULES) {
    rule.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.exec(text)) !== null) {
      const found = Number(match[1]);
      if (Number.isFinite(found)) minHits = Math.max(minHits ?? 0, clamp(found, 1, 100_000));
      excluded.push([match.index, match.index + match[0].length]);
    }
  }

  // 2. Cash amounts, sorted by the words that sit around them.
  let pool: number | null = null;
  let minPay: number | null = null;
  let maxPay: number | null = null;
  const leftovers: AmountMatch[] = [];

  for (const amount of scanAmounts(text, excluded)) {
    const before = text.slice(Math.max(0, amount.start - 44), amount.start);
    const after = text.slice(amount.end, amount.end + 28);
    if (MIN_LEFT.test(before) || MIN_RIGHT.test(after)) {
      minPay = clamp(amount.value, 0, 1_000_000_000);
    } else if (MAX_LEFT.test(before) || MAX_RIGHT.test(after)) {
      maxPay = clamp(amount.value, 0, 1_000_000_000);
    } else if (POOL_LEFT.test(before) || POOL_RIGHT.test(after)) {
      pool = clamp(amount.value, 0, 1_000_000_000_000);
    } else {
      leftovers.push(amount);
    }
  }

  if (pool === null && leftovers.length > 0) {
    const withSuffix = leftovers.filter((amount) => /[a-z]/i.test(text.slice(amount.start, amount.end)));
    if (withSuffix.length > 0) {
      pool = clamp(Math.max(...withSuffix.map((amount) => amount.value)), 0, 1_000_000_000_000);
    } else if (leftovers.length === 1) {
      pool = clamp(leftovers[0].value, 0, 1_000_000_000_000);
    }
  }

  // 3. Split basis.
  const byRespect =
    /\b(?:by|per|on|using)\s+respect\b|\brespect\s+(?:share|based|split|weight|only)\b|\brespect[- ]based\b/i.test(text);
  const byHits =
    /\b(?:by|per|on|using)\s+(?:hits?|attacks?)\b|\b(?:hit|attack)s?[- ](?:share|based)\b|\bhit\s+share\b/i.test(
      text,
    );
  const equal =
    /\b(?:equal(?:ly)?|even(?:ly)?|flat|same\s+(?:amount|pay|payout|share)|everyone\s+(?:gets|the\s+same))\b/i.test(
      text,
    );
  let basis: PayoutBasis | null = null;
  if (equal && !byRespect && !byHits) basis = 'equal';
  else if (byRespect) basis = 'respect';
  else if (byHits) basis = 'hits';
  else if (equal) basis = 'equal';
  else if (/\brespect\b/i.test(text)) basis = 'respect';

  const settings: PayoutSettings = {
    basis: basis ?? base.basis,
    pool: pool ?? base.pool,
    minPay: minPay ?? base.minPay,
    maxPay: maxPay ?? base.maxPay,
    minHits: minHits ?? base.minHits,
  };

  if (pool !== null) changes.push(`Pool: ${formatNumber(pool)} cash.`);
  if (basis) changes.push(`Split basis: ${BASIS_LABEL[basis]}.`);
  if (minPay !== null) changes.push(`Minimum per member: ${formatNumber(minPay)}.`);
  if (maxPay !== null) {
    changes.push(maxPay === 0 ? 'Maximum per member: no cap.' : `Maximum per member: ${formatNumber(maxPay)}.`);
  }
  if (minHits !== null) changes.push(`Qualify with at least ${pluralize(minHits, 'hit')}.`);

  return { settings, changes };
}
