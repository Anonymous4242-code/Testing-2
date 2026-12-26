import {
  STAT_KEYS,
  STAT_LABELS,
  STAT_SHORT,
  type StatKey,
  type Stats,
  type Gym,
  type Modifiers,
  planEnergy,
  type EnergyPlan,
  perkMultiplier,
  formatNum,
} from './gym';

export type HappyJumpType = 'lollipop' | 'candy' | 'choco' | 'half-candy' | 'edvd' | '99k' | 'custom';

export interface JumpPrices {
  xanax: number;
  candy: number;
  edvd: number;
  ecstasy: number;
  refill: number;
}

export interface JumpSettings {
  type: HappyJumpType;
  xanax: number;
  candyCount: number;
  candyHappy: number;
  edvdCount: number;
  edvdHappy: number;
  ecstasy: boolean;
  refill: boolean;
  adultNovelties: boolean;
  donator: boolean;
  softCap: number;
  currentHappy: number;
  money: number;
  prices: JumpPrices;
  normalEnergy: number;
  customName: string;
}

export const JUMP_TYPE_LABELS: Record<HappyJumpType, string> = {
  lollipop: 'Lollipop Jump',
  candy: 'Candy Jump',
  choco: 'Choco Jump',
  'half-candy': 'Half Candy',
  edvd: 'eDVD Jump',
  '99k': '99k Jump',
  custom: 'Custom Jump',
};

export const JUMP_DEFAULTS: Record<HappyJumpType, Partial<JumpSettings>> = {
  lollipop: { xanax: 0, candyCount: 49, candyHappy: 25, edvdCount: 0, edvdHappy: 2500, ecstasy: true, refill: false },
  candy: { xanax: 0, candyCount: 49, candyHappy: 25, edvdCount: 0, edvdHappy: 2500, ecstasy: true, refill: false },
  choco: { xanax: 1, candyCount: 48, candyHappy: 35, edvdCount: 0, edvdHappy: 2500, ecstasy: true, refill: true },
  'half-candy': { xanax: 1, candyCount: 24, candyHappy: 35, edvdCount: 0, edvdHappy: 2500, ecstasy: true, refill: true },
  edvd: { xanax: 4, candyCount: 0, candyHappy: 25, edvdCount: 5, edvdHappy: 2500, ecstasy: true, refill: true },
  '99k': { xanax: 4, candyCount: 0, candyHappy: 25, edvdCount: 18, edvdHappy: 2500, ecstasy: true, refill: true },
  custom: { xanax: 1, candyCount: 24, candyHappy: 25, edvdCount: 2, edvdHappy: 2500, ecstasy: true, refill: true },
};

export const DEFAULT_JUMP_SETTINGS: JumpSettings = {
  type: 'lollipop',
  xanax: 0,
  candyCount: 49,
  candyHappy: 25,
  edvdCount: 0,
  edvdHappy: 2500,
  ecstasy: true,
  refill: false,
  adultNovelties: false,
  donator: true,
  softCap: 5025,
  currentHappy: 5000,
  money: 5000000,
  prices: { xanax: 850000, candy: 1500, edvd: 4000000, ecstasy: 40000, refill: 1200000 },
  normalEnergy: 2230,
  customName: 'Custom Jump',
};

export interface JumpResult {
  edvdCount: number;
  edvdHappy: number;
  baseHappy: number;
  happyAfterItems: number;
  happyAfterXTC: number;
  energy: number;
  cost: number;
  threshold: number;
  jumpPlan: EnergyPlan;
  sameNoJumpPlan: EnergyPlan;
  stackNoJumpPlan: EnergyPlan;
  wherePlan: EnergyPlan;
  reasons: Record<StatKey, string>;
  totalGainJump: number;
  totalGainSame: number;
  totalGainStack: number;
  additionalGain: number;
}

export function computeJump(
  settings: JumpSettings,
  stats: Stats,
  buildRatios: Record<StatKey, number>,
  gyms: Gym[],
  mods: Modifiers,
): JumpResult {
  const s = settings;
  const edvdHappy = s.adultNovelties ? 5000 : (s.edvdHappy || 2500);
  let edvdCount = s.edvdCount;
  if (s.type === '99k') {
    const needed = 50000 - (s.softCap || 0) - s.candyCount * s.candyHappy;
    edvdCount = Math.max(0, Math.ceil(needed / Math.max(1, edvdHappy)));
  }
  const baseHappy = Math.min(s.currentHappy || 0, s.softCap || 0);
  const happyAfterItems = baseHappy + s.candyCount * s.candyHappy + edvdCount * edvdHappy;
  const happyAfterXTC = s.ecstasy ? Math.min(happyAfterItems * 2, 99999) : happyAfterItems;
  const energy = (s.donator ? 150 : 100) + s.xanax * 250 + (s.refill ? 150 : 0);
  const cost =
    s.xanax * s.prices.xanax +
    s.candyCount * s.prices.candy +
    edvdCount * s.prices.edvd +
    (s.ecstasy ? s.prices.ecstasy : 0) +
    (s.refill ? s.prices.refill : 0);

  const threshold =
    s.type === '99k' ? (s.adultNovelties ? 1600000 : 800000) : 400000;

  const jumpPlan = planEnergy({ totalEnergy: energy, happy: happyAfterXTC, buildRatios, gyms, mods, stats });
  const sameNoJumpPlan = planEnergy({ totalEnergy: energy, happy: s.softCap, buildRatios, gyms, mods, stats });
  const stackNoJumpPlan = planEnergy({ totalEnergy: s.normalEnergy, happy: s.softCap, buildRatios, gyms, mods, stats });

  // Where to put: only stats below threshold.
  const adjusted: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  let sum = 0;
  for (const k of STAT_KEYS) {
    if (stats[k] < threshold && (buildRatios[k] || 0) > 0) {
      adjusted[k] = buildRatios[k] || 0;
      sum += adjusted[k];
    }
  }
  if (sum > 0) for (const k of STAT_KEYS) adjusted[k] = (adjusted[k] || 0) / sum;
  const wherePlan = planEnergy({ totalEnergy: energy, happy: happyAfterXTC, buildRatios: adjusted, gyms, mods, stats });

  const reasons: Record<StatKey, string> = { strength: '', defense: '', speed: '', dexterity: '' };
  for (const k of STAT_KEYS) {
    if (stats[k] >= threshold) {
      reasons[k] = `${STAT_LABELS[k]} is at/above the ${formatNum(threshold)} happy-jump limit, so it is skipped.`;
    } else if ((buildRatios[k] || 0) <= 0) {
      reasons[k] = `${STAT_LABELS[k]} has 0% in the selected build, so it is skipped.`;
    } else if (adjusted[k] > 0) {
      reasons[k] = `Selected by build (${((buildRatios[k] || 0) * 100).toFixed(1)}% share); expected gain ${formatNum(wherePlan.estimatedGain[k])}.`;
    } else {
      reasons[k] = 'No energy allocated.';
    }
  }

  const totalGainJump = STAT_KEYS.reduce((a, k) => a + jumpPlan.estimatedGain[k], 0);
  const totalGainSame = STAT_KEYS.reduce((a, k) => a + sameNoJumpPlan.estimatedGain[k], 0);
  const totalGainStack = STAT_KEYS.reduce((a, k) => a + stackNoJumpPlan.estimatedGain[k], 0);

  return {
    edvdCount,
    edvdHappy,
    baseHappy,
    happyAfterItems,
    happyAfterXTC,
    energy,
    cost,
    threshold,
    jumpPlan,
    sameNoJumpPlan,
    stackNoJumpPlan,
    wherePlan,
    reasons,
    totalGainJump,
    totalGainSame,
    totalGainStack,
    additionalGain: totalGainJump - totalGainSame,
  };
}

export function recommendJumpType(
  stats: Stats,
  money: number,
  results: Record<HappyJumpType, JumpResult>,
): { type: HappyJumpType | null; reason: string } {
  const lowestKey = STAT_KEYS.reduce((a, k) => (stats[k] < stats[a] ? k : a), STAT_KEYS[0]);
  const lowest = stats[lowestKey];
  if (lowest >= 1600000) {
    return { type: null, reason: `Lowest stat (${STAT_LABELS[lowestKey]} ${formatNum(lowest)}) is above 1.6M; a Happy Jump is not worthwhile. Train normally.` };
  }
  const affordable = (Object.keys(results) as HappyJumpType[]).filter((t) => results[t].cost <= money);
  if (affordable.length === 0) {
    return { type: 'half-candy', reason: 'No jump fits the available money; try the Half Candy jump or save up.' };
  }
  // Prefer highest gain among affordable, but if lowest >= 400k prefer 99k.
  if (lowest >= 800000) {
    if (affordable.includes('99k')) return { type: '99k', reason: `${STAT_LABELS[lowestKey]} is between 800k and 1.6M; only a 99k jump is worthwhile.` };
    return { type: null, reason: `${STAT_LABELS[lowestKey]} is above 800k; no affordable jump beats normal training.` };
  }
  if (lowest >= 400000) {
    if (affordable.includes('99k')) return { type: '99k', reason: `${STAT_LABELS[lowestKey]} is above 400k; a 99k jump is the only worthwhile option.` };
    return { type: null, reason: `${STAT_LABELS[lowestKey]} is above the 400k happy-jump limit; train normally.` };
  }
  // lowest < 400k: pick affordable jump with best gain/cost
  let best: HappyJumpType = affordable[0];
  let bestScore = -Infinity;
  for (const t of affordable) {
    const r = results[t];
    const score = r.cost > 0 ? r.totalGainJump / r.cost : 0;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return { type: best, reason: `${STAT_LABELS[lowestKey]} is the lowest stat at ${formatNum(lowest)}, below the 400k limit, so a Happy Jump is worthwhile. Best value: ${JUMP_TYPE_LABELS[best]}.` };
}
