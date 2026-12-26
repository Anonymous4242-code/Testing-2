import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Crosshair,
  Shield,
  Swords,
  TrendingUp,
  Trophy,
  UserRound,
  Zap,
} from 'lucide-react';
import type {
  PlayerInfo,
  PlayerWarning,
  SnapshotSource,
} from '../../shared/types';
import { formatCompact, formatNumber, pluralize } from '../lib/format';
import { formatDollars } from '../lib/company';
import { readStore, writeStore } from '../lib/storage';
import {
  ProfileHero,
  BarsCard,
  MoneyCard,
  BattleStatsCard,
  NetworthCard,
  WorkCard,
  EducationCard,
  SkillsCard,
  PersonalStatsCard,
  EventsCard,
  LogsCard,
  AwardsCard,
} from './PlayerPage';

interface PlayerIntelPageProps {
  player: PlayerInfo | null;
  warnings: PlayerWarning[];
  source: SnapshotSource;
  nowMs: number;
  onOpenConnect: () => void;
}

const TABS = [
  'Overview',
  'Battle Stats',
  'Activity',
  'Drugs & Health',
  'Crimes',
  'Work',
  'Job & Education',
  'Awards',
  'Perks',
  'All Stats',
  'History',
  'Financials',
  'Faction',
] as const;

type Tab = (typeof TABS)[number];

interface HistoryRecord {
  timestamp: number;
  battleTotal: number;
  networth: number;
  level: number;
}

function BattleAnalytics({ player, history }: { player: PlayerInfo; history: HistoryRecord[] }) {
  const stats = player.battleStats;
  if (!stats) {
    return (
      <section className="card company-health-card">
        <div className="card-head">
          <div>
            <span className="eyebrow">Analytics</span>
            <h2>Battle-stat analytics</h2>
          </div>
        </div>
        <p className="money-note">Battle stats are not loaded for this key.</p>
      </section>
    );
  }

  const values = {
    strength: stats.strength.value,
    defense: stats.defense.value,
    speed: stats.speed.value,
    dexterity: stats.dexterity.value,
  };
  const total = stats.total || 1;
  const percentages = {
    strength: (values.strength / total) * 100,
    defense: (values.defense / total) * 100,
    speed: (values.speed / total) * 100,
    dexterity: (values.dexterity / total) * 100,
  };

  const ratio = (a: number, b: number) => (b > 0 ? (a / b).toFixed(2) : '—');
  const buildTargets = [
    { id: 'hanks', label: "Hank's Tank", text: 'Aim for strength + defense to meet or pass speed + dexterity.' },
    { id: 'baldr', label: "Baldr's Ratio", text: 'Aim for defense to lead, with speed and dexterity close behind.' },
    { id: 'balanced', label: 'Balanced Build', text: 'Aim for all four stats to stay close together.' },
    { id: 'custom', label: 'Custom Build', text: 'Set your own target weights below.' },
  ] as const;
  const [build, setBuild] = useState<(typeof buildTargets)[number]['id']>('balanced');
  const [custom, setCustom] = useState({ strength: 25, defense: 25, speed: 25, dexterity: 25 });

  const targetPercentages = useMemo(() => {
    if (build === 'balanced') return { strength: 25, defense: 25, speed: 25, dexterity: 25 };
    if (build === 'hanks') return { strength: 30, defense: 30, speed: 20, dexterity: 20 };
    if (build === 'baldr') return { strength: 20, defense: 35, speed: 25, dexterity: 20 };
    const sum = custom.strength + custom.defense + custom.speed + custom.dexterity || 100;
    return {
      strength: (custom.strength / sum) * 100,
      defense: (custom.defense / sum) * 100,
      speed: (custom.speed / sum) * 100,
      dexterity: (custom.dexterity / sum) * 100,
    };
  }, [build, custom]);

  const closeness = (key: keyof typeof values) => {
    const diff = Math.abs(percentages[key] - targetPercentages[key]);
    return Math.max(0, 100 - diff * 2);
  };

  const hankBalance = values.strength + values.defense - (values.speed + values.dexterity);
  const now = Date.now();
  const weekRecord = history.find((record) => now - record.timestamp <= 7 * 86_400_000 && record.timestamp < now - 6 * 86_400_000) ?? history[0];
  const monthRecord = history.find((record) => now - record.timestamp <= 30 * 86_400_000 && record.timestamp < now - 25 * 86_400_000) ?? history[0];
  const weekChange = weekRecord ? values.strength + values.defense + values.speed + values.dexterity - weekRecord.battleTotal : null;
  const monthChange = monthRecord ? total - monthRecord.battleTotal : null;

  const battleScore = Math.min(100, Math.round(total / 100000));
  const balanceScore = Math.round(
    (100 - (Math.abs(percentages.strength - 25) + Math.abs(percentages.defense - 25) + Math.abs(percentages.speed - 25) + Math.abs(percentages.dexterity - 25)) / 2) *
      1,
  );
  const trainingScore = Math.min(100, Math.round((stats.strength.modifier + stats.defense.modifier + stats.speed.modifier + stats.dexterity.modifier) / 4 + 50));
  const accountScore = Math.min(100, Math.round(player.profile.level));
  const financialScore = Math.min(100, Math.round((player.networth?.total ?? 0) / 1000000));
  const activityScore = player.profile.lastAction.timestamp > (Date.now() / 1000 - 86400) ? 100 : 40;

  return (
    <div className="company-grid">
      <section className="card company-health-card" aria-labelledby="battle-analytics-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Analytics</span>
            <h2 id="battle-analytics-title">Battle-stat analytics</h2>
          </div>
          <span className="chip chip-soft">Total {formatCompact(total)}</span>
        </div>

        <div className="health-rows">
          {(['strength', 'defense', 'speed', 'dexterity'] as const).map((key) => (
            <div className="health-row" key={key}>
              <div className="health-row-top">
                <span>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                <strong>{formatCompact(values[key])}</strong>
              </div>
              <div className="meter health-meter" aria-hidden="true">
                <span style={{ width: `${percentages[key]}%` }} />
              </div>
              <p className="player-bar-foot">
                {percentages[key].toFixed(1)}% of total · modifier {stats[key].modifier > 0 ? '+' : ''}{stats[key].modifier}%
              </p>
            </div>
          ))}
        </div>

        <dl className="health-facts">
          <div>
            <dt>Strength : Defense</dt>
            <dd>{ratio(values.strength, values.defense)}</dd>
          </div>
          <div>
            <dt>Strength : Speed</dt>
            <dd>{ratio(values.strength, values.speed)}</dd>
          </div>
          <div>
            <dt>Defense : Dexterity</dt>
            <dd>{ratio(values.defense, values.dexterity)}</dd>
          </div>
          <div>
            <dt>Speed : Dexterity</dt>
            <dd>{ratio(values.speed, values.dexterity)}</dd>
          </div>
          <div>
            <dt>Hank&apos;s balance</dt>
            <dd className={hankBalance >= 0 ? 'is-positive' : 'is-negative'}>{formatNumber(hankBalance)}</dd>
          </div>
          <div>
            <dt>7-day change</dt>
            <dd>{weekChange === null ? 'No history yet' : `${weekChange >= 0 ? '+' : ''}${formatCompact(weekChange)}`}</dd>
          </div>
          <div>
            <dt>30-day change</dt>
            <dd>{monthChange === null ? 'No history yet' : `${monthChange >= 0 ? '+' : ''}${formatCompact(monthChange)}`}</dd>
          </div>
        </dl>
      </section>

      <section className="card company-health-card" aria-labelledby="build-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Build planner</span>
            <h2 id="build-title">Build comparison and target</h2>
          </div>
        </div>

        <div className="filter-chips" role="group" aria-label="Choose build target">
          {buildTargets.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`filter-chip ${build === item.id ? 'is-active' : ''}`}
              onClick={() => setBuild(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="money-note">{buildTargets.find((item) => item.id === build)?.text}</p>

        {build === 'custom' && (
          <div className="player-stat-groups">
            {(['strength', 'defense', 'speed', 'dexterity'] as const).map((key) => (
              <label className="number-field" key={key}>
                <span>{key.charAt(0).toUpperCase() + key.slice(1)} target %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={custom[key]}
                  onChange={(event) => setCustom((previous) => ({ ...previous, [key]: Number(event.target.value) || 0 }))}
                />
              </label>
            ))}
          </div>
        )}

        <div className="health-rows">
          {(['strength', 'defense', 'speed', 'dexterity'] as const).map((key) => (
            <div className="health-row" key={key}>
              <div className="health-row-top">
                <span>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                <strong>{closeness(key).toFixed(0)}% to target</strong>
              </div>
              <div className="meter health-meter" aria-hidden="true">
                <span style={{ width: `${closeness(key)}%` }} />
              </div>
              <p className="player-bar-foot">
                Current {percentages[key].toFixed(1)}% · target {targetPercentages[key].toFixed(1)}%
              </p>
            </div>
          ))}
        </div>

        <dl className="health-facts">
          <div>
            <dt>Hank&apos;s Tank check</dt>
            <dd className={hankBalance >= 0 ? 'is-positive' : 'is-negative'}>
              {hankBalance >= 0 ? 'Strength + defense leads' : 'Speed + dexterity leads'}
            </dd>
          </div>
          <div>
            <dt>Build score</dt>
            <dd>{build === 'balanced' ? `${balanceScore}/100` : 'See target closeness'}</dd>
          </div>
        </dl>
      </section>

      <section className="card company-health-card" aria-labelledby="score-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Player scores</span>
            <h2 id="score-title">Advanced player scoring</h2>
          </div>
        </div>
        <p className="money-note">
          These scores are Tornwatch estimates. They are not official Torn rankings.
        </p>
        <div className="health-rows">
          {[
            ['Battle development', battleScore, 'Based on total battle stats.'],
            ['Training efficiency', trainingScore, 'Based on stat modifiers.'],
            ['Account progression', accountScore, 'Based on player level.'],
            ['Financial growth', financialScore, 'Based on estimated net worth.'],
            ['Activity consistency', activityScore, 'Based on last action recency.'],
          ].map(([label, value, text]) => (
            <div className="health-row" key={String(label)}>
              <div className="health-row-top">
                <span>{label}</span>
                <strong>{value}/100</strong>
              </div>
              <div className="meter health-meter" aria-hidden="true">
                <span style={{ width: `${value}%` }} />
              </div>
              <p className="player-bar-foot">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function PlayerIntelPage({ player, warnings, source, nowMs, onOpenConnect }: PlayerIntelPageProps) {
  const [activeTab, setActiveTab] = useState<Tab>('Overview');
  const storageKey = player ? `tornwatch:player-history:${player.profile.id}` : '';

  const [history, setHistory] = useState<HistoryRecord[]>(() =>
    storageKey ? readStore<HistoryRecord[]>(storageKey, []) : [],
  );

  useEffect(() => {
    if (!player || !storageKey) return;
    const battleTotal = player.battleStats?.total ?? 0;
    const record: HistoryRecord = {
      timestamp: nowMs,
      battleTotal,
      networth: player.networth?.total ?? 0,
      level: player.profile.level,
    };
    setHistory((previous) => {
      const last = previous[previous.length - 1];
      if (last && nowMs - last.timestamp < 60 * 60 * 1000) {
        const updated = [...previous];
        updated[updated.length - 1] = record;
        writeStore(storageKey, updated);
        return updated;
      }
      const next = [...previous, record].slice(-200);
      writeStore(storageKey, next);
      return next;
    });
  }, [player?.profile.id, nowMs, storageKey]);

  if (!player) {
    return (
      <div className="page">
        <div className="page-heading">
          <div>
            <span className="eyebrow">Player intelligence</span>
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
        <section className="card">
          <div className="empty-state">
            <div className="empty-icon">
              <UserRound size={22} />
            </div>
            <h3>No player linked</h3>
            <p>Connect a read-only Torn API key from the player account to see the profile and analytics.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenConnect}>
              <Award size={15} /> API settings
            </button>
          </div>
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
          <span className="eyebrow">HEX II Player Intelligence</span>
          <h1>
            {profile.name} <em>profile and analytics.</em>
          </h1>
          <p>Premium player profile, live status, overview, battle stats, financials and activity.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-lime-soft">
            <Shield size={12} /> Level {formatNumber(profile.level)}
          </span>
          <span className="chip chip-soft">
            <Award size={12} /> {profile.rank}
          </span>
          <span className={`chip ${accessIssues.length === 0 ? 'chip-good' : 'chip-warn'}`}>{keyLevel}</span>
          <span className="chip chip-soft">ID #{profile.id}</span>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="notice notice-warn" role="status">
          <Activity size={18} />
          <div>
            <strong>Some account data needs more access.</strong>
            <ul>
              {warnings.map((warning) => (
                <li key={warning.module}>
                  <b>{warning.module}:</b> {warning.message}
                </li>
              ))}
            </ul>
          </div>
          <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
            Open API settings
          </button>
        </div>
      )}

      <section className="card player-hero hex-profile-hero">
        <div className="player-hero-head">
          <div className="hex-banner" aria-hidden="true" />
          <div className="hex-hero-row">
            <div className="avatar avatar-xl" aria-hidden="true">
              {profile.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="player-identity">
              <span className="eyebrow">Player profile</span>
              <h2>
                {profile.name} <span className="player-level">Level {formatNumber(profile.level)}</span>
              </h2>
              <p>{[profile.title, profile.rank, profile.role].filter(Boolean).join(' · ')}</p>
              <div className="player-tags">
                <span className={`status-pill status-${profile.lastAction.status === 'Online' ? 'online' : profile.lastAction.status === 'Idle' ? 'idle' : 'offline'}`}>
                  <span className="status-dot" />
                  {profile.lastAction.status}
                </span>
                {profile.donatorStatus && <span className="chip chip-lime-soft">{profile.donatorStatus}</span>}
                {profile.status.state !== 'Okay' && <span className="chip chip-warn">{profile.status.description}</span>}
                {profile.property && <span className="chip chip-soft">{profile.property}</span>}
              </div>
            </div>
            <div className="player-hero-side">
              <span>Last action</span>
              <strong>{new Date(profile.lastAction.timestamp * 1000).toLocaleString()}</strong>
              <small>Account age {pluralize(profile.age, 'day')}</small>
            </div>
          </div>
        </div>
        <dl className="health-facts">
          <div>
            <dt>Torn ID</dt>
            <dd>#{profile.id}</dd>
          </div>
          <div>
            <dt>Joined</dt>
            <dd>{profile.signedUp ? new Date(profile.signedUp * 1000).toLocaleDateString() : 'Unknown'}</dd>
          </div>
          <div>
            <dt>Faction</dt>
            <dd>{profile.factionId ? `#${profile.factionId}` : 'None'}</dd>
          </div>
          <div>
            <dt>Awards</dt>
            <dd>{formatNumber(profile.awards)}</dd>
          </div>
          <div>
            <dt>Life</dt>
            <dd>
              {formatNumber(profile.life.current)} / {formatNumber(profile.life.maximum)}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{profile.status.description}</dd>
          </div>
        </dl>
      </section>

      <section className="card" aria-labelledby="live-status-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Live status</span>
            <h2 id="live-status-title">Energy, nerve, happy and life</h2>
          </div>
        </div>
        <BarsCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
      </section>

      <div className="hex-tabs" role="tablist" aria-label="Player profile sections">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={`hex-tab ${activeTab === tab ? 'is-active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'Overview' && (
        <div className="company-grid">
          <article className="stat-card company-stat">
            <div className="stat-head">
              <span className="stat-icon is-good">
                <TrendingUp size={16} />
              </span>
              <span className="stat-label">Net worth</span>
            </div>
            <div className="stat-value company-stat-value">{networth ? formatDollars(networth.total, true) : '—'}</div>
            <div className="stat-foot">{money ? `Daily change ${money.dailyNetworth >= 0 ? '+' : ''}${formatDollars(money.dailyNetworth, true)}` : 'Needs Limited Access'}</div>
          </article>
          <article className="stat-card company-stat">
            <div className="stat-head">
              <span className="stat-icon">
                <Zap size={16} />
              </span>
              <span className="stat-label">Battle stats</span>
            </div>
            <div className="stat-value company-stat-value">{battleStats ? formatCompact(battleStats.total) : '—'}</div>
            <div className="stat-foot">
              {battleStats
                ? `Str ${formatCompact(battleStats.strength.value)} · Def ${formatCompact(battleStats.defense.value)} · Spd ${formatCompact(battleStats.speed.value)} · Dex ${formatCompact(battleStats.dexterity.value)}`
                : 'Needs Limited Access'}
            </div>
          </article>
          <article className="stat-card company-stat">
            <div className="stat-head">
              <span className="stat-icon">
                <Award size={16} />
              </span>
              <span className="stat-label">Merits</span>
            </div>
            <div className="stat-value company-stat-value">{merits ? formatNumber(merits.available) : '—'}</div>
            <div className="stat-foot">{merits ? `${formatNumber(merits.used)} used · ${pluralize(merits.medals, 'medal')}` : 'Needs access'}</div>
          </article>
          <article className="stat-card company-stat">
            <div className="stat-head">
              <span className="stat-icon">
                <Crosshair size={16} />
              </span>
              <span className="stat-label">Cash in hand</span>
            </div>
            <div className="stat-value company-stat-value">{money ? formatDollars(money.wallet, true) : '—'}</div>
            <div className="stat-foot">{money ? `${formatNumber(money.points)} points` : 'Needs Limited Access'}</div>
          </article>
        </div>
      )}

      {activeTab === 'Overview' && (
        <div className="company-grid company-grid-even">
          <MoneyCard player={player} onOpenConnect={onOpenConnect} />
          <BattleStatsCard player={player} onOpenConnect={onOpenConnect} />
        </div>
      )}

      {activeTab === 'Overview' && (
        <div className="company-grid company-grid-even">
          <NetworthCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
          <EventsCard events={player.events} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        </div>
      )}

      {activeTab === 'Battle Stats' && (
        <>
          <BattleStatsCard player={player} onOpenConnect={onOpenConnect} />
          <BattleAnalytics player={player} history={history} />
        </>
      )}

      {activeTab === 'Activity' && (
        <div className="company-grid company-grid-even">
          <EventsCard events={player.events} nowMs={nowMs} onOpenConnect={onOpenConnect} />
          <LogsCard logs={player.logs} warnings={warnings} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        </div>
      )}

      {activeTab === 'Drugs & Health' && (
        <div className="company-grid company-grid-even">
          <BarsCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
          <EducationCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        </div>
      )}

      {activeTab === 'Crimes' && <PersonalStatsCard player={player} onOpenConnect={onOpenConnect} />}

      {activeTab === 'Work' && <WorkCard player={player} onOpenConnect={onOpenConnect} />}

      {activeTab === 'Job & Education' && <EducationCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />}

      {activeTab === 'Awards' && (
        <div className="company-grid company-grid-even">
          <AwardsCard kind="honors" awards={player.honors} onOpenConnect={onOpenConnect} />
          <AwardsCard kind="medals" awards={player.medals} onOpenConnect={onOpenConnect} />
        </div>
      )}

      {activeTab === 'Perks' && (
        <div className="company-grid company-grid-even">
          <SkillsCard player={player} onOpenConnect={onOpenConnect} />
          <section className="card company-health-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">Merits</span>
                <h2>Merit upgrades</h2>
              </div>
            </div>
            <p className="money-note">
              {merits
                ? `${formatNumber(merits.available)} available · ${formatNumber(merits.used)} used · ${pluralize(merits.upgrades.length, 'upgrade')}`
                : 'Merits are not loaded for this key.'}
            </p>
          </section>
        </div>
      )}

      {activeTab === 'All Stats' && <PersonalStatsCard player={player} onOpenConnect={onOpenConnect} />}

      {activeTab === 'History' && (
        <div className="company-grid company-grid-even">
          <LogsCard logs={player.logs} warnings={warnings} nowMs={nowMs} onOpenConnect={onOpenConnect} />
          <section className="card company-health-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">History</span>
                <h2>Local profile history</h2>
              </div>
            </div>
            <p className="money-note">
              {history.length > 0
                ? `${pluralize(history.length, 'saved snapshot')}. History grows as you sync.`
                : 'No saved history yet. Sync again later to build a trend.'}
            </p>
          </section>
        </div>
      )}

      {activeTab === 'Financials' && (
        <div className="company-grid company-grid-even">
          <MoneyCard player={player} onOpenConnect={onOpenConnect} />
          <NetworthCard player={player} nowMs={nowMs} onOpenConnect={onOpenConnect} />
        </div>
      )}

      {activeTab === 'Faction' && (
        <section className="card company-health-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">Faction</span>
              <h2>Faction information</h2>
            </div>
          </div>
          <dl className="health-facts">
            <div>
              <dt>Faction ID</dt>
              <dd>{profile.factionId ? `#${profile.factionId}` : 'None'}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{profile.role}</dd>
            </div>
            <div>
              <dt>Property</dt>
              <dd>{profile.property || 'None'}</dd>
            </div>
            <div>
              <dt>Spouse</dt>
              <dd>{profile.spouse ? profile.spouse.name : 'None'}</dd>
            </div>
          </dl>
          <p className="money-note">Detailed faction history and contributions need faction data and future phases.</p>
        </section>
      )}

      <p className="page-note">
        Player data comes from Torn API v2 for the player who owns the key. It is read-only. Scores and history are Tornwatch estimates, not official Torn values.
      </p>
    </div>
  );
}
