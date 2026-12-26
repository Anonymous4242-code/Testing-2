import { useEffect } from 'react';
import { ExternalLink as ExternalLinkIcon, Info, Star, X } from 'lucide-react';
import type { MemberInfo, Snapshot } from '../../shared/types';
import { formatClock, formatNumber, relativeTime } from '../lib/format';
import { ActivityBadge, Avatar, FeedItem, stateLabel } from './ui';

interface MemberDrawerProps {
  member: MemberInfo | null;
  snapshot: Snapshot;
  nowMs: number;
  watched: boolean;
  onToggleWatch: (memberId: number) => void;
  onClose: () => void;
}

export function MemberDrawer({ member, snapshot, nowMs, watched, onToggleWatch, onClose }: MemberDrawerProps) {
  useEffect(() => {
    if (!member) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [member, onClose]);

  if (!member) return null;

  const nowSeconds = Math.floor(nowMs / 1000);
  const activities = snapshot.activities
    .filter((item) => item.actorIds.includes(member.id))
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5);
  const attacksUnavailable = snapshot.warnings.some((warning) => warning.module === 'attacks');
  const winRate = member.recentAttacks > 0 ? Math.round((member.recentWins / member.recentAttacks) * 100) : null;
  const state = stateLabel(member);
  const hasStatusNote = member.state !== 'Okay' && member.state !== 'Abroad';
  const statusUntil = member.statusUntil && member.statusUntil > nowSeconds ? formatClock(member.statusUntil) : null;

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`${member.name} details`}>
        <div className="drawer-top">
          <span className="eyebrow">Member file</span>
          <button type="button" className="icon-btn icon-btn-light" onClick={onClose} aria-label="Close member details">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-profile">
          <Avatar id={member.id} name={member.name} size="xl" />
          <div className="drawer-profile-copy">
            <h2>{member.name}</h2>
            <p>
              {member.position} · Level {member.level}
            </p>
            <div className="status-cell">
              <ActivityBadge member={member} />
              {state && <span className={`state-tag state-${member.state.toLowerCase()}`}>{state}</span>}
            </div>
          </div>
        </div>

        {hasStatusNote && (
          <div className="drawer-note">
            <Info size={15} />
            <span>
              {member.statusDescription}
              {member.statusDetails ? ` — ${member.statusDetails}` : ''}
              {statusUntil ? ` · until ${statusUntil}` : ''}
            </span>
          </div>
        )}

        <div className="drawer-actions">
          <button
            type="button"
            className={`btn ${watched ? 'btn-watched' : 'btn-dark'}`}
            onClick={() => onToggleWatch(member.id)}
            aria-pressed={watched}
          >
            <Star size={15} fill={watched ? 'currentColor' : 'none'} />
            {watched ? 'Watching' : 'Watch member'}
          </button>
          <a
            className="btn btn-outline"
            href={`https://www.torn.com/profiles.php?XID=${member.id}`}
            target="_blank"
            rel="noreferrer"
          >
            Torn profile <ExternalLinkIcon size={14} />
          </a>
        </div>

        <div className="drawer-stats">
          <div>
            <span>Days in faction</span>
            <strong>{formatNumber(member.daysInFaction)}</strong>
          </div>
          <div>
            <span>Last action</span>
            <strong title={formatClock(member.lastAction.timestamp)}>
              {relativeTime(member.lastAction.timestamp, nowMs)}
            </strong>
          </div>
          <div>
            <span>Recent attacks</span>
            <strong>{attacksUnavailable ? '—' : formatNumber(member.recentAttacks)}</strong>
          </div>
          <div>
            <span>Win rate</span>
            <strong>{attacksUnavailable || winRate === null ? '—' : `${winRate}%`}</strong>
          </div>
        </div>

        <div className="drawer-section">
          <div className="drawer-section-head">
            <h3>Recent activity</h3>
            <span>{activities.length} shown</span>
          </div>
          {activities.length > 0 ? (
            <div className="feed-list feed-list-drawer">
              {activities.map((item) => (
                <FeedItem key={item.id} item={item} nowMs={nowMs} />
              ))}
            </div>
          ) : (
            <p className="drawer-empty">No activity for this member in the current feed.</p>
          )}
          <p className="drawer-footnote">
            Built from the latest attacks, organized crimes and faction news that Torn returned, plus roster changes seen in this browser.
          </p>
        </div>
      </aside>
    </div>
  );
}
