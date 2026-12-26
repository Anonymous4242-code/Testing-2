import { API_CATALOG } from '../../shared/catalog';

export interface DataPackEntry {
  id: string;
  choice?: string;
  label: string;
  path: string;
}

export interface DataPack {
  id: string;
  label: string;
  blurb: string;
  entries: DataPackEntry[];
}

// Curated groups of related selections. Each id is checked against the catalog, so a
// pack can only contain selections that the data explorer already knows.
const RAW_PACKS: Array<{ id: string; label: string; blurb: string; ids: string[] }> = [
  {
    id: 'territories',
    label: 'Territories',
    blurb: 'Territory control, ownership, rackets, dirty bombs and territory wars for your faction and the city.',
    ids: [
      'faction.territory',
      'faction.territoryownership',
      'faction.territorywars',
      'faction.rackets',
      'faction.dirtybombs',
      'torn.territory',
    ],
  },
  {
    id: 'raids',
    label: 'Raids & wars',
    blurb: 'Raids, wars, ranked wars and the wider warfare history for your faction.',
    ids: [
      'faction.raids',
      'faction.wars',
      'faction.rankedwars',
      'faction.warfare',
      'faction.warfareterritory',
      'faction.warfareraids',
      'faction.warfareranked',
    ],
  },
  {
    id: 'armory',
    label: 'Armory & bank',
    blurb: 'Faction inventory, balance, upgrades, crimes, revives, reports and the latest attacks.',
    ids: [
      'faction.inventory',
      'faction.balance',
      'faction.upgrades',
      'faction.reports',
      'faction.crimes',
      'faction.revives',
      'faction.attacks',
    ],
  },
  {
    id: 'members',
    label: 'Members & applications',
    blurb: 'Members, positions, crime experience, contributors, member search and incoming applications.',
    ids: [
      'faction.members',
      'faction.positions',
      'faction.crimeexp',
      'faction.contributors',
      'faction.applications',
      'faction.search',
      'user.search',
    ],
  },
  {
    id: 'market',
    label: 'Stocks & market',
    blurb: 'Stocks, bank rates, companies, city shops, points market and open market listings.',
    ids: [
      'torn.stocks',
      'torn.bank',
      'torn.companies',
      'market.pointsmarket',
      'market.pointshistory',
      'market.bazaar',
      'market.auctionhouse',
      'user.stocks',
    ],
  },
  {
    id: 'player',
    label: 'Player core',
    blurb: 'Battle stats, bars, money, networth, personal stats, skills, work stats and merits for the key owner.',
    ids: [
      'user.battlestats',
      'user.bars',
      'user.money',
      'user.networth',
      'user.personalstats',
      'user.skills',
      'user.workstats',
      'user.merits',
    ],
  },
];

export const DATA_PACKS: DataPack[] = RAW_PACKS.map((pack) => ({
  id: pack.id,
  label: pack.label,
  blurb: pack.blurb,
  entries: pack.ids.flatMap((id) => {
    const entry = API_CATALOG.find((item) => item.id === id);
    return entry ? [{ id: entry.id, choice: entry.choice?.default, label: entry.label || entry.id, path: entry.path }] : [];
  }),
}));

export const PACK_BY_ID = new Map(DATA_PACKS.map((pack) => [pack.id, pack]));
