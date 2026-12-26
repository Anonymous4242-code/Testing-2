import type { MeritAward } from '../../shared/types';

// Display order of the category chips on the Merits page.
export const MERIT_CATEGORY_ORDER = [
  'Attacking',
  'Weapons',
  'Camo',
  'Crimes',
  'Jail',
  'Hospital',
  'Drugs',
  'Items',
  'Travel',
  'Gym',
  'Education',
  'Money',
  'Casino',
  'Missions',
  'Competitions',
  'Commitment',
  'Level',
  'Miscellaneous',
];

export type MeritSort = 'closest' | 'rarest';
export type MeritsView = 'earn' | 'earned' | 'all';

const RARITY_RANK: Record<string, number> = {
  'Extremely Rare': 0,
  'Very Rare': 1,
  Rare: 2,
  Limited: 3,
  Uncommon: 4,
  Common: 5,
  'Very Common': 6,
  Unknown: 7,
  'Unknown Rarity': 7,
};

export function rarityRank(rarity: string): number {
  return RARITY_RANK[rarity] ?? 7;
}

export function raritySlug(rarity: string): string {
  return rarity.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
}

/** Share of the target reached, from 0 to 1. Null when Torn gives no progress for the award. */
export function awardRatio(award: MeritAward): number | null {
  if (!award.progress || award.progress.target <= 0) return null;
  return Math.max(0, Math.min(1, award.progress.current / award.progress.target));
}

/** Return a sorted copy of the award list for the selected sort mode. */
export function sortAwards(list: MeritAward[], sort: MeritSort, view: MeritsView): MeritAward[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sort === 'rarest') {
      const byRarity = rarityRank(a.rarity) - rarityRank(b.rarity);
      if (byRarity !== 0) return byRarity;
      const byProgress = (awardRatio(b) ?? -1) - (awardRatio(a) ?? -1);
      if (byProgress !== 0) return byProgress;
      return a.name.localeCompare(b.name);
    }

    // Earned view: newest awards first.
    if (view === 'earned') {
      const byDate = (b.earnedAt ?? 0) - (a.earnedAt ?? 0);
      if (byDate !== 0) return byDate;
      return a.name.localeCompare(b.name);
    }

    // Closest first: open awards with progress, then open awards without progress, then earned awards.
    const bucket = (award: MeritAward) => (award.earned ? 2 : awardRatio(award) !== null ? 0 : 1);
    const bucketA = bucket(a);
    const bucketB = bucket(b);
    if (bucketA !== bucketB) return bucketA - bucketB;
    if (bucketA === 0) {
      const byProgress = (awardRatio(b) ?? 0) - (awardRatio(a) ?? 0);
      if (byProgress !== 0) return byProgress;
      return a.name.localeCompare(b.name);
    }
    if (bucketA === 2) {
      const byDate = (b.earnedAt ?? 0) - (a.earnedAt ?? 0);
      if (byDate !== 0) return byDate;
      return a.name.localeCompare(b.name);
    }
    const byRarity = rarityRank(a.rarity) - rarityRank(b.rarity);
    if (byRarity !== 0) return byRarity;
    return a.name.localeCompare(b.name);
  });
  return copy;
}
