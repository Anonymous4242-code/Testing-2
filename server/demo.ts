import type {
  ActivityItem,
  ChainInfo,
  CompanyApplicationInfo,
  CompanyEffectiveness,
  CompanyEmployeeInfo,
  CompanyIncomeChart,
  CompanyIncomeDay,
  CompanyIncomeStock,
  CompanyInfo,
  CompanyNewsInfo,
  CompanyStockInfo,
  FactionInfo,
  FactionStatsMember,
  FactionStatsPayload,
  MemberInfo,
  MeritAward,
  MeritAwardKind,
  MeritsInfo,
  PlayerAwardInfo,
  PlayerBarInfo,
  PlayerInfo,
  PlayerStatEntry,
  RankedWarInfo,
  Snapshot,
  StocksPayload,
} from '../shared/types';

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

interface DemoMember {
  id: number;
  name: string;
  position: string;
  level: number;
  days: number;
  activity: 'Online' | 'Idle' | 'Offline';
  minutesAgo: number;
  state: string;
  description: string;
  details?: string;
  untilHours?: number;
  inOC?: boolean;
  onWall?: boolean;
}

const DEMO_MEMBERS: DemoMember[] = [
  { id: 3804101, name: 'Mara Voss', position: 'Leader', level: 98, days: 1284, activity: 'Online', minutesAgo: 1, state: 'Okay', description: 'Okay', onWall: true },
  { id: 3804102, name: 'Dex Calloway', position: 'Co-leader', level: 94, days: 971, activity: 'Online', minutesAgo: 2, state: 'Okay', description: 'Okay' },
  { id: 3804103, name: 'Ivy Sable', position: 'Officer', level: 88, days: 622, activity: 'Online', minutesAgo: 1, state: 'Okay', description: 'Okay', inOC: true },
  { id: 3804104, name: 'Rook Mercer', position: 'Officer', level: 85, days: 508, activity: 'Online', minutesAgo: 3, state: 'Okay', description: 'Okay', onWall: true },
  { id: 3804105, name: 'Nina Halden', position: 'Officer', level: 81, days: 433, activity: 'Idle', minutesAgo: 9, state: 'Okay', description: 'Okay' },
  { id: 3804106, name: 'Otis Vale', position: 'Quartermaster', level: 77, days: 398, activity: 'Online', minutesAgo: 2, state: 'Okay', description: 'Okay' },
  { id: 3804107, name: 'Tess Arden', position: 'Medic', level: 74, days: 281, activity: 'Online', minutesAgo: 4, state: 'Okay', description: 'Okay', inOC: true },
  { id: 3804108, name: 'Cato Finch', position: 'Veteran', level: 79, days: 355, activity: 'Idle', minutesAgo: 11, state: 'Okay', description: 'Okay' },
  { id: 3804109, name: 'Lena Quill', position: 'Veteran', level: 73, days: 319, activity: 'Online', minutesAgo: 3, state: 'Okay', description: 'Okay', inOC: true },
  { id: 3804110, name: 'Bram Kessler', position: 'Veteran', level: 70, days: 264, activity: 'Offline', minutesAgo: 28, state: 'Okay', description: 'Okay' },
  { id: 3804111, name: 'Suki Tan', position: 'Veteran', level: 68, days: 241, activity: 'Online', minutesAgo: 2, state: 'Okay', description: 'Okay' },
  { id: 3804112, name: 'Ezra Pike', position: 'Veteran', level: 66, days: 210, activity: 'Offline', minutesAgo: 125, state: 'Okay', description: 'Okay', onWall: true },
  { id: 3804113, name: 'Wren Calder', position: 'Member', level: 61, days: 188, activity: 'Idle', minutesAgo: 7, state: 'Okay', description: 'Okay' },
  { id: 3804114, name: 'Milo Varga', position: 'Member', level: 58, days: 96, activity: 'Online', minutesAgo: 1, state: 'Okay', description: 'Okay' },
  { id: 3804115, name: 'Ada Thorne', position: 'Member', level: 55, days: 143, activity: 'Online', minutesAgo: 2, state: 'Okay', description: 'Okay', inOC: true },
  { id: 3804116, name: 'Juno Reyes', position: 'Member', level: 52, days: 121, activity: 'Offline', minutesAgo: 306, state: 'Hospital', description: 'Hospital', details: 'Recovering from a mugging', untilHours: 1.4 },
  { id: 3804117, name: 'Finn Okafor', position: 'Member', level: 49, days: 87, activity: 'Offline', minutesAgo: 26 * 60, state: 'Okay', description: 'Okay' },
  { id: 3804118, name: 'Cora Lind', position: 'Member', level: 47, days: 74, activity: 'Offline', minutesAgo: 204, state: 'Jail', description: 'Jail', details: 'Serving time for a failed crime', untilHours: 5.5 },
  { id: 3804119, name: 'Hugo Marsh', position: 'Member', level: 44, days: 58, activity: 'Offline', minutesAgo: 51 * 60, state: 'Okay', description: 'Okay' },
  { id: 3804120, name: 'Petra Lane', position: 'Member', level: 41, days: 39, activity: 'Offline', minutesAgo: 3 * 24 * 60, state: 'Okay', description: 'Okay' },
  { id: 3804121, name: 'Silas Reed', position: 'Member', level: 38, days: 31, activity: 'Online', minutesAgo: 3, state: 'Okay', description: 'Okay' },
  { id: 3804122, name: 'Nora Ito', position: 'Member', level: 36, days: 22, activity: 'Offline', minutesAgo: 6 * 24 * 60, state: 'Okay', description: 'Okay' },
  { id: 3804123, name: 'Kai Mercer', position: 'Recruit', level: 29, days: 8, activity: 'Offline', minutesAgo: 55 * 60, state: 'Okay', description: 'Okay' },
  { id: 3804124, name: 'Opal Grant', position: 'Recruit', level: 25, days: 3, activity: 'Idle', minutesAgo: 13, state: 'Okay', description: 'Okay' },
];

const OPPONENTS = [
  'Harbor Syndicate',
  'Vesper Knives',
  'Red Meridian',
  'Lantern Row',
  'Copper Jackals',
  'Northgate Nine',
  'Blackwater Crew',
  'Sable Court',
  'Furnace Street',
  'Tidebreak',
  'Gilded Hounds',
  'Ash & Ivory',
];

const OPPONENT_PLAYERS = [
  'Dante Rourke', 'Mina Sato', 'Casper Wynn', 'Rhea Bishop', 'Leon Vex', 'Talia Frost',
  'Owen Kane', 'Sable Knox', 'Ivo Petrov', 'June Harlow', 'Remy Ash', 'Nadia Voss',
  'Cole Draper', 'Yara West', 'Bram Doyle', 'Etta Sinclair',
];

const DEMO_CRIMES = ['Train Station', 'Museum', 'Jewel Store', 'Bunker', 'Oil Rig', 'Passenger Train'];

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

const DEMO_COMPANY_ROLES: Array<{ position: string; positionId: number; wage: number; value: number | null; days: number }> = [
  { position: 'Director', positionId: 1, wage: 250_000, value: 1_850_000, days: 480 },
  { position: 'Manager', positionId: 2, wage: 520_000, value: 1_420_000, days: 420 },
  { position: 'Marketer', positionId: 3, wage: 410_000, value: 1_180_000, days: 360 },
  { position: 'Operations Manager', positionId: 4, wage: 360_000, value: 940_000, days: 300 },
  { position: 'Driver', positionId: 5, wage: 190_000, value: 610_000, days: 250 },
  { position: 'Driver', positionId: 5, wage: 175_000, value: null, days: 210 },
  { position: 'Dispatcher', positionId: 6, wage: 205_000, value: 680_000, days: 180 },
  { position: 'Warehouse Lead', positionId: 7, wage: 185_000, value: null, days: 150 },
  { position: 'Driver', positionId: 5, wage: 170_000, value: 560_000, days: 120 },
  { position: 'Loader', positionId: 8, wage: 160_000, value: null, days: 96 },
  { position: 'Loader', positionId: 8, wage: 230_000, value: 720_000, days: 74 },
  { position: 'Mechanic', positionId: 9, wage: 165_000, value: null, days: 52 },
  { position: 'Accountant', positionId: 10, wage: 150_000, value: 480_000, days: 31 },
  { position: 'Driver', positionId: 5, wage: 145_000, value: 440_000, days: 14 },
];

const DEMO_EFFECTIVENESS: Array<Omit<CompanyEffectiveness, 'total'>> = [
  { workingStats: 52, settledIn: 12, book: 6, merits: 6, directorEducation: 8, management: 10, wrongGender: 0, addiction: 0, inactivity: 0 },
  { workingStats: 49, settledIn: 12, book: 5, merits: 6, directorEducation: 6, management: 9, wrongGender: 0, addiction: -6, inactivity: 0 },
  { workingStats: 45, settledIn: 11, book: 4, merits: 6, directorEducation: 5, management: 7, wrongGender: 0, addiction: 0, inactivity: 0 },
  { workingStats: 47, settledIn: 11, book: 3, merits: 5, directorEducation: 4, management: 8, wrongGender: 0, addiction: -18, inactivity: 0 },
  { workingStats: 42, settledIn: 8, book: 2, merits: 5, directorEducation: 2, management: 3, wrongGender: 0, addiction: 0, inactivity: 0 },
  { workingStats: 44, settledIn: 10, book: 4, merits: 5, directorEducation: 3, management: 6, wrongGender: 0, addiction: -25, inactivity: 0 },
  { workingStats: 40, settledIn: 9, book: 6, merits: 5, directorEducation: 2, management: 4, wrongGender: 0, addiction: 0, inactivity: -3 },
  { workingStats: 41, settledIn: 10, book: 2, merits: 5, directorEducation: 3, management: 5, wrongGender: 0, addiction: -8, inactivity: 0 },
  { workingStats: 38, settledIn: 7, book: 1, merits: 5, directorEducation: 2, management: 2, wrongGender: 0, addiction: 0, inactivity: 0 },
  { workingStats: 43, settledIn: 9, book: 3, merits: 5, directorEducation: 3, management: 4, wrongGender: 0, addiction: -12, inactivity: 0 },
  { workingStats: 36, settledIn: 6, book: 2, merits: 5, directorEducation: 1, management: 3, wrongGender: -6, addiction: 0, inactivity: 0 },
  { workingStats: 39, settledIn: 8, book: 4, merits: 5, directorEducation: 2, management: 5, wrongGender: 0, addiction: 0, inactivity: -4 },
  { workingStats: 34, settledIn: 5, book: 1, merits: 5, directorEducation: 1, management: 2, wrongGender: 0, addiction: -4, inactivity: 0 },
  { workingStats: 32, settledIn: 4, book: 0, merits: 5, directorEducation: 0, management: 1, wrongGender: 0, addiction: 0, inactivity: -7 },
];

const DEMO_COMPANY_STOCK: CompanyStockInfo[] = [
  { id: 101, name: 'House Blend Coffee', cost: 300, rrp: 780, price: 760, inStock: 18_420, onOrder: 6_000, soldAmount: 8_400, soldWorth: 6_384_000 },
  { id: 102, name: 'Fresh Bread', cost: 70, rrp: 240, price: 225, inStock: 31_200, onOrder: 0, soldAmount: 18_900, soldWorth: 4_252_500 },
  { id: 103, name: 'Energy Drink', cost: 120, rrp: 390, price: 370, inStock: 22_750, onOrder: 4_000, soldAmount: 10_300, soldWorth: 3_811_000 },
];

function buildDemoCompany(now: number): CompanyInfo {
  const staff = DEMO_MEMBERS.slice(0, DEMO_COMPANY_ROLES.length);
  const employees: CompanyEmployeeInfo[] = staff.map((member, index) => {
    const role = DEMO_COMPANY_ROLES[index];
    const parts = DEMO_EFFECTIVENESS[index];
    const total = Object.values(parts).reduce((sum, value) => sum + value, 0);
    return {
      id: member.id,
      name: member.name,
      positionId: role.positionId,
      position: role.position,
      daysInCompany: role.days,
      joinedAt: now - role.days * DAY,
      wage: role.wage,
      value: role.value,
      stats: {
        manualLabor: 2300 + ((index * 397) % 1700),
        intelligence: 1700 + ((index * 613) % 1900),
        endurance: 2100 + ((index * 457) % 1600),
      },
      effectiveness: { ...parts, total },
      lastAction: {
        status: member.activity,
        timestamp: now - Math.round(member.minutesAgo * MINUTE),
        relative: '',
      },
      state: member.state,
      statusDescription: member.details ? `${member.description} — ${member.details}` : member.description,
    };
  });

  const chartRand = mulberry32(77102);
  const chartLength = 120;
  const days: CompanyIncomeDay[] = [];
  for (let offset = chartLength - 1; offset >= 0; offset -= 1) {
    const dayIndex = chartLength - 1 - offset;
    const progress = dayIndex / (chartLength - 1);
    const wave = Math.sin((dayIndex / 7) * Math.PI * 2) * 0.05;
    const trend = 0.8 + progress * 0.2;
    const factor = offset === 0 ? 1 : trend + wave * 0.8 + (chartRand() - 0.5) * 0.08;
    const stock: CompanyIncomeStock[] = DEMO_COMPANY_STOCK.map((item, itemIndex) => {
      const itemFactor =
        offset === 0
          ? 1
          : Math.max(
              0.35,
              factor * (0.9 + chartRand() * 0.2) + Math.sin((dayIndex + itemIndex * 4) / 6) * 0.04,
            );
      const amount = Math.max(0, Math.round(item.soldAmount * itemFactor));
      return { id: item.id, name: item.name, amount, income: amount * item.price, unitCost: item.cost };
    });
    days.push({
      timestamp: now - offset * DAY,
      income: stock.reduce((sum, item) => sum + item.income, 0),
      stock,
      stockCost: stock.reduce((sum, item) => sum + item.amount * (item.unitCost ?? 0), 0),
    });
  }

  const incomeChart: CompanyIncomeChart = {
    days,
    totals: {
      income: days.reduce((sum, day) => sum + day.income, 0),
      units: days.reduce((sum, day) => sum + day.stock.reduce((inner, item) => inner + item.amount, 0), 0),
      stockCost: days.reduce((sum, day) => sum + day.stockCost, 0),
    },
    stockCostKnown: true,
  };
  const latestIncome = days[days.length - 1].income;
  const weeklyIncome = days.slice(-7).reduce((sum, day) => sum + day.income, 0);

  const applications: CompanyApplicationInfo[] = [
    {
      player: {
        id: 3914201,
        name: 'Jules Fenwick',
        level: 42,
        stats: { manualLabor: 2840, intelligence: 3120, endurance: 3305 },
      },
      message: 'I can start right away and I am happy with night shifts.',
      expiresAt: now + 2 * DAY,
      status: 'active',
    },
    {
      player: {
        id: 3914202,
        name: 'Sora Blake',
        level: 55,
        stats: { manualLabor: 3560, intelligence: 2780, endurance: 3910 },
      },
      message: 'Looking for a long-term role. I have logistics experience.',
      expiresAt: now + 23 * HOUR,
      status: 'active',
    },
    {
      player: {
        id: 3914203,
        name: 'Dante Rook',
        level: 31,
        stats: { manualLabor: 1980, intelligence: 2410, endurance: 2260 },
      },
      message: '',
      expiresAt: now + 3 * DAY,
      status: 'active',
    },
  ];

  const news: CompanyNewsInfo[] = [
    { id: 'demo-company-news-1', text: 'Daily report: the store earned $14,447,500 in sales and served 41,840 customers.', timestamp: now - Math.round(0.35 * DAY) },
    { id: 'demo-company-news-2', text: 'Ivy Sable changed the advertising budget to $720,000 per day.', timestamp: now - Math.round(1.2 * DAY) },
    { id: 'demo-company-news-3', text: 'Stock order delivered: 6,000 House Blend Coffee and 4,000 Energy Drink.', timestamp: now - Math.round(2.4 * DAY) },
    { id: 'demo-company-news-4', text: 'Tess Arden joined the company as Dispatcher.', timestamp: now - Math.round(3.1 * DAY) },
    { id: 'demo-company-news-5', text: 'Daily report: the store earned $13,982,100 in sales and served 40,560 customers.', timestamp: now - Math.round(3.4 * DAY) },
    { id: 'demo-company-news-6', text: 'Rook Mercer gave Bram Kessler a train in Endurance.', timestamp: now - Math.round(4.0 * DAY) },
    { id: 'demo-company-news-7', text: 'Storage upgraded to 500,000 units.', timestamp: now - Math.round(9.5 * DAY) },
    { id: 'demo-company-news-8', text: 'Ivo Petrov left the company.', timestamp: now - Math.round(12.0 * DAY) },
  ];

  const adBudget = 720_000;

  return {
    profile: {
      id: 742118,
      name: 'Ironwood Trading Co.',
      typeId: 12,
      typeName: 'Grocery Store',
      rating: 4,
      daysOld: 1462,
      createdAt: now - 1462 * DAY,
      director: { id: staff[0].id, name: staff[0].name },
      employees: { hired: employees.length, capacity: 25 },
      income: { daily: latestIncome, weekly: weeklyIncome },
      customers: { daily: 41_840, weekly: 289_760 },
      applicationsAllowed: true,
      management: {
        funds: 48_600_000,
        popularity: 92,
        efficiency: 88,
        environment: 96,
        trains: 12,
        adBudget,
        value: 1_850_000_000,
        upgrades: {
          staffRoom: 'Large staff room',
          storage: '500,000 storage',
          storageCapacity: 500_000,
        },
      },
    },
    employees,
    incomeChart,
    stock: DEMO_COMPANY_STOCK,
    applications,
    news,
    hasManagement: true,
  };
}

function statEntries(map: Record<string, number | string>): PlayerStatEntry[] {
  return Object.entries(map).map(([key, value]) => ({ key, value }));
}

function buildDemoPlayer(now: number): PlayerInfo {
  const demoBar = (
    current: number,
    maximum: number,
    increment: number,
    interval: number,
    tickIn: number,
    fullIn: number,
  ): PlayerBarInfo => ({
    current,
    maximum,
    increment,
    interval,
    tickTime: now + tickIn,
    fullTime: now + fullIn,
  });

  const networthMoney = {
    wallet: 48_250_000,
    vault: 320_000_000,
    city_bank: 1_250_000_000,
    cayman_bank: 95_000_000,
    piggy_bank: 40_000_000,
    bookie: 12_000_000,
    pending: 8_500_000,
    loans: 0,
    unpaid_fees: 0,
  };
  const networthItems = {
    inventory: 486_000_000,
    display_case: 120_000_000,
    bazaar: 36_000_000,
    trades: 14_000_000,
    item_market: 4_000_000,
    auction_house: 28_000_000,
    enlisted_cars: 62_000_000,
  };
  const networthAssets = {
    property: 1_850_000_000,
    stock_market: 186_400_000,
    company: 1_850_000_000,
  };
  const networthTotal = [networthMoney, networthItems, networthAssets].reduce(
    (sum, group) => sum + Object.values(group).reduce((inner, value) => inner + value, 0),
    0,
  );

  const battleStats = {
    strength: { value: 1_512_400, modifier: 25, modifiers: [{ effect: 'Faction', value: 25, type: 'faction' }] },
    defense: { value: 1_486_900, modifier: 12, modifiers: [{ effect: 'Merits', value: 12, type: 'merits' }] },
    speed: { value: 1_392_300, modifier: 12, modifiers: [{ effect: 'Merits', value: 12, type: 'merits' }] },
    dexterity: { value: 1_401_800, modifier: 17, modifiers: [{ effect: 'Books', value: 17, type: 'books' }] },
  };
  const battleTotal =
    battleStats.strength.value + battleStats.defense.value + battleStats.speed.value + battleStats.dexterity.value;

  const honorList: Array<[number, string, number]> = [
    [1, 'Chain Reaction', 3],
    [2, 'War Machine', 9],
    [3, 'Point Break', 18],
    [4, 'Net Worth', 24],
    [5, 'Tycoon', 40],
    [6, 'Damage Dealer', 62],
    [7, 'Survivor', 95],
    [8, 'Merchant', 140],
    [9, 'Medalist', 210],
    [10, 'Dedicated', 330],
    [11, 'Veteran', 480],
    [12, 'Legend', 720],
  ];
  const honors: PlayerAwardInfo[] = honorList.map(([id, name, daysAgo]) => ({
    id,
    name,
    description: `Demo honor: ${name}.`,
    timestamp: now - daysAgo * DAY,
  }));

  const medalList: Array<[number, string, number]> = [
    [1, 'One Year Old', 365],
    [2, '10,000 Attacks', 410],
    [3, 'Billionaire', 520],
    [4, 'Chain Builder', 560],
    [5, 'Crime Spree', 600],
    [6, 'Stock Holder', 640],
    [7, 'Traveler', 700],
    [8, 'Company Director', 760],
    [9, 'Faction Loyalist', 820],
    [10, 'Merit Collector', 900],
  ];
  const medals: PlayerAwardInfo[] = medalList.map(([id, name, daysAgo]) => ({
    id,
    name,
    description: `Demo medal: ${name}.`,
    timestamp: now - daysAgo * DAY,
  }));

  return {
    profile: {
      id: 3804101,
      name: 'Mara Voss',
      level: 98,
      rank: 'Legendary',
      title: 'Tycoon',
      donatorStatus: 'Donator',
      age: 1284,
      signedUp: now - 1462 * DAY,
      factionId: 41022,
      role: 'Civilian',
      gender: 'Female',
      property: 'Private Island',
      spouse: null,
      awards: 42,
      friends: 48,
      enemies: 3,
      forumPosts: 512,
      karma: 1240,
      revivable: true,
      status: { state: 'Okay', description: 'Okay', details: '', until: null },
      life: { current: 4820, maximum: 5200 },
      lastAction: { status: 'Online', timestamp: now - 60, relative: '' },
    },
    money: {
      points: 1_480,
      wallet: 48_250_000,
      company: 12_400_000,
      vault: 320_000_000,
      caymanBank: 95_000_000,
      cityBank: 1_250_000_000,
      faction: 5_200_000,
      dailyNetworth: 18_420_000,
    },
    bars: {
      energy: demoBar(132, 150, 5, 360, 120, 1_320),
      nerve: demoBar(38, 52, 1, 300, 180, 4_380),
      happy: demoBar(2_840, 3_250, 5, 600, 90, 42_000),
      life: demoBar(4_820, 5_200, 20, 300, 60, 3_600),
      chain: 47,
    },
    battleStats: { ...battleStats, total: battleTotal },
    personalStats: {
      categories: [
        {
          id: 'attacking',
          entries: statEntries({
            'attacks.won': 18_420,
            'attacks.lost': 3_120,
            'attacks.stalemate': 410,
            'attacks.assist': 96,
            'attacks.stealth': 12,
            'defends.won': 1_540,
            'defends.lost': 380,
            'defends.stalemate': 42,
            'defends.total': 1_962,
            elo: 2_684,
            unarmored_wins: 2_310,
            highest_level_beaten: 100,
            escapes: 64,
            killstreak: 142,
            hits: 48_210,
            damage: 1_284_600_000,
            ammunition: 1_240_000,
            faction: 5_840,
          }),
        },
        {
          id: 'battle_stats',
          entries: statEntries({
            strength: battleStats.strength.value,
            defense: battleStats.defense.value,
            speed: battleStats.speed.value,
            dexterity: battleStats.dexterity.value,
            total: battleTotal,
          }),
        },
        {
          id: 'jobs',
          entries: statEntries({
            job_points_used: 218,
            trains_received: 64,
            'stats.manual': 72_400,
            'stats.intelligence': 98_200,
            'stats.endurance': 81_600,
            'stats.total': 252_200,
          }),
        },
        {
          id: 'trading',
          entries: statEntries({
            items: 12_480,
            trades: 1_284,
            points: 148_600,
            bazaar: 3_210,
            item_market: 846,
          }),
        },
        { id: 'jail', entries: statEntries({ times_jailed: 64, busts: 128, bails: 14 }) },
        {
          id: 'hospital',
          entries: statEntries({
            times_hospitalized: 214,
            medical_items_used: 1_840,
            blood_withdrawn: 24,
            reviving: 312,
          }),
        },
        {
          id: 'finishing_hits',
          entries: statEntries({
            heavy_artillery: 1_842,
            machine_guns: 3_280,
            rifles: 2_640,
            sub_machine_guns: 4_120,
            shotguns: 2_980,
            pistols: 6_420,
            temporary: 420,
            piercing: 980,
            slashing: 1_460,
            clubbing: 1_240,
            mechanical: 640,
            hand_to_hand: 1_820,
          }),
        },
        {
          id: 'communication',
          entries: statEntries({ mails_sent: 482, classified_ads: 36, personals: 12 }),
        },
        {
          id: 'crimes',
          entries: statEntries({
            'offenses.total': 846,
            'offenses.theft': 212,
            'offenses.fraud': 148,
            'offenses.cybercrime': 96,
            'offenses.organized_crimes': 64,
            'offenses.vandalism': 48,
            'offenses.counterfeiting': 42,
            'offenses.illicit_services': 88,
            'offenses.extortion': 36,
            'offenses.illegal_production': 52,
            'skills.total': 2_480,
            'skills.search_for_cash': 640,
            'skills.burglary': 512,
            'skills.card_skimming': 384,
            'skills.hustling': 420,
            version: 'v2',
          }),
        },
        { id: 'bounties', entries: statEntries({ placed: 42, collected: 18, received: 6 }) },
        { id: 'investments', entries: statEntries({ bank: 48_250_000, stocks: 12_840_000 }) },
        {
          id: 'items',
          entries: statEntries({ found: 1_284, trashed: 4_460, used: 18_240, viruses_coded: 24 }),
        },
        {
          id: 'travel',
          entries: statEntries({
            total: 214,
            time_spent: 1_542_000,
            items_bought: 2_840,
            hunting: 148,
            attacks_won: 42,
            defends_lost: 6,
            argentina: 12,
            canada: 18,
            cayman_islands: 64,
            china: 8,
            hawaii: 22,
            japan: 26,
            mexico: 18,
            united_arab_emirates: 6,
            united_kingdom: 14,
            south_africa: 10,
            switzerland: 6,
          }),
        },
        {
          id: 'drugs',
          entries: statEntries({
            cannabis: 248,
            ecstasy: 142,
            ketamine: 64,
            lsd: 86,
            opium: 32,
            pcp: 28,
            shrooms: 94,
            speed: 128,
            vicodin: 210,
            xanax: 420,
            total: 1_452,
            overdoses: 8,
            rehabilitations: 2,
          }),
        },
        { id: 'missions', entries: statEntries({ missions: 128, contracts: 46, credits: 1_840 }) },
        { id: 'racing', entries: statEntries({ skill: 3_240, points: 2_840, races: 428 }) },
        {
          id: 'networth',
          entries: statEntries({
            total: networthTotal,
            wallet: networthMoney.wallet,
            vaults: networthMoney.vault,
            bank: networthMoney.city_bank,
            overseas_bank: networthMoney.cayman_bank,
            points: 1_485_000_000,
            inventory: networthItems.inventory,
            display_case: networthItems.display_case,
            bazaar: networthItems.bazaar,
            item_market: networthItems.item_market,
            property: networthAssets.property,
            stock_market: networthAssets.stock_market,
            auction_house: networthItems.auction_house,
            bookie: networthMoney.bookie,
            company: networthAssets.company,
            enlisted_cars: networthItems.enlisted_cars,
            piggy_bank: networthMoney.piggy_bank,
            pending: networthMoney.pending,
            loans: networthMoney.loans,
            unpaid_fees: networthMoney.unpaid_fees,
          }),
        },
        {
          id: 'other',
          entries: statEntries({
            activity: 8_460,
            awards: 42,
            merits_bought: 236,
            refills: 28,
            donator_days: 640,
            ranked_war_wins: 38,
          }),
        },
      ],
    },
    networth: {
      total: networthTotal,
      points: 1_485_000_000,
      timestamp: now - 300,
      money: statEntries(networthMoney),
      items: statEntries(networthItems),
      assets: statEntries(networthAssets),
    },
    skills: [
      { slug: 'efficiency', name: 'Efficiency', level: 24 },
      { slug: 'negotiation', name: 'Negotiation', level: 18 },
      { slug: 'logistics', name: 'Logistics', level: 22 },
      { slug: 'leadership', name: 'Leadership', level: 20 },
      { slug: 'trading', name: 'Trading', level: 16 },
      { slug: 'combat', name: 'Combat', level: 27 },
      { slug: 'stealth', name: 'Stealth', level: 12 },
      { slug: 'first_aid', name: 'First Aid', level: 14 },
      { slug: 'driving', name: 'Driving', level: 19 },
      { slug: 'accounting', name: 'Accounting', level: 15 },
      { slug: 'fitness', name: 'Fitness', level: 21 },
      { slug: 'awareness', name: 'Awareness', level: 13 },
    ],
    workStats: { manualLabor: 72_400, intelligence: 98_200, endurance: 81_600, total: 252_200 },
    merits: {
      available: 14,
      used: 236,
      medals: medals.length,
      honors: honors.length,
      upgrades: [
        { id: 1, level: 10 },
        { id: 2, level: 10 },
        { id: 3, level: 9 },
        { id: 4, level: 8 },
        { id: 5, level: 8 },
        { id: 6, level: 7 },
        { id: 7, level: 6 },
        { id: 8, level: 5 },
      ],
    },
    cooldowns: { drug: now - 180, medical: now + 420, booster: now + 3_200 },
    education: {
      complete: [1, 2, 3, 4, 7, 9, 11, 14],
      current: { id: 18, until: now + 2 * DAY + 4 * HOUR },
      names: {
        '1': 'Introduction to Computing',
        '2': 'Marksmanship',
        '3': 'Sport Science',
        '4': 'Macroeconomics',
        '7': 'Management',
        '9': 'History',
        '11': 'Mathematics',
        '14': 'Law',
        '18': 'Business Strategy',
      },
    },
    job: {
      kind: 'company',
      name: 'Ironwood Trading Co.',
      position: 'Director',
      companyId: 742118,
      rating: 4,
      daysInCompany: 480,
    },
    travel: { destination: 'None', method: null, departedAt: null, arrivalAt: null, timeLeft: 0 },
    notifications: { messages: 4, events: 7, awards: 1, competition: 0 },
    events: [
      { id: 'evt-1', timestamp: now - 420, event: 'You attacked and hospitalized a target in Switzerland.' },
      { id: 'evt-2', timestamp: now - 1_800, event: 'You received a train in Endurance from Rook Mercer.' },
      { id: 'evt-3', timestamp: now - 3_600, event: 'Your company earned $14,447,500 in sales.' },
      { id: 'evt-4', timestamp: now - 7_200, event: 'You sold 100 points on the points market.' },
      { id: 'evt-5', timestamp: now - 12_600, event: 'You completed an organized crime: Train Station.' },
      { id: 'evt-6', timestamp: now - 20_400, event: 'A friend sent you a message.' },
      { id: 'evt-7', timestamp: now - 32_400, event: 'You completed the History course.' },
      { id: 'evt-8', timestamp: now - 45_000, event: 'Your faction started a ranked war against Harbor Syndicate.' },
      { id: 'evt-9', timestamp: now - 64_800, event: 'You bought 6,000 units of stock for your company.' },
      { id: 'evt-10', timestamp: now - 86_400, event: 'You returned from a trip to the Cayman Islands.' },
      { id: 'evt-11', timestamp: now - 129_600, event: 'You received a medal: Chain Builder.' },
      { id: 'evt-12', timestamp: now - 172_800, event: 'You started a new education course: Business Strategy.' },
    ],
    logs: [
      { id: 9001, timestamp: now - 1_800, title: 'You sold 100 points to another player', category: 'Points', data: { points: '100', price: '$4,520,000' } },
      { id: 9002, timestamp: now - 5_400, title: 'You sent $2,000,000 to the faction vault', category: 'Faction', data: { amount: '$2,000,000', faction: 'Ironwood Syndicate' } },
      { id: 9003, timestamp: now - 9_000, title: 'You bought 6,000 House Blend Coffee', category: 'Company', data: { items: '6,000', total: '$1,800,000' } },
      { id: 9004, timestamp: now - 15_000, title: 'You withdrew $10,000,000 from the city bank', category: 'Bank', data: { amount: '$10,000,000' } },
      { id: 9005, timestamp: now - 26_400, title: 'You attacked and hospitalized a target', category: 'Attacking', data: { result: 'Hospitalized', respect: '+7.42' } },
      { id: 9006, timestamp: now - 41_000, title: 'You listed 1,200 items on your bazaar', category: 'Trading', data: { items: '1,200', total: '$8,640,000' } },
      { id: 9007, timestamp: now - 58_000, title: 'You bought a merit upgrade', category: 'Merits', data: { merits: '2', level: '10' } },
      { id: 9008, timestamp: now - 73_000, title: 'You put $100,000,000 in the vault', category: 'Vault', data: { amount: '$100,000,000' } },
      { id: 9009, timestamp: now - 92_000, title: 'You paid the company advertising budget', category: 'Company', data: { amount: '$720,000' } },
      { id: 9010, timestamp: now - 118_000, title: 'You trained at the gym', category: 'Gym', data: { stat: 'Strength', gain: '+1,240' } },
      { id: 9011, timestamp: now - 150_000, title: 'You deposited $50,000,000 into the city bank', category: 'Bank', data: { amount: '$50,000,000' } },
      { id: 9012, timestamp: now - 190_000, title: 'You completed an education course', category: 'Education', data: { course: 'History' } },
    ],
    honors,
    medals,
  };
}

export function buildDemoSnapshot(): Snapshot {
  const now = Math.floor(Date.now() / 1000);
  const rand = mulberry32(41022);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const attacksByMember = new Map<number, { attacks: number; wins: number }>();

  const faction: FactionInfo = {
    id: 41022,
    name: 'Ironwood Syndicate',
    tag: 'IRWD',
    respect: 4_286_410,
    daysOld: 1284,
    capacity: 30,
    memberCount: DEMO_MEMBERS.length,
    rankName: 'Silver',
    rankDivision: 2,
    rankPosition: 11,
    rankWins: 38,
    bestChain: 250,
    leaderId: DEMO_MEMBERS[0].id,
    coLeaderId: DEMO_MEMBERS[1].id,
    note: 'Demo faction · fictional data',
  };

  const chain: ChainInfo = {
    id: 77410,
    current: 47,
    max: 47,
    timeout: 4 * 60 + 32,
    modifier: 1.12,
    start: now - 8100,
    end: now - 34,
    cooldown: 0,
  };

  const rankedWar: RankedWarInfo = {
    id: 9821,
    start: now - 3 * DAY,
    end: now - DAY,
    target: 1000,
    won: true,
    opponent: { id: 41590, name: 'Harbor Syndicate' },
    ourScore: 1000,
    theirScore: 742,
    mode: 'Tug of War',
  };

  const members: MemberInfo[] = DEMO_MEMBERS.map((m) => ({
    id: m.id,
    name: m.name,
    position: m.position,
    level: m.level,
    daysInFaction: m.days,
    lastAction: {
      status: m.activity,
      timestamp: now - Math.round(m.minutesAgo * MINUTE),
      relative: '',
    },
    state: m.state,
    statusDescription: m.description,
    statusDetails: m.details ?? '',
    statusUntil: m.untilHours ? now + Math.round(m.untilHours * HOUR) : null,
    isInOC: Boolean(m.inOC),
    isOnWall: Boolean(m.onWall),
    isRevivable: m.state === 'Hospital',
    recentAttacks: 0,
    recentWins: 0,
  }));

  const activities: ActivityItem[] = [];
  let attackId = 0;

  // Outgoing attacks, spread across the last seven days.
  const attacksPerDay = [6, 5, 9, 4, 7, 8, 9];
  const resultPool = [
    ...Array<string>(30).fill('Hospitalized'),
    ...Array<string>(8).fill('Mugged'),
    ...Array<string>(5).fill('Attacked'),
    ...Array<string>(4).fill('Lost'),
    ...Array<string>(1).fill('Stalemate'),
  ];

  attacksPerDay.forEach((count, dayIndex) => {
    const daysAgo = 6 - dayIndex;
    for (let i = 0; i < count; i += 1) {
      attackId += 1;
      const actor = pick(members);
      const defender = pick(OPPONENT_PLAYERS);
      const result = pick(resultPool);
      const ranked = rand() < 0.16;
      const won = result === 'Hospitalized' || result === 'Mugged' || result === 'Attacked';
      const respectGain = won ? round2(3 + rand() * 8) : result === 'Lost' ? 0 : round2(rand() * 1.8);
      const timestamp = now - Math.round((daysAgo * DAY + rand() * 0.62 * DAY + 900));

      if (daysAgo === 0 && timestamp > now) continue;

      const stat = attacksByMember.get(actor.id) ?? { attacks: 0, wins: 0 };
      stat.attacks += 1;
      if (won) stat.wins += 1;
      attacksByMember.set(actor.id, stat);

      const title =
        result === 'Hospitalized' ? `${actor.name} hospitalized ${defender}`
          : result === 'Mugged' ? `${actor.name} mugged ${defender}`
            : result === 'Attacked' ? `${actor.name} attacked ${defender}`
              : result === 'Lost' ? `${actor.name} lost an attack to ${defender}`
                : `${actor.name} traded hits with ${defender}`;

      const tag = ranked ? 'Ranked war' : 'Open attack';
      const detail = respectGain > 0 ? `${tag} · +${respectGain.toFixed(2)} respect` : tag;

      activities.push({
        id: `demo-attack-${attackId}`,
        kind: 'attack',
        tone: won ? 'win' : result === 'Lost' ? 'loss' : 'neutral',
        title,
        detail,
        timestamp,
        actorIds: [actor.id],
        tag,
        respect: respectGain,
      });
    }
  });

  // Incoming attacks against the faction.
  for (let i = 0; i < 10; i += 1) {
    attackId += 1;
    const target = pick(members);
    const opponent = pick(OPPONENT_PLAYERS);
    const results = ['Lost', 'Lost', 'Lost', 'Lost', 'Lost', 'Hospitalized', 'Hospitalized', 'Mugged', 'Stalemate', 'Stalemate'];
    const result = results[i];
    const daysAgo = rand() * 6.6;
    const timestamp = now - Math.round((daysAgo * DAY + 1800) % (6.8 * DAY));
    const defended = result === 'Lost' || result === 'Stalemate';
    const wonDefense = result === 'Lost';
    const respectLoss = defended ? 0 : round2(2 + rand() * 5);

    const title =
      defended
        ? wonDefense
          ? `${target.name} defended against ${opponent}`
          : `${target.name} held off ${opponent}`
        : `${target.name} was ${result === 'Hospitalized' ? 'hospitalized' : 'mugged'} by ${opponent}`;

    activities.push({
      id: `demo-defense-${attackId}`,
      kind: 'attack',
      tone: wonDefense ? 'win' : defended ? 'neutral' : 'loss',
      title,
      detail: respectLoss > 0 ? `Defense · -${respectLoss.toFixed(2)} respect` : 'Defense · no respect lost',
      timestamp,
      actorIds: [target.id],
      tag: 'Defense',
      respect: respectLoss > 0 ? -respectLoss : 0,
    });
  }

  // Organized crimes.
  DEMO_CRIMES.forEach((crimeName, index) => {
    const failed = index === 3;
    const crewSize = 3 + Math.floor(rand() * 3);
    const crew: MemberInfo[] = [];
    while (crew.length < crewSize) {
      const member = pick(members);
      if (!crew.some((c) => c.id === member.id)) crew.push(member);
    }
    const respect = failed ? 0 : 140 + Math.floor(rand() * 26) * 10;
    const timestamp = now - Math.round(([0.7, 1.5, 2.6, 3.9, 5.0, 6.3][index] * DAY + rand() * 7200));

    activities.push({
      id: `demo-crime-${index + 1}`,
      kind: 'crime',
      tone: failed ? 'loss' : 'good',
      title: `${crimeName} ${failed ? 'failed' : 'completed'}`,
      detail: `Crew: ${crew.map((c) => c.name).join(', ')}${respect > 0 ? ` · +${respect} respect` : ' · no reward'}`,
      timestamp,
      actorIds: crew.map((c) => c.id),
      tag: 'Organized crime',
      respect,
    });
  });

  // Faction news.
  const newsItems = [
    { text: 'Milo Varga joined the faction', tag: 'Membership', tone: 'good' as const, actorIds: [3804114], daysAgo: 0.4 },
    { text: 'Tess Arden was promoted to Medic', tag: 'Membership', tone: 'good' as const, actorIds: [3804107], daysAgo: 1.2 },
    { text: 'Armory deposit: 12 medkits and 4 morphine added by Ada Thorne', tag: 'Armory', tone: 'neutral' as const, actorIds: [3804115], daysAgo: 2.3 },
    { text: 'Chain milestone: 50 hits reached', tag: 'Chain', tone: 'neutral' as const, actorIds: [] as number[], daysAgo: 3.1 },
    { text: 'Ranked war vs Harbor Syndicate ended in victory', tag: 'Ranked war', tone: 'win' as const, actorIds: [] as number[], daysAgo: 4.0 },
    { text: 'Nora Ito completed faction initiation', tag: 'Membership', tone: 'good' as const, actorIds: [3804122], daysAgo: 5.4 },
  ];

  newsItems.forEach((item, index) => {
    activities.push({
      id: `demo-news-${index + 1}`,
      kind: 'news',
      tone: item.tone,
      title: item.text,
      detail: 'From the faction news feed',
      timestamp: now - Math.round(item.daysAgo * DAY),
      actorIds: item.actorIds,
      tag: item.tag,
    });
  });

  for (const member of members) {
    const stat = attacksByMember.get(member.id) ?? { attacks: 0, wins: 0 };
    member.recentAttacks = stat.attacks;
    member.recentWins = stat.wins;
  }

  activities.sort((a, b) => b.timestamp - a.timestamp);

  return {
    source: 'demo',
    fetchedAt: Date.now(),
    faction,
    chain,
    rankedWar,
    members,
    activities,
    warnings: [],
    company: buildDemoCompany(now),
    companyWarnings: [],
    player: buildDemoPlayer(now),
    playerWarnings: [],
  };
}

// One demo award: kind, id, name, description, category, rarity, holder count,
// days since it was earned (null when open), current progress and progress target.
type DemoMeritRow = [
  MeritAwardKind,
  number,
  string,
  string,
  string,
  string,
  number,
  number | null,
  number | null,
  number | null,
];

const DEMO_MERITS: DemoMeritRow[] = [
  // Earned honors, matching the demo player's honor list.
  ['honor', 1, 'Chain Reaction', 'Get 250 hits in one chain', 'Attacking', 'Uncommon', 14230, 3, null, null],
  ['honor', 2, 'War Machine', 'Get 1,000 hits in one chain', 'Attacking', 'Rare', 3340, 9, null, null],
  ['honor', 3, 'Point Break', 'Get 5,000 hits in one chain', 'Attacking', 'Rare', 2105, 18, null, null],
  ['honor', 4, 'Net Worth', 'Have a net worth of $100,000,000', 'Money', 'Common', 52100, 24, null, null],
  ['honor', 5, 'Tycoon', 'Have a net worth of $1,000,000,000', 'Money', 'Very Rare', 1902, 40, null, null],
  ['honor', 6, 'Damage Dealer', 'Deal 1,000,000 total damage', 'Attacking', 'Common', 61020, 62, null, null],
  ['honor', 7, 'Survivor', 'Spend 100 hours in the hospital', 'Hospital', 'Common', 47330, 95, null, null],
  ['honor', 8, 'Merchant', 'Sell 5,000 items on the item market', 'Items', 'Uncommon', 28110, 140, null, null],
  ['honor', 9, 'Medalist', 'Win a competition in the competitions hall', 'Competitions', 'Limited', 9800, 210, null, null],
  ['honor', 10, 'Dedicated', 'Be active for 500 days in a row', 'Commitment', 'Uncommon', 31200, 330, null, null],
  ['honor', 11, 'Veteran', 'Reach level 50', 'Level', 'Limited', 15400, 480, null, null],
  ['honor', 12, 'Legend', 'Reach level 75', 'Level', 'Very Rare', 4210, 720, null, null],
  // Open honors, with and without progress.
  ['honor', 13, '007', 'Achieve 1,000 attacks and 1,000 defends', 'Attacking', 'Rare', 7485, null, 780, 1000],
  ['honor', 14, '50 Cal', 'Achieve 1,000 critical hits', 'Attacking', 'Common', 68374, null, 612, 1000],
  ['honor', 15, '2800 Ft/S', 'Achieve 100 finishing hits with rifles', 'Weapons', 'Common', 125446, null, 64, 100],
  ['honor', 16, 'Act Of Faith', 'Achieve 100 finishing hits with SMGs', 'Weapons', 'Common', 67019, null, 81, 100],
  ['honor', 17, 'Camo King', 'Win 500 attacks while camouflaged', 'Camo', 'Rare', 5120, null, 210, 500],
  ['honor', 18, 'Candy Man', 'Achieve 1,000 theft crimes', 'Crimes', 'Common', 88000, null, 640, 1000],
  ['honor', 19, 'Alpha Mail', 'Achieve a skill level of 100 in Scamming', 'Crimes', 'Limited', 17515, null, 82, 100],
  ['honor', 20, 'Aiding And Abetting', 'Bust 2,500 people from the Torn City jail', 'Jail', 'Very Rare', 4619, null, 1200, 2500],
  ['honor', 21, 'Magical Veins', 'Use 5,000 medical items', 'Hospital', 'Uncommon', 22300, null, 3100, 5000],
  ['honor', 22, 'Acid Dream', 'Use 50 LSD', 'Drugs', 'Limited', 16940, null, 37, 50],
  ['honor', 23, 'Alcoholic', 'Drink 500 bottles of alcohol', 'Items', 'Common', 85056, null, 322, 500],
  ['honor', 24, 'Jet Setter', 'Travel to 30 countries', 'Travel', 'Uncommon', 24400, null, 19, 30],
  ['honor', 25, 'Abaddon', 'Gain 1,000,000 strength', 'Gym', 'Common', 74852, null, 890000, 1000000],
  ['honor', 26, 'Alpinist', 'Gain 100,000,000 dexterity', 'Gym', 'Uncommon', 30161, null, 48200000, 100000000],
  ['honor', 27, 'Professor', 'Complete all basic education courses', 'Education', 'Uncommon', 33200, null, 6, 8],
  ['honor', 28, 'Intern', 'Use 100 job points', 'Miscellaneous', 'Very Common', 154000, null, 42, 100],
  ['honor', 29, 'Lucky Seven', 'Win 777 casino games', 'Casino', 'Uncommon', 26400, null, 512, 777],
  ['honor', 30, 'Mission Master', 'Complete 500 missions', 'Missions', 'Common', 45100, null, null, null],
  ['honor', 31, 'Showstopper', 'Win a Mr and Ms Torn competition', 'Competitions', 'Rare', 8323, null, null, null],
  ['honor', 32, 'Iron Will', 'Stay in one faction for 1,000 days', 'Commitment', 'Rare', 11020, null, 812, 1000],
  ['honor', 33, 'Old Timer', 'Reach level 100', 'Level', 'Uncommon', 38900, null, 98, 100],
  ['honor', 34, 'Journalist', 'Have an article accepted in the newspaper', 'Miscellaneous', 'Extremely Rare', 410, null, null, null],
  ['honor', 35, 'World Traveler', 'Visit every country', 'Travel', 'Very Rare', 2800, null, 41, 50],
  // Earned medals, matching the demo player's medal list.
  ['medal', 1, 'One Year Old', 'Play Torn for 365 days', 'Commitment', 'Very Common', 132000, 365, null, null],
  ['medal', 2, '10,000 Attacks', 'Win 10,000 attacks', 'Attacking', 'Common', 48000, 410, null, null],
  ['medal', 3, 'Billionaire', 'Hold $1,000,000,000', 'Money', 'Uncommon', 27500, 520, null, null],
  ['medal', 4, 'Chain Builder', 'Reach a 1,000-hit chain', 'Attacking', 'Rare', 7100, 560, null, null],
  ['medal', 5, 'Crime Spree', 'Complete 2,500 crimes', 'Crimes', 'Common', 65500, 600, null, null],
  ['medal', 6, 'Stock Holder', 'Own stock in 10 companies', 'Money', 'Uncommon', 19800, 640, null, null],
  ['medal', 7, 'Traveler', 'Take 500 flights', 'Miscellaneous', 'Common', 40200, 700, null, null],
  ['medal', 8, 'Company Director', 'Run a company for two years', 'Miscellaneous', 'Limited', 9300, 760, null, null],
  ['medal', 9, 'Faction Loyalist', 'Be in the same faction for 500 days', 'Commitment', 'Uncommon', 21000, 820, null, null],
  ['medal', 10, 'Merit Collector', 'Reach level 25', 'Level', 'Rare', 8200, 900, null, null],
  // Open medals.
  ['medal', 11, 'Centenarian', 'Reach level 100', 'Level', 'Uncommon', 39000, null, 98, 100],
  ['medal', 12, 'Combat Expert', 'Win 25,000 attacks', 'Attacking', 'Uncommon', 26000, null, 18400, 25000],
  ['medal', 13, 'Unstoppable', 'Win 1,000 attacks without a loss', 'Attacking', 'Rare', 9400, null, null, null],
  ['medal', 14, 'Petty Thief', 'Complete 5,000 crimes', 'Crimes', 'Uncommon', 38000, null, 3120, 5000],
  ['medal', 15, 'Master Criminal', 'Complete 25,000 crimes', 'Crimes', 'Very Rare', 6100, null, 9800, 25000],
  ['medal', 16, 'Four Years Old', 'Play Torn for 1,460 days', 'Commitment', 'Uncommon', 44000, null, 1284, 1460],
  ['medal', 17, 'Day Trader', 'Earn $100,000,000 from the stock market', 'Money', 'Uncommon', 23000, null, 64000000, 100000000],
  ['medal', 18, 'Net Worth Mogul', 'Hold $10,000,000,000', 'Money', 'Very Rare', 3800, null, 5400000000, 10000000000],
  ['medal', 19, 'Elite', 'Reach level 125', 'Level', 'Rare', 12000, null, 98, 125],
  ['medal', 20, 'Five Years Old', 'Play Torn for 1,825 days', 'Commitment', 'Rare', 15000, null, 1284, 1825],
  ['medal', 21, 'Hitman', 'Win 50,000 attacks', 'Attacking', 'Very Rare', 4300, null, 21000, 50000],
];

export function buildDemoMerits(): MeritsInfo {
  const now = Math.floor(Date.now() / 1000);
  const awards: MeritAward[] = DEMO_MERITS.map(
    ([kind, id, name, description, category, rarity, circulation, earnedDaysAgo, current, target]) => ({
      kind,
      id,
      name,
      description,
      category,
      rarity,
      circulation,
      earned: earnedDaysAgo !== null,
      earnedAt: earnedDaysAgo !== null ? now - earnedDaysAgo * DAY : null,
      progress:
        earnedDaysAgo === null && current !== null && target !== null && target > 0
          ? { current, target }
          : null,
    }),
  );

  const honorList = awards.filter((award) => award.kind === 'honor');
  const medalList = awards.filter((award) => award.kind === 'medal');
  const honorsEarned = honorList.filter((award) => award.earned).length;
  const medalsEarned = medalList.filter((award) => award.earned).length;
  const awardsEarned = honorsEarned + medalsEarned;

  return {
    source: 'demo',
    fetchedAt: Date.now(),
    awards,
    totals: {
      awardsEarned,
      awardsTotal: awards.length,
      honorsEarned,
      honorsTotal: honorList.length,
      medalsEarned,
      medalsTotal: medalList.length,
      meritsToEarn: awards.length - awardsEarned,
    },
    points: { available: 14, used: 236 },
    warnings: [],
  };
}

/* ---------- Faction member stats (demo history) ---------- */

// The numeric public personal stats from Torn API v2 for another player
// (/user/{id}/personalstats with cat=all) plus the Crimes 2.0 paths.
const DEMO_STAT_KEYS = [
  'attacking.ammunition.hollow_point', 'attacking.ammunition.incendiary', 'attacking.ammunition.piercing', 'attacking.ammunition.special',
  'attacking.ammunition.total', 'attacking.ammunition.tracer', 'attacking.attacks.assist', 'attacking.attacks.lost',
  'attacking.attacks.stalemate', 'attacking.attacks.stealth', 'attacking.attacks.won', 'attacking.damage.best',
  'attacking.damage.total', 'attacking.defends.lost', 'attacking.defends.stalemate', 'attacking.defends.total',
  'attacking.defends.won', 'attacking.elo', 'attacking.escapes.foes', 'attacking.escapes.player',
  'attacking.faction.raid_hits', 'attacking.faction.ranked_war_hits', 'attacking.faction.respect', 'attacking.faction.retaliations',
  'attacking.faction.territory.wall_clears', 'attacking.faction.territory.wall_joins', 'attacking.faction.territory.wall_time', 'attacking.highest_level_beaten',
  'attacking.hits.critical', 'attacking.hits.miss', 'attacking.hits.one_hit_kills', 'attacking.hits.success',
  'attacking.killstreak.best', 'attacking.networth.items_looted', 'attacking.networth.largest_mug', 'attacking.networth.money_mugged',
  'attacking.unarmored_wins', 'bounties.collected.amount', 'bounties.collected.value', 'bounties.placed.amount',
  'bounties.placed.value', 'bounties.received.amount', 'bounties.received.value', 'communication.classified_ads',
  'communication.mails_sent.colleagues', 'communication.mails_sent.faction', 'communication.mails_sent.friends', 'communication.mails_sent.spouse',
  'communication.mails_sent.total', 'communication.personals', 'crimes.offenses.counterfeiting', 'crimes.offenses.cybercrime',
  'crimes.offenses.extortion', 'crimes.offenses.fraud', 'crimes.offenses.illegal_production', 'crimes.offenses.illicit_services',
  'crimes.offenses.organized_crimes', 'crimes.offenses.theft', 'crimes.offenses.total', 'crimes.offenses.vandalism',
  'crimes.skills.arson', 'crimes.skills.bootlegging', 'crimes.skills.burglary', 'crimes.skills.card_skimming',
  'crimes.skills.cracking', 'crimes.skills.disposal', 'crimes.skills.forgery', 'crimes.skills.graffiti',
  'crimes.skills.hustling', 'crimes.skills.pickpocketing', 'crimes.skills.scamming', 'crimes.skills.search_for_cash',
  'crimes.skills.shoplifting', 'drugs.cannabis', 'drugs.ecstasy', 'drugs.ketamine',
  'drugs.lsd', 'drugs.opium', 'drugs.overdoses', 'drugs.pcp',
  'drugs.rehabilitations.amount', 'drugs.rehabilitations.fees', 'drugs.shrooms', 'drugs.speed',
  'drugs.total', 'drugs.vicodin', 'drugs.xanax', 'finishing_hits.clubbing',
  'finishing_hits.hand_to_hand', 'finishing_hits.heavy_artillery', 'finishing_hits.machine_guns', 'finishing_hits.mechanical',
  'finishing_hits.piercing', 'finishing_hits.pistols', 'finishing_hits.rifles', 'finishing_hits.shotguns',
  'finishing_hits.slashing', 'finishing_hits.sub_machine_guns', 'finishing_hits.temporary', 'hospital.blood_withdrawn',
  'hospital.medical_items_used', 'hospital.reviving.revives', 'hospital.reviving.revives_received', 'hospital.reviving.skill',
  'hospital.times_hospitalized', 'items.found.city', 'items.found.dump', 'items.found.easter_eggs',
  'items.trashed', 'items.used.alcohol', 'items.used.books', 'items.used.boosters',
  'items.used.candy', 'items.used.consumables', 'items.used.easter_eggs', 'items.used.energy_drinks',
  'items.used.stat_enhancers', 'items.viruses_coded', 'jail.bails.amount', 'jail.bails.fees',
  'jail.busts.fails', 'jail.busts.success', 'jail.times_jailed', 'jobs.job_points_used',
  'jobs.trains_received', 'missions.contracts.duke', 'missions.contracts.total', 'missions.credits',
  'missions.missions', 'networth.total', 'other.activity.streak.best', 'other.activity.streak.current',
  'other.activity.time', 'other.awards', 'other.donator_days', 'other.merits_bought',
  'other.ranked_war_wins', 'other.refills.energy', 'other.refills.nerve', 'other.refills.token',
  'racing.points', 'racing.races.entered', 'racing.races.won', 'racing.skill',
  'trading.bazaar.customers', 'trading.bazaar.profit', 'trading.bazaar.sales', 'trading.item_market.customers',
  'trading.item_market.fees', 'trading.item_market.revenue', 'trading.item_market.sales', 'trading.items.auctions.sold',
  'trading.items.auctions.won', 'trading.items.bought.market', 'trading.items.bought.shops', 'trading.items.sent',
  'trading.points.bought', 'trading.points.sold', 'trading.trades', 'travel.argentina',
  'travel.attacks_won', 'travel.canada', 'travel.cayman_islands', 'travel.china',
  'travel.defends_lost', 'travel.hawaii', 'travel.hunting.skill', 'travel.items_bought',
  'travel.japan', 'travel.mexico', 'travel.south_africa', 'travel.switzerland',
  'travel.time_spent', 'travel.total', 'travel.united_arab_emirates', 'travel.united_kingdom',
];

// Average daily gain range for the stats people watch most. [min, max]
const DEMO_STAT_DAILY: Record<string, [number, number]> = {
  'drugs.xanax': [0.15, 2.2],
  'drugs.overdoses': [0, 0.09],
  'drugs.total': [0.6, 4.2],
  'drugs.rehabilitations.amount': [0, 0.04],
  'drugs.rehabilitations.fees': [0, 9000],
  'drugs.lsd': [0, 0.5],
  'drugs.ecstasy': [0, 0.6],
  'drugs.cannabis': [0, 0.7],
  'items.used.boosters': [0.1, 3.2],
  'items.used.energy_drinks': [0.3, 5.6],
  'items.used.stat_enhancers': [0, 0.18],
  'items.used.candy': [0, 1.4],
  'items.used.alcohol': [0, 1.8],
  'items.used.books': [0, 0.5],
  'items.used.consumables': [0.1, 2.6],
  'items.trashed': [0, 2.2],
  'hospital.blood_withdrawn': [0, 5.4],
  'hospital.medical_items_used': [0.3, 5.8],
  'hospital.reviving.revives': [0, 1.1],
  'hospital.reviving.revives_received': [0, 0.5],
  'hospital.reviving.skill': [0, 0.01],
  'hospital.times_hospitalized': [0.05, 1.3],
  'attacking.attacks.won': [1.5, 20],
  'attacking.attacks.lost': [0.05, 3.4],
  'attacking.attacks.assist': [0, 1.6],
  'attacking.attacks.stalemate': [0, 1.1],
  'attacking.attacks.stealth': [0, 0.6],
  'attacking.defends.won': [0.1, 3.6],
  'attacking.defends.lost': [0.05, 1.6],
  'attacking.defends.total': [0.2, 5.4],
  'attacking.defends.stalemate': [0, 0.5],
  'attacking.faction.retaliations': [0, 2.3],
  'attacking.faction.ranked_war_hits': [0.2, 13],
  'attacking.faction.raid_hits': [0, 4],
  'attacking.faction.respect': [2, 110],
  'attacking.hits.success': [12, 220],
  'attacking.hits.miss': [2, 40],
  'attacking.hits.critical': [0.5, 14],
  'attacking.hits.one_hit_kills': [0, 2.4],
  'attacking.damage.total': [300_000, 2_400_000],
  'attacking.killstreak.best': [0, 0.02],
  'attacking.networth.items_looted': [0, 12],
  'attacking.networth.money_mugged': [0, 2_400_000],
  'attacking.unarmored_wins': [0, 0.8],
  'attacking.elo': [0, 1.6],
  'other.activity.time': [3600, 19_000],
  'other.ranked_war_wins': [0, 0.12],
  'other.refills.energy': [0.1, 1.8],
  'other.refills.nerve': [0, 0.9],
  'other.refills.token': [0, 0.05],
  'other.merits_bought': [0, 1.2],
  'other.awards': [0, 0.12],
  'other.donator_days': [0, 0.4],
  'crimes.offenses.total': [2, 42],
  'crimes.offenses.theft': [0.2, 12],
  'crimes.offenses.fraud': [0.1, 6],
  'crimes.offenses.vandalism': [0, 4],
  'crimes.offenses.cybercrime': [0, 3],
  'crimes.offenses.extortion': [0, 3],
  'crimes.offenses.counterfeiting': [0, 2],
  'crimes.offenses.illegal_production': [0, 2],
  'crimes.offenses.illicit_services': [0, 3],
  'crimes.offenses.organized_crimes': [0, 1.4],
  'missions.credits': [0, 3.2],
  'missions.missions': [0, 1.2],
  'missions.contracts.total': [0, 0.6],
  'jobs.job_points_used': [0, 1.2],
  'jobs.trains_received': [0, 0.3],
  'finishing_hits.pistols': [0.2, 6],
  'finishing_hits.rifles': [0, 2],
  'finishing_hits.sub_machine_guns': [0, 2.4],
  'finishing_hits.shotguns': [0, 1.4],
  'finishing_hits.melee': [0, 1.4],
};

const DEMO_TRAVEL_COUNTRIES = new Set([
  'argentina', 'canada', 'cayman_islands', 'china', 'hawaii', 'japan', 'mexico', 'south_africa',
  'switzerland', 'united_arab_emirates', 'united_kingdom',
]);

function isDemoMoneyKey(key: string): boolean {
  return (
    key.endsWith('.fees') ||
    key.endsWith('.profit') ||
    key.endsWith('.revenue') ||
    key.endsWith('.value') ||
    key === 'networth.total' ||
    key === 'attacking.networth.money_mugged' ||
    key === 'attacking.networth.largest_mug' ||
    key === 'jail.bails.amount'
  );
}

function demoStatRate(key: string): [number, number] {
  const known = DEMO_STAT_DAILY[key];
  if (known) return known;
  if (isDemoMoneyKey(key)) return [0, 85_000];
  if (key.startsWith('finishing_hits.')) return [0, 3.4];
  if (key.startsWith('crimes.offenses.')) return [0, 4.5];
  if (key.startsWith('crimes.skills.')) return [0, 0.7];
  if (key.startsWith('attacking.ammunition.')) return key.endsWith('.total') ? [4, 48] : [0, 10];
  if (key.startsWith('attacking.escapes.')) return [0, 0.15];
  if (key.startsWith('attacking.faction.territory.')) return [0, 0.2];
  if (key.startsWith('trading.')) return [0, 2.4];
  if (key.startsWith('bounties.')) return [0, 0.25];
  if (key.startsWith('communication.')) return [0, 2];
  if (key.startsWith('jail.')) return [0, 1.4];
  if (key.startsWith('racing.')) return [0, 1.2];
  if (key.startsWith('travel.')) {
    const part = key.split('.')[1];
    if (DEMO_TRAVEL_COUNTRIES.has(part)) return [0, 0.07];
    if (key === 'travel.total') return [0, 0.22];
    if (key === 'travel.items_bought') return [0, 4];
    if (key === 'travel.time_spent') return [600, 5400];
    if (key === 'travel.attacks_won') return [0, 0.4];
    return [0, 0.15];
  }
  if (key === 'items.found.dump' || key === 'items.found.city') return [0, 1.6];
  return [0, 0.55];
}

interface DemoStatShape {
  start: number;
  rate: number;
}

function demoStatShape(key: string, rate: number, rand: () => number): DemoStatShape {
  if (key === 'networth.total') {
    return { start: 90_000_000 + rand() * 1_200_000_000, rate: 250_000 + rand() * 2_600_000 };
  }
  if (key === 'attacking.networth.largest_mug') return { start: 2_000_000 + rand() * 58_000_000, rate: 0 };
  if (key === 'attacking.damage.best') return { start: 250_000 + rand() * 3_600_000, rate };
  if (key === 'attacking.damage.total') return { start: rate * (120 + rand() * 420), rate };
  if (key === 'attacking.killstreak.best') return { start: 18 + rand() * 280, rate };
  if (key === 'attacking.highest_level_beaten') return { start: 55 + rand() * 42, rate };
  if (key === 'attacking.elo') return { start: 1_520 + rand() * 1_050, rate };
  if (key === 'other.activity.streak.best') return { start: 18 + rand() * 360, rate };
  if (key === 'other.activity.streak.current') return { start: 1 + rand() * 16, rate };
  if (key === 'other.activity.time') return { start: rate * (150 + rand() * 300), rate };
  if (key === 'travel.time_spent') return { start: rate * (120 + rand() * 260), rate };
  if (key === 'attacking.faction.territory.wall_time') return { start: rate * (60 + rand() * 160), rate };
  if (isDemoMoneyKey(key)) {
    return { start: rate > 0 ? rate * (110 + rand() * 450) : rand() * 420_000, rate };
  }
  if (key === 'jail.bails.amount') return { start: 4 + rand() * 60, rate };
  if (key === 'attacking.networth.items_looted') return { start: 30 + rand() * 900, rate };
  return { start: rate > 0 ? rate * (160 + rand() * 520) : Math.round(rand() * 40), rate };
}

// Demo history: 31 daily captures (30 days ago through today) for every demo member.
export function buildDemoStats(): FactionStatsPayload {
  const now = Math.floor(Date.now() / 1000);
  const dayCount = 31;
  const days = Array.from({ length: dayCount }, (_, index) => now - (dayCount - 1 - index) * DAY);
  const members: FactionStatsMember[] = DEMO_MEMBERS.map((member) => ({
    id: member.id,
    name: member.name,
    position: member.position,
    level: member.level,
  }));
  const series: FactionStatsPayload['series'] = {};

  members.forEach((member) => {
    const memberRand = mulberry32(9000 + member.id * 17);
    const activity = (0.45 + memberRand() * 0.9) * (member.level < 50 ? 0.4 : 1);
    const memberSeries: Record<string, Array<number | null>> = {};

    DEMO_STAT_KEYS.forEach((key, statIndex) => {
      const rand = mulberry32(member.id * 131 + statIndex * 7919 + 17);
      const [rateMin, rateMax] = demoStatRate(key);
      const rate = (rateMin + rand() * (rateMax - rateMin)) * activity;
      const shape = demoStatShape(key, rate, rand);
      const values: Array<number | null> = [];
      let value = Math.round(shape.start);
      for (let day = 0; day < dayCount; day += 1) {
        if (day > 0) {
          const jitter = 0.45 + rand() * 1.1;
          value += Math.max(0, Math.round(shape.rate * jitter));
        }
        values.push(value);
      }
      memberSeries[key] = values;
    });

    series[String(member.id)] = memberSeries;
  });

  return {
    source: 'demo',
    factionId: 41022,
    fetchedAt: Date.now(),
    capturedAt: now,
    members,
    days,
    series,
    warnings: [],
  };
}

/* ---------- Stock market (demo) ---------- */

export function buildDemoStocks(): StocksPayload {
  const now = Math.floor(Date.now() / 1000);
  const names = [
    { id: 1, name: 'Torn City Bank', acronym: 'TCB', price: 245.30 },
    { id: 2, name: 'Torn Airlines', acronym: 'TA', price: 182.10 },
    { id: 3, name: 'Torn Medical', acronym: 'TM', price: 310.75 },
    { id: 4, name: 'Torn Energy', acronym: 'TE', price: 98.40 },
    { id: 5, name: 'Torn Arms', acronym: 'TAR', price: 425.90 },
    { id: 6, name: 'Torn Realty', acronym: 'TR', price: 156.20 },
  ];
  const stocks = names.map((n, i) => {
    const base = n.price;
    const dayChange = (i % 2 === 0 ? 1 : -1) * (3 + i * 1.5);
    const weekChange = (i % 3 === 0 ? 1 : -1) * (8 + i * 2);
    const history = Array.from({ length: 48 }, (_, k) => {
      const t = now - (47 - k) * 1800;
      const v = base * (0.95 + (k / 48) * 0.1 + Math.sin(k / 4) * 0.02);
      return { price: Number(v.toFixed(2)), change: Number((v - base).toFixed(2)), timestamp: t };
    });
    return {
      id: n.id,
      name: n.name,
      acronym: n.acronym,
      logo: '',
      price: base,
      cap: base * (100000 + i * 50000),
      shares: 100000 + i * 50000,
      investors: 120 + i * 30,
      bonus: { passive: i % 2 === 0, frequency: 7, requirement: 100, description: 'Quarterly dividend' },
      performance: {
        lastHour: { change: dayChange * 0.05, changePercentage: (dayChange * 0.05 / base) * 100, start: base - dayChange * 0.05, end: base, high: base + 2, low: base - 2 },
        lastDay: { change: dayChange, changePercentage: (dayChange / base) * 100, start: base - dayChange, end: base, high: base + 5, low: base - 5 },
        lastWeek: { change: weekChange, changePercentage: (weekChange / base) * 100, start: base - weekChange, end: base, high: base + 12, low: base - 12 },
        lastMonth: { change: weekChange * 2, changePercentage: (weekChange * 2 / base) * 100, start: base - weekChange * 2, end: base, high: base + 20, low: base - 20 },
        lastYear: { change: weekChange * 5, changePercentage: (weekChange * 5 / base) * 100, start: base - weekChange * 5, end: base, high: base + 40, low: base - 40 },
        allTime: { change: base * 0.5, changePercentage: 50, start: base * 0.5, end: base, high: base + 60, low: base * 0.4 },
      },
      history,
    };
  });
  const holdings = [
    { id: 1, shares: 250, transactions: [{ id: 1, shares: 250, price: 200.0, timestamp: now - 30 * DAY }], bonus: { available: true, increment: 10, progress: 0.4, frequency: 7 } },
    { id: 3, shares: 100, transactions: [{ id: 2, shares: 100, price: 290.0, timestamp: now - 14 * DAY }], bonus: { available: false, increment: 5, progress: 0.1, frequency: 7 } },
    { id: 5, shares: 50, transactions: [{ id: 3, shares: 50, price: 380.0, timestamp: now - 7 * DAY }], bonus: { available: true, increment: 20, progress: 0.7, frequency: 7 } },
  ];
  return { source: 'demo', capturedAt: now, stocks, holdings, warnings: [] };
}
