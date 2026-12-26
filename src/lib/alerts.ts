import type { SnapshotSource, TrackerAlert, TrackerId } from '../../shared/types';

export interface AlertLogEntry {
  id: string;
  tracker: TrackerId;
  severity: TrackerAlert['severity'];
  title: string;
  detail: string;
  at: number;
  source: SnapshotSource;
}

export const ALERT_LOG_LIMIT = 60;

export const TRACKER_LABEL: Record<TrackerId, string> = {
  chain: 'Chain target',
  inactivity: 'Inactivity watch',
  online: 'Online floor',
  respect: 'Respect milestone',
};

export function needsAttention(alert: TrackerAlert): boolean {
  return alert.severity === 'critical' || alert.severity === 'warning';
}

// One state per tracker and severity, so the log only grows when a tracker changes state.
function signature(alert: TrackerAlert): string {
  return `${alert.tracker}|${alert.severity}`;
}

export interface AlertScan {
  lastSeen: Record<string, string>;
  changed: boolean;
  entries: AlertLogEntry[];
}

/** Compare the current alerts with the last seen state. New warning or critical alerts become log entries. */
export function scanAlerts(
  alerts: TrackerAlert[],
  lastSeen: Record<string, string>,
  source: SnapshotSource,
  nowMs: number,
): AlertScan {
  const next = { ...lastSeen };
  let changed = false;
  const entries: AlertLogEntry[] = [];

  for (const alert of alerts) {
    const value = signature(alert);
    if (next[alert.tracker] === value) continue;
    next[alert.tracker] = value;
    changed = true;
    if (!needsAttention(alert)) continue;
    entries.push({
      id: `${alert.tracker}-${nowMs}-${entries.length}`,
      tracker: alert.tracker,
      severity: alert.severity,
      title: alert.title,
      detail: alert.detail,
      at: nowMs,
      source,
    });
  }

  return { lastSeen: next, changed, entries };
}
