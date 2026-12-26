import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Crosshair,
  Fingerprint,
  Info,
  Megaphone,
  Shield,
  Swords,
  TriangleAlert,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ActivityItem, MemberInfo } from '../../shared/types';
import { avatarTone, formatClock, initials, relativeTime } from '../lib/format';

export function Avatar({ id, name, size = 'md' }: { id: number; name: string; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <span className={`avatar avatar-${avatarTone(id)} avatar-${size}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function activityKey(status: string): 'online' | 'idle' | 'offline' {
  if (status === 'Online') return 'online';
  if (status === 'Idle') return 'idle';
  return 'offline';
}

export function ActivityBadge({ member }: { member: MemberInfo }) {
  const key = activityKey(member.lastAction.status);
  return (
    <span className={`status-pill status-${key}`}>
      <span className="status-dot" />
      {key === 'online' ? 'Online' : key === 'idle' ? 'Idle' : 'Offline'}
    </span>
  );
}

export function stateLabel(member: MemberInfo): string | null {
  if (['Hospital', 'Jail', 'Federal', 'Traveling'].includes(member.state)) return member.state;
  if (member.isInOC) return 'In OC';
  if (member.isOnWall) return 'On wall';
  return null;
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`toggle ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export function ActivityIcon({ item }: { item: ActivityItem }) {
  let Icon = Crosshair;
  if (item.kind === 'attack') Icon = item.tag === 'Defense' ? Shield : Swords;
  else if (item.kind === 'crime') Icon = Fingerprint;
  else if (item.kind === 'news') Icon = Megaphone;
  else Icon = item.tone === 'loss' ? UserMinus : item.tone === 'good' ? UserPlus : Users;

  return (
    <span className={`feed-icon feed-icon-${item.tone}`}>
      <Icon size={16} strokeWidth={2} />
    </span>
  );
}

export function FeedItem({ item, nowMs }: { item: ActivityItem; nowMs: number }) {
  return (
    <div className="feed-item">
      <ActivityIcon item={item} />
      <div className="feed-copy">
        <p className="feed-title">{item.title}</p>
        <p className="feed-detail">{item.detail}</p>
      </div>
      <time className="feed-time" title={formatClock(item.timestamp)} dateTime={new Date(item.timestamp * 1000).toISOString()}>
        {relativeTime(item.timestamp, nowMs)}
      </time>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  step,
  onCommit,
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (next: number) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <label className={`number-field ${disabled ? 'is-disabled' : ''}`}>
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        value={draft}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

export const severityIcon = {
  critical: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  good: CheckCircle2,
};

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="text-link" href={href} target="_blank" rel="noreferrer">
      {children} <ArrowUpRight size={13} />
    </a>
  );
}
