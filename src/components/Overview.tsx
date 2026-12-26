import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CircleAlert,
  Crosshair,
  Flame,
  Info,
  Radar,
  Swords,
  Target,
  Users,
} from 'lucide-react';
import type { Page } from '../App';
import type { Snapshot, TrackerAlert, TrackerSettings } from '../../shared/types';
import {
  formatClock,
  formatCompact,
  formatCountdown,
  formatDuration,
  formatNumber,
  pluralize,
  relativeTime,
} from '../lib/format';
import { attentionAlerts, countOnline, openAlertCount } from '../lib/trackers';
import { ActivityBadge, Avatar, EmptyState, FeedItem, severityIcon } from './ui';

interface OverviewProps {
  snapshot: Snapshot;
  nowMs: number;
  alerts: TrackerAlert[];
  trackers: TrackerSettings;
  onOpenMember: (memberId: number) => void;
  onNavigate: (page: Page) => void;
}

const ACTIVITY_ORDER: Record<string, number> = { Online: 0, Idle: 1, Offline: 2 };

function useLiveNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function ChainCard({
  snapshot,
  target,
  onNavigate,
}: {
  snapshot: Snapshot;
  target: number;
  onNavigate: (page: Page) => void;
}) {
  const liveNow = useLiveNow(1000);
  const { chain, faction } = snapshot;
  const elapsed = Math.max(0, Math.floor((liveNow - snapshot.fetchedAt) / 1000));
  const active = chain.current > 0;
  const timeout = active ? Math.max(0, chain.timeout - elapsed) : 0;
  const safeTarget = Math.max(1, target);
  const progress = Math.min(100, (chain.current / safeTarget) * 100);
  const remaining = Math.max(0, safeTarget - chain.current);
  const reached = chain.current >= safeTarget;
  const chainAge = Math.max(0, Math.floor(liveNow / 1000) - chain.start);

  let description: string;
  if (!active) description = 'No chain is running. The next one starts with your first landed hit.';
  else if (reached) description = 'Target cleared. Keep the chain alive to protect the respect multiplier.';
  else if (timeout <= 0) description = 'The timer ran out. Torn may show the old chain until it resets.';
  else description = `${pluralize(remaining, 'hit')} left before you reach the target.`;

  const chipLabel = !active ? 'Idle' : reached ? 'Target reached' : timeout <= 0 ? 'Expired' : 'In progress';

  return (
    <section className={`chain-card ${active ? 'is-active' : 'is-idle'}`} aria-labelledby="chain-title">
      <Flame className="chain-watermark" size={280} strokeWidth={0.7} aria-hidden="true" />
      <div className="chain-top">
        <span className="kicker kicker-lime">
          <Flame size={13} /> Chain status
        </span>
        <span className="chip chip-lime-soft">{chipLabel}</span>
      </div>

      <div className="chain-main">
        <div className="chain-count">
          <span className="chain-number">{formatNumber(chain.current)}</span>
          <span className="chain-target">/ {formatNumber(safeTarget)}</span>
        </div>
        <p className="chain-desc">{description}</p>
      </div>

      <div
        className="chain-progress"
        role="progressbar"
        aria-label="Chain progress toward target"
        aria-valuemin={0}
        aria-valuemax={safeTarget}
        aria-valuenow={Math.min(chain.current, safeTarget)}
      >
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="chain-foot">
        <div>
          <span className="chain-foot-label">Breaks in</span>
          <strong className="mono">{active ? formatCountdown(timeout) : '—'}</strong>
        </div>
        <div>
          <span className="chain-foot-label">Chain age</span>
          <strong>{active && timeout > 0 ? formatDuration(chainAge) : '—'}</strong>
        </div>
        <div>
          <span className="chain-foot-label">Best chain</span>
          <strong>{formatNumber(faction.bestChain)}</strong>
        </div>
        <button type="button" className="chain-link" onClick={() => onNavigate('trackers')}>
          Edit target <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}

function PulseCard({ snapshot }: { snapshot: Snapshot }) {
  const stats = countOnline(snapshot.members);
  const total = snapshot.members.length;
  const onlineMembers = snapshot.members
    .filter((member) => member.lastAction.status === 'Online')
    .sort((a, b) => b.lastAction.timestamp - a.lastAction.timestamp);
  const percent = total > 0 ? Math.round((stats.online / total) * 100) : 0;
  const firstNames = onlineMembers.slice(0, 3).map((member) => member.name.split(' ')[0]);
  const onlineText =
    stats.online === 0
      ? 'Nobody is online right now.'
      : `${firstNames.join(', ')}${stats.online > 3 ? ` +${stats.online - 3} more` : ''} ${stats.online === 1 ? 'is' : 'are'} online.`;

  return (
    <section className="card pulse-card" aria-labelledby="pulse-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Right now</span>
          <h2 id="pulse-title">Faction pulse</h2>
        </div>
        <span className="chip chip-soft">{percent}% online</span>
      </div>

      <div className="pulse-figure">
        <span className="pulse-number">{stats.online}</span>
        <span className="pulse-total">
          of {total}
          <br />
          members online
        </span>
      </div>

      <div
        className="status-bar"
        role="img"
        aria-label={`${stats.online} online, ${stats.idle} idle, ${stats.offline} offline`}
      >
        {total > 0 && (
          <>
            <span className="seg seg-online" style={{ width: `${(stats.online / total) * 100}%` }} />
            <span className="seg seg-idle" style={{ width: `${(stats.idle / total) * 100}%` }} />
            <span className="seg seg-offline" style={{ width: `${(stats.offline / total) * 100}%` }} />
          </>
        )}
      </div>

      <div className="pulse-legend">
        <span>
          <i className="legend-dot dot-online" /> Online <strong>{stats.online}</strong>
        </span>
        <span>
          <i className="legend-dot dot-idle" /> Idle <strong>{stats.idle}</strong>
        </span>
        <span>
          <i className="legend-dot dot-offline" /> Offline <strong>{stats.offline}</strong>
        </span>
      </div>

      <div className="pulse-people">
        <div className="avatar-stack">
          {onlineMembers.slice(0, 7).map((member) => (
            <Avatar key={member.id} id={member.id} name={member.name} size="sm" />
          ))}
        </div>
        <p>{onlineText}</p>
      </div>
    </section>
  );
}

function ActivityPulse({ snapshot, nowMs }: { snapshot: Snapshot; nowMs: number }) {
  const midnight = new Date(nowMs);
  midnight.setHours(0, 0, 0, 0);
  const midnightSeconds = Math.floor(midnight.getTime() / 1000);

  const days = Array.from({ length: 7 }, (_, index) => {
    const offset = 6 - index;
    const start = midnightSeconds - offset * 86_400;
    const end = start + 86_400;
    const attacks = snapshot.activities.filter(
      (item) => item.kind === 'attack' && item.tag !== 'Defense' && item.timestamp >= start && item.timestamp < end,
    ).length;
    const crimes = snapshot.activities.filter(
      (item) => item.kind === 'crime' && item.timestamp >= start && item.timestamp < end,
    ).length;
    const label =
      offset === 0
        ? 'Today'
        : new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(new Date(start * 1000));
    return { start, attacks, crimes, label };
  });

  const max = Math.max(1, ...days.map((day) => Math.max(day.attacks, day.crimes)));
  const totalAttacks = days.reduce((sum, day) => sum + day.attacks, 0);
  const totalCrimes = days.reduce((sum, day) => sum + day.crimes, 0);
  const partial = snapshot.warnings.some((warning) => warning.module === 'attacks' || warning.module === 'crimes');

  return (
    <section className="card chart-card" aria-labelledby="chart-title">
      <div className="card-head">
        <div>
          <span className="eyebrow">Last 7 days</span>
          <h2 id="chart-title">Activity pulse</h2>
        </div>
        <div className="chart-legend">
          <span>
            <i className="legend-dot dot-attack" /> Outgoing attacks
          </span>
          <span>
            <i className="legend-dot dot-crime" /> Crimes
          </span>
        </div>
      </div>

      <div className="chart-summary">
        <span>
          <strong>{formatNumber(totalAttacks)}</strong> outgoing attacks
        </span>
        <span>
          <strong>{formatNumber(totalCrimes)}</strong> organized crimes
        </span>
        <span className="chart-summary-note">From the latest feed · local time</span>
      </div>

      <div
        className="chart"
        role="img"
        aria-label={`Activity over the last seven days: ${totalAttacks} outgoing attacks and ${totalCrimes} organized crimes.`}
      >
        {days.map((day) => (
          <div className="chart-col" key={day.start}>
            <div className="chart-bars">
              <div
                className={`chart-bar bar-attack ${day.attacks === 0 ? 'is-zero' : ''}`}
                style={{ height: `${Math.max(3, (day.attacks / max) * 100)}%` }}
                title={`${pluralize(day.attacks, 'attack')} on ${day.label}`}
              >
                {day.attacks > 0 && <span className="chart-tip">{day.attacks}</span>}
              </div>
              <div
                className={`chart-bar bar-crime ${day.crimes === 0 ? 'is-zero' : ''}`}
                style={{ height: `${Math.max(3, (day.crimes / max) * 100)}%` }}
                title={`${pluralize(day.crimes, 'organized crime')} on ${day.label}`}
              >
                {day.crimes > 0 && <span className="chart-tip">{day.crimes}</span>}
              </div>
            </div>
            <span className={`chart-day ${day.label === 'Today' ? 'is-today' : ''}`}>{day.label}</span>
          </div>
        ))}
      </div>

      {partial && (
        <p className="module-note">
          <Info size={13} /> Partial data: attacks or organized crimes need a key with Faction API access.
        </p>
      )}
    </section>
  );
}

export function Overview({ snapshot, nowMs, alerts, trackers, onOpenMember, onNavigate }: OverviewProps) {
  const { faction, members, activities, warnings, rankedWar } = snapshot;
  const stats = countOnline(members);
  const alarmList = attentionAlerts(alerts);
  const openedAlerts = openAlertCount(alerts);
  const activeTrackers = [
    trackers.chainEnabled,
    trackers.inactivityEnabled,
    trackers.onlineEnabled,
    trackers.respectEnabled,
  ].filter(Boolean).length;

  const outgoing = activities.filter((item) => item.kind === 'attack' && item.tag !== 'Defense');
  const outgoingWins = outgoing.filter((item) => item.tone === 'win').length;
  const winRate = outgoing.length > 0 ? Math.round((outgoingWins / outgoing.length) * 100) : 0;
  const attacksUnavailable = warnings.some((warning) => warning.module === 'attacks');

  const previewMembers = [...members]
    .sort(
      (a, b) =>
        (ACTIVITY_ORDER[a.lastAction.status] ?? 3) - (ACTIVITY_ORDER[b.lastAction.status] ?? 3) ||
        b.lastAction.timestamp - a.lastAction.timestamp,
    )
    .slice(0, 6);
  const recentActivity = [...activities].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);

  const warValue = !rankedWar ? '—' : rankedWar.won === null ? 'Live' : rankedWar.won ? 'Victory' : 'Defeat';
  const warTone = !rankedWar || rankedWar.won === null ? '' : rankedWar.won ? 'is-win' : 'is-loss';
  const warFoot = rankedWar
    ? `vs ${rankedWar.opponent?.name ?? 'Unknown'} · ${formatNumber(rankedWar.ourScore)}–${formatNumber(rankedWar.theirScore)}`
    : 'No ranked wars on record.';

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Overview · {new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(nowMs))}</span>
          <h1>
            Eyes on <em>{faction.name}.</em>
          </h1>
          <p>Chain, roster and recent action in one calm view. Everything here is built from your current snapshot.</p>
        </div>
      </div>

      <div className="hero-grid">
        <ChainCard snapshot={snapshot} target={trackers.chainTarget} onNavigate={onNavigate} />
        <PulseCard snapshot={snapshot} />
      </div>

      <div className="stat-grid">
        <article className="stat-card">
          <div className="stat-head">
            <span className="stat-icon">
              <Target size={16} />
            </span>
            <span className="stat-label">Faction respect</span>
          </div>
          <div className="stat-value" title={formatNumber(faction.respect)}>
            {formatCompact(faction.respect)}
          </div>
          <div className="stat-foot">
            {faction.rankName} {faction.rankDivision} · #{faction.rankPosition} ranked · {formatNumber(faction.daysOld)} days old
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-head">
            <span className="stat-icon">
              <Swords size={16} />
            </span>
            <span className="stat-label">Last ranked war</span>
          </div>
          <div className={`stat-value stat-value-word ${warTone}`}>{warValue}</div>
          <div className="stat-foot">{warFoot}</div>
        </article>

        <article className="stat-card">
          <div className="stat-head">
            <span className="stat-icon">
              <Crosshair size={16} />
            </span>
            <span className="stat-label">Recent attacks</span>
          </div>
          <div className="stat-value">{attacksUnavailable ? '—' : formatNumber(outgoing.length)}</div>
          <div className="stat-foot">
            {attacksUnavailable
              ? 'Needs Faction API access on your key'
              : outgoing.length > 0
                ? `${winRate}% win rate · latest outgoing attacks`
                : 'No outgoing attacks in the latest feed'}
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-head">
            <span className={`stat-icon ${openedAlerts > 0 ? 'is-warn' : 'is-good'}`}>
              <CircleAlert size={16} />
            </span>
            <span className="stat-label">Open alerts</span>
          </div>
          <div className="stat-value">{openedAlerts}</div>
          <div className="stat-foot">
            {activeTrackers === 0
              ? 'No trackers switched on'
              : `${activeTrackers} of 4 trackers on · ${openedAlerts === 0 ? 'all clear' : 'need a look'}`}
          </div>
        </article>
      </div>

      <div className="overview-grid">
        <ActivityPulse snapshot={snapshot} nowMs={nowMs} />

        <section className="card alerts-card" aria-labelledby="alerts-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">Signal, not noise</span>
              <h2 id="alerts-title">Needs attention</h2>
            </div>
            <button type="button" className="card-link" onClick={() => onNavigate('trackers')}>
              Trackers <ArrowRight size={14} />
            </button>
          </div>

          {alarmList.length === 0 ? (
            <EmptyState
              icon={<Radar size={20} />}
              title="No trackers are on"
              text="Switch on a tracker to see chain, inactivity, online and respect alerts here."
            >
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('trackers')}>
                Set up trackers
              </button>
            </EmptyState>
          ) : (
            <div className="alert-list">
              {alarmList.map((alert) => {
                const Icon = severityIcon[alert.severity];
                return (
                  <div className={`alert-row severity-${alert.severity}`} key={alert.id}>
                    <span className="alert-icon">
                      <Icon size={17} />
                    </span>
                    <div className="alert-copy">
                      <strong>{alert.title}</strong>
                      <p>{alert.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card roster-card" aria-labelledby="roster-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">Roster</span>
              <h2 id="roster-title">Who&rsquo;s on the field</h2>
            </div>
            <button type="button" className="card-link" onClick={() => onNavigate('members')}>
              All {members.length} members <ArrowRight size={14} />
            </button>
          </div>

          {previewMembers.length === 0 ? (
            <EmptyState
              icon={<Users size={20} />}
              title="No members found"
              text="Torn returned an empty roster for this faction. Check the faction ID or try again."
            />
          ) : (
            <div className="roster-list">
              {previewMembers.map((member) => (
                <button
                  type="button"
                  className="roster-row"
                  key={member.id}
                  onClick={() => onOpenMember(member.id)}
                  aria-label={`Open details for ${member.name}`}
                >
                  <Avatar id={member.id} name={member.name} size="md" />
                  <span className="roster-copy">
                    <strong>{member.name}</strong>
                    <span>
                      {member.position} · Lv {member.level}
                    </span>
                  </span>
                  <ActivityBadge member={member} />
                  <span className="roster-time" title={formatClock(member.lastAction.timestamp)}>
                    {relativeTime(member.lastAction.timestamp, nowMs)}
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="roster-footnote">
            <span>
              <i className="legend-dot dot-online" /> {stats.online} online
            </span>
            <span>
              <i className="legend-dot dot-idle" /> {stats.idle} idle
            </span>
            <span>
              <i className="legend-dot dot-offline" /> {stats.offline} offline
            </span>
          </div>
        </section>

        <section className="card recent-card" aria-labelledby="recent-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">Latest</span>
              <h2 id="recent-title">Recent activity</h2>
            </div>
            <button type="button" className="card-link" onClick={() => onNavigate('activity')}>
              Full feed <ArrowRight size={14} />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState
              icon={<Radar size={20} />}
              title="No activity in this feed"
              text="Sync again after Torn records attacks, crimes or faction news. Some sources may need extra key access."
            />
          ) : (
            <div className="feed-list feed-list-compact">
              {recentActivity.map((item) => (
                <FeedItem key={item.id} item={item} nowMs={nowMs} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
