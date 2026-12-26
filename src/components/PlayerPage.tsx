import { useMemo, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  Banknote,
  Brain,
  Coins,
  Crosshair,
  Dumbbell,
  GraduationCap,
  Info,
  KeyRound,
  Landmark,
  Medal,
  ScrollText,
  Search,
  Shield,
  TrendingUp,
  Trophy,
  UserRound,
  X,
  Zap,
} from 'lucide-react';
import type {
  PlayerAwardInfo,
  PlayerBarInfo,
  PlayerInfo,
  PlayerLogInfo,
  PlayerProfileInfo,
  PlayerStatEntry,
  PlayerWarning,
  SnapshotSource,
} from '../../shared/types';
import { formatClock, formatCompact, formatDuration, formatNumber, pluralize, relativeTime } from '../lib/format';
import { formatDollars, fullDate, timeUntil } from '../lib/company';
import {
  barFullLabel,
  cooldownStatus,
  formatStatValue,
  logKeyLabel,
  NETWORTH_GROUP_LABELS,
  PLAYER_WARNING_LABELS,
  statCategoryLabel,
  statLabel,
} from '../lib/player';
import { activityKey, Avatar, EmptyState } from './ui';

interface PlayerPageProps {
  player: PlayerInfo | null;
  warnings: PlayerWarning[];
  source: SnapshotSource;
  nowMs: number;
  onOpenConnect: () => void;
}

const STAT_ORDER = [
  'attacking',
  'battle_stats',
  'jobs',
  'trading',
  'jail',
  'hospital',
  'finishing_hits',
  'communication',
  'crimes',
  'bounties',
  'investments',
  'items',
  'travel',
  'drugs',
  'missions',
  'racing',
  'networth',
  'other',
];

function signedDollars(value: number, compact = true): string {
  const sign = value >= 0 ? '+' : '-';
  return `${sign}${formatDollars(Math.abs(value), compact)}`;
}

function AccessNotice({ warnings, onOpenConnect }: { warnings: PlayerWarning[]; onOpenConnect: () => void }) {
  if (warnings.length === 0) return null;
  const logNeedsFull = warnings.some((warning) => warning.module === 'log');
  return (
    <div className="notice notice-warn" role="status">
      <Info size={18} />
      <div>
        <strong>Some account data needs more access.</strong>
        <ul>
          {warnings.map((warning) => (
            <li key={warning.module}>
              <b>{PLAYER_WARNING_LABELS[warning.module]}:</b> {warning.message}
            </li>
          ))}
        </ul>
        <p>
          {logNeedsFull
            ? 'A Limited Access key covers the profile, money, points, bars, battle stats, net worth, personal stats, skills, merits, education, job, cooldowns and recent events. Full logs need a Full Access key.'
            : 'Use a Limited Access key from the key owner to load every account panel on this page.'}
        </p>
        <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
          Open API settings <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

function LockedBox({
  icon,
  title,
  text,
  onOpenConnect,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  onOpenConnect: () => void;
}) {
  return (
    <div className="company-locked">
      <span className="company-locked-icon">{icon}</span>
      <div>
        <strong>{title}</strong>
        <p>{text}</p>
        <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
          Open API settings <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

export function ProfileHero({ profile, nowMs }: { profile: PlayerProfileInfo; nowMs: number }) {
  const statusKey = activityKey(profile.lastAction.status);
  const statusLine = profile.status.details
    ? `${profile.status.description} — ${profile.status.details}`
    : profile.status.description;

  return (
    <section className="card player-hero" aria-labelledby="player-name">
      <div className="player-hero-head">
        <Avatar id={profile.id} name={profile.name} size="xl" />
        <div className="player-identity">
          <span className="eyebrow">Key owner</span>
          <h2 id="player-name">
            {profile.name} <span className="player-level">Level {formatNumber(profile.level)}</span>
          </h2>
          <p>{[profile.title, profile.rank, profile.role].filter(Boolean).join(' · ')}</p>
          <div className="player-tags">
            <span className={`status-pill status-${statusKey}`}>
              <span className="status-dot" />
              {statusKey === 'online' ? 'Online' : statusKey === 'idle' ? 'Idle' : 'Offline'}
            </span>
            {profile.donatorStatus && <span className="chip chip-lime-soft">{profile.donatorStatus}</span>}
            {profile.revivable && <span className="chip chip-soft">Revivable</span>}
            {profile.status.state !== 'Okay' && <span className="chip chip-warn">{statusLine}</span>}
          </div>
        </div>
        <div className="player-hero-side">
          <span>Last action</span>
          <strong>{relativeTime(profile.lastAction.timestamp, nowMs)}</strong>
          <small title={formatClock(profile.lastAction.timestamp)}>
            {formatClock(profile.lastAction.timestamp)}
          </small>
        </div>
      </div>

      <dl className="health-facts">
        <div>
          <dt>Account age</dt>
          <dd>{pluralize(profile.age, 'day')}</dd>
        </div>
        <div>
          <dt>Joined Torn</dt>
          <dd>{profile.signedUp ? fullDate(profile.signedUp) : 'Unknown'}</dd>
        </div>
        <div>
          <dt>Gender</dt>
          <dd>{profile.gender || 'Unknown'}</dd>
        </div>
        <div>
          <dt>Faction</dt>
          <dd>{profile.factionId ? `#${profile.factionId}` : 'None'}</dd>
        </div>
        <div>
          <dt>Property</dt>
          <dd>{profile.property || 'None'}</dd>
        </div>
        <div>
          <dt>Spouse</dt>
          <dd>{profile.spouse ? profile.spouse.name : 'None'}</dd>
        </div>
        <div>
          <dt>Awards</dt>
          <dd>{formatNumber(profile.awards)}</dd>
        </div>
        <div>
          <dt>Friends / enemies</dt>
          <dd>
            {formatNumber(profile.friends)} / {formatNumber(profile.enemies)}
          </dd>
        </div>
        <div>
          <dt>Forum posts</dt>
          <dd>{formatNumber(profile.forumPosts)}</dd>
        </div>
        <div>
          <dt>Karma</dt>
          <dd>{formatNumber(profile.karma)}</dd>
        </div>
        <div>
          <dt>Current status</dt>
          <dd>{statusLine}</dd>
        </div>
        <div>
          <dt>Life</dt>
          <dd>
            {formatNumber(profile.life.current)} / {formatNumber(profile.life.maximum)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function barRows(bars: NonNullable<PlayerInfo['bars']>, nowMs: number) {
  const definitions: Array<{ key: 'energy' | 'nerve' | 'happy' | 'life'; label: string }> = [
    { key: 'energy', label: 'Energy' },
    { key: 'nerve', label: 'Nerve' },
    { key: 'happy', label: 'Happy' },
    { key: 'life', label: 'Life' },
  ];
  const rows: Array<{ key: string; label: string; bar: PlayerBarInfo; percent: number; foot: string }> = [];
  for (const definition of definitions) {
    const bar = bars[definition.key];
    if (!bar) continue;
    const percent = bar.maximum > 0 ? Math.min(100, (bar.current / bar.maximum) * 100) : 0;
    const parts: string[] = [];
    if (bar.increment > 0 && bar.interval > 0) {
      parts.push(`+${formatNumber(bar.increment)} every ${formatDuration(bar.interval)}`);
    }
    parts.push(barFullLabel(bar.fullTime, nowMs));
    rows.push({ key: definition.key, label: definition.label, bar, percent, foot: parts.join(' · ') });
  }
  return rows;
}

export function BarsCard({
  player,
  nowMs,
  onOpenConnect,
}: {
  player: PlayerInfo;
  nowMs: number;
  onOpenConnect: () => void;
}) {
  const bars = player.bars;
  return (
    <section className="card company-health-card" aria-labelledby="player-bars-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Vitals</span>
          <h2 id="player-bars-title">Energy, nerve, happy and life</h2>
        </div>
        {bars && bars.chain > 0 && <span className="chip chip-lime-soft">Chain {formatNumber(bars.chain)}</span>}
      </div>

      {!bars ? (
        <LockedBox
          icon={<Zap size={18} />}
          title="Bars are not loaded for this key"
          text="Bars need Minimal access. A Limited Access key includes them."
          onOpenConnect={onOpenConnect}
        />
      ) : (
        <>
          <div className="health-rows">
            {barRows(bars, nowMs).map((row) => (
              <div className="health-row" key={row.key}>
                <div className="health-row-top">
                  <span>{row.label}</span>
                  <strong>
                    {formatNumber(row.bar.current)} / {formatNumber(row.bar.maximum)}
                  </strong>
                </div>
                <div className="meter health-meter" aria-hidden="true">
                  <span style={{ width: `${row.percent}%` }} />
                </div>
                <p className="player-bar-foot">{row.foot}</p>
              </div>
            ))}
          </div>
          <p className="money-note">
            Bars refresh at the next tick. Tornwatch shows the values from the last sync.
          </p>
        </>
      )}
    </section>
  );
}

export function MoneyCard({ player, onOpenConnect }: { player: PlayerInfo; onOpenConnect: () => void }) {
  const money = player.money;
  return (
    <section className="card company-money-card" aria-labelledby="player-money-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Wealth</span>
          <h2 id="player-money-title">Money and points</h2>
        </div>
        {money && <span className="chip chip-soft">{formatNumber(money.points)} points</span>}
      </div>

      {!money ? (
        <LockedBox
          icon={<Banknote size={18} />}
          title="Money and points need Limited Access"
          text="Torn returns wallet, points, bank, vault, company and faction money only to a Limited Access key (or higher) from the key owner."
          onOpenConnect={onOpenConnect}
        />
      ) : (
        <>
          <dl className="health-facts">
            <div>
              <dt>Wallet</dt>
              <dd title={formatDollars(money.wallet)}>{formatDollars(money.wallet)}</dd>
            </div>
            <div>
              <dt>Points</dt>
              <dd>{formatNumber(money.points)}</dd>
            </div>
            <div>
              <dt>City bank</dt>
              <dd title={formatDollars(money.cityBank)}>{formatDollars(money.cityBank, true)}</dd>
            </div>
            <div>
              <dt>Cayman bank</dt>
              <dd title={formatDollars(money.caymanBank)}>{formatDollars(money.caymanBank, true)}</dd>
            </div>
            <div>
              <dt>Vault</dt>
              <dd title={formatDollars(money.vault)}>{formatDollars(money.vault, true)}</dd>
            </div>
            <div>
              <dt>Company</dt>
              <dd title={formatDollars(money.company)}>{formatDollars(money.company, true)}</dd>
            </div>
            <div>
              <dt>Faction</dt>
              <dd title={formatDollars(money.faction)}>{formatDollars(money.faction, true)}</dd>
            </div>
            <div>
              <dt>Daily net worth change</dt>
              <dd
                className={money.dailyNetworth > 0 ? 'is-positive' : money.dailyNetworth < 0 ? 'is-negative' : ''}
                title={formatDollars(money.dailyNetworth)}
              >
                {signedDollars(money.dailyNetworth)}
              </dd>
            </div>
          </dl>
          <p className="money-note">
            Cash in hand plus bank, vault, company and faction funds. Daily net worth change is the change since
            yesterday.
          </p>
        </>
      )}
    </section>
  );
}

export function BattleStatsCard({ player, onOpenConnect }: { player: PlayerInfo; onOpenConnect: () => void }) {
  const stats = player.battleStats;
  const rows = stats
    ? (
        [
          ['strength', 'Strength'],
          ['defense', 'Defense'],
          ['speed', 'Speed'],
          ['dexterity', 'Dexterity'],
        ] as const
      ).map(([key, label]) => ({ key, label, stat: stats[key] }))
    : [];

  return (
    <section className="card company-health-card" aria-labelledby="player-battle-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Combat</span>
          <h2 id="player-battle-title">Battle stats</h2>
        </div>
        {stats && (
          <span className="chip chip-soft" title={formatNumber(stats.total)}>
            Total {formatCompact(stats.total)}
          </span>
        )}
      </div>

      {!stats ? (
        <LockedBox
          icon={<Crosshair size={18} />}
          title="Battle stats need Limited Access"
          text="Strength, defense, speed and dexterity come from the key owner's Limited Access key."
          onOpenConnect={onOpenConnect}
        />
      ) : (
        <>
          <div className="health-rows">
            {rows.map((row) => {
              const percent = stats.total > 0 ? Math.min(100, (row.stat.value / stats.total) * 100) : 0;
              const effects = row.stat.modifiers
                .filter((modifier) => modifier.effect || modifier.value !== 0)
                .map((modifier) => `${modifier.effect} ${modifier.value > 0 ? '+' : ''}${modifier.value}%`)
                .join(', ');
              return (
                <div className="health-row" key={row.key}>
                  <div className="health-row-top">
                    <span>{row.label}</span>
                    <strong title={formatNumber(row.stat.value)}>{formatCompact(row.stat.value)}</strong>
                  </div>
                  <div className="meter health-meter" aria-hidden="true">
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <p className="player-bar-foot">
                    {row.stat.modifier !== 0 ? `Modifier ${row.stat.modifier > 0 ? '+' : ''}${row.stat.modifier}%` : 'No modifier'}
                    {effects ? ` · ${effects}` : ''}
                  </p>
                </div>
              );
            })}
          </div>
          <p className="money-note">
            Total {formatNumber(stats.total)}. Bars compare each stat with the total. Values are from the last sync.
          </p>
        </>
      )}
    </section>
  );
}

export function NetworthCard({
  player,
  nowMs,
  onOpenConnect,
}: {
  player: PlayerInfo;
  nowMs: number;
  onOpenConnect: () => void;
}) {
  const networth = player.networth;
  const groups = useMemo(() => {
    if (!networth) return [];
    const source: Array<[keyof typeof NETWORTH_GROUP_LABELS, PlayerStatEntry[]]> = [
      ['money', networth.money],
      ['items', networth.items],
      ['assets', networth.assets],
    ];
    return source
      .map(([key, entries]) => ({
        key,
        label: NETWORTH_GROUP_LABELS[key],
        entries: [...entries].filter((entry) => typeof entry.value === 'number').sort((a, b) => Number(b.value) - Number(a.value)),
      }))
      .filter((group) => group.entries.length > 0);
  }, [networth]);

  const maxValue = useMemo(() => {
    let max = 0;
    for (const group of groups) {
      for (const entry of group.entries) max = Math.max(max, Number(entry.value));
    }
    return max;
  }, [groups]);

  return (
    <section className="card company-stock-card" aria-labelledby="player-networth-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Balance sheet</span>
          <h2 id="player-networth-title">Net worth breakdown</h2>
        </div>
        {networth && (
          <span className="chip chip-soft" title={formatDollars(networth.total)}>
            {formatDollars(networth.total, true)}
          </span>
        )}
      </div>

      {!networth ? (
        <LockedBox
          icon={<Coins size={18} />}
          title="Net worth needs Limited Access"
          text="Torn returns the net worth breakdown only to the key owner with Limited Access or higher."
          onOpenConnect={onOpenConnect}
        />
      ) : (
        <>
          <div className="money-list">
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className="player-stat-title">{group.label}</h3>
                {group.entries.map((entry) => {
                  const amount = Number(entry.value);
                  const width = maxValue > 0 ? Math.min(100, (amount / maxValue) * 100) : 0;
                  return (
                    <div className="money-row" key={`${group.key}-${entry.key}`}>
                      <div className="money-row-top">
                        <span>{statLabel(entry.key)}</span>
                        <strong title={formatDollars(amount)}>{formatDollars(amount, true)}</strong>
                      </div>
                      <div className="money-bar is-income" aria-hidden="true">
                        <span style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
            <div>
              <h3 className="player-stat-title">Points</h3>
              <div className="money-row-top">
                <span>Point value</span>
                <strong title={formatDollars(networth.points)}>{formatDollars(networth.points, true)}</strong>
              </div>
            </div>
          </div>
          <p className="money-note">
            Torn caches net worth for 15 minutes
            {networth.timestamp ? ` · value from ${relativeTime(networth.timestamp, nowMs)}` : ''}. Items and assets
            use Torn&rsquo;s own estimates.
          </p>
        </>
      )}
    </section>
  );
}

export function WorkCard({ player, onOpenConnect }: { player: PlayerInfo; onOpenConnect: () => void }) {
  const work = player.workStats;
  const job = player.job;
  return (
    <section className="card company-health-card" aria-labelledby="player-work-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Career</span>
          <h2 id="player-work-title">Work stats and job</h2>
        </div>
        {work && (
          <span className="chip chip-soft" title={formatNumber(work.total)}>
            Total {formatCompact(work.total)}
          </span>
        )}
      </div>

      {work ? (
        <dl className="health-facts">
          <div>
            <dt>Manual labor</dt>
            <dd title={formatNumber(work.manualLabor)}>{formatCompact(work.manualLabor)}</dd>
          </div>
          <div>
            <dt>Intelligence</dt>
            <dd title={formatNumber(work.intelligence)}>{formatCompact(work.intelligence)}</dd>
          </div>
          <div>
            <dt>Endurance</dt>
            <dd title={formatNumber(work.endurance)}>{formatCompact(work.endurance)}</dd>
          </div>
          <div>
            <dt>Total working stats</dt>
            <dd title={formatNumber(work.total)}>{formatCompact(work.total)}</dd>
          </div>
        </dl>
      ) : (
        <LockedBox
          icon={<Dumbbell size={18} />}
          title="Work stats are not loaded for this key"
          text="Work stats need Minimal access. A Limited Access key includes them."
          onOpenConnect={onOpenConnect}
        />
      )}

      <div className="player-subsection">
        <h3 className="player-stat-title">Current job</h3>
        {job ? (
          <dl className="health-facts">
            <div>
              <dt>{job.kind === 'company' ? 'Company' : 'Job'}</dt>
              <dd>{job.name}</dd>
            </div>
            <div>
              <dt>Position</dt>
              <dd>{job.position || 'Employee'}</dd>
            </div>
            {job.kind === 'company' && job.rating !== null && (
              <div>
                <dt>Company rating</dt>
                <dd>{formatNumber(job.rating)} / 5 stars</dd>
              </div>
            )}
            {job.kind === 'company' && job.daysInCompany !== null && (
              <div>
                <dt>Days in company</dt>
                <dd>{formatNumber(job.daysInCompany)}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="money-note">No job or company is linked to this account.</p>
        )}
      </div>
    </section>
  );
}

export function EducationCard({
  player,
  nowMs,
  onOpenConnect,
}: {
  player: PlayerInfo;
  nowMs: number;
  onOpenConnect: () => void;
}) {
  const education = player.education;
  const cooldowns = player.cooldowns;
  const travel = player.travel;
  const notifications = player.notifications;
  const courseName = (id: number) => education?.names[String(id)] ?? `Course #${id}`;

  const cooldownItems = cooldowns
    ? (
        [
          ['drug', 'Drug'],
          ['medical', 'Medical'],
          ['booster', 'Booster'],
        ] as const
      ).map(([key, label]) => {
        const status = cooldownStatus(cooldowns[key], nowMs);
        return { key, label, ready: status.ready, text: status.label };
      })
    : [];

  return (
    <section className="card company-health-card" aria-labelledby="player-education-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Progress</span>
          <h2 id="player-education-title">Education and cooldowns</h2>
        </div>
        {education && (
          <span className="chip chip-soft">{pluralize(education.complete.length, 'course')} done</span>
        )}
      </div>

      {!education ? (
        <LockedBox
          icon={<GraduationCap size={18} />}
          title="Education is not loaded for this key"
          text="Education needs Minimal access. A Limited Access key includes it."
          onOpenConnect={onOpenConnect}
        />
      ) : (
        <>
          <div className="health-facts">
            <div>
              <dt>Current course</dt>
              <dd>
                {education.current
                  ? `${courseName(education.current.id)} · finishes ${timeUntil(education.current.until, nowMs)}`
                  : 'No course in progress'}
              </dd>
            </div>
            <div>
              <dt>Courses complete</dt>
              <dd>{formatNumber(education.complete.length)}</dd>
            </div>
          </div>
          {education.complete.length > 0 && (
            <div className="player-skill-grid player-course-grid">
              {education.complete.map((id) => (
                <span className="player-skill" key={id}>
                  {courseName(id)}
                </span>
              ))}
            </div>
          )}
        </>
      )}

      <div className="player-subsection">
        <h3 className="player-stat-title">Cooldowns</h3>
        {!cooldowns ? (
          <p className="money-note">Cooldowns are not loaded for this key.</p>
        ) : (
          <dl className="health-facts">
            {cooldownItems.map((item) => (
              <div key={item.key}>
                <dt>{item.label}</dt>
                <dd className={item.ready ? 'is-positive' : ''}>{item.text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="player-subsection">
        <h3 className="player-stat-title">Travel and notifications</h3>
        <dl className="health-facts">
          <div>
            <dt>Travel</dt>
            <dd>
              {travel
                ? travel.destination && travel.destination !== 'None'
                  ? `${travel.destination}${travel.timeLeft > 0 ? ` · lands in ${formatDuration(travel.timeLeft)}` : ''}`
                  : 'Not travelling'
                : 'Not loaded'}
            </dd>
          </div>
          <div>
            <dt>Unread notifications</dt>
            <dd>
              {notifications
                ? `${pluralize(notifications.messages, 'message')} · ${pluralize(notifications.events, 'event')} · ${pluralize(notifications.awards, 'award')}`
                : 'Not loaded'}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

export function SkillsCard({ player, onOpenConnect }: { player: PlayerInfo; onOpenConnect: () => void }) {
  const skills = player.skills;
  return (
    <section className="card company-employees-card" aria-labelledby="player-skills-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Talents</span>
          <h2 id="player-skills-title">Skills</h2>
        </div>
        {skills && <span className="chip chip-soft">{pluralize(skills.length, 'skill')}</span>}
      </div>

      {!skills ? (
        <LockedBox
          icon={<Brain size={18} />}
          title="Skills are not loaded for this key"
          text="Skills need Minimal access. A Limited Access key includes them."
          onOpenConnect={onOpenConnect}
        />
      ) : skills.length === 0 ? (
        <EmptyState icon={<Brain size={20} />} title="No skills found" text="Torn returned an empty skill list." />
      ) : (
        <div className="player-skill-grid">
          {skills.map((skill) => (
            <div className="player-skill player-skill-level" key={skill.slug || skill.name}>
              <span>{skill.name}</span>
              <strong>Level {formatNumber(skill.level)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PersonalStatsCard({ player, onOpenConnect }: { player: PlayerInfo; onOpenConnect: () => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const stats = player.personalStats;

  const categories = useMemo(() => {
    if (!stats) return [];
    const order = (id: string) => {
      const index = STAT_ORDER.indexOf(id);
      return index === -1 ? STAT_ORDER.length : index;
    };
    return [...stats.categories].sort((a, b) => order(a.id) - order(b.id));
  }, [stats]);

  const needle = query.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    return categories
      .filter((group) => category === 'all' || group.id === category)
      .map((group) => ({
        id: group.id,
        label: statCategoryLabel(group.id),
        entries: group.entries.filter((entry) => {
          if (!needle) return true;
          return statLabel(entry.key).toLowerCase().includes(needle) || entry.key.toLowerCase().includes(needle);
        }),
      }))
      .filter((group) => group.entries.length > 0);
  }, [categories, category, needle]);

  const visibleCount = visibleGroups.reduce((sum, group) => sum + group.entries.length, 0);
  const totalCount = categories.reduce((sum, group) => sum + group.entries.length, 0);
  const filtersActive = needle.length > 0 || category !== 'all';
  const clearFilters = () => {
    setQuery('');
    setCategory('all');
  };

  return (
    <section className="card table-card company-employees-card player-stats-card" aria-labelledby="player-stats-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Progress</span>
          <h2 id="player-stats-title">Personal stats</h2>
        </div>
        {stats && (
          <span className="chip chip-soft">
            {filtersActive ? `${formatNumber(visibleCount)} of ${formatNumber(totalCount)}` : pluralize(totalCount, 'stat')}
          </span>
        )}
      </div>

      {!stats ? (
        <LockedBox
          icon={<TrendingUp size={18} />}
          title="Personal stats are not loaded for this key"
          text="Personal stats come with Public access; the full list needs Limited access."
          onOpenConnect={onOpenConnect}
        />
      ) : (
        <>
          <div className="table-toolbar player-stats-toolbar">
            <div className="search-field">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search stats, such as attacks or xanax"
                aria-label="Search personal stats"
              />
              {query && (
                <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="table-meta player-stats-meta">
              <span>
                {filtersActive ? `Showing ${formatNumber(visibleCount)} of ${formatNumber(totalCount)} stats` : `${pluralize(categories.length, 'group')} · ${pluralize(totalCount, 'stat')}`}
              </span>
              {filtersActive && (
                <button type="button" className="card-link" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>

            <div className="filter-chips" role="group" aria-label="Filter personal stats by group">
              <button
                type="button"
                className={`filter-chip ${category === 'all' ? 'is-active' : ''}`}
                aria-pressed={category === 'all'}
                onClick={() => setCategory('all')}
              >
                All groups <span>{categories.length}</span>
              </button>
              {categories.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  className={`filter-chip ${category === group.id ? 'is-active' : ''}`}
                  aria-pressed={category === group.id}
                  onClick={() => setCategory(group.id)}
                >
                  {statCategoryLabel(group.id)} <span>{group.entries.length}</span>
                </button>
              ))}
            </div>
          </div>

          {visibleGroups.length === 0 ? (
            <EmptyState icon={<Search size={22} />} title="No stats match" text="Try another word or choose all groups.">
              <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
                Clear filters
              </button>
            </EmptyState>
          ) : (
            <div className="player-stat-groups">
              {visibleGroups.map((group) => (
                <div className="player-stat-group" key={group.id}>
                  <h3 className="player-stat-title">{group.label}</h3>
                  <dl className="health-facts">
                    {group.entries.map((entry) => (
                      <div key={entry.key}>
                        <dt title={entry.key}>{statLabel(entry.key)}</dt>
                        <dd title={typeof entry.value === 'number' ? formatNumber(entry.value) : entry.value}>
                          {formatStatValue(entry.value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          )}

          <p className="company-table-note">
            <Info size={13} /> Stats come from Torn&rsquo;s personal stats selection for the key owner. A Limited Access
            key returns the full list; Public keys return fewer stats.
          </p>
        </>
      )}
    </section>
  );
}

export function EventsCard({
  events,
  nowMs,
  onOpenConnect,
}: {
  events: PlayerInfo['events'];
  nowMs: number;
  onOpenConnect: () => void;
}) {
  return (
    <section className="card company-news-card" aria-labelledby="player-events-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Activity</span>
          <h2 id="player-events-title">Recent events</h2>
        </div>
        {events && <span className="chip chip-soft">{pluralize(events.length, 'event')}</span>}
      </div>

      {events === null ? (
        <LockedBox
          icon={<Activity size={18} />}
          title="Recent events need Limited Access"
          text="Torn returns the key owner's recent events only with Limited Access or higher."
          onOpenConnect={onOpenConnect}
        />
      ) : events.length === 0 ? (
        <EmptyState icon={<Activity size={20} />} title="No recent events" text="New account events will appear here." />
      ) : (
        <div className="company-news-list player-feed-scroll">
          {events.map((event) => (
            <div className="company-news-row" key={event.id}>
              <Activity size={14} aria-hidden="true" />
              <p>{event.event}</p>
              <time
                dateTime={new Date(event.timestamp * 1000).toISOString()}
                title={formatClock(event.timestamp)}
              >
                {relativeTime(event.timestamp, nowMs)}
              </time>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function logMeta(log: PlayerLogInfo): string {
  return Object.entries(log.data)
    .slice(0, 5)
    .map(([key, value]) => `${logKeyLabel(key)}: ${value}`)
    .join(' · ');
}

export function LogsCard({
  logs,
  warnings,
  nowMs,
  onOpenConnect,
}: {
  logs: PlayerInfo['logs'];
  warnings: PlayerWarning[];
  nowMs: number;
  onOpenConnect: () => void;
}) {
  const logWarning = warnings.find((warning) => warning.module === 'log');
  return (
    <section className="card company-news-card" aria-labelledby="player-logs-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Account history</span>
          <h2 id="player-logs-title">Logs</h2>
        </div>
        {logs && <span className="chip chip-soft">{pluralize(logs.length, 'entry', 'entries')}</span>}
      </div>

      {logs === null ? (
        <LockedBox
          icon={<ScrollText size={18} />}
          title="Logs need a Full Access key"
          text={
            logWarning?.message ??
            'Torn returns account logs only to the key owner with a Full Access key. Recent events work with Limited Access.'
          }
          onOpenConnect={onOpenConnect}
        />
      ) : logs.length === 0 ? (
        <EmptyState icon={<ScrollText size={20} />} title="No log entries" text="New account log entries will appear here." />
      ) : (
        <div className="company-news-list player-feed-scroll">
          {logs.map((log) => {
            const meta = logMeta(log);
            return (
              <div className="company-news-row" key={log.id}>
                <ScrollText size={14} aria-hidden="true" />
                <div className="player-log-copy">
                  <p>{log.title}</p>
                  <span className="player-log-meta">
                    {log.category}
                    {meta ? ` · ${meta}` : ''}
                  </span>
                </div>
                <time dateTime={new Date(log.timestamp * 1000).toISOString()} title={formatClock(log.timestamp)}>
                  {relativeTime(log.timestamp, nowMs)}
                </time>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function AwardsCard({
  kind,
  awards,
  onOpenConnect,
}: {
  kind: 'honors' | 'medals';
  awards: PlayerAwardInfo[] | null;
  onOpenConnect: () => void;
}) {
  const isHonors = kind === 'honors';
  return (
    <section className="card company-news-card" aria-labelledby={`player-${kind}-title`}>
      <div className="card-head">
        <div>
          <span className="eyebrow">{isHonors ? 'Trophies' : 'Awards'}</span>
          <h2 id={`player-${kind}-title`}>{isHonors ? 'Honors' : 'Medals'}</h2>
        </div>
        {awards && <span className="chip chip-soft">{pluralize(awards.length, isHonors ? 'honor' : 'medal')}</span>}
      </div>

      {awards === null ? (
        <LockedBox
          icon={isHonors ? <Trophy size={18} /> : <Medal size={18} />}
          title={`${isHonors ? 'Honors' : 'Medals'} are not loaded for this key`}
          text={`${isHonors ? 'Honors need Minimal access' : 'Medals need Public access'}. A Limited Access key includes them.`}
          onOpenConnect={onOpenConnect}
        />
      ) : awards.length === 0 ? (
        <EmptyState
          icon={isHonors ? <Trophy size={20} /> : <Medal size={20} />}
          title={`No ${kind} yet`}
          text={`Earned ${kind} will appear here with the date you received them.`}
        />
      ) : (
        <div className="award-list player-feed-scroll">
          {awards.map((award) => (
            <div className="award-row" key={award.id}>
              <span className="award-icon">{isHonors ? <Trophy size={14} /> : <Medal size={14} />}</span>
              <div className="award-copy">
                <strong>{award.name}</strong>
                {award.description && <span>{award.description}</span>}
              </div>
              <time dateTime={new Date(award.timestamp * 1000).toISOString()} title={formatClock(award.timestamp)}>
                {award.timestamp ? fullDate(award.timestamp) : '—'}
              </time>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function PlayerPage({ player, warnings, source, nowMs, onOpenConnect }: PlayerPageProps) {
  if (!player) {
    return (
      <div className="page">
        <div className="page-heading">
          <div>
            <span className="eyebrow">Player</span>
            <h1>
              No player data <em>for this key.</em>
            </h1>
            <p>
              {source === 'live'
                ? 'Torn did not return a profile for the player who owns this key.'
                : 'Connect a Torn API key to load the key owner here.'}
            </p>
          </div>
        </div>

        <AccessNotice warnings={warnings} onOpenConnect={onOpenConnect} />

        <section className="card">
          <EmptyState
            icon={<UserRound size={22} />}
            title="No player linked"
            text="Connect a read-only Torn API key from the player account to see the profile, money, points, bank, battle stats, net worth, personal stats, skills, merits, education, job, cooldowns, events and logs."
          >
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenConnect}>
              <KeyRound size={15} /> API settings
            </button>
          </EmptyState>
        </section>
      </div>
    );
  }

  const { profile, money, networth, battleStats, merits } = player;
  const bankTotal = money ? money.cityBank + money.caymanBank : null;
  const accessIssues = warnings.filter((warning) => warning.module !== 'log');
  const keyLevel = accessIssues.length === 0 && warnings.length === 0 ? 'Full account view' : 'Limited account view';

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Player</span>
          <h1>
            The account of <em>{profile.name}.</em>
          </h1>
          <p>Profile, money, points, progress, stats, skill and activity for the player who signed up with this key.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-lime-soft">
            <Shield size={12} /> Level {formatNumber(profile.level)}
          </span>
          <span className="chip chip-soft">
            <Award size={12} /> {profile.rank}
          </span>
          <span className={`chip ${accessIssues.length === 0 ? 'chip-good' : 'chip-warn'}`}>{keyLevel}</span>
        </div>
      </div>

      <AccessNotice warnings={warnings} onOpenConnect={onOpenConnect} />

      <ProfileHero profile={profile} nowMs={nowMs} />

      <div className="company-stats player-stats">
        <article className="stat-card company-stat">
          <div className="stat-head">
            <span className="stat-icon is-good">
              <Coins size={16} />
            </span>
            <span className="stat-label">Net worth</span>
          </div>
          <div
            className="stat-value company-stat-value"
            title={networth ? formatDollars(networth.total) : undefined}
          >
            {networth ? formatDollars(networth.total, true) : '—'}
          </div>
          <div className="stat-foot">
            {money
              ? `Daily change ${signedDollars(money.dailyNetworth)}`
              : networth
                ? 'Cash, items, assets and points'
                : 'Needs Limited Access'}
          </div>
        </article>

        <article className="stat-card company-stat">
          <div className="stat-head">
            <span className="stat-icon">
              <Banknote size={16} />
            </span>
            <span className="stat-label">Cash in hand</span>
          </div>
          <div className="stat-value company-stat-value" title={money ? formatDollars(money.wallet) : undefined}>
            {money ? formatDollars(money.wallet, true) : '—'}
          </div>
          <div className="stat-foot">
            {money ? `Wallet · ${formatNumber(money.points)} points` : 'Needs Limited Access'}
          </div>
        </article>

        <article className="stat-card company-stat">
          <div className="stat-head">
            <span className="stat-icon">
              <Landmark size={16} />
            </span>
            <span className="stat-label">In the bank</span>
          </div>
          <div className="stat-value company-stat-value" title={bankTotal !== null ? formatDollars(bankTotal) : undefined}>
            {bankTotal !== null ? formatDollars(bankTotal, true) : '—'}
          </div>
          <div className="stat-foot">
            {money
              ? `City ${formatDollars(money.cityBank, true)} · Cayman ${formatDollars(money.caymanBank, true)}`
              : 'Needs Limited Access'}
          </div>
        </article>

        <article className="stat-card company-stat">
          <div className="stat-head">
            <span className="stat-icon">
              <Zap size={16} />
            </span>
            <span className="stat-label">Points</span>
          </div>
          <div className="stat-value company-stat-value">{money ? formatNumber(money.points) : '—'}</div>
          <div className="stat-foot">
            {networth ? `Worth ${formatDollars(networth.points, true)}` : 'Needs Limited Access'}
          </div>
        </article>

        <article className="stat-card company-stat">
          <div className="stat-head">
            <span className="stat-icon">
              <Crosshair size={16} />
            </span>
            <span className="stat-label">Battle stats</span>
          </div>
          <div
            className="stat-value company-stat-value"
            title={battleStats ? formatNumber(battleStats.total) : undefined}
          >
            {battleStats ? formatCompact(battleStats.total) : '—'}
          </div>
          <div className="stat-foot">
            {battleStats
              ? `Str ${formatCompact(battleStats.strength.value)} · Def ${formatCompact(battleStats.defense.value)} · Spd ${formatCompact(battleStats.speed.value)} · Dex ${formatCompact(battleStats.dexterity.value)}`
              : 'Needs Limited Access'}
          </div>
        </article>

        <article className="stat-card company-stat">
          <div className="stat-head">
            <span className="stat-icon">
              <UserRound size={16} />
            </span>
            <span className="stat-label">Merits and progress</span>
          </div>
          <div className="stat-value company-stat-value">{merits ? formatNumber(merits.available) : '—'}</div>
          <div className="stat-foot">
            {merits
              ? `${formatNumber(merits.available)} to spend · ${formatNumber(merits.used)} used · ${pluralize(merits.medals, 'medal')} · ${pluralize(merits.honors, 'honor')}`
              : 'Needs Minimal Access'}
          </div>
        </article>
      </div>

      <div className="company-grid">
        <BarsCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        <MoneyCard player={player} onOpenConnect={onOpenConnect} />
      </div>

      <div className="company-grid company-grid-even">
        <BattleStatsCard player={player} onOpenConnect={onOpenConnect} />
        <NetworthCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
      </div>

      <div className="company-grid company-grid-even">
        <WorkCard player={player} onOpenConnect={onOpenConnect} />
        <EducationCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
      </div>

      <SkillsCard player={player} onOpenConnect={onOpenConnect} />

      <PersonalStatsCard player={player} onOpenConnect={onOpenConnect} />

      <div className="company-grid company-grid-even">
        <EventsCard events={player.events} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        <LogsCard logs={player.logs} warnings={warnings} nowMs={nowMs} onOpenConnect={onOpenConnect} />
      </div>

      <div className="company-grid company-grid-even">
        <AwardsCard kind="honors" awards={player.honors} onOpenConnect={onOpenConnect} />
        <AwardsCard kind="medals" awards={player.medals} onOpenConnect={onOpenConnect} />
      </div>

      <p className="page-note">
        <Info size={14} /> Player data comes from Torn API v2 for the player who owns the key. It is read-only. A
        Limited Access key shows the profile, money, points, bank, bars, battle stats, net worth, personal stats, skills,
        merits, education, job, cooldowns, travel and recent events. Full logs need a Full Access key.
      </p>
    </div>
  );
}
