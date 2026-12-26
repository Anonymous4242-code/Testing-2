import { createHash } from 'node:crypto';
import { API_CATALOG } from '../shared/catalog';
import type {
  ActivityItem,
  ApiCatalogEntry,
  ApiDataResult,
  ApiDataSelection,
  ChainInfo,
  CompanyApplicationInfo,
  CompanyEffectiveness,
  CompanyEmployeeInfo,
  CompanyIncomeChart,
  CompanyIncomeDay,
  CompanyIncomeStock,
  CompanyInfo,
  CompanyManagement,
  CompanyNewsInfo,
  CompanyProfileInfo,
  CompanyStockInfo,
  CompanyWarning,
  CompanyWarningModule,
  FactionInfo,
  FactionStatsMember,
  FactionStatsPayload,
  MemberInfo,
  MeritAward,
  MeritAwardKind,
  MeritsInfo,
  ModuleWarning,
  PlayerAwardInfo,
  PlayerBarInfo,
  PlayerBarsInfo,
  PlayerBattleStat,
  PlayerBattleStatModifier,
  PlayerBattleStatsInfo,
  PlayerCooldownsInfo,
  PlayerEducationInfo,
  PlayerEventInfo,
  PlayerInfo,
  PlayerJobInfo,
  PlayerLogInfo,
  PlayerMeritsInfo,
  PlayerMoneyInfo,
  PlayerNetworthInfo,
  PlayerNotificationsInfo,
  PlayerPersonalStatsInfo,
  PlayerProfileInfo,
  PlayerSkillInfo,
  PlayerStatCategory,
  PlayerStatEntry,
  PlayerTravelInfo,
  PlayerWarning,
  PlayerWarningModule,
  PlayerWorkStatsInfo,
  RankedWarInfo,
  Snapshot,
  StocksPayload,
} from '../shared/types';

const API_BASE = 'https://api.torn.com/v2';
const REQUEST_TIMEOUT_MS = 12_000;
// Torn allows about 100 requests per minute per key. One snapshot uses up to
// thirty-one requests, so very recent snapshots are reused and duplicate calls
// wait for the same fetch. The cache holds snapshot data only, never the API key.
const SNAPSHOT_TTL_MS = 30_000;
const SNAPSHOT_CACHE_MAX = 40;

export class TornProxyError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'TornProxyError';
    this.status = status;
  }
}

type Json = Record<string, any>;

function stripHtml(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&(?:amp|#0*38);/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&(?:apos|#0*39);/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

function tornHint(message: string, code: number | null): string {
  const lower = message.toLowerCase();
  if (code === 2) return 'Torn rejected this API key. Check the key and try again.';
  if (code === 5 || lower.includes('too many requests')) {
    return 'Torn rate limit reached. Wait a minute, then sync again.';
  }
  if (code === 6) return 'Torn could not find that faction. Check the faction ID and try again.';
  if (code === 7) return 'Torn blocked that selection for this key. Check the key access level and your role.';
  if (code === 9) return 'This API key is locked to another IP address. Create a key for this site or remove the IP restriction.';
  if (lower.includes('permission') || lower.includes('access')) {
    return 'This key does not have access to that Torn selection.';
  }
  if (lower.includes('not found') || lower.includes('does not exist')) {
    return 'Torn could not find that faction or user.';
  }
  return message;
}

export async function tornGet(path: string, apiKey: string, params: Record<string, string | number | undefined> = {}): Promise<Json> {
  const url = new URL(`${API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `ApiKey ${apiKey}`,
        Accept: 'application/json',
        'User-Agent': 'Tornwatch/1.0 (faction dashboard)',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new TornProxyError(
      isTimeout
        ? 'Torn took too long to respond. Try again in a moment.'
        : 'Could not reach Torn. Check the connection and try again.',
      504,
    );
  }

  const text = await response.text();
  let data: Json;
  try {
    data = JSON.parse(text) as Json;
  } catch {
    throw new TornProxyError('Torn returned an unexpected response. Try again in a moment.', 502);
  }

  if (data?.error) {
    const rawMessage = String(data.error.error ?? data.error.message ?? 'Torn rejected the request.');
    const safeMessage = rawMessage.split(apiKey).join('[hidden]');
    const code = Number.isFinite(Number(data.error.code)) ? Number(data.error.code) : null;
    const status = code === 2 ? 401 : code === 5 ? 429 : 502;
    throw new TornProxyError(tornHint(safeMessage, code), status);
  }

  if (!response.ok) {
    throw new TornProxyError(`Torn returned an error (${response.status}). Try again in a moment.`, 502);
  }

  return data;
}

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeFaction(raw: Json): FactionInfo {
  return {
    id: asNumber(raw.id),
    name: String(raw.name ?? 'Unnamed faction'),
    tag: String(raw.tag ?? '----'),
    respect: asNumber(raw.respect),
    daysOld: asNumber(raw.days_old),
    capacity: asNumber(raw.capacity),
    memberCount: asNumber(raw.members),
    rankName: String(raw.rank?.name ?? 'Unranked'),
    rankDivision: asNumber(raw.rank?.division),
    rankPosition: asNumber(raw.rank?.position),
    rankWins: asNumber(raw.rank?.wins),
    bestChain: asNumber(raw.best_chain),
    leaderId: asNumber(raw.leader_id),
    coLeaderId: asNumber(raw.co_leader_id),
    note: stripHtml(String(raw.note ?? '')),
  };
}

function normalizeMembers(rawMembers: Json[]): MemberInfo[] {
  return rawMembers.map((raw) => ({
    id: asNumber(raw.id),
    name: String(raw.name ?? `Player #${asNumber(raw.id)}`),
    position: String(raw.position ?? 'Member'),
    level: asNumber(raw.level),
    daysInFaction: asNumber(raw.days_in_faction),
    lastAction: {
      status: String(raw.last_action?.status ?? 'Offline'),
      timestamp: asNumber(raw.last_action?.timestamp),
      relative: String(raw.last_action?.relative ?? ''),
    },
    state: String(raw.status?.state ?? 'Okay'),
    statusDescription: String(raw.status?.description ?? 'Okay'),
    statusDetails: raw.status?.details == null ? '' : stripHtml(String(raw.status.details)),
    statusUntil: raw.status?.until == null ? null : asNumber(raw.status.until),
    isInOC: Boolean(raw.is_in_oc),
    isOnWall: Boolean(raw.is_on_wall),
    isRevivable: Boolean(raw.is_revivable),
    recentAttacks: 0,
    recentWins: 0,
  }));
}

function normalizeChain(raw: Json): ChainInfo {
  return {
    id: asNumber(raw.id),
    current: asNumber(raw.current),
    max: asNumber(raw.max),
    timeout: asNumber(raw.timeout),
    modifier: asNumber(raw.modifier, 1),
    start: asNumber(raw.start),
    end: asNumber(raw.end),
    cooldown: asNumber(raw.cooldown),
  };
}

function normalizeRankedWar(rawWars: Json[], factionId: number): RankedWarInfo | null {
  if (!rawWars.length) return null;
  const sorted = [...rawWars].sort((a, b) => asNumber(b.start) - asNumber(a.start));
  const active = sorted.find((war) => war.winner == null) ?? sorted[0];
  const factions: Json[] = Array.isArray(active.factions) ? active.factions : [];
  const ours = factions.find((f) => asNumber(f.id) === factionId) ?? factions[0];
  if (!ours) return null;
  const theirs = factions.find((f) => asNumber(f.id) !== asNumber(ours.id));

  return {
    id: active.id == null ? null : asNumber(active.id),
    start: asNumber(active.start),
    end: asNumber(active.end),
    target: asNumber(active.target),
    won: active.winner == null ? null : asNumber(active.winner) === factionId,
    opponent: theirs ? { id: asNumber(theirs.id), name: String(theirs.name ?? 'Unknown faction') } : null,
    ourScore: asNumber(ours.score),
    theirScore: asNumber(theirs?.score),
    mode: active.template?.mode ? String(active.template.mode) : null,
  };
}

const LOSS_RESULTS = new Set(['Lost', 'Stalemate', 'Escape', 'Timeout', 'Interrupted', 'None']);
const WIN_RESULTS = new Set(['Hospitalized', 'Mugged', 'Attacked', 'Arrested', 'Looted']);

function defeatedVerb(result: string): string {
  const map: Record<string, string> = {
    Hospitalized: 'hospitalized',
    Mugged: 'mugged',
    Attacked: 'attacked',
    Arrested: 'arrested',
    Looted: 'looted',
    Bounty: 'bountied',
    Special: 'defeated',
  };
  return map[result] ?? 'defeated';
}

function normalizeAttacks(rawAttacks: Json[], factionId: number, members: MemberInfo[]): ActivityItem[] {
  const memberNames = new Map(members.map((m) => [m.id, m.name]));
  const stats = new Map<number, { attacks: number; wins: number }>();
  const items: ActivityItem[] = [];

  for (const raw of rawAttacks) {
    const attacker = raw.attacker as Json | null;
    const defender = raw.defender as Json | null;
    if (!defender) continue;

    const attackerId = asNumber(attacker?.id);
    const defenderId = asNumber(defender.id);
    const attackerFactionId = attacker?.faction?.id == null ? null : asNumber(attacker.faction.id);
    const defenderFactionId = defender?.faction?.id == null ? null : asNumber(defender.faction.id);
    const outgoing = attackerFactionId === factionId && attackerId !== 0;
    const incoming = defenderFactionId === factionId && defenderId !== 0;
    if (!outgoing && !incoming) continue;

    const timestamp = asNumber(raw.ended) || asNumber(raw.started) || Math.floor(Date.now() / 1000);
    const result = String(raw.result ?? 'None');
    const gain = asNumber(raw.respect_gain);
    const loss = asNumber(raw.respect_loss);
    const ranked = Boolean(raw.is_ranked_war);
    const baseId = `atk-${raw.id ?? `${timestamp}-${attackerId}-${defenderId}`}`;

    if (outgoing) {
      const actorId = attackerId;
      const actorName = memberNames.get(actorId) ?? String(attacker?.name ?? `Player #${actorId}`);
      const opponentName = String(defender.name ?? `Player #${defenderId}`);
      const won = WIN_RESULTS.has(result);
      const lost = ['Lost', 'Escape', 'Timeout', 'Interrupted'].includes(result);

      let title: string;
      if (result === 'Hospitalized') title = `${actorName} hospitalized ${opponentName}`;
      else if (result === 'Mugged') title = `${actorName} mugged ${opponentName}`;
      else if (result === 'Attacked') title = `${actorName} attacked ${opponentName}`;
      else if (result === 'Arrested') title = `${actorName} got ${opponentName} arrested`;
      else if (result === 'Looted') title = `${actorName} looted ${opponentName}`;
      else if (result === 'Lost') title = `${actorName} lost an attack to ${opponentName}`;
      else if (result === 'Stalemate') title = `${actorName} traded hits with ${opponentName}`;
      else if (result === 'Assist') title = `${actorName} assisted an attack on ${opponentName}`;
      else title = `${actorName} attacked ${opponentName}`;

      const tag = ranked ? 'Ranked war' : result === 'Assist' ? 'Assist' : 'Open attack';
      const detail = gain > 0 ? `${tag} · +${gain.toFixed(2)} respect` : tag;

      const stat = stats.get(actorId) ?? { attacks: 0, wins: 0 };
      stat.attacks += 1;
      if (won) stat.wins += 1;
      stats.set(actorId, stat);

      items.push({
        id: baseId,
        kind: 'attack',
        tone: won ? 'win' : lost ? 'loss' : 'neutral',
        title,
        detail,
        timestamp,
        actorIds: [actorId],
        tag,
        respect: gain,
      });
    } else {
      const actorId = defenderId;
      const actorName = memberNames.get(actorId) ?? String(defender.name ?? `Player #${actorId}`);
      const opponentName = String(attacker?.name ?? `Player #${attackerId}`);
      const defended = LOSS_RESULTS.has(result);
      const cleanDefense = ['Lost', 'Escape', 'Timeout'].includes(result);
      const held = result === 'Stalemate';

      const title = cleanDefense
        ? `${actorName} defended against ${opponentName}`
        : held
          ? `${actorName} held off ${opponentName}`
          : `${actorName} was ${defeatedVerb(result)} by ${opponentName}`;

      items.push({
        id: baseId,
        kind: 'attack',
        tone: cleanDefense ? 'win' : held ? 'neutral' : 'loss',
        title,
        detail: loss > 0 ? `Defense · -${loss.toFixed(2)} respect` : 'Defense · no respect lost',
        timestamp,
        actorIds: [actorId],
        tag: 'Defense',
        respect: loss > 0 ? -loss : 0,
      });
    }
  }

  for (const member of members) {
    const stat = stats.get(member.id);
    member.recentAttacks = stat?.attacks ?? 0;
    member.recentWins = stat?.wins ?? 0;
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

function normalizeCrimes(rawCrimes: Json[], members: MemberInfo[]): ActivityItem[] {
  const memberNames = new Map(members.map((m) => [m.id, m.name]));
  const items: ActivityItem[] = [];

  for (const raw of rawCrimes) {
    if (raw.status !== 'Successful' && raw.status !== 'Failure') continue;
    const slots: Json[] = Array.isArray(raw.slots) ? raw.slots : [];
    const users = slots.map((slot) => slot.user).filter((user): user is Json => Boolean(user && user.id));
    const actorIds = [...new Set(users.map((user) => asNumber(user.id)).filter(Boolean))];
    const names = [...new Set(users.map((user) => memberNames.get(asNumber(user.id)) ?? String(user.name ?? `Player #${asNumber(user.id)}`)))];
    const successful = raw.status === 'Successful';
    const respect = successful ? asNumber(raw.rewards?.respect) : 0;
    const timestamp = asNumber(raw.executed_at) || asNumber(raw.ready_at) || asNumber(raw.created_at) || Math.floor(Date.now() / 1000);
    const crew = names.length
      ? `Crew: ${names.slice(0, 5).join(', ')}${names.length > 5 ? ` +${names.length - 5} more` : ''}`
      : 'No crew recorded';

    items.push({
      id: `crime-${raw.id ?? timestamp}`,
      kind: 'crime',
      tone: successful ? 'good' : 'loss',
      title: `${String(raw.name ?? 'Organized crime')} ${successful ? 'completed' : 'failed'}`,
      detail: `${crew}${successful && respect > 0 ? ` · +${respect} respect` : successful ? '' : ' · no reward'}`,
      timestamp,
      actorIds,
      tag: 'Organized crime',
      respect,
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

function inferNewsTag(text: string): string {
  if (/joined|left|promot|demot|kick|removed|roster|member/i.test(text)) return 'Membership';
  if (/deposit|armory|item|weapon|medical|medkit|morphine/i.test(text)) return 'Armory';
  if (/chain/i.test(text)) return 'Chain';
  if (/ranked war|\bwar\b/i.test(text)) return 'Ranked war';
  return 'Faction news';
}

function normalizeNews(rawNews: Json[], members: MemberInfo[]): ActivityItem[] {
  const items: ActivityItem[] = [];

  for (const raw of rawNews) {
    const text = stripHtml(String(raw.text ?? '')).slice(0, 260);
    if (!text) continue;
    const lower = text.toLowerCase();
    const actorIds = members.filter((m) => m.name.length > 2 && lower.includes(m.name.toLowerCase())).map((m) => m.id);
    const tag = inferNewsTag(text);
    const victory = /victory|won the war|war.*won|succeeded|successful/i.test(text);
    const positive = /joined|promoted|completed|deposit|added/i.test(text);
    const negative = /left|removed|kicked|demoted|failed|lost|disband/i.test(text);

    items.push({
      id: `news-${raw.id ?? raw.timestamp}`,
      kind: 'news',
      tone: victory ? 'win' : negative ? 'loss' : positive ? 'good' : 'neutral',
      title: text,
      detail: 'From the faction news feed',
      timestamp: asNumber(raw.timestamp) || Math.floor(Date.now() / 1000),
      actorIds,
      tag,
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

function warning(module: ModuleWarning['module'], error: unknown): ModuleWarning {
  return {
    module,
    message: error instanceof Error ? error.message : 'This module is not available with the current key.',
  };
}

/* ---------- Company ---------- */

const COMPANY_MODULE_LABELS: Record<CompanyWarningModule, string> = {
  profile: 'Company profile',
  employees: 'Employees and wages',
  incomechart: 'Daily income and profit',
  stock: 'Stock',
  applications: 'Applications',
  news: 'Company news',
};

export function companyModuleLabel(module: CompanyWarningModule): string {
  return COMPANY_MODULE_LABELS[module];
}

function companyWarning(module: CompanyWarningModule, error: unknown): CompanyWarning {
  const rawMessage = error instanceof Error ? error.message : 'This company module is not available.';
  const lower = rawMessage.toLowerCase();
  if (lower.includes('not in a company') || lower.includes('no company')) {
    return { module, message: 'This key is not in a company.' };
  }
  if (
    lower.includes('access') ||
    lower.includes('permission') ||
    lower.includes('blocked') ||
    lower.includes('role') ||
    lower.includes('relation') ||
    lower.includes('limited') ||
    lower.includes('director')
  ) {
    return { module, message: "Needs the company director's Limited Access key." };
  }
  return { module, message: rawMessage };
}

function normalizeCompanyEffectiveness(raw: unknown): CompanyEffectiveness | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Json;
  if (data.total === undefined) return null;
  return {
    workingStats: asNumber(data.working_stats),
    settledIn: asNumber(data.settled_in),
    book: asNumber(data.book),
    merits: asNumber(data.merits),
    directorEducation: asNumber(data.director_education),
    management: asNumber(data.management),
    wrongGender: asNumber(data.wrong_gender),
    addiction: asNumber(data.addiction),
    inactivity: asNumber(data.inactivity),
    total: asNumber(data.total),
  };
}

function normalizeCompanyEmployee(raw: Json): CompanyEmployeeInfo {
  const positionRaw = raw.position as Json | string | undefined;
  const statsRaw = raw.stats && typeof raw.stats === 'object' ? (raw.stats as Json) : null;
  const statusRaw = raw.status && typeof raw.status === 'object' ? (raw.status as Json) : {};
  return {
    id: asNumber(raw.id),
    name: String(raw.name ?? `Player #${asNumber(raw.id)}`),
    positionId: positionRaw && typeof positionRaw === 'object' ? asNumber(positionRaw.id) : 0,
    position:
      positionRaw && typeof positionRaw === 'object'
        ? String(positionRaw.name ?? 'Employee')
        : String(positionRaw ?? 'Employee'),
    daysInCompany: asNumber(raw.days_in_company),
    joinedAt: raw.joined_at == null ? null : asNumber(raw.joined_at),
    wage: raw.wage == null ? null : asNumber(raw.wage),
    value: raw.value == null ? null : asNumber(raw.value),
    stats: statsRaw
      ? {
          manualLabor: asNumber(statsRaw.manual_labor),
          intelligence: asNumber(statsRaw.intelligence),
          endurance: asNumber(statsRaw.endurance),
        }
      : null,
    effectiveness: normalizeCompanyEffectiveness(raw.effectiveness),
    lastAction: {
      status: String(raw.last_action?.status ?? 'Offline'),
      timestamp: asNumber(raw.last_action?.timestamp),
      relative: String(raw.last_action?.relative ?? ''),
    },
    state: String(statusRaw.state ?? 'Okay'),
    statusDescription: String(statusRaw.description ?? statusRaw.state ?? 'Okay'),
  };
}

function normalizeCompanyProfile(raw: Json): CompanyProfileInfo {
  const typeRaw = raw.type as Json | string | undefined;
  const upgradesRaw = (raw.upgrades && typeof raw.upgrades === 'object' ? raw.upgrades : {}) as Json;
  const hasManagement =
    raw.funds !== undefined || raw.popularity !== undefined || raw.advertisement_budget !== undefined;
  const management: CompanyManagement | null = hasManagement
    ? {
        funds: asNumber(raw.funds),
        popularity: asNumber(raw.popularity),
        efficiency: asNumber(raw.efficiency),
        environment: asNumber(raw.environment),
        trains: asNumber(raw.trains),
        adBudget: asNumber(raw.advertisement_budget),
        value: asNumber(raw.value),
        upgrades: {
          staffRoom: String(upgradesRaw.staff_room ?? 'Unknown'),
          storage: String(upgradesRaw.storage ?? 'Unknown'),
          storageCapacity: asNumber(upgradesRaw.storage_capacity),
        },
      }
    : null;

  return {
    id: asNumber(raw.id),
    name: String(raw.name ?? 'Unnamed company'),
    typeId: typeRaw && typeof typeRaw === 'object' ? asNumber(typeRaw.id) : 0,
    typeName:
      typeRaw && typeof typeRaw === 'object'
        ? String(typeRaw.name ?? 'Company')
        : String(typeRaw ?? 'Company'),
    rating: asNumber(raw.rating),
    daysOld: asNumber(raw.days_old),
    createdAt: asNumber(raw.created_at),
    director: {
      id: asNumber(raw.director?.id),
      name: String(raw.director?.name ?? 'Unknown director'),
    },
    employees: {
      hired: asNumber(raw.employees?.hired),
      capacity: asNumber(raw.employees?.capacity),
    },
    income: {
      daily: asNumber(raw.income?.daily),
      weekly: asNumber(raw.income?.weekly),
    },
    customers: {
      daily: asNumber(raw.customers?.daily),
      weekly: asNumber(raw.customers?.weekly),
    },
    applicationsAllowed: Boolean(raw.applications_allowed),
    management,
  };
}

function normalizeCompanyStock(raw: unknown): CompanyStockInfo[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const items = (raw as Json).stock;
  if (!Array.isArray(items)) return null;
  return items.map((item: Json) => {
    const id = asNumber(item.id);
    return {
      id,
      name: String(item.name ?? `Product #${id}`),
      cost: asNumber(item.cost),
      rrp: asNumber(item.rrp),
      price: asNumber(item.price),
      inStock: asNumber(item.in_stock),
      onOrder: asNumber(item.on_order),
      soldAmount: asNumber(item.sold_amount),
      soldWorth: asNumber(item.sold_worth),
    };
  });
}

function normalizeCompanyIncomeChart(raw: unknown, stock: CompanyStockInfo[] | null): CompanyIncomeChart | null {
  if (!raw || typeof raw !== 'object') return null;
  const chartRaw = (raw as Json).incomechart;
  if (!chartRaw || typeof chartRaw !== 'object' || !Array.isArray((chartRaw as Json).chart)) return null;
  const chart = chartRaw as Json;
  const stockById = new Map((stock ?? []).map((item) => [item.id, item]));
  let stockCostKnown = stock !== null;

  const days: CompanyIncomeDay[] = (chart.chart as Json[])
    .map((day) => {
      const items: CompanyIncomeStock[] = (Array.isArray(day.stock) ? (day.stock as Json[]) : []).map((entry) => {
        const id = asNumber(entry.id);
        const product = stockById.get(id);
        if (!product) stockCostKnown = false;
        return {
          id,
          name: product?.name ?? `Product #${id}`,
          amount: asNumber(entry.amount),
          income: asNumber(entry.income),
          unitCost: product ? product.cost : null,
        };
      });
      return {
        timestamp: asNumber(day.timestamp),
        income: asNumber(day.income),
        stock: items,
        stockCost: items.reduce((sum, item) => sum + item.amount * (item.unitCost ?? 0), 0),
      };
    })
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(-400);

  const totalsRaw = chart.totals && typeof chart.totals === 'object' ? (chart.totals as Json) : {};
  return {
    days,
    totals: {
      income: asNumber(totalsRaw.income),
      units: asNumber(totalsRaw.amount),
      stockCost: days.reduce((sum, day) => sum + day.stockCost, 0),
    },
    stockCostKnown,
  };
}

function normalizeCompanyApplications(raw: unknown): CompanyApplicationInfo[] {
  if (!raw || typeof raw !== 'object') return [];
  const items = (raw as Json).applications;
  if (!Array.isArray(items)) return [];
  return items.map((item: Json) => {
    const player = (item.player ?? {}) as Json;
    const stats = (player.stats ?? {}) as Json;
    return {
      player: {
        id: asNumber(player.id),
        name: String(player.name ?? `Player #${asNumber(player.id)}`),
        level: asNumber(player.level),
        stats: {
          manualLabor: asNumber(stats.manual_labor),
          intelligence: asNumber(stats.intelligence),
          endurance: asNumber(stats.endurance),
        },
      },
      message: item.message == null ? '' : stripHtml(String(item.message)),
      expiresAt: asNumber(item.expires_at),
      status: String(item.status ?? 'active'),
    };
  });
}

function normalizeCompanyNews(raw: unknown): CompanyNewsInfo[] {
  if (!raw || typeof raw !== 'object') return [];
  const items = (raw as Json).news;
  if (!Array.isArray(items)) return [];
  return (items as Json[])
    .map((item) => ({
      id: String(item.id ?? `company-news-${asNumber(item.timestamp)}`),
      text: stripHtml(String(item.text ?? '')).slice(0, 420),
      timestamp: asNumber(item.timestamp),
    }))
    .filter((item) => item.text.length > 0)
    .sort((a, b) => b.timestamp - a.timestamp);
}

async function fetchLiveCompany(apiKey: string): Promise<{ company: CompanyInfo | null; warnings: CompanyWarning[] }> {
  const [profileResult, employeesResult, incomeResult, stockResult, applicationsResult, newsResult] =
    await Promise.allSettled([
      tornGet('/company/profile', apiKey),
      tornGet('/company/employees', apiKey),
      tornGet('/company/incomechart', apiKey, { cat: 'full' }).catch(() =>
        tornGet('/company/incomechart', apiKey, { cat: 'month' }),
      ),
      tornGet('/company/stock', apiKey),
      tornGet('/company/applications', apiKey),
      tornGet('/company/news', apiKey, { cat: 'all', limit: 50, sort: 'DESC' }),
    ]);

  if (profileResult.status === 'rejected') {
    return { company: null, warnings: [companyWarning('profile', profileResult.reason)] };
  }

  try {
    const profileRaw = profileResult.value?.profile as Json | undefined;
    if (!profileRaw) {
      return {
        company: null,
        warnings: [{ module: 'profile', message: 'Torn returned no company details for this key.' }],
      };
    }

    const warnings: CompanyWarning[] = [];
    const profile = normalizeCompanyProfile(profileRaw);

    const employees =
      employeesResult.status === 'fulfilled'
        ? (Array.isArray(employeesResult.value?.employees) ? (employeesResult.value.employees as Json[]) : []).map(
            normalizeCompanyEmployee,
          )
        : [];
    if (employeesResult.status === 'rejected') warnings.push(companyWarning('employees', employeesResult.reason));

    const stock = stockResult.status === 'fulfilled' ? normalizeCompanyStock(stockResult.value) : null;
    if (stockResult.status === 'rejected') warnings.push(companyWarning('stock', stockResult.reason));

    const incomeChart =
      incomeResult.status === 'fulfilled' ? normalizeCompanyIncomeChart(incomeResult.value, stock) : null;
    if (incomeResult.status === 'rejected') warnings.push(companyWarning('incomechart', incomeResult.reason));

    const applications = applicationsResult.status === 'fulfilled' ? normalizeCompanyApplications(applicationsResult.value) : null;
    if (applicationsResult.status === 'rejected') warnings.push(companyWarning('applications', applicationsResult.reason));

    const news = newsResult.status === 'fulfilled' ? normalizeCompanyNews(newsResult.value) : null;
    if (newsResult.status === 'rejected') warnings.push(companyWarning('news', newsResult.reason));

    return {
      company: {
        profile,
        employees,
        incomeChart,
        stock,
        applications,
        news,
        hasManagement: profile.management !== null,
      },
      warnings,
    };
  } catch {
    return {
      company: null,
      warnings: [{ module: 'profile', message: 'Torn returned company data in an unexpected shape. Try again in a moment.' }],
    };
  }
}

/* ---------- Player (key owner) ---------- */

const PLAYER_MODULE_LABELS: Record<PlayerWarningModule, string> = {
  profile: 'Profile',
  money: 'Money and points',
  bars: 'Energy, nerve, happy and life',
  battlestats: 'Battle stats',
  personalstats: 'Personal stats',
  networth: 'Net worth',
  skills: 'Skills',
  workstats: 'Work stats',
  merits: 'Merits',
  cooldowns: 'Cooldowns',
  education: 'Education',
  job: 'Job',
  travel: 'Travel',
  notifications: 'Notifications',
  events: 'Events',
  log: 'Full logs',
  honors: 'Honors',
  medals: 'Medals',
};

export function playerModuleLabel(module: PlayerWarningModule): string {
  return PLAYER_MODULE_LABELS[module];
}

function playerWarning(module: PlayerWarningModule, error: unknown): PlayerWarning {
  const rawMessage = error instanceof Error ? error.message : 'This player section is not available.';
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('access') ||
    lower.includes('permission') ||
    lower.includes('blocked') ||
    lower.includes('role') ||
    lower.includes('selection')
  ) {
    if (module === 'log') {
      return { module, message: 'Logs need a Full Access key. Recent events above work with Limited Access.' };
    }
    return { module, message: 'This section needs a higher key access level.' };
  }
  return { module, message: rawMessage };
}

function textValue(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return fallback;
}

function enumText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const data = value as Json;
    return String(data.name ?? data.title ?? data.id ?? '');
  }
  return '';
}

function normalizePlayerProfile(raw: Json): PlayerProfileInfo {
  const statusRaw = (raw.status && typeof raw.status === 'object' ? raw.status : {}) as Json;
  const lifeRaw = (raw.life && typeof raw.life === 'object' ? raw.life : {}) as Json;
  const spouseRaw = raw.spouse && typeof raw.spouse === 'object' ? (raw.spouse as Json) : null;
  const propertyRaw = raw.property && typeof raw.property === 'object' ? (raw.property as Json) : null;

  return {
    id: asNumber(raw.id),
    name: String(raw.name ?? `Player #${asNumber(raw.id)}`),
    level: asNumber(raw.level),
    rank: enumText(raw.rank) || 'Unranked',
    title: enumText(raw.title),
    donatorStatus: raw.donator_status == null ? null : enumText(raw.donator_status) || null,
    age: asNumber(raw.age),
    signedUp: asNumber(raw.signed_up),
    factionId: raw.faction_id == null ? null : asNumber(raw.faction_id) || null,
    role: String(raw.role ?? 'Civilian'),
    gender: String(raw.gender ?? ''),
    property: propertyRaw ? String(propertyRaw.name ?? '') : textValue(raw.property),
    spouse: spouseRaw && spouseRaw.id
      ? { id: asNumber(spouseRaw.id), name: String(spouseRaw.name ?? `Player #${asNumber(spouseRaw.id)}`) }
      : null,
    awards: asNumber(raw.awards),
    friends: asNumber(raw.friends),
    enemies: asNumber(raw.enemies),
    forumPosts: asNumber(raw.forum_posts),
    karma: asNumber(raw.karma),
    revivable: Boolean(raw.revivable),
    status: {
      state: String(statusRaw.state ?? 'Okay'),
      description: String(statusRaw.description ?? statusRaw.state ?? 'Okay'),
      details: statusRaw.details == null ? '' : stripHtml(String(statusRaw.details)),
      until: statusRaw.until == null ? null : asNumber(statusRaw.until),
    },
    life: { current: asNumber(lifeRaw.current), maximum: asNumber(lifeRaw.maximum) },
    lastAction: {
      status: String(raw.last_action?.status ?? 'Offline'),
      timestamp: asNumber(raw.last_action?.timestamp),
      relative: String(raw.last_action?.relative ?? ''),
    },
  };
}

function normalizePlayerMoney(raw: Json | null): PlayerMoneyInfo | null {
  const money = raw?.money as Json | undefined;
  if (!money || typeof money !== 'object') return null;
  return {
    points: asNumber(money.points),
    wallet: asNumber(money.wallet),
    company: asNumber(money.company),
    vault: asNumber(money.vault),
    caymanBank: asNumber(money.cayman_bank),
    cityBank: asNumber(money.city_bank),
    faction: asNumber(money.faction),
    dailyNetworth: asNumber(money.daily_networth),
  };
}

function normalizePlayerBar(raw: unknown): PlayerBarInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Json;
  if (data.current === undefined && data.maximum === undefined) return null;
  return {
    current: asNumber(data.current),
    maximum: asNumber(data.maximum),
    increment: asNumber(data.increment),
    interval: asNumber(data.interval),
    tickTime: asNumber(data.tick_time),
    fullTime: asNumber(data.full_time),
  };
}

function normalizePlayerBars(raw: Json | null): PlayerBarsInfo | null {
  const bars = raw?.bars as Json | undefined;
  if (!bars || typeof bars !== 'object') return null;
  const chainRaw = bars.chain;
  return {
    energy: normalizePlayerBar(bars.energy),
    nerve: normalizePlayerBar(bars.nerve),
    happy: normalizePlayerBar(bars.happy),
    life: normalizePlayerBar(bars.life),
    chain: chainRaw && typeof chainRaw === 'object' ? asNumber((chainRaw as Json).current) : asNumber(chainRaw),
  };
}

function normalizePlayerBattleStat(raw: unknown): PlayerBattleStat {
  const data = raw && typeof raw === 'object' ? (raw as Json) : {};
  const modifiers: PlayerBattleStatModifier[] = (Array.isArray(data.modifiers) ? (data.modifiers as Json[]) : []).map(
    (item) => ({
      effect: String(item.effect ?? item.title ?? 'Modifier'),
      value: asNumber(item.value),
      type: String(item.type ?? ''),
    }),
  );
  return { value: asNumber(data.value), modifier: asNumber(data.modifier), modifiers };
}

function normalizePlayerBattleStats(raw: Json | null): PlayerBattleStatsInfo | null {
  const stats = raw?.battlestats as Json | undefined;
  if (!stats || typeof stats !== 'object') return null;
  const strength = normalizePlayerBattleStat(stats.strength);
  const defense = normalizePlayerBattleStat(stats.defense);
  const speed = normalizePlayerBattleStat(stats.speed);
  const dexterity = normalizePlayerBattleStat(stats.dexterity);
  return {
    strength,
    defense,
    speed,
    dexterity,
    total:
      asNumber(stats.total) || strength.value + defense.value + speed.value + dexterity.value,
  };
}

function flattenPlayerEntries(value: unknown, prefix: string, out: PlayerStatEntry[], depth = 0): void {
  if (value === null || value === undefined) return;
  if (typeof value === 'number' || typeof value === 'string') {
    if (prefix) out.push({ key: prefix, value });
    return;
  }
  if (typeof value === 'boolean') {
    if (prefix) out.push({ key: prefix, value: value ? 1 : 0 });
    return;
  }
  if (typeof value === 'object' && depth < 4) {
    for (const [key, inner] of Object.entries(value as Json)) {
      flattenPlayerEntries(inner, prefix ? `${prefix}.${key}` : key, out, depth + 1);
    }
  }
}

function normalizePlayerPersonalStats(raw: Json | null): PlayerPersonalStatsInfo | null {
  const stats = raw?.personalstats;
  if (!stats || typeof stats !== 'object') return null;
  const categories: PlayerStatCategory[] = [];
  const flat: PlayerStatEntry[] = [];

  for (const [catId, catValue] of Object.entries(stats as Json)) {
    if (catValue && typeof catValue === 'object' && !Array.isArray(catValue)) {
      const entries: PlayerStatEntry[] = [];
      flattenPlayerEntries(catValue, '', entries, 1);
      if (entries.length > 0) categories.push({ id: catId, entries });
    } else if (typeof catValue === 'number' || typeof catValue === 'string') {
      flat.push({ key: catId, value: catValue });
    }
  }
  if (flat.length > 0) categories.push({ id: 'other', entries: flat });
  return categories.length > 0 ? { categories } : null;
}

function normalizePlayerNetworth(raw: Json | null): PlayerNetworthInfo | null {
  const networth = raw?.networth as Json | undefined;
  if (!networth || typeof networth !== 'object') return null;
  const group = (value: unknown): PlayerStatEntry[] => {
    const entries: PlayerStatEntry[] = [];
    if (value && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value as Json)) {
        if (typeof inner === 'number') entries.push({ key, value: inner });
      }
    }
    return entries;
  };
  return {
    total: asNumber(networth.total),
    points: asNumber(networth.points),
    timestamp: asNumber(networth.timestamp),
    money: group(networth.money),
    items: group(networth.items),
    assets: group(networth.assets),
  };
}

function normalizePlayerSkills(raw: Json | null): PlayerSkillInfo[] | null {
  const skills = raw?.skills;
  if (!Array.isArray(skills)) return null;
  return (skills as Json[]).map((skill) => {
    const slug = String(skill.slug ?? '');
    const fallbackName = slug
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
    return {
      slug,
      name: String(skill.name ?? fallbackName ?? 'Skill'),
      level: asNumber(skill.level),
    };
  });
}

function normalizePlayerWorkStats(raw: Json | null): PlayerWorkStatsInfo | null {
  const stats = raw?.workstats as Json | undefined;
  if (!stats || typeof stats !== 'object') return null;
  const manualLabor = asNumber(stats.manual_labor);
  const intelligence = asNumber(stats.intelligence);
  const endurance = asNumber(stats.endurance);
  return {
    manualLabor,
    intelligence,
    endurance,
    total: asNumber(stats.total) || manualLabor + intelligence + endurance,
  };
}

function normalizePlayerMerits(raw: Json | null): PlayerMeritsInfo | null {
  const merits = raw?.merits as Json | undefined;
  if (!merits || typeof merits !== 'object') return null;
  const upgrades: PlayerMeritsInfo['upgrades'] = (Array.isArray(merits.upgrades) ? (merits.upgrades as Json[]) : [])
    .map((upgrade) => ({ id: asNumber(upgrade.id), level: asNumber(upgrade.level) }))
    .filter((upgrade) => upgrade.id > 0);
  return {
    available: asNumber(merits.available),
    used: asNumber(merits.used),
    medals: asNumber(merits.medals),
    honors: asNumber(merits.honors),
    upgrades,
  };
}

function normalizePlayerCooldowns(raw: Json | null): PlayerCooldownsInfo | null {
  const cooldowns = raw?.cooldowns as Json | undefined;
  if (!cooldowns || typeof cooldowns !== 'object') return null;
  return {
    drug: asNumber(cooldowns.drug),
    medical: asNumber(cooldowns.medical),
    booster: asNumber(cooldowns.booster),
  };
}

function normalizePlayerEducation(raw: Json | null, names: Record<string, string>): PlayerEducationInfo | null {
  const education = raw?.education as Json | undefined;
  if (!education || typeof education !== 'object') return null;
  const complete = (Array.isArray(education.complete) ? (education.complete as unknown[]) : [])
    .map((id) => asNumber(id))
    .filter((id) => id > 0);
  const currentRaw = education.current && typeof education.current === 'object' ? (education.current as Json) : null;
  return {
    complete,
    current: currentRaw && currentRaw.id != null ? { id: asNumber(currentRaw.id), until: asNumber(currentRaw.until) } : null,
    names,
  };
}

function normalizePlayerJob(raw: Json | null): PlayerJobInfo | null {
  const job = raw?.job;
  if (!job || typeof job !== 'object') return null;
  const data = job as Json;
  if (data.type === 'company') {
    return {
      kind: 'company',
      name: String(data.name ?? 'Unnamed company'),
      position: String(data.position ?? 'Employee'),
      companyId: asNumber(data.id) || null,
      rating: asNumber(data.rating),
      daysInCompany: asNumber(data.days_in_company),
    };
  }
  return {
    kind: 'job',
    name: String(data.name ?? 'Unemployed'),
    position: String(data.position ?? ''),
    companyId: null,
    rating: null,
    daysInCompany: null,
  };
}

function normalizePlayerTravel(raw: Json | null): PlayerTravelInfo | null {
  const travel = raw?.travel as Json | undefined;
  if (!travel || typeof travel !== 'object') return null;
  const optionalNumber = (value: unknown): number | null => (value == null ? null : asNumber(value) || null);
  return {
    destination: String(travel.destination ?? 'None'),
    method: travel.method == null ? null : enumText(travel.method) || null,
    departedAt: optionalNumber(travel.departed_at),
    arrivalAt: optionalNumber(travel.arrival_at),
    timeLeft: asNumber(travel.time_left),
  };
}

function normalizePlayerNotifications(raw: Json | null): PlayerNotificationsInfo | null {
  const notifications = raw?.notifications as Json | undefined;
  if (!notifications || typeof notifications !== 'object') return null;
  return {
    messages: asNumber(notifications.messages),
    events: asNumber(notifications.events),
    awards: asNumber(notifications.awards),
    competition: asNumber(notifications.competition),
  };
}

function normalizePlayerEvents(raw: Json | null): PlayerEventInfo[] | null {
  const events = raw?.events;
  if (!Array.isArray(events)) return null;
  return (events as Json[])
    .map((item) => ({
      id: String(item.id ?? `event-${asNumber(item.timestamp)}`),
      timestamp: asNumber(item.timestamp),
      event: stripHtml(String(item.event ?? '')).slice(0, 420),
    }))
    .filter((item) => item.event.length > 0)
    .sort((a, b) => b.timestamp - a.timestamp);
}

function normalizePlayerLogs(raw: Json | null): PlayerLogInfo[] | null {
  const logs = raw?.log;
  if (!Array.isArray(logs)) return null;
  return (logs as Json[])
    .map((item) => {
      const details = (item.details && typeof item.details === 'object' ? item.details : {}) as Json;
      const dataRaw = (item.data && typeof item.data === 'object' ? item.data : {}) as Json;
      const data: Record<string, string> = {};
      for (const [key, value] of Object.entries(dataRaw)) {
        if (value === null || value === undefined) continue;
        data[key] = stripHtml(String(value)).slice(0, 160);
      }
      return {
        id: asNumber(typeof item.id === 'object' && item.id ? (item.id as Json).id ?? item.id : item.id),
        timestamp: asNumber(item.timestamp),
        title: stripHtml(String(details.title ?? 'Log entry')).slice(0, 300),
        category: stripHtml(String(details.category ?? 'Other')).slice(0, 80),
        data,
      };
    })
    .filter((item) => item.title.length > 0)
    .sort((a, b) => b.timestamp - a.timestamp);
}

interface AwardLookup {
  name: string;
  description: string;
}

const LOOKUP_TTL_MS = 12 * 60 * 60 * 1000;
const honorLookupCache: { expiresAt: number; map: Record<string, AwardLookup> } = { expiresAt: 0, map: {} };
const medalLookupCache: { expiresAt: number; map: Record<string, AwardLookup> } = { expiresAt: 0, map: {} };
const courseLookupCache: { expiresAt: number; map: Record<string, string> } = { expiresAt: 0, map: {} };

async function honorLookup(apiKey: string): Promise<Record<string, AwardLookup>> {
  if (Date.now() < honorLookupCache.expiresAt) return honorLookupCache.map;
  const data = await tornGet('/torn/honors', apiKey);
  const list: Json[] = Array.isArray(data?.honors) ? data.honors : [];
  const map: Record<string, AwardLookup> = {};
  for (const item of list) {
    const id = asNumber(item.id);
    if (id > 0) {
      map[String(id)] = {
        name: String(item.name ?? `Honor #${id}`),
        description: stripHtml(String(item.description ?? '')),
      };
    }
  }
  if (list.length > 0) {
    honorLookupCache.map = map;
    honorLookupCache.expiresAt = Date.now() + LOOKUP_TTL_MS;
  }
  return map;
}

async function medalLookup(apiKey: string): Promise<Record<string, AwardLookup>> {
  if (Date.now() < medalLookupCache.expiresAt) return medalLookupCache.map;
  const data = await tornGet('/torn/medals', apiKey);
  const list: Json[] = Array.isArray(data?.medals) ? data.medals : [];
  const map: Record<string, AwardLookup> = {};
  for (const item of list) {
    const id = asNumber(item.id);
    if (id > 0) {
      map[String(id)] = {
        name: String(item.name ?? `Medal #${id}`),
        description: stripHtml(String(item.description ?? '')),
      };
    }
  }
  if (list.length > 0) {
    medalLookupCache.map = map;
    medalLookupCache.expiresAt = Date.now() + LOOKUP_TTL_MS;
  }
  return map;
}

async function courseLookup(apiKey: string): Promise<Record<string, string>> {
  if (Date.now() < courseLookupCache.expiresAt) return courseLookupCache.map;
  const data = await tornGet('/torn/education', apiKey);
  const list: Json[] = Array.isArray(data?.education) ? data.education : [];
  const map: Record<string, string> = {};
  for (const item of list) {
    const id = asNumber(item.id);
    if (id > 0) map[String(id)] = String(item.name ?? `Course #${id}`);
  }
  if (list.length > 0) {
    courseLookupCache.map = map;
    courseLookupCache.expiresAt = Date.now() + LOOKUP_TTL_MS;
  }
  return map;
}

function normalizePlayerAwards(
  raw: Json | null,
  field: 'honors' | 'medals',
  lookup: Record<string, AwardLookup>,
  fallback: string,
): PlayerAwardInfo[] | null {
  const list = raw?.[field];
  if (!Array.isArray(list)) return null;
  return (list as Json[])
    .map((item) => {
      const id = asNumber(item.id);
      const known = lookup[String(id)];
      return {
        id,
        name: known?.name ?? `${fallback} #${id}`,
        description: known?.description ?? '',
        timestamp: asNumber(item.timestamp),
      };
    })
    .filter((item) => item.id > 0)
    .sort((a, b) => b.timestamp - a.timestamp);
}

function fulfilled<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === 'fulfilled' ? result.value : null;
}

async function fetchLivePlayer(
  apiKey: string,
  profilePromise?: Promise<Json>,
): Promise<{ player: PlayerInfo | null; warnings: PlayerWarning[] }> {
  const profileRequest = profilePromise ?? tornGet('/user/profile', apiKey);

  const [
    profileResult,
    moneyResult,
    barsResult,
    battleResult,
    statsResult,
    networthResult,
    skillsResult,
    workResult,
    meritsResult,
    cooldownsResult,
    educationResult,
    jobResult,
    travelResult,
    notificationsResult,
    eventsResult,
    logResult,
    honorsResult,
    medalsResult,
    honorLookupResult,
    medalLookupResult,
    courseLookupResult,
  ] = await Promise.allSettled([
    profileRequest,
    tornGet('/user/money', apiKey),
    tornGet('/user/bars', apiKey),
    tornGet('/user/battlestats', apiKey),
    tornGet('/user/personalstats', apiKey, { cat: 'all' }),
    tornGet('/user/networth', apiKey),
    tornGet('/user/skills', apiKey),
    tornGet('/user/workstats', apiKey),
    tornGet('/user/merits', apiKey),
    tornGet('/user/cooldowns', apiKey),
    tornGet('/user/education', apiKey),
    tornGet('/user/job', apiKey),
    tornGet('/user/travel', apiKey),
    tornGet('/user/notifications', apiKey),
    tornGet('/user/events', apiKey, { limit: 50 }),
    tornGet('/user/log', apiKey, { limit: 50 }),
    tornGet('/user/honors', apiKey),
    tornGet('/user/medals', apiKey),
    honorLookup(apiKey).catch(() => ({}) as Record<string, AwardLookup>),
    medalLookup(apiKey).catch(() => ({}) as Record<string, AwardLookup>),
    courseLookup(apiKey).catch(() => ({}) as Record<string, string>),
  ]);

  const profileRaw = profileResult.status === 'fulfilled' ? (profileResult.value?.profile as Json | undefined) : undefined;
  if (!profileRaw) {
    const reason = profileResult.status === 'rejected' ? profileResult.reason : 'Torn returned no profile for this key.';
    return { player: null, warnings: [playerWarning('profile', reason)] };
  }

  try {
    const warnings: PlayerWarning[] = [];
    const profile = normalizePlayerProfile(profileRaw);

    const money = normalizePlayerMoney(fulfilled(moneyResult));
    if (moneyResult.status === 'rejected') warnings.push(playerWarning('money', moneyResult.reason));

    const bars = normalizePlayerBars(fulfilled(barsResult));
    if (barsResult.status === 'rejected') warnings.push(playerWarning('bars', barsResult.reason));

    const battleStats = normalizePlayerBattleStats(fulfilled(battleResult));
    if (battleResult.status === 'rejected') warnings.push(playerWarning('battlestats', battleResult.reason));

    const personalStats = normalizePlayerPersonalStats(fulfilled(statsResult));
    if (statsResult.status === 'rejected') warnings.push(playerWarning('personalstats', statsResult.reason));

    const networth = normalizePlayerNetworth(fulfilled(networthResult));
    if (networthResult.status === 'rejected') warnings.push(playerWarning('networth', networthResult.reason));

    const skills = normalizePlayerSkills(fulfilled(skillsResult));
    if (skillsResult.status === 'rejected') warnings.push(playerWarning('skills', skillsResult.reason));

    const workStats = normalizePlayerWorkStats(fulfilled(workResult));
    if (workResult.status === 'rejected') warnings.push(playerWarning('workstats', workResult.reason));

    const merits = normalizePlayerMerits(fulfilled(meritsResult));
    if (meritsResult.status === 'rejected') warnings.push(playerWarning('merits', meritsResult.reason));

    const cooldowns = normalizePlayerCooldowns(fulfilled(cooldownsResult));
    if (cooldownsResult.status === 'rejected') warnings.push(playerWarning('cooldowns', cooldownsResult.reason));

    const education = normalizePlayerEducation(fulfilled(educationResult), fulfilled(courseLookupResult) ?? {});
    if (educationResult.status === 'rejected') warnings.push(playerWarning('education', educationResult.reason));

    const job = normalizePlayerJob(fulfilled(jobResult));
    if (jobResult.status === 'rejected') warnings.push(playerWarning('job', jobResult.reason));

    const travel = normalizePlayerTravel(fulfilled(travelResult));
    if (travelResult.status === 'rejected') warnings.push(playerWarning('travel', travelResult.reason));

    const notifications = normalizePlayerNotifications(fulfilled(notificationsResult));
    if (notificationsResult.status === 'rejected') warnings.push(playerWarning('notifications', notificationsResult.reason));

    const events = normalizePlayerEvents(fulfilled(eventsResult));
    if (eventsResult.status === 'rejected') warnings.push(playerWarning('events', eventsResult.reason));

    const logs = normalizePlayerLogs(fulfilled(logResult));
    if (logResult.status === 'rejected') warnings.push(playerWarning('log', logResult.reason));

    const honors = normalizePlayerAwards(
      fulfilled(honorsResult),
      'honors',
      fulfilled(honorLookupResult) ?? {},
      'Honor',
    );
    if (honorsResult.status === 'rejected') warnings.push(playerWarning('honors', honorsResult.reason));

    const medals = normalizePlayerAwards(
      fulfilled(medalsResult),
      'medals',
      fulfilled(medalLookupResult) ?? {},
      'Medal',
    );
    if (medalsResult.status === 'rejected') warnings.push(playerWarning('medals', medalsResult.reason));

    return {
      player: {
        profile,
        money,
        bars,
        battleStats,
        personalStats,
        networth,
        skills,
        workStats,
        merits,
        cooldowns,
        education,
        job,
        travel,
        notifications,
        events,
        logs,
        honors,
        medals,
      },
      warnings,
    };
  } catch {
    return {
      player: null,
      warnings: [{ module: 'profile', message: 'Torn returned player data in an unexpected shape. Try again in a moment.' }],
    };
  }
}

/* ---------- Merits, honors and medals ---------- */

// Display categories, in the order that the Merits page shows them.
const HONOR_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'attacking', label: 'Attacking' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'camo', label: 'Camo' },
  { id: 'crimes', label: 'Crimes' },
  { id: 'jail', label: 'Jail' },
  { id: 'hospital', label: 'Hospital' },
  { id: 'drugs', label: 'Drugs' },
  { id: 'items', label: 'Items' },
  { id: 'travel', label: 'Travel' },
  { id: 'gym', label: 'Gym' },
  { id: 'education', label: 'Education' },
  { id: 'money', label: 'Money' },
  { id: 'casino', label: 'Casino' },
  { id: 'missions', label: 'Missions' },
  { id: 'competitions', label: 'Competitions' },
  { id: 'commitment', label: 'Commitment' },
  { id: 'level', label: 'Level' },
  { id: 'misc', label: 'Miscellaneous' },
];

// Medals use their own type names. They share the honor category chips.
const MEDAL_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'general', label: 'Miscellaneous' },
  { id: 'attacking', label: 'Attacking' },
  { id: 'crimes', label: 'Crimes' },
  { id: 'commitment', label: 'Commitment' },
  { id: 'rank', label: 'Level' },
  { id: 'level', label: 'Level' },
  { id: 'networth', label: 'Money' },
];

const HONOR_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  HONOR_CATEGORIES.map((category) => [category.id, category.label]),
);
const MEDAL_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  MEDAL_CATEGORIES.map((category) => [category.id, category.label]),
);

interface AwardCatalogEntry {
  id: number;
  name: string;
  description: string;
  category: string;
  rarity: string;
  circulation: number | null;
}

const awardCatalogCache: { expiresAt: number; honors: AwardCatalogEntry[]; medals: AwardCatalogEntry[] } = {
  expiresAt: 0,
  honors: [],
  medals: [],
};

function catalogEntry(raw: Json, category: string, fallbackPrefix: string): AwardCatalogEntry | null {
  const id = asNumber(raw.id);
  if (id <= 0) return null;
  const circulationRaw = raw.circulation;
  const circulation =
    circulationRaw === null || circulationRaw === undefined || !Number.isFinite(Number(circulationRaw))
      ? null
      : asNumber(circulationRaw);
  return {
    id,
    name: stripHtml(String(raw.name ?? `${fallbackPrefix} #${id}`)),
    description: stripHtml(String(raw.description ?? '')),
    category,
    rarity: String(raw.rarity ?? 'Unknown') || 'Unknown',
    circulation,
  };
}

// The full honor and medal lists change rarely, so keep them for twelve hours.
async function fetchAwardCatalog(apiKey: string): Promise<{ honors: AwardCatalogEntry[]; medals: AwardCatalogEntry[] }> {
  if (Date.now() < awardCatalogCache.expiresAt && awardCatalogCache.honors.length > 0) {
    return awardCatalogCache;
  }

  const honors: AwardCatalogEntry[] = [];
  const seenHonors = new Set<number>();
  let pageSize = 0;
  for (let offset = 0, page = 0; page < 25; page += 1) {
    const data = await tornGet('/torn/honors', apiKey, { limit: 200, offset });
    const list: Json[] = Array.isArray(data?.honors) ? data.honors : [];
    if (page === 0) pageSize = list.length;
    for (const item of list) {
      const typeTitle = String(item.type?.title ?? '');
      const typeId = asNumber(item.type?.id);
      // Type 1 honors are the free country flag bars. They have no rarity or holder count.
      if (typeTitle === 'default' || typeId === 1) continue;
      const entry = catalogEntry(item, HONOR_CATEGORY_LABEL[typeTitle] ?? 'Miscellaneous', 'Honor');
      if (!entry || seenHonors.has(entry.id)) continue;
      seenHonors.add(entry.id);
      honors.push(entry);
    }
    offset += list.length;
    if (list.length === 0 || list.length < pageSize) break;
  }

  const medalData = await tornGet('/torn/medals', apiKey);
  const medalList: Json[] = Array.isArray(medalData?.medals) ? medalData.medals : [];
  const medals: AwardCatalogEntry[] = [];
  for (const item of medalList) {
    const typeTitle = String(item.type?.title ?? '');
    const entry = catalogEntry(item, MEDAL_CATEGORY_LABEL[typeTitle] ?? 'Miscellaneous', 'Medal');
    if (entry) medals.push(entry);
  }

  if (honors.length > 0 && medals.length > 0) {
    awardCatalogCache.honors = honors;
    awardCatalogCache.medals = medals;
    awardCatalogCache.expiresAt = Date.now() + LOOKUP_TTL_MS;
  }
  return { honors, medals };
}

// One merits load reads about thirty Torn selections, so hold the result for three minutes.
const MERITS_TTL_MS = 3 * 60 * 1000;
const MERITS_CACHE_MAX = 40;
const meritsCache = new Map<string, { expiresAt: number; info: MeritsInfo }>();
const meritsInFlight = new Map<string, Promise<MeritsInfo>>();

export async function fetchLiveMerits(apiKey: string): Promise<MeritsInfo> {
  const key = createHash('sha256').update(`merits:${apiKey}`).digest('hex');
  const cached = meritsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.info;

  const pending = meritsInFlight.get(key);
  if (pending) return pending;

  const request = fetchLiveMeritsFromTorn(apiKey)
    .then((info) => {
      const now = Date.now();
      for (const [itemKey, item] of meritsCache) {
        if (item.expiresAt <= now) meritsCache.delete(itemKey);
      }
      while (meritsCache.size >= MERITS_CACHE_MAX) {
        const oldest = meritsCache.keys().next().value;
        if (oldest === undefined) break;
        meritsCache.delete(oldest);
      }
      meritsCache.set(key, { expiresAt: now + MERITS_TTL_MS, info });
      return info;
    })
    .finally(() => {
      meritsInFlight.delete(key);
    });

  meritsInFlight.set(key, request);
  return request;
}

function meritErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Torn did not answer. Try again in a moment.';
}

async function fetchLiveMeritsFromTorn(apiKey: string): Promise<MeritsInfo> {
  const [catalogResult, ...settled] = await Promise.allSettled([
    fetchAwardCatalog(apiKey),
    tornGet('/user/honors', apiKey),
    tornGet('/user/medals', apiKey),
    tornGet('/user/merits', apiKey),
    ...HONOR_CATEGORIES.map((category) => tornGet('/user/honors', apiKey, { cat: category.id })),
    ...MEDAL_CATEGORIES.map((category) => tornGet('/user/medals', apiKey, { cat: category.id })),
  ]);
  const [earnedHonorsResult, earnedMedalsResult, pointsResult, ...detailResults] = settled;

  // A rejected key must surface as 401 so the app can drop it, as with snapshots.
  for (const result of [catalogResult, ...settled]) {
    if (result.status === 'rejected' && result.reason instanceof TornProxyError && result.reason.status === 401) {
      throw result.reason;
    }
  }

  const warnings: string[] = [];
  const awards = new Map<string, MeritAward>();
  const catalog = catalogResult.status === 'fulfilled' ? catalogResult.value : null;
  if (catalogResult.status === 'rejected') {
    warnings.push(`Award details could not load: ${meritErrorMessage(catalogResult.reason)}`);
  }

  for (const entry of catalog?.honors ?? []) {
    awards.set(`honor:${entry.id}`, { kind: 'honor', ...entry, earned: false, earnedAt: null, progress: null });
  }
  for (const entry of catalog?.medals ?? []) {
    awards.set(`medal:${entry.id}`, { kind: 'medal', ...entry, earned: false, earnedAt: null, progress: null });
  }

  const markEarned = (kind: MeritAwardKind, list: Json[]) => {
    for (const raw of list) {
      const id = asNumber(raw.id);
      if (id <= 0) continue;
      const key = `${kind}:${id}`;
      let award = awards.get(key);
      if (!award) {
        award = {
          kind,
          id,
          name: `${kind === 'honor' ? 'Honor' : 'Medal'} #${id}`,
          description: '',
          category: 'Miscellaneous',
          rarity: 'Unknown',
          circulation: null,
          earned: false,
          earnedAt: null,
          progress: null,
        };
        awards.set(key, award);
      }
      award.earned = true;
      const stamp = asNumber(raw.timestamp);
      if (stamp > 0) award.earnedAt = stamp;
    }
  };

  if (earnedHonorsResult.status === 'fulfilled') {
    markEarned('honor', Array.isArray(earnedHonorsResult.value?.honors) ? earnedHonorsResult.value.honors : []);
  } else {
    warnings.push(`Earned honors could not load: ${meritErrorMessage(earnedHonorsResult.reason)}`);
  }
  if (earnedMedalsResult.status === 'fulfilled') {
    markEarned('medal', Array.isArray(earnedMedalsResult.value?.medals) ? earnedMedalsResult.value.medals : []);
  } else {
    warnings.push(`Earned medals could not load: ${meritErrorMessage(earnedMedalsResult.reason)}`);
  }

  const applyDetailed = (
    kind: MeritAwardKind,
    categories: Array<{ id: string; label: string }>,
    results: PromiseSettledResult<Json>[],
    failMessage: (count: number, message: string) => string,
  ) => {
    let failed = 0;
    let firstError = '';
    const field = kind === 'honor' ? 'honors' : 'medals';
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        failed += 1;
        if (!firstError) firstError = meritErrorMessage(result.reason);
        return;
      }
      const list: Json[] = Array.isArray(result.value?.[field]) ? result.value[field] : [];
      for (const raw of list) {
        const id = asNumber(raw.id);
        if (id <= 0) continue;
        const key = `${kind}:${id}`;
        let award = awards.get(key);
        if (!award) {
          award = {
            kind,
            id,
            name: stripHtml(String(raw.name ?? `${kind === 'honor' ? 'Honor' : 'Medal'} #${id}`)),
            description: stripHtml(String(raw.description ?? '')),
            category: categories[index].label,
            rarity: 'Unknown',
            circulation: null,
            earned: false,
            earnedAt: null,
            progress: null,
          };
          awards.set(key, award);
        }
        if (Boolean(raw.is_unlocked)) {
          award.earned = true;
          const stamp = asNumber(raw.timestamp);
          if (stamp > 0) award.earnedAt = stamp;
        }
        const progress = raw.progress;
        if (progress && typeof progress === 'object') {
          const current = asNumber(progress.current);
          const target = asNumber(progress.target);
          if (target > 0) award.progress = { current: Math.max(0, current), target };
        }
      }
    });
    if (failed > 0) warnings.push(failMessage(failed, firstError));
  };

  applyDetailed(
    'honor',
    HONOR_CATEGORIES,
    detailResults.slice(0, HONOR_CATEGORIES.length) as PromiseSettledResult<Json>[],
    (count, message) =>
      count === HONOR_CATEGORIES.length
        ? `Honor progress could not load: ${message}`
        : `Honor progress could not load for ${count} categories.`,
  );
  applyDetailed(
    'medal',
    MEDAL_CATEGORIES,
    detailResults.slice(HONOR_CATEGORIES.length) as PromiseSettledResult<Json>[],
    (count, message) =>
      count === MEDAL_CATEGORIES.length
        ? `Medal progress could not load: ${message}`
        : `Medal progress could not load for ${count} categories.`,
  );

  const points =
    pointsResult.status === 'fulfilled' && pointsResult.value?.merits
      ? {
          available: asNumber(pointsResult.value.merits.available),
          used: asNumber(pointsResult.value.merits.used),
        }
      : null;
  if (pointsResult.status === 'rejected') {
    warnings.push(`Merit points could not load: ${meritErrorMessage(pointsResult.reason)}`);
  }

  const list = [...awards.values()].sort(
    (a, b) => a.kind.localeCompare(b.kind) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  );
  const honorList = list.filter((award) => award.kind === 'honor');
  const medalList = list.filter((award) => award.kind === 'medal');
  const honorsEarned = honorList.filter((award) => award.earned).length;
  const medalsEarned = medalList.filter((award) => award.earned).length;
  const awardsEarned = honorsEarned + medalsEarned;
  const awardsTotal = list.length;

  return {
    source: 'live',
    fetchedAt: Date.now(),
    awards: list,
    totals: {
      awardsEarned,
      awardsTotal,
      honorsEarned,
      honorsTotal: honorList.length,
      medalsEarned,
      medalsTotal: medalList.length,
      meritsToEarn: Math.max(0, awardsTotal - awardsEarned),
    },
    points,
    warnings,
  };
}

/* ---------- All Torn API v2 selections ---------- */

const API_ENTRY_BY_ID = new Map(API_CATALOG.map((entry) => [entry.id, entry]));
const API_DATA_TTL_MS = 60_000;
const API_DATA_CACHE_MAX = 60;
const API_DATA_MAX_BYTES = 1_500_000;
const apiDataCache = new Map<string, { expiresAt: number; result: ApiDataResult }>();
const apiDataInFlight = new Map<string, Promise<ApiDataResult>>();

function apiDataCacheKey(apiKey: string, id: string, choice: string): string {
  return createHash('sha256').update(`${apiKey}:${id}:${choice}`).digest('hex');
}

function apiAccessError(entry: ApiCatalogEntry, error: unknown): string {
  const raw = error instanceof Error ? error.message : 'This selection could not be loaded.';
  const lower = raw.toLowerCase();
  if (
    lower.includes('access') ||
    lower.includes('permission') ||
    lower.includes('blocked') ||
    lower.includes('role') ||
    lower.includes('selection')
  ) {
    if (entry.access === 'Full') return 'This selection needs a Full Access key from the key owner.';
    return `This selection needs ${entry.access} Access (and the right faction role, for faction data). Check the key access level.`;
  }
  return raw;
}

async function runApiSelection(
  apiKey: string,
  entry: ApiCatalogEntry,
  choiceRaw?: string,
): Promise<ApiDataResult> {
  const choice = entry.choice
    ? choiceRaw && entry.choice.options.includes(choiceRaw)
      ? choiceRaw
      : entry.choice.default
    : null;
  const cacheKey = apiDataCacheKey(apiKey, entry.id, choice ?? '');
  const now = Date.now();
  const cached = apiDataCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.result;

  const pending = apiDataInFlight.get(cacheKey);
  if (pending) return pending;

  const request = (async (): Promise<ApiDataResult> => {
    const params: Record<string, string> = {};
    if (entry.choice && choice) params[entry.choice.param] = choice;
    try {
      const data = await tornGet(entry.path, apiKey, params);
      return { id: entry.id, choice, ok: true, data, fetchedAt: Date.now() };
    } catch (error) {
      // A rejected key must surface as 401 so the app can drop it, as with snapshots.
      if (error instanceof TornProxyError && error.status === 401) throw error;
      return { id: entry.id, choice, ok: false, error: apiAccessError(entry, error), fetchedAt: Date.now() };
    }
  })()
    .then((result) => {
      if (result.ok) {
        let size = 0;
        try {
          size = JSON.stringify(result.data ?? null).length;
        } catch {
          size = API_DATA_MAX_BYTES;
        }
        // Keep small and medium responses in memory for a minute; skip very large ones.
        if (size < API_DATA_MAX_BYTES) {
          const stamp = Date.now();
          for (const [key, item] of apiDataCache) {
            if (item.expiresAt <= stamp) apiDataCache.delete(key);
          }
          while (apiDataCache.size >= API_DATA_CACHE_MAX) {
            const oldest = apiDataCache.keys().next().value;
            if (oldest === undefined) break;
            apiDataCache.delete(oldest);
          }
          apiDataCache.set(cacheKey, { expiresAt: stamp + API_DATA_TTL_MS, result });
        }
      }
      return result;
    })
    .finally(() => {
      apiDataInFlight.delete(cacheKey);
    });

  apiDataInFlight.set(cacheKey, request);
  return request;
}

/** Load any catalogued Torn API v2 selection. Unknown IDs are ignored. */
export async function fetchApiSelections(apiKey: string, selections: ApiDataSelection[]): Promise<ApiDataResult[]> {
  const resolved: Array<{ entry: ApiCatalogEntry; choice?: string }> = [];
  for (const selection of selections) {
    const entry = API_ENTRY_BY_ID.get(selection.id);
    if (entry) resolved.push({ entry, choice: selection.choice });
  }
  if (resolved.length === 0) return [];
  return Promise.all(resolved.map((item) => runApiSelection(apiKey, item.entry, item.choice)));
}

const snapshotCache = new Map<string, { expiresAt: number; snapshot: Snapshot }>();
const inFlight = new Map<string, Promise<Snapshot>>();

function cacheKey(apiKey: string, requestedFactionId: number | null): string {
  return createHash('sha256').update(`${apiKey}:${requestedFactionId ?? 'auto'}`).digest('hex');
}

function pruneCache(now: number): void {
  for (const [key, entry] of snapshotCache) {
    if (entry.expiresAt <= now) snapshotCache.delete(key);
  }
  while (snapshotCache.size >= SNAPSHOT_CACHE_MAX) {
    const oldest = snapshotCache.keys().next().value;
    if (oldest === undefined) break;
    snapshotCache.delete(oldest);
  }
}

export async function fetchLiveSnapshot(apiKey: string, requestedFactionId: number | null): Promise<Snapshot> {
  const key = cacheKey(apiKey, requestedFactionId);
  const now = Date.now();
  const cached = snapshotCache.get(key);
  if (cached && cached.expiresAt > now) return cached.snapshot;

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = fetchLiveSnapshotFromTorn(apiKey, requestedFactionId)
    .then((snapshot) => {
      pruneCache(Date.now());
      snapshotCache.set(key, { expiresAt: Date.now() + SNAPSHOT_TTL_MS, snapshot });
      return snapshot;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

async function fetchLiveSnapshotFromTorn(apiKey: string, requestedFactionId: number | null): Promise<Snapshot> {
  // Start the company and player requests at once, even while the faction is detected.
  // The profile request is shared with the player view, so faction detection needs no extra call.
  const profilePromise = tornGet('/user/profile', apiKey);
  const companyPromise = fetchLiveCompany(apiKey).catch((error: unknown) => ({
    company: null,
    warnings: [companyWarning('profile', error)],
  }));
  const playerPromise = fetchLivePlayer(apiKey, profilePromise).catch((error: unknown) => ({
    player: null,
    warnings: [playerWarning('profile', error)],
  }));

  let factionId = requestedFactionId;

  if (!factionId) {
    let detected = 0;
    try {
      const profileData = await profilePromise;
      detected = asNumber(profileData?.profile?.faction_id ?? 0);
    } catch {
      detected = 0;
    }
    if (!detected) {
      const user = await tornGet('/user/faction', apiKey);
      detected = asNumber(user?.faction?.id ?? 0);
    }
    if (!detected) {
      throw new TornProxyError(
        'No faction was found for this key. Enter a faction ID, or use a key from a player who is in a faction.',
        400,
      );
    }
    factionId = detected;
  }

  const optionalParams: Array<[ModuleWarning['module'], string, Record<string, string | number | undefined>]> = [
    ['rankedwars', `/faction/${factionId}/rankedwars`, { limit: 5 }],
    ['attacks', '/faction/attacks', { limit: 60, sort: 'DESC' }],
    ['crimes', '/faction/crimes', { cat: 'completed', limit: 12, sort: 'DESC' }],
    [
      'news',
      '/faction/news',
      { cat: 'membership,chain,rankedWar,armoryDeposit,armoryAction', limit: 20, sort: 'DESC' },
    ],
  ];

  const [basicResult, membersResult, chainResult, companyResult, playerResult, ...optionalResults] = await Promise.all([
    tornGet(`/faction/${factionId}/basic`, apiKey).then((data) => data.basic as Json),
    tornGet(`/faction/${factionId}/members`, apiKey).then((data) => (data.members as Json[]) ?? []),
    tornGet(`/faction/${factionId}/chain`, apiKey).then((data) => data.chain as Json),
    companyPromise,
    playerPromise,
    ...optionalParams.map(([, path, params]) =>
      tornGet(path, apiKey, params).then(
        (data) => ({ ok: true as const, data }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
    ),
  ]);

  if (!basicResult) throw new TornProxyError('Torn returned no faction details. Check the faction ID and try again.', 404);
  if (!chainResult) throw new TornProxyError('Torn returned no chain details. Try again in a moment.', 502);

  const faction = normalizeFaction(basicResult);
  if (!faction.id) faction.id = factionId;
  const members = normalizeMembers(Array.isArray(membersResult) ? membersResult : []);
  const chain = normalizeChain(chainResult);
  const warnings: ModuleWarning[] = [];
  const activities: ActivityItem[] = [];
  let rankedWar: RankedWarInfo | null = null;

  const optionalByModule = new Map<ModuleWarning['module'], Awaited<(typeof optionalResults)[number]>>();
  optionalParams.forEach(([module], index) => optionalByModule.set(module, optionalResults[index]));

  const warResult = optionalByModule.get('rankedwars');
  if (warResult?.ok) {
    rankedWar = normalizeRankedWar(Array.isArray(warResult.data.rankedwars) ? warResult.data.rankedwars : [], faction.id);
  } else if (warResult) {
    warnings.push(warning('rankedwars', warResult.error));
  }

  const attackResult = optionalByModule.get('attacks');
  if (attackResult?.ok) {
    activities.push(...normalizeAttacks(Array.isArray(attackResult.data.attacks) ? attackResult.data.attacks : [], faction.id, members));
  } else if (attackResult) {
    warnings.push(warning('attacks', attackResult.error));
  }

  const crimeResult = optionalByModule.get('crimes');
  if (crimeResult?.ok) {
    activities.push(...normalizeCrimes(Array.isArray(crimeResult.data.crimes) ? crimeResult.data.crimes : [], members));
  } else if (crimeResult) {
    warnings.push(warning('crimes', crimeResult.error));
  }

  const newsResult = optionalByModule.get('news');
  if (newsResult?.ok) {
    activities.push(...normalizeNews(Array.isArray(newsResult.data.news) ? newsResult.data.news : [], members));
  } else if (newsResult) {
    warnings.push(warning('news', newsResult.error));
  }

  activities.sort((a, b) => b.timestamp - a.timestamp);

  return {
    source: 'live',
    fetchedAt: Date.now(),
    faction,
    chain,
    rankedWar,
    members,
    activities: activities.slice(0, 140),
    warnings,
    company: companyResult.company,
    companyWarnings: companyResult.warnings,
    player: playerResult.player,
    playerWarnings: playerResult.warnings,
  };
}

/* ---------- Faction member stats (daily snapshots) ---------- */

// The stats snapshot reads one public personal stats set per member. Torn counts
// each read against the key limit, so a capture is reused for five minutes.
const STATS_CACHE_TTL_MS = 5 * 60_000;
const STATS_CACHE_MAX = 20;
const STATS_FETCH_BATCH = 6;
const statsCache = new Map<string, { expiresAt: number; payload: FactionStatsPayload }>();

/** Turn a nested personal stats object into flat numeric keys like 'drugs.xanax'. */
export function flattenNumericStats(value: unknown, prefix: string, out: Record<string, number>, depth = 0): void {
  if (value === null || value === undefined) return;
  if (typeof value === 'number') {
    if (prefix && Number.isFinite(value)) out[prefix] = value;
    return;
  }
  if (typeof value === 'boolean') return;
  if (typeof value === 'object' && depth < 6) {
    for (const [key, inner] of Object.entries(value as Json)) {
      flattenNumericStats(inner, prefix ? `${prefix}.${key}` : key, out, depth + 1);
    }
  }
}

function normalizeMemberStats(raw: Json): Record<string, number> {
  const out: Record<string, number> = {};
  const stats = raw?.personalstats;
  if (stats && typeof stats === 'object') flattenNumericStats(stats, '', out);
  return out;
}

export async function fetchLiveFactionStats(
  apiKey: string,
  factionId: number,
  members: FactionStatsMember[],
): Promise<FactionStatsPayload> {
  const clean = members.filter((member) => Number.isFinite(member.id) && member.id > 0);
  if (clean.length === 0) throw new TornProxyError('Choose at least one faction member.', 400);

  const cacheKey = `${factionId}:${clean
    .map((member) => member.id)
    .sort((a, b) => a - b)
    .join(',')}`;
  const cached = statsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.payload, fetchedAt: Date.now() };
  }

  const capturedAt = Math.floor(Date.now() / 1000);
  const series: FactionStatsPayload['series'] = {};
  const warnings: string[] = [];
  let firstError: unknown = null;
  let okCount = 0;

  for (let start = 0; start < clean.length; start += STATS_FETCH_BATCH) {
    const batch = clean.slice(start, start + STATS_FETCH_BATCH);
    const results = await Promise.allSettled(
      batch.map((member) => tornGet(`/user/${member.id}/personalstats`, apiKey, { cat: 'all' })),
    );
    results.forEach((result, index) => {
      const member = batch[index];
      if (result.status === 'fulfilled') {
        const stats = normalizeMemberStats(result.value);
        if (Object.keys(stats).length > 0) {
          series[String(member.id)] = Object.fromEntries(
            Object.entries(stats).map(([key, value]) => [key, [value]]),
          );
          okCount += 1;
        } else {
          warnings.push(`${member.name}: Torn returned no public stats.`);
        }
      } else {
        if (!firstError) firstError = result.reason;
        const message = result.reason instanceof Error ? result.reason.message : 'Stats did not load.';
        warnings.push(`${member.name}: ${message}`);
      }
    });
  }

  if (okCount === 0) {
    if (firstError instanceof TornProxyError) throw firstError;
    throw new TornProxyError('Torn did not return member stats. Try again in a moment.', 502);
  }

  const payload: FactionStatsPayload = {
    source: 'live',
    factionId,
    fetchedAt: Date.now(),
    capturedAt,
    members: clean,
    days: [capturedAt],
    series,
    warnings,
  };

  if (statsCache.size >= STATS_CACHE_MAX) {
    const oldest = statsCache.keys().next().value;
    if (oldest !== undefined) statsCache.delete(oldest);
  }
  statsCache.set(cacheKey, { expiresAt: Date.now() + STATS_CACHE_TTL_MS, payload });
  return payload;
}

/* ---------- Stock market ---------- */

const STOCKS_CACHE_TTL_MS = 5 * 60 * 1000;
const stocksCache = new Map<string, { expiresAt: number; payload: StocksPayload }>();

export async function fetchLiveStocks(apiKey: string): Promise<StocksPayload> {
  const cacheKey = `stocks:${apiKey}`;
  const cached = stocksCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.payload;

  const [listResult, holdingsResult] = await Promise.allSettled([
    tornGet('/torn/stocks', apiKey),
    tornGet('/user/stocks', apiKey),
  ]);

  if (listResult.status === 'rejected') {
    throw listResult.reason instanceof TornProxyError
      ? listResult.reason
      : new TornProxyError('Could not load the stock market.', 502);
  }

  const rawStocks: any[] = Array.isArray(listResult.value?.stocks) ? listResult.value.stocks : [];
  const holdingsRaw: any[] = holdingsResult.status === 'fulfilled' && Array.isArray(holdingsResult.value?.stocks)
    ? holdingsResult.value.stocks
    : [];

  const holdings: StocksPayload['holdings'] = holdingsRaw.map((h: any) => ({
    id: asNumber(h.id),
    shares: asNumber(h.shares),
    transactions: (Array.isArray(h.transactions) ? h.transactions : []).map((t: any) => ({
      id: asNumber(t.id),
      shares: asNumber(t.shares),
      price: asNumber(t.price),
      timestamp: asNumber(t.timestamp),
    })),
    bonus: {
      available: Boolean(h.bonus?.available),
      increment: asNumber(h.bonus?.increment),
      progress: asNumber(h.bonus?.progress),
      frequency: asNumber(h.bonus?.frequency),
    },
  }));

  // Fetch detailed chart (week) for each stock, in small batches.
  const detailed = new Map<number, any>();
  const ids = rawStocks.map((s: any) => asNumber(s.id)).filter((n: number) => n > 0);
  const batchSize = 5;
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const results = await Promise.allSettled(batch.map((id: number) => tornGet(`/torn/${id}/stocks`, apiKey, { cat: 'week' })));
    results.forEach((r, idx) => {
      if (r.status === 'fulfilled') {
        const stock = r.value?.stocks;
        if (stock) detailed.set(batch[idx], stock);
      }
    });
  }

  const stocks: StocksPayload['stocks'] = rawStocks.map((s: any) => {
    const id = asNumber(s.id);
    const d = detailed.get(id);
    const perf = (period: string) => {
      const p = d?.chart?.performance?.[period] ?? {};
      return {
        change: asNumber(p.change),
        changePercentage: asNumber(p.change_percentage),
        start: asNumber(p.start),
        end: asNumber(p.end),
        high: asNumber(p.high),
        low: asNumber(p.low),
      };
    };
    const history: StocksPayload['stocks'][number]['history'] = Array.isArray(d?.chart?.history)
      ? d.chart.history.map((h: any) => ({ price: asNumber(h.price), change: asNumber(h.change), timestamp: asNumber(h.timestamp) }))
      : [];
    return {
      id,
      name: String(s.name ?? `Stock #${id}`),
      acronym: String(s.acronym ?? ''),
      logo: String(s.images?.logo ?? ''),
      price: asNumber(s.market?.price),
      cap: asNumber(s.market?.cap),
      shares: asNumber(s.market?.shares),
      investors: asNumber(s.market?.investors),
      bonus: {
        passive: Boolean(s.bonus?.passive),
        frequency: asNumber(s.bonus?.frequency),
        requirement: asNumber(s.bonus?.requirement),
        description: String(s.bonus?.description ?? ''),
      },
      performance: {
        lastHour: perf('last_hour'),
        lastDay: perf('last_day'),
        lastWeek: perf('last_week'),
        lastMonth: perf('last_month'),
        lastYear: perf('last_year'),
        allTime: perf('all_time'),
      },
      history,
    };
  });

  const payload: StocksPayload = {
    source: 'live',
    capturedAt: Math.floor(Date.now() / 1000),
    stocks,
    holdings,
    warnings: holdingsResult.status === 'rejected' ? ['Could not load your stock holdings.'] : [],
  };

  if (stocksCache.size > 20) {
    const oldest = [...stocksCache.keys()][0];
    stocksCache.delete(oldest);
  }
  stocksCache.set(cacheKey, { expiresAt: Date.now() + STOCKS_CACHE_TTL_MS, payload });
  return payload;
}
