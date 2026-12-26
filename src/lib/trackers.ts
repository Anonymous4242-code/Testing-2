import type { MemberInfo, Snapshot, TrackerAlert, TrackerSettings } from '../../shared/types';
import { formatCompact, formatCountdown, formatNumber, pluralize } from './format';

export const DEFAULT_TRACKERS: TrackerSettings = {
  chainEnabled: true,
  chainTarget: 100,
  inactivityEnabled: true,
  inactivityHours: 48,
  onlineEnabled: true,
  onlineFloor: 10,
  respectEnabled: true,
  respectTarget: 5_000_000,
};

export const TRACKER_LIMITS = {
  chainTarget: { min: 10, max: 100_000, step: 10 },
  inactivityHours: { min: 6, max: 720, step: 6 },
  onlineFloor: { min: 1, max: 200, step: 1 },
  respectTarget: { min: 100_000, max: 10_000_000_000, step: 100_000 },
};

export function countOnline(members: MemberInfo[]): { online: number; idle: number; offline: number } {
  let online = 0;
  let idle = 0;
  let offline = 0;
  for (const member of members) {
    if (member.lastAction.status === 'Online') online += 1;
    else if (member.lastAction.status === 'Idle') idle += 1;
    else offline += 1;
  }
  return { online, idle, offline };
}

export function inactiveMembers(members: MemberInfo[], hours: number, nowSeconds: number): MemberInfo[] {
  return members
    .filter((member) => member.lastAction.status === 'Offline' && nowSeconds - member.lastAction.timestamp >= hours * 3600)
    .sort((a, b) => a.lastAction.timestamp - b.lastAction.timestamp);
}

export function evaluateTrackers(
  snapshot: Snapshot,
  settings: TrackerSettings,
  nowSeconds: number,
): TrackerAlert[] {
  const alerts: TrackerAlert[] = [];
  const { chain, faction, members } = snapshot;
  const { online } = countOnline(members);

  if (settings.chainEnabled) {
    if (chain.current <= 0) {
      alerts.push({
        id: 'chain',
        tracker: 'chain',
        severity: 'info',
        title: 'No chain running right now',
        detail: `When a chain starts, this tracker follows it toward ${formatNumber(settings.chainTarget)} hits.`,
      });
    } else if (chain.timeout <= 0) {
      alerts.push({
        id: 'chain',
        tracker: 'chain',
        severity: 'warning',
        title: 'Chain timer expired',
        detail: `${formatNumber(chain.current)} hits were on the board · timer reached zero before the ${formatNumber(settings.chainTarget)} hit target.`,
      });
    } else if (chain.current >= settings.chainTarget) {
      alerts.push({
        id: 'chain',
        tracker: 'chain',
        severity: 'good',
        title: 'Chain target reached',
        detail: `${formatNumber(chain.current)} hits and counting. Best chain: ${formatNumber(faction.bestChain)}.`,
      });
    } else {
      const remaining = settings.chainTarget - chain.current;
      const urgent = chain.timeout <= 300;
      alerts.push({
        id: 'chain',
        tracker: 'chain',
        severity: urgent ? 'critical' : 'warning',
        title: urgent
          ? `Chain breaks in ${formatCountdown(chain.timeout)}`
          : `Chain is ${pluralize(remaining, 'hit')} from target`,
        detail: `${formatNumber(chain.current)} of ${formatNumber(settings.chainTarget)} hits · breaks in ${formatCountdown(chain.timeout)}.`,
      });
    }
  }

  if (settings.inactivityEnabled) {
    const inactive = inactiveMembers(members, settings.inactivityHours, nowSeconds);
    if (inactive.length > 0) {
      const names = inactive.slice(0, 3).map((member) => member.name);
      const nameList = names.join(', ');
      alerts.push({
        id: 'inactivity',
        tracker: 'inactivity',
        severity: 'warning',
        title: `${pluralize(inactive.length, 'member')} offline ${formatNumber(settings.inactivityHours)}h+`,
        detail: inactive.length > 3 ? `${nameList} and ${inactive.length - 3} more.` : `${nameList}.`,
      });
    } else {
      alerts.push({
        id: 'inactivity',
        tracker: 'inactivity',
        severity: 'good',
        title: 'Everyone checked in',
        detail: `No member is past the ${formatNumber(settings.inactivityHours)}h offline threshold.`,
      });
    }
  }

  if (settings.onlineEnabled) {
    if (online < settings.onlineFloor) {
      alerts.push({
        id: 'online',
        tracker: 'online',
        severity: 'warning',
        title: 'Online coverage below floor',
        detail: `${formatNumber(online)} online · floor is ${formatNumber(settings.onlineFloor)}.`,
      });
    } else {
      alerts.push({
        id: 'online',
        tracker: 'online',
        severity: 'good',
        title: 'Online coverage holds',
        detail: `${formatNumber(online)} online · floor is ${formatNumber(settings.onlineFloor)}.`,
      });
    }
  }

  if (settings.respectEnabled) {
    if (faction.respect >= settings.respectTarget) {
      alerts.push({
        id: 'respect',
        tracker: 'respect',
        severity: 'good',
        title: 'Respect milestone reached',
        detail: `${formatNumber(faction.respect)} respect · target ${formatCompact(settings.respectTarget)}.`,
      });
    } else {
      alerts.push({
        id: 'respect',
        tracker: 'respect',
        severity: 'info',
        title: `${formatCompact(settings.respectTarget - faction.respect)} respect to milestone`,
        detail: `${formatNumber(faction.respect)} of ${formatNumber(settings.respectTarget)} respect.`,
      });
    }
  }

  return alerts;
}

const SEVERITY_RANK: Record<TrackerAlert['severity'], number> = {
  critical: 0,
  warning: 1,
  info: 2,
  good: 3,
};

export function attentionAlerts(alerts: TrackerAlert[], limit = 4): TrackerAlert[] {
  const sorted = [...alerts].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  const active = sorted.filter((alert) => alert.severity !== 'good');
  if (active.length > 0) return active.slice(0, limit);
  return sorted.slice(0, Math.min(limit, 2));
}

export function openAlertCount(alerts: TrackerAlert[]): number {
  return alerts.filter((alert) => alert.severity === 'critical' || alert.severity === 'warning').length;
}
