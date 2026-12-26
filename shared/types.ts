export interface ArmoryTransaction {
  id: string;
  timestamp: number;
  userId: string | null;
  userName: string | null;
  action: string;
  quantity: number;
  itemName: string | null;
  rawText: string;
}

export type SnapshotSource = 'demo' | 'live';

export type ApiSection = 'user' | 'faction' | 'company' | 'torn' | 'market' | 'key';

export type ApiAccess = 'Public' | 'Minimal' | 'Limited' | 'Full';

export type TrackerId = 'chain' | 'inactivity' | 'online' | 'respect';

export type ActivityKind = 'attack' | 'crime' | 'news' | 'roster';

export type MeritAwardKind = 'honor' | 'medal';

export type CompanyWarningModule =
  | 'profile'
  | 'employees'
  | 'incomechart'
  | 'stock'
  | 'applications'
  | 'news';

export type PlayerWarningModule =
  | 'profile'
  | 'money'
  | 'bars'
  | 'battlestats'
  | 'personalstats'
  | 'networth'
  | 'skills'
  | 'workstats'
  | 'merits'
  | 'cooldowns'
  | 'education'
  | 'job'
  | 'travel'
  | 'notifications'
  | 'events'
  | 'log'
  | 'honors'
  | 'medals';

export type ModuleWarning = { module: string; message: string };

export interface FactionInfo {
  id: number;
  name: string;
  tag: string;
  respect: number;
  daysOld: number;
  capacity: number;
  memberCount: number;
  rankName: string;
  rankDivision: number;
  rankPosition: number;
  rankWins: number;
  bestChain: number;
  leaderId: number;
  coLeaderId: number;
  note: string;
}

export interface MemberInfo {
  id: number;
  name: string;
  position: string;
  level: number;
  daysInFaction: number;
  lastAction: { status: string; timestamp: number; relative: string };
  state: string;
  statusDescription: string;
  statusDetails: string;
  statusUntil: number | null;
  isInOC: boolean;
  isOnWall: boolean;
  isRevivable: boolean;
  recentAttacks: number;
  recentWins: number;
}

export interface ChainInfo {
  id: number;
  current: number;
  max: number;
  timeout: number;
  modifier: number;
  start: number;
  end: number;
  cooldown: number;
}

export interface RankedWarInfo {
  id: number | null;
  start: number;
  end: number;
  target: number;
  won: boolean | null;
  opponent: { id: number; name: string } | null;
  ourScore: number;
  theirScore: number;
  mode: string | null;
}

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  tone: 'win' | 'loss' | 'good' | 'neutral';
  title: string;
  detail: string;
  timestamp: number;
  actorIds: number[];
  tag: string;
  respect?: number;
}

export interface ApiCatalogEntry {
  id: string;
  section: ApiSection;
  category: string;
  label: string;
  description: string;
  access: ApiAccess;
  path: string;
  choice?: { param: string; options: string[]; default: string };
}

export interface ApiDataSelection {
  id: string;
  choice?: string;
}

export interface ApiDataResult {
  id: string;
  choice: string | null;
  ok: boolean;
  data?: unknown;
  error?: string;
  fetchedAt: number;
}

export interface MeritAward {
  kind: MeritAwardKind;
  id: number;
  name: string;
  description: string;
  category: string;
  rarity: string;
  circulation: number | null;
  earned: boolean;
  earnedAt: number | null;
  progress: { current: number; target: number } | null;
}

export interface MeritAwardKindInfo {
  id: number;
  name: string;
}

export interface MeritsInfo {
  source: SnapshotSource;
  fetchedAt: number;
  awards: MeritAward[];
  totals: {
    awardsEarned: number;
    awardsTotal: number;
    honorsEarned: number;
    honorsTotal: number;
    medalsEarned: number;
    medalsTotal: number;
    meritsToEarn: number;
  };
  points: { available: number; used: number } | null;
  warnings: string[];
}

export interface TrackerAlert {
  id: string;
  tracker: TrackerId;
  severity: 'info' | 'warning' | 'critical' | 'good';
  title: string;
  detail: string;
}

export interface TrackerSettings {
  chainEnabled: boolean;
  chainTarget: number;
  inactivityEnabled: boolean;
  inactivityHours: number;
  onlineEnabled: boolean;
  onlineFloor: number;
  respectEnabled: boolean;
  respectTarget: number;
}

export interface CompanyManagement {
  funds: number;
  popularity: number;
  efficiency: number;
  environment: number;
  trains: number;
  adBudget: number;
  value: number;
  upgrades: {
    staffRoom: string;
    storage: string;
    storageCapacity: number;
  };
}

export interface CompanyProfileInfo {
  id: number;
  name: string;
  typeId: number;
  typeName: string;
  rating: number;
  daysOld: number;
  createdAt: number;
  director: { id: number; name: string };
  employees: { hired: number; capacity: number };
  income: { daily: number; weekly: number };
  customers: { daily: number; weekly: number };
  applicationsAllowed: boolean;
  management: CompanyManagement | null;
}

export interface CompanyEffectiveness {
  workingStats: number;
  settledIn: number;
  book: number;
  merits: number;
  directorEducation: number;
  management: number;
  wrongGender: number;
  addiction: number;
  inactivity: number;
  total: number;
}

export interface CompanyEmployeeInfo {
  id: number;
  name: string;
  positionId: number;
  position: string;
  daysInCompany: number;
  joinedAt: number | null;
  wage: number | null;
  value: number | null;
  stats: { manualLabor: number; intelligence: number; endurance: number } | null;
  effectiveness: CompanyEffectiveness | null;
  lastAction: { status: string; timestamp: number; relative: string };
  state: string;
  statusDescription: string;
}

export interface CompanyStockInfo {
  id: number;
  name: string;
  cost: number;
  rrp: number;
  price: number;
  inStock: number;
  onOrder: number;
  soldAmount: number;
  soldWorth: number;
}

export interface CompanyIncomeStock {
  id: number;
  name: string;
  amount: number;
  income: number;
  unitCost: number | null;
}

export interface CompanyIncomeDay {
  timestamp: number;
  income: number;
  stock: CompanyIncomeStock[];
  stockCost: number;
}

export interface CompanyIncomeChart {
  days: CompanyIncomeDay[];
  totals: { income: number; units: number; stockCost: number };
  stockCostKnown: boolean;
}

export interface CompanyApplicationInfo {
  player: {
    id: number;
    name: string;
    level: number;
    stats: { manualLabor: number; intelligence: number; endurance: number };
  };
  message: string;
  expiresAt: number;
  status: string;
}

export interface CompanyNewsInfo {
  id: string;
  text: string;
  timestamp: number;
}

export interface CompanyInfo {
  profile: CompanyProfileInfo;
  employees: CompanyEmployeeInfo[];
  incomeChart: CompanyIncomeChart | null;
  stock: CompanyStockInfo[] | null;
  applications: CompanyApplicationInfo[] | null;
  news: CompanyNewsInfo[] | null;
  hasManagement: boolean;
}

export interface CompanyWarning {
  module: CompanyWarningModule;
  message: string;
}

export interface PlayerProfileInfo {
  id: number;
  name: string;
  level: number;
  rank: string;
  title: string;
  donatorStatus: string | null;
  age: number;
  signedUp: number;
  factionId: number | null;
  role: string;
  gender: string;
  property: string;
  spouse: { id: number; name: string } | null;
  awards: number;
  friends: number;
  enemies: number;
  forumPosts: number;
  karma: number;
  revivable: boolean;
  status: { state: string; description: string; details: string; until: number | null };
  life: { current: number; maximum: number };
  lastAction: { status: string; timestamp: number; relative: string };
}

export interface PlayerMoneyInfo {
  points: number;
  wallet: number;
  company: number;
  vault: number;
  caymanBank: number;
  cityBank: number;
  faction: number;
  dailyNetworth: number;
}

export interface PlayerBarInfo {
  current: number;
  maximum: number;
  increment: number;
  interval: number;
  tickTime: number;
  fullTime: number;
}

export interface PlayerBarsInfo {
  energy: PlayerBarInfo | null;
  nerve: PlayerBarInfo | null;
  happy: PlayerBarInfo | null;
  life: PlayerBarInfo | null;
  chain: number;
}

export interface PlayerBattleStatModifier {
  effect: string;
  value: number;
  type: string;
}

export interface PlayerBattleStat {
  value: number;
  modifier: number;
  modifiers: PlayerBattleStatModifier[];
}

export interface PlayerBattleStatsInfo {
  strength: PlayerBattleStat;
  defense: PlayerBattleStat;
  speed: PlayerBattleStat;
  dexterity: PlayerBattleStat;
  total: number;
}

export interface PlayerStatEntry {
  key: string;
  value: string | number;
}

export interface PlayerStatCategory {
  id: string;
  entries: PlayerStatEntry[];
}

export interface PlayerPersonalStatsInfo {
  categories: PlayerStatCategory[];
}

export interface PlayerNetworthInfo {
  total: number;
  points: number;
  timestamp: number;
  money: PlayerStatEntry[];
  items: PlayerStatEntry[];
  assets: PlayerStatEntry[];
}

export interface PlayerSkillInfo {
  slug: string;
  name: string;
  level: number;
}

export interface PlayerWorkStatsInfo {
  manualLabor: number;
  intelligence: number;
  endurance: number;
  total: number;
}

export interface PlayerMeritsInfo {
  available: number;
  used: number;
  medals: number;
  honors: number;
  upgrades: Array<{ id: number; level: number }>;
}

export interface PlayerCooldownsInfo {
  drug: number;
  medical: number;
  booster: number;
}

export interface PlayerEducationInfo {
  complete: number[];
  current: { id: number; until: number } | null;
  names: Record<string, string>;
}

export interface PlayerJobInfo {
  kind: 'company' | 'job';
  name: string;
  position: string;
  companyId: number | null;
  rating: number | null;
  daysInCompany: number | null;
}

export interface PlayerTravelInfo {
  destination: string;
  method: string | null;
  departedAt: number | null;
  arrivalAt: number | null;
  timeLeft: number;
}

export interface PlayerNotificationsInfo {
  messages: number;
  events: number;
  awards: number;
  competition: number;
}

export interface PlayerEventInfo {
  id: string;
  timestamp: number;
  event: string;
}

export interface PlayerLogInfo {
  id: number;
  timestamp: number;
  title: string;
  category: string;
  data: Record<string, string>;
}

export interface PlayerAwardInfo {
  id: number;
  name: string;
  description: string;
  timestamp: number;
}

export interface PlayerInfo {
  profile: PlayerProfileInfo;
  money: PlayerMoneyInfo | null;
  bars: PlayerBarsInfo | null;
  battleStats: PlayerBattleStatsInfo | null;
  personalStats: PlayerPersonalStatsInfo | null;
  networth: PlayerNetworthInfo | null;
  skills: PlayerSkillInfo[] | null;
  workStats: PlayerWorkStatsInfo | null;
  merits: PlayerMeritsInfo | null;
  cooldowns: PlayerCooldownsInfo | null;
  education: PlayerEducationInfo | null;
  job: PlayerJobInfo | null;
  travel: PlayerTravelInfo | null;
  notifications: PlayerNotificationsInfo | null;
  events: PlayerEventInfo[] | null;
  logs: PlayerLogInfo[] | null;
  honors: PlayerAwardInfo[] | null;
  medals: PlayerAwardInfo[] | null;
}

export interface PlayerWarning {
  module: PlayerWarningModule;
  message: string;
}

export interface Snapshot {
  source: SnapshotSource;
  fetchedAt: number;
  faction: FactionInfo;
  chain: ChainInfo;
  rankedWar: RankedWarInfo | null;
  members: MemberInfo[];
  activities: ActivityItem[];
  warnings: ModuleWarning[];
  company: CompanyInfo | null;
  companyWarnings: CompanyWarning[];
  player: PlayerInfo | null;
  playerWarnings: PlayerWarning[];
}

export interface FactionStatsMember {
  id: number;
  name: string;
  position: string;
  level: number;
}

export interface FactionStatsPayload {
  source: SnapshotSource;
  factionId: number;
  fetchedAt: number;
  capturedAt: number;
  members: FactionStatsMember[];
  days: number[];
  series: Record<string, Record<string, Array<number | null>>>;
  warnings: string[];
}

// Stock market types (Torn stock market).

export interface StockMarketPerformance {
  change: number;
  changePercentage: number;
  start: number;
  end: number;
  high: number;
  low: number;
}

export interface StockMarketHistoryPoint {
  price: number;
  change: number;
  timestamp: number;
}

export interface StockMarketItem {
  id: number;
  name: string;
  acronym: string;
  logo: string;
  price: number;
  cap: number;
  shares: number;
  investors: number;
  bonus: {
    passive: boolean;
    frequency: number;
    requirement: number;
    description: string;
  };
  performance: {
    lastHour: StockMarketPerformance;
    lastDay: StockMarketPerformance;
    lastWeek: StockMarketPerformance;
    lastMonth: StockMarketPerformance;
    lastYear: StockMarketPerformance;
    allTime: StockMarketPerformance;
  };
  history: StockMarketHistoryPoint[];
}

export interface StockHoldingTransaction {
  id: number;
  shares: number;
  price: number;
  timestamp: number;
}

export interface StockHolding {
  id: number;
  shares: number;
  transactions: StockHoldingTransaction[];
  bonus: {
    available: boolean;
    increment: number;
    progress: number;
    frequency: number;
  };
}

export interface StocksPayload {
  source: SnapshotSource;
  capturedAt: number;
  stocks: StockMarketItem[];
  holdings: StockHolding[];
  warnings: string[];
}
