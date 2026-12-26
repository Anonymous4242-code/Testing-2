// Torn City gym training helpers.
// Formula credit: Vladar (Training Formula V2.0), see torn.com forums.

export type StatKey = 'strength' | 'defense' | 'speed' | 'dexterity';

export const STAT_LABELS: Record<StatKey, string> = {
  strength: 'Strength',
  defense: 'Defense',
  speed: 'Speed',
  dexterity: 'Dexterity',
};

export const STAT_SHORT: Record<StatKey, string> = {
  strength: 'STR',
  defense: 'DEF',
  speed: 'SPD',
  dexterity: 'DEX',
};

export const STAT_KEYS: StatKey[] = ['strength', 'defense', 'speed', 'dexterity'];

export type Stats = Record<StatKey, number>;

// Per-stat constants for the V2.0 formula.
export const STAT_CONSTANTS: Record<StatKey, { A: number; B: number }> = {
  strength: { A: 1600, B: 1700 },
  defense: { A: 2100, B: -600 },
  speed: { A: 1600, B: 2000 },
  dexterity: { A: 1800, B: 1500 },
};

export type BuildType = 'hanks' | 'baldr' | 'balanced' | 'custom';

export const BUILD_LABELS: Record<BuildType, string> = {
  hanks: "Hank's Tank",
  baldr: "Baldr's Ratio",
  balanced: 'Balanced Build',
  custom: 'Custom Build',
};

// Target ratios (sum to 1). For Hank's: primary main, two secondaries, one neglected.
// We provide one representative orientation (Defense primary) but the closeness
// check uses the best orientation among the four possible primary stats.
export const HANKS_BASE_RATIOS: Record<StatKey, number> = {
  // Defense primary example: Def 34.72, Str 27.78, Spd 27.78, Dex 9.72
  strength: 0.2778,
  defense: 0.3472,
  speed: 0.2778,
  dexterity: 0.0972,
};

export const BALDR_BASE_RATIOS: Record<StatKey, number> = {
  // Strength primary example: Str 30.86, Spd 24.69, Def 22.22, Dex 22.22
  strength: 0.3086,
  defense: 0.2222,
  speed: 0.2469,
  dexterity: 0.2222,
};

export const BALANCED_RATIOS: Record<StatKey, number> = {
  strength: 0.25,
  defense: 0.25,
  speed: 0.25,
  dexterity: 0.25,
};

// Hank's has 4 orientations (which stat is primary) x 2 (which pair). We keep
// it simple: the user picks primary stat for hanks/baldr via the build; here we
// generate all rotations and pick the closest.
function rotateRatios(base: Record<StatKey, number>, primary: StatKey): Record<StatKey, number> {
  // Map base primary (defense for hanks, strength for baldr) to chosen primary.
  // Base primary slots: hanks primary=defense, secondaries=str+speed, neglected=dex.
  // We'll just use a fixed template per primary for hanks/baldr.
  return base;
}

// Generate candidate ratio sets for a build type across primary choices.
export function buildTargets(type: BuildType, primary: StatKey, custom?: Record<StatKey, number>): Record<StatKey, number> {
  if (type === 'balanced') return { ...BALANCED_RATIOS };
  if (type === 'custom') {
    if (custom) return normalizeRatios(custom);
    return { ...BALANCED_RATIOS };
  }
  if (type === 'hanks') {
    // Template: primary 34.72, two secondaries 27.78, neglected 9.72.
    // Secondaries are the pair partner of primary? For hanks, primary + its pair partner? 
    // Hank's: primary main, two stats from other pair as secondaries, partner neglected.
    // Pairs: (str,spd) and (def,dex). If primary in pair A, secondaries are the other pair, neglected is primary's partner.
    const pairOf: Record<StatKey, StatKey> = { strength: 'speed', speed: 'strength', defense: 'dexterity', dexterity: 'defense' };
    const otherPair: StatKey[] = (['strength', 'defense', 'speed', 'dexterity'] as StatKey[]).filter(
      (s) => s !== primary && s !== pairOf[primary],
    );
    const ratios: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
    ratios[primary] = 0.3472;
    for (const s of otherPair) ratios[s] = 0.2778;
    ratios[pairOf[primary]] = 0.0972;
    return ratios;
  }
  // baldr: primary 30.86, partner 24.69, other two 22.22.
  if (type === 'baldr') {
    const pairOf: Record<StatKey, StatKey> = { strength: 'speed', speed: 'strength', defense: 'dexterity', dexterity: 'defense' };
    const partner = pairOf[primary];
    const others = (['strength', 'defense', 'speed', 'dexterity'] as StatKey[]).filter((s) => s !== primary && s !== partner);
    const ratios: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
    ratios[primary] = 0.3086;
    ratios[partner] = 0.2469;
    for (const s of others) ratios[s] = 0.22225;
    return normalizeRatios(ratios);
  }
  return { ...BALANCED_RATIOS };
}

export function normalizeRatios(r: Record<StatKey, number>): Record<StatKey, number> {
  const sum = STAT_KEYS.reduce((a, k) => a + Math.max(0, r[k] || 0), 0);
  if (sum <= 0) return { ...BALANCED_RATIOS };
  const out: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  for (const k of STAT_KEYS) out[k] = Math.max(0, r[k] || 0) / sum;
  return out;
}

export function statsTotal(s: Stats): number {
  return STAT_KEYS.reduce((a, k) => a + (s[k] || 0), 0);
}

export function statPercentages(s: Stats): Record<StatKey, number> {
  const t = statsTotal(s);
  const out: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  if (t <= 0) return out;
  for (const k of STAT_KEYS) out[k] = ((s[k] || 0) / t) * 100;
  return out;
}

// Distance between current percentages and target ratios (lower = closer).
export function buildDistance(current: Stats, target: Record<StatKey, number>): number {
  const pct = statPercentages(current);
  let d = 0;
  for (const k of STAT_KEYS) {
    const diff = pct[k] - target[k] * 100;
    d += diff * diff;
  }
  return Math.sqrt(d);
}

export function closestBuild(current: Stats, custom?: Record<StatKey, number>): BuildType {
  const candidates: BuildType[] = ['hanks', 'baldr', 'balanced'];
  // For hanks/baldr, try all primary orientations and take best.
  let best: { type: BuildType; dist: number } = { type: 'balanced', dist: Infinity };
  for (const type of candidates) {
    if (type === 'hanks' || type === 'baldr') {
      for (const p of STAT_KEYS) {
        const t = buildTargets(type, p);
        const d = buildDistance(current, t);
        if (d < best.dist) best = { type, dist: d };
      }
    } else {
      const t = buildTargets(type, 'strength');
      const d = buildDistance(current, t);
      if (d < best.dist) best = { type, dist: d };
    }
  }
  if (custom) {
    const t = normalizeRatios(custom);
    const d = buildDistance(current, t);
    if (d < best.dist) best = { type: 'custom', dist: d };
  }
  return best.type;
}

// Which primary stat for a build type given current stats (closest orientation).
export function bestPrimary(type: BuildType, current: Stats): StatKey {
  if (type === 'balanced' || type === 'custom') return 'strength';
  let bestP: StatKey = 'strength';
  let bestD = Infinity;
  for (const p of STAT_KEYS) {
    const t = buildTargets(type, p);
    const d = buildDistance(current, t);
    if (d < bestD) { bestD = d; bestP = p; }
  }
  return bestP;
}

// V2.0 formula expected gain for one train.
export function capStat(s: number): number {
  if (s <= 50_000_000) return s;
  return 50_000_000 + 0.057406 * Math.pow(s - 50_000_000, 0.928996);
}

export function expectedGainPerTrain(opts: {
  stat: StatKey;
  statValue: number;
  happy: number;
  dots: number; // /10 scale
  energyPerTrain: number;
  perkMultiplier: number;
}): number {
  const { stat, statValue, happy, dots, energyPerTrain, perkMultiplier } = opts;
  const H = Math.max(0, happy);
  const S = capStat(Math.max(0, statValue));
  const { A, B } = STAT_CONSTANTS[stat];
  const h = H + 250;
  const mH = 1 + 0.07 * Math.log(1 + H / 250);
  const term = S * mH + 8 * Math.pow(H, 1.05) + (1 - Math.pow(Math.min(H, 99999) / 99999, 2)) * A + B;
  const gain = (term / 200000) * dots * energyPerTrain * perkMultiplier;
  return Math.max(0, gain);
}

export function gainPer100Energy(opts: {
  stat: StatKey;
  statValue: number;
  happy: number;
  dots: number;
  perkMultiplier: number;
}): number {
  // energy cancels: gain per energy * 100
  const g = expectedGainPerTrain({ ...opts, energyPerTrain: 1 });
  return g * 100;
}

export interface Gym {
  id: string;
  name: string;
  energy: number;
  dots: Record<StatKey, number | null>;
}

export const GYM_CATALOG: Gym[] = [
  { id: 'premier', name: 'Premier Fitness', energy: 5, dots: { strength: 2.0, defense: 2.0, speed: 2.0, dexterity: 2.0 } },
  { id: 'average-joes', name: "Average Joe's", energy: 5, dots: { strength: 2.4, defense: 2.8, speed: 2.4, dexterity: 2.4 } },
  { id: 'woodys', name: "Woody's Workout", energy: 5, dots: { strength: 2.8, defense: 3.0, speed: 3.2, dexterity: 2.8 } },
  { id: 'beach-bods', name: 'Beach Bods', energy: 5, dots: { strength: 3.2, defense: 3.2, speed: 3.2, dexterity: null } },
  { id: 'silver', name: 'Silver Gym', energy: 5, dots: { strength: 3.4, defense: 3.4, speed: 3.6, dexterity: 3.2 } },
  { id: 'pour-femme', name: 'Pour Femme', energy: 5, dots: { strength: 3.4, defense: 3.6, speed: 3.6, dexterity: 3.8 } },
  { id: 'davies', name: "Davies Den", energy: 5, dots: { strength: 3.7, defense: 3.7, speed: null, dexterity: 3.7 } },
  { id: 'global', name: 'Global Gym', energy: 5, dots: { strength: 4.0, defense: 4.0, speed: 4.0, dexterity: 4.0 } },
  { id: 'knuckle', name: 'Knuckle Heads', energy: 10, dots: { strength: 4.8, defense: 4.0, speed: 4.4, dexterity: 4.2 } },
  { id: 'pioneer', name: 'Pioneer Fitness', energy: 10, dots: { strength: 4.4, defense: 4.8, speed: 4.5, dexterity: 4.4 } },
  { id: 'cha-chas', name: "Cha Cha's", energy: 10, dots: { strength: 6.4, defense: 6.8, speed: 6.4, dexterity: 7.0 } },
  { id: 'force', name: 'Force Training', energy: 10, dots: { strength: 6.4, defense: 6.4, speed: 6.6, dexterity: 6.8 } },
  { id: 'edge', name: 'The Edge', energy: 10, dots: { strength: 6.8, defense: 7.0, speed: 7.0, dexterity: 6.8 } },
  { id: 'atlas', name: 'Atlas', energy: 10, dots: { strength: 7.0, defense: 6.4, speed: 6.4, dexterity: 6.6 } },
  { id: 'last-round', name: 'Last Round', energy: 10, dots: { strength: 6.8, defense: 7.0, speed: 6.6, dexterity: 6.6 } },
  { id: 'apollo', name: 'Apollo Gym', energy: 10, dots: { strength: 6.0, defense: 6.4, speed: 6.2, dexterity: 6.2 } },
  { id: 'gun-shop', name: 'Gun Shop', energy: 10, dots: { strength: 6.6, defense: 6.2, speed: 6.4, dexterity: 6.2 } },
  { id: 'deep-burn', name: 'Deep Burn', energy: 10, dots: { strength: 6.0, defense: 6.0, speed: 6.0, dexterity: 6.0 } },
  { id: 'georges', name: "George's Gym", energy: 10, dots: { strength: 7.3, defense: 7.3, speed: 7.3, dexterity: 7.3 } },
  { id: 'frontline', name: 'Frontline Fitness', energy: 25, dots: { strength: 7.5, defense: null, speed: 7.5, dexterity: null } },
  { id: 'balboas', name: "Balboa's Gym", energy: 25, dots: { strength: null, defense: 7.5, speed: null, dexterity: 7.5 } },
  { id: 'gym3000', name: 'Gym 3000', energy: 50, dots: { strength: 8.0, defense: null, speed: null, dexterity: null } },
  { id: 'isoyamas', name: "Mr. Isoyamas", energy: 50, dots: { strength: null, defense: 8.0, speed: null, dexterity: null } },
  { id: 'total-rebound', name: 'Total Rebound', energy: 50, dots: { strength: null, defense: null, speed: 8.0, dexterity: null } },
  { id: 'elites', name: 'The Elites', energy: 50, dots: { strength: null, defense: null, speed: null, dexterity: 8.0 } },
  { id: 'ssl', name: 'Sports Science Lab', energy: 25, dots: { strength: 9.0, defense: 9.0, speed: 9.0, dexterity: 9.0 } },
  { id: 'fight-club', name: 'Fight Club', energy: 10, dots: { strength: 10.0, defense: 10.0, speed: 10.0, dexterity: 10.0 } },
  { id: 'crims', name: "Crim's Gym (Jail)", energy: 5, dots: { strength: 3.4, defense: 3.8, speed: 3.4, dexterity: null } },
];

export function bestGymFor(gyms: Gym[], stat: StatKey): Gym | null {
  let best: Gym | null = null;
  let bestDots = -1;
  for (const g of gyms) {
    const d = g.dots[stat];
    if (d !== null && d > bestDots) { bestDots = d; best = g; }
  }
  return best;
}

export function perkMultiplier(mods: { faction: number; company: number; education: number; other: number }): number {
  return (1 + mods.faction / 100) * (1 + mods.company / 100) * (1 + mods.education / 100) * (1 + mods.other / 100);
}

export interface Modifiers {
  faction: number;
  company: number;
  education: number;
  other: number;
}

// Happy loss per train estimate (fraction of energy).
export const HAPPY_LOSS_PER_ENERGY = 0.5;

// Energy planner: distribute energy by build ratios.
export interface EnergyPlan {
  totalEnergy: number;
  byStat: Record<StatKey, number>;
  trainsByStat: Record<StatKey, number>;
  estimatedGain: Record<StatKey, number>;
  sequence: Array<{ stat: StatKey; gym: Gym | null; energyPerTrain: number; trains: number }>;
  finalHappy: number;
}

export function planEnergy(opts: {
  totalEnergy: number;
  happy: number;
  buildRatios: Record<StatKey, number>;
  gyms: Gym[];
  mods: Modifiers;
  stats: Stats;
  energyPerTrainOverride?: number; // optional fixed
}): EnergyPlan {
  const { totalEnergy, happy, buildRatios, gyms, mods, stats } = opts;
  const pm = perkMultiplier(mods);
  const ratioSum = STAT_KEYS.reduce((a, k) => a + Math.max(0, buildRatios[k] || 0), 0);
  const byStat: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  if (ratioSum > 0) {
    for (const k of STAT_KEYS) {
      byStat[k] = Math.round(totalEnergy * ((buildRatios[k] || 0) / ratioSum));
    }
    // fix rounding remainder -> largest ratio
    let remainder = totalEnergy - STAT_KEYS.reduce((a, k) => a + byStat[k], 0);
    if (remainder !== 0) {
      const largest = STAT_KEYS.reduce((a, k) => ((buildRatios[k] || 0) > (buildRatios[a] || 0) ? k : a), STAT_KEYS[0]);
      byStat[largest] += remainder;
    }
  }

  const trainsByStat: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  const gainByStat: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  const sequence: EnergyPlan['sequence'] = [];

  // Determine trains per stat using best gym energy per train.
  for (const k of STAT_KEYS) {
    const gym = bestGymFor(gyms, k);
    const ept = gym ? gym.energy : 10;
    trainsByStat[k] = ept > 0 ? Math.floor(byStat[k] / ept) : 0;
    sequence.push({ stat: k, gym, energyPerTrain: ept, trains: trainsByStat[k] });
  }

  // Simulate train-by-train. Order: sort stats by ratio desc (main first), then round-robin trains.
  // Build a flat list of trains in priority order: do one train of highest-priority stat, etc.
  const order: StatKey[] = [...STAT_KEYS].sort((a, b) => (buildRatios[b] || 0) - (buildRatios[a] || 0));
  // Create queue of trains grouped
  const queue: StatKey[] = [];
  // Distribute: for each "round", add one train to each stat that still has trains left, in priority order
  const remaining = { ...trainsByStat };
  let anyLeft = true;
  while (anyLeft) {
    anyLeft = false;
    for (const k of order) {
      if (remaining[k] > 0) {
        queue.push(k);
        remaining[k]--;
        anyLeft = true;
      }
    }
  }

  let happyNow = happy;
  const statValues = { ...stats };
  for (const k of queue) {
    const gym = bestGymFor(gyms, k);
    const dots = gym ? (gym.dots[k] ?? 0) : 0;
    const ept = gym ? gym.energy : 10;
    if (dots <= 0) continue;
    const gain = expectedGainPerTrain({ stat: k, statValue: statValues[k], happy: happyNow, dots, energyPerTrain: ept, perkMultiplier: pm });
    gainByStat[k] += gain;
    statValues[k] += gain;
    happyNow = Math.max(0, happyNow - HAPPY_LOSS_PER_ENERGY * ept);
  }

  return {
    totalEnergy,
    byStat,
    trainsByStat,
    estimatedGain: gainByStat,
    sequence,
    finalHappy: happyNow,
  };
}

// Happy Jump planner: stack happy then train. We just use provided happy (jumped) value.
// Validation / rules.
export interface BuildValidation {
  passed: string[];
  failed: string[];
  tooHigh: StatKey[];
  tooLow: StatKey[];
  corrections: string[];
}

export function validateBuild(stats: Stats, buildType: BuildType, primary: StatKey, custom?: Record<StatKey, number>): BuildValidation {
  const target = buildType === 'custom' && custom ? normalizeRatios(custom) : buildTargets(buildType, primary);
  const pct = statPercentages(stats);
  const targetPct = (k: StatKey) => target[k] * 100;
  const passed: string[] = [];
  const failed: string[] = [];
  const tooHigh: StatKey[] = [];
  const tooLow: StatKey[] = [];
  const corrections: string[] = [];
  const TOL = 2.5; // percentage points

  // Check each stat vs target.
  for (const k of STAT_KEYS) {
    const diff = pct[k] - targetPct(k);
    if (Math.abs(diff) <= TOL) {
      passed.push(`${STAT_LABELS[k]} is on target (${pct[k].toFixed(1)}% vs ${targetPct(k).toFixed(1)}%).`);
    } else if (diff > TOL) {
      tooHigh.push(k);
      failed.push(`${STAT_LABELS[k]} is too high (${pct[k].toFixed(1)}% vs ${targetPct(k).toFixed(1)}%).`);
      corrections.push(`Hold off training ${STAT_LABELS[k]}; let other stats catch up.`);
    } else {
      tooLow.push(k);
      failed.push(`${STAT_LABELS[k]} is too low (${pct[k].toFixed(1)}% vs ${targetPct(k).toFixed(1)}%).`);
      corrections.push(`Train ${STAT_LABELS[k]} more to reach ${targetPct(k).toFixed(1)}%.`);
    }
  }

  // Hank's specific: neglected stat <= ~11%.
  if (buildType === 'hanks') {
    const neglected = STAT_KEYS.find((k) => target[k] < 0.15)!;
    if (pct[neglected] <= 11) passed.push(`Neglected stat (${STAT_LABELS[neglected]}) stays at or below ~11%.`);
    else { failed.push(`Neglected stat (${STAT_LABELS[neglected]}) is above ~11% (${pct[neglected].toFixed(1)}%).`); corrections.push(`Stop training ${STAT_LABELS[neglected]} until it falls back under ~11%.`); }
  }

  // Baldr's: primary is highest, partner second.
  if (buildType === 'baldr') {
    if (stats[primary] >= Math.max(...STAT_KEYS.filter((k) => k !== primary).map((k) => stats[k]))) {
      passed.push(`${STAT_LABELS[primary]} is the highest stat.`);
    } else {
      failed.push(`${STAT_LABELS[primary]} is not the highest stat.`);
      corrections.push(`Train ${STAT_LABELS[primary]} until it is your highest stat.`);
    }
  }

  if (passed.length === 0 && failed.length === 0) passed.push('No checks run.');
  return { passed, failed, tooHigh, tooLow, corrections };
}

// Roadmap not in phase 1 but helper for energy required to reach build ratios.
export function energyToTarget(opts: {
  stats: Stats;
  target: Record<StatKey, number>;
  totalTarget: number; // desired total stat
  gyms: Gym[];
  mods: Modifiers;
  happy: number;
}): { byStat: Record<StatKey, number>; total: number } {
  const { stats, target, totalTarget, gyms, mods, happy } = opts;
  const pm = perkMultiplier(mods);
  const byStat: Record<StatKey, number> = { strength: 0, defense: 0, speed: 0, dexterity: 0 };
  let total = 0;
  for (const k of STAT_KEYS) {
    const need = Math.max(0, target[k] * totalTarget - stats[k]);
    byStat[k] = need;
    total += need;
  }
  return { byStat, total };
}

export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toFixed(0);
}
