import { ArrowRight, Bell, BellOff, BellRing, CircleAlert, Flame, Hourglass, KeyRound, Radar, Star, Trash2, TrendingUp, Users, Wifi } from 'lucide-react';
import type { Page } from '../App';
import type { MemberInfo, Snapshot, TrackerAlert, TrackerId, TrackerSettings } from '../../shared/types';
import { ALERT_LOG_LIMIT, TRACKER_LABEL, type AlertLogEntry } from '../lib/alerts';
import { formatClock, formatCompact, formatNumber, pluralize, relativeTime } from '../lib/format';
import { countOnline, inactiveMembers, openAlertCount, TRACKER_LIMITS } from '../lib/trackers';
import {
  ActivityBadge,
  Avatar,
  EmptyState,
  ExternalLink,
  NumberField,
  severityIcon,
  Toggle,
} from './ui';

interface TrackersPageProps {
  snapshot: Snapshot;
  nowMs: number;
  settings: TrackerSettings;
  alerts: TrackerAlert[];
  watchlist: number[];
  alertLog: AlertLogEntry[];
  browserAlerts: boolean;
  notifyPermission: NotificationPermission | 'unsupported';
  onChange: (next: TrackerSettings) => void;
  onToggleWatch: (memberId: number) => void;
  onToggleBrowserAlerts: (next: boolean) => void;
  onClearAlertLog: () => void;
  onOpenMember: (memberId: number) => void;
  onNavigate: (page: Page) => void;
  onOpenConnect: () => void;
}

function TrackerStatus({ enabled, alert }: { enabled: boolean; alert?: TrackerAlert }) {
  if (!enabled) {
    return (
      <p className="tracker-status status-off">
        <span className="status-dot" /> Tracker is off
      </p>
    );
  }
  if (!alert) return null;
  const Icon = severityIcon[alert.severity];
  return (
    <div className="tracker-result">
      <p className={`tracker-status status-${alert.severity}`}>
        <Icon size={14} />
        <span>{alert.title}</span>
      </p>
      <p className="tracker-detail">{alert.detail}</p>
    </div>
  );
}

function MemberWatchRow({
  member,
  nowMs,
  onOpenMember,
  onToggleWatch,
}: {
  member: MemberInfo;
  nowMs: number;
  onOpenMember: (memberId: number) => void;
  onToggleWatch: (memberId: number) => void;
}) {
  return (
    <div className="watch-row">
      <button
        type="button"
        className="member-cell"
        onClick={() => onOpenMember(member.id)}
        aria-label={`Open details for ${member.name}`}
      >
        <Avatar id={member.id} name={member.name} size="md" />
        <span className="member-copy">
          <strong>{member.name}</strong>
          <span>
            {member.position} · Lv {member.level}
          </span>
        </span>
      </button>
      <ActivityBadge member={member} />
      <span className="watch-time mono" title={formatClock(member.lastAction.timestamp)}>
        {relativeTime(member.lastAction.timestamp, nowMs)}
      </span>
      <button
        type="button"
        className="star-btn is-watched"
        aria-label={`Remove ${member.name} from watchlist`}
        title="Remove from watchlist"
        onClick={() => onToggleWatch(member.id)}
      >
        <Star size={17} fill="currentColor" />
      </button>
    </div>
  );
}

export function TrackersPage({
  snapshot,
  nowMs,
  settings,
  alerts,
  watchlist,
  alertLog,
  browserAlerts,
  notifyPermission,
  onChange,
  onToggleWatch,
  onToggleBrowserAlerts,
  onClearAlertLog,
  onOpenMember,
  onNavigate,
  onOpenConnect,
}: TrackersPageProps) {
  const { chain, faction, members, warnings, source } = snapshot;
  const nowSeconds = Math.floor(nowMs / 1000);
  const stats = countOnline(members);
  const inactive = inactiveMembers(members, settings.inactivityHours, nowSeconds);
  const watchedMembers = watchlist
    .map((id) => members.find((member) => member.id === id))
    .filter((member): member is MemberInfo => Boolean(member));
  const enabledCount = [
    settings.chainEnabled,
    settings.inactivityEnabled,
    settings.onlineEnabled,
    settings.respectEnabled,
  ].filter(Boolean).length;
  const openAlerts = openAlertCount(alerts);

  const alertFor = (tracker: TrackerId) => alerts.find((alert) => alert.tracker === tracker);
  const update = (patch: Partial<TrackerSettings>) => onChange({ ...settings, ...patch });

  const notifyOn = browserAlerts && notifyPermission === 'granted';
  const notifyBlocked = notifyPermission === 'unsupported' || notifyPermission === 'denied';
  let notifyNote: string;
  if (notifyPermission === 'unsupported') notifyNote = 'This browser does not support notifications.';
  else if (notifyPermission === 'denied') notifyNote = 'Notifications are blocked for this site. Allow them in the browser\u2019s site settings, then reload.';
  else if (notifyOn) notifyNote = 'On. A notification appears when an alert turns critical or warning while this page is open.';
  else if (browserAlerts) notifyNote = 'Saved as on, but the browser has not granted permission. Turn it off and on to ask again.';
  else notifyNote = 'Off. Turn on to get a desktop notification when an alert turns critical or warning. The browser asks for permission first.';

  const safeChainTarget = Math.max(1, settings.chainTarget);
  const chainProgress = Math.min(100, (chain.current / safeChainTarget) * 100);
  const safeRespectTarget = Math.max(1, settings.respectTarget);
  const respectProgress = Math.min(100, (faction.respect / safeRespectTarget) * 100);

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Trackers</span>
          <h1>
            Watch what <em>matters.</em>
          </h1>
          <p>Small rules that turn the live snapshot into signals. Switch a tracker on or off, and tune its limit.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Radar size={12} /> {enabledCount} of 4 trackers on
          </span>
          <span className={`chip ${openAlerts > 0 ? 'chip-warn' : 'chip-good'}`}>
            {openAlerts > 0 ? `${pluralize(openAlerts, 'open alert')}` : 'All clear'}
          </span>
        </div>
      </div>

      <div className="trackers-grid">
        <article
          className={`tracker-card ${settings.chainEnabled ? 'is-on' : 'is-off'} sev-${alertFor('chain')?.severity ?? 'off'}`}
        >
          <div className="tracker-top">
            <span className="tracker-icon">
              <Flame size={19} />
            </span>
            <Toggle
              checked={settings.chainEnabled}
              onChange={(next) => update({ chainEnabled: next })}
              label="Chain target tracker"
            />
          </div>
          <h2>Chain target</h2>
          <p className="tracker-desc">Follow the live chain and see how many hits are left before it reaches your goal.</p>
          <div className="tracker-reading">
            <strong>{formatNumber(chain.current)}</strong>
            <span>/ {formatNumber(settings.chainTarget)} hits</span>
          </div>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${chainProgress}%` }} />
          </div>
          <TrackerStatus enabled={settings.chainEnabled} alert={alertFor('chain')} />
          <NumberField
            label="Target hits"
            value={settings.chainTarget}
            min={TRACKER_LIMITS.chainTarget.min}
            max={TRACKER_LIMITS.chainTarget.max}
            step={TRACKER_LIMITS.chainTarget.step}
            disabled={!settings.chainEnabled}
            onCommit={(value) => update({ chainTarget: value })}
          />
        </article>

        <article
          className={`tracker-card ${settings.inactivityEnabled ? 'is-on' : 'is-off'} sev-${alertFor('inactivity')?.severity ?? 'off'}`}
        >
          <div className="tracker-top">
            <span className="tracker-icon">
              <Hourglass size={19} />
            </span>
            <Toggle
              checked={settings.inactivityEnabled}
              onChange={(next) => update({ inactivityEnabled: next })}
              label="Inactivity tracker"
            />
          </div>
          <h2>Inactivity watch</h2>
          <p className="tracker-desc">Flag members who stay offline longer than your limit, so no one drifts away unseen.</p>
          <div className="tracker-reading">
            <strong>{inactive.length}</strong>
            <span>offline {formatNumber(settings.inactivityHours)}h+</span>
          </div>
          {inactive.length > 0 ? (
            <div className="tracker-chips" aria-label="Members past the inactivity limit">
              {inactive.slice(0, 4).map((member) => (
                <span className="name-chip" key={member.id} title={`Offline for ${Math.floor((nowSeconds - member.lastAction.timestamp) / 3600)} hours`}>
                  {member.name}
                </span>
              ))}
              {inactive.length > 4 && <span className="name-chip name-chip-more">+{inactive.length - 4} more</span>}
            </div>
          ) : (
            <p className="tracker-quiet">No one is past this limit right now.</p>
          )}
          <TrackerStatus enabled={settings.inactivityEnabled} alert={alertFor('inactivity')} />
          <NumberField
            label="Hours offline"
            value={settings.inactivityHours}
            min={TRACKER_LIMITS.inactivityHours.min}
            max={TRACKER_LIMITS.inactivityHours.max}
            step={TRACKER_LIMITS.inactivityHours.step}
            disabled={!settings.inactivityEnabled}
            onCommit={(value) => update({ inactivityHours: value })}
          />
        </article>

        <article
          className={`tracker-card ${settings.onlineEnabled ? 'is-on' : 'is-off'} sev-${alertFor('online')?.severity ?? 'off'}`}
        >
          <div className="tracker-top">
            <span className="tracker-icon">
              <Wifi size={19} />
            </span>
            <Toggle
              checked={settings.onlineEnabled}
              onChange={(next) => update({ onlineEnabled: next })}
              label="Online floor tracker"
            />
          </div>
          <h2>Online floor</h2>
          <p className="tracker-desc">Warn when fewer members are online than your faction needs for coverage.</p>
          <div className="tracker-reading">
            <strong>{stats.online}</strong>
            <span>online of {members.length}</span>
          </div>
          <div className="meter meter-status" aria-hidden="true">
            {members.length > 0 && (
              <>
                <span className="meter-online" style={{ width: `${(stats.online / members.length) * 100}%` }} />
                <span className="meter-idle" style={{ width: `${(stats.idle / members.length) * 100}%` }} />
                <span className="meter-offline" style={{ width: `${(stats.offline / members.length) * 100}%` }} />
              </>
            )}
          </div>
          <TrackerStatus enabled={settings.onlineEnabled} alert={alertFor('online')} />
          <NumberField
            label="Minimum online"
            value={settings.onlineFloor}
            min={TRACKER_LIMITS.onlineFloor.min}
            max={Math.max(TRACKER_LIMITS.onlineFloor.min, members.length || TRACKER_LIMITS.onlineFloor.max)}
            step={TRACKER_LIMITS.onlineFloor.step}
            disabled={!settings.onlineEnabled}
            onCommit={(value) => update({ onlineFloor: value })}
          />
        </article>

        <article
          className={`tracker-card ${settings.respectEnabled ? 'is-on' : 'is-off'} sev-${alertFor('respect')?.severity ?? 'off'}`}
        >
          <div className="tracker-top">
            <span className="tracker-icon">
              <TrendingUp size={19} />
            </span>
            <Toggle
              checked={settings.respectEnabled}
              onChange={(next) => update({ respectEnabled: next })}
              label="Respect milestone tracker"
            />
          </div>
          <h2>Respect milestone</h2>
          <p className="tracker-desc">Follow progress toward your faction&rsquo;s next respect target.</p>
          <div className="tracker-reading">
            <strong>{formatCompact(faction.respect)}</strong>
            <span>/ {formatCompact(settings.respectTarget)}</span>
          </div>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${respectProgress}%` }} />
          </div>
          <TrackerStatus enabled={settings.respectEnabled} alert={alertFor('respect')} />
          <NumberField
            label="Respect target"
            value={settings.respectTarget}
            min={TRACKER_LIMITS.respectTarget.min}
            max={TRACKER_LIMITS.respectTarget.max}
            step={TRACKER_LIMITS.respectTarget.step}
            disabled={!settings.respectEnabled}
            onCommit={(value) => update({ respectTarget: value })}
          />
        </article>
      </div>

      <section className="card watchlist-card" aria-labelledby="watchlist-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Watchlist</span>
            <h2 id="watchlist-title">Members you&rsquo;re keeping close</h2>
          </div>
          <span className="chip chip-soft">
            <Star size={12} /> {pluralize(watchedMembers.length, 'member')} watched
          </span>
        </div>

        {watchedMembers.length === 0 ? (
          <EmptyState
            icon={<Star size={21} />}
            title="No one starred yet"
            text="Open the roster and tap the star next to a member. Their activity stays one glance away."
          >
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate('members')}>
              Open roster <ArrowRight size={14} />
            </button>
          </EmptyState>
        ) : (
          <div className="watch-list">
            {watchedMembers.map((member) => (
              <MemberWatchRow
                key={member.id}
                member={member}
                nowMs={nowMs}
                onOpenMember={onOpenMember}
                onToggleWatch={onToggleWatch}
              />
            ))}
          </div>
        )}
      </section>

      <section className="card alert-log-card" aria-labelledby="alert-log-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Signal history</span>
            <h2 id="alert-log-title">Alert log</h2>
          </div>
          <span className="chip chip-soft">
            <Bell size={12} /> {pluralize(alertLog.length, 'entry', 'entries')}
          </span>
        </div>

        <div className="alert-log-toggle">
          <span className="tracker-icon tracker-icon-light">
            {notifyOn ? <BellRing size={18} /> : <BellOff size={18} />}
          </span>
          <div className="alert-log-toggle-copy">
            <strong>Browser notifications</strong>
            <p>{notifyNote}</p>
          </div>
          <Toggle
            checked={notifyOn}
            onChange={onToggleBrowserAlerts}
            label="Browser notifications for new alerts"
            disabled={notifyBlocked}
          />
        </div>

        {alertLog.length === 0 ? (
          <EmptyState
            icon={<Bell size={21} />}
            title="No alerts logged yet"
            text="When a tracker turns critical or warning, it lands here with the time. The log stays in this browser."
          />
        ) : (
          <>
            <div className="alert-list alert-log-list">
              {alertLog.map((entry) => {
                const Icon = severityIcon[entry.severity];
                return (
                  <div className={`alert-row severity-${entry.severity}`} key={entry.id}>
                    <span className="alert-icon">
                      <Icon size={17} />
                    </span>
                    <div className="alert-copy">
                      <strong>{entry.title}</strong>
                      <p>{entry.detail}</p>
                      <p className="alert-log-meta">
                        {TRACKER_LABEL[entry.tracker]} ·{' '}
                        <time title={formatClock(Math.floor(entry.at / 1000))} dateTime={new Date(entry.at).toISOString()}>
                          {relativeTime(Math.floor(entry.at / 1000), nowMs)}
                        </time>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="alert-log-foot">
              <span>The newest {ALERT_LOG_LIMIT} entries are saved in this browser only.</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={onClearAlertLog}>
                <Trash2 size={14} /> Clear log
              </button>
            </div>
          </>
        )}
      </section>

      <section className="data-card" aria-labelledby="data-title">
        <div className="data-card-main">
          <span className="tracker-icon tracker-icon-light">
            <KeyRound size={19} />
          </span>
          <div>
            <span className="eyebrow">Data connection</span>
            <h2 id="data-title">{source === 'live' ? 'Torn API is connected.' : 'You are exploring demo data.'}</h2>
            <p>
              {source === 'live'
                ? 'Live data comes from Torn API v2 and refreshes every 30 seconds while this tab is open. Your key is sent only to this site\u2019s server to call Torn.'
                : 'Every number on this page comes from a fictional faction. Connect a read-only Torn API key when you want your own faction here.'}
            </p>
            {warnings.length > 0 && (
              <p className="data-warning">
                <CircleAlert size={14} /> {pluralize(warnings.length, 'optional module')} could not load with this key. Open Activity for details.
              </p>
            )}
          </div>
        </div>
        <div className="data-card-actions">
          <button type="button" className="btn btn-dark" onClick={onOpenConnect}>
            <KeyRound size={15} />
            {source === 'live' ? 'API settings' : 'Connect Torn API'}
          </button>
          <ExternalLink href="https://www.torn.com/api.html">Torn API docs</ExternalLink>
        </div>
      </section>

      {watchedMembers.length > 0 && (
        <p className="page-note">
          <Users size={14} /> Starring a member only changes this browser&rsquo;s watchlist. It does not send anything to Torn.
        </p>
      )}
    </div>
  );
}
