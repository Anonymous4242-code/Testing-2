export type ActivityStatus = 'online' | 'idle' | 'offline';

export interface ActivitySample {
  t: number; // epoch ms
  statuses: Record<number, ActivityStatus>;
}

export interface MemberActivityStats {
  id: number;
  name: string;
  onlineMinutes: number;
  idleMinutes: number;
  offlineMinutes: number;
  activePercent: number;
  lastSeen: number; // epoch ms (0 if never)
  currentlyOfflineMs: number; // ms since last online sample if offline now
}

export interface HourlyBucket {
  t: number; // hour start epoch ms
  online: number;
  idle: number;
  offline: number;
}

const SAMPLE_INTERVAL_MS = 20_000;
const MAX_RANGE_MS = 31 * 24 * 60 * 60 * 1000;

function storageKey(factionId: number | string): string {
  return `tornwatch:activity-samples:${factionId}`;
}

function statusFromLastAction(status: string): ActivityStatus {
  if (status === 'Online') return 'online';
  if (status === 'Idle') return 'idle';
  return 'offline';
}

export function recordSample(
  factionId: number | string,
  members: Array<{ id: number; lastAction: { status: string } }>,
  nowMs: number,
): ActivitySample[] {
  const key = storageKey(factionId);
  let samples: ActivitySample[] = [];
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) samples = parsed as ActivitySample[];
    }
  } catch {
    samples = [];
  }

  const statuses: Record<number, ActivityStatus> = {};
  for (const member of members) {
    statuses[member.id] = statusFromLastAction(member.lastAction.status);
  }

  const last = samples.length ? samples[samples.length - 1] : null;
  if (!last || nowMs - last.t >= SAMPLE_INTERVAL_MS) {
    samples.push({ t: nowMs, statuses });
  } else {
    // Update the latest sample in place so a fast re-sync keeps current state.
    last.statuses = statuses;
    last.t = nowMs;
  }

  const cutoff = nowMs - MAX_RANGE_MS;
  samples = samples.filter((sample) => sample.t >= cutoff);

  try {
    window.localStorage.setItem(key, JSON.stringify(samples));
  } catch {
    // Ignore storage failures; sampling is best-effort.
  }
  return samples;
}

export function loadSamples(factionId: number | string): ActivitySample[] {
  try {
    const raw = window.localStorage.getItem(storageKey(factionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ActivitySample[]) : [];
  } catch {
    return [];
  }
}

export function clearSamples(factionId: number | string): void {
  try {
    window.localStorage.removeItem(storageKey(factionId));
  } catch {
    // Ignore.
  }
}

function bucketHour(ts: number): number {
  const d = new Date(ts);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

export function computeHourlyBuckets(
  samples: ActivitySample[],
  rangeMs: number,
  nowMs: number,
): HourlyBucket[] {
  const start = nowMs - rangeMs;
  const bucketMap = new Map<number, { online: number; idle: number; offline: number; count: number }>();

  // Seed empty buckets for every hour in range so the chart has a continuous axis.
  const firstHour = bucketHour(start);
  const lastHour = bucketHour(nowMs);
  for (let h = firstHour; h <= lastHour; h += 3600_000) {
    bucketMap.set(h, { online: 0, idle: 0, offline: 0, count: 0 });
  }

  for (const sample of samples) {
    if (sample.t < start || sample.t > nowMs) continue;
    const hour = bucketHour(sample.t);
    const bucket = bucketMap.get(hour);
    if (!bucket) continue;
    let o = 0;
    let i = 0;
    let f = 0;
    for (const status of Object.values(sample.statuses)) {
      if (status === 'online') o += 1;
      else if (status === 'idle') i += 1;
      else f += 1;
    }
    // Average into the bucket if multiple samples land in the same hour.
    bucket.online += o;
    bucket.idle += i;
    bucket.offline += f;
    bucket.count += 1;
  }

  const result: HourlyBucket[] = [];
  for (const [hour, bucket] of [...bucketMap.entries()].sort((a, b) => a[0] - b[0])) {
    if (bucket.count > 0) {
      result.push({
        t: hour,
        online: Math.round(bucket.online / bucket.count),
        idle: Math.round(bucket.idle / bucket.count),
        offline: Math.round(bucket.offline / bucket.count),
      });
    } else {
      result.push({ t: hour, online: 0, idle: 0, offline: 0 });
    }
  }
  return result;
}

export function computeMemberStats(
  samples: ActivitySample[],
  members: Array<{ id: number; name: string }>,
  rangeMs: number,
  nowMs: number,
): MemberActivityStats[] {
  const start = nowMs - rangeMs;
  const relevant = samples.filter((s) => s.t >= start && s.t <= nowMs);

  // Total observed minutes approximated by sample intervals.
  const totalMs = Math.max(rangeMs, 1);

  const stats = new Map<number, { onlineMs: number; idleMs: number; offlineMs: number; lastSeen: number; lastStatus: ActivityStatus | null; lastSampleT: number; sampleCount: number; onlineSampleCount: number }>();
  for (const member of members) {
    stats.set(member.id, { onlineMs: 0, idleMs: 0, offlineMs: 0, lastSeen: 0, lastStatus: null, lastSampleT: 0, sampleCount: 0, onlineSampleCount: 0 });
  }

  // Walk samples in time order, attributing each interval to the status at its start.
  const sorted = [...relevant].sort((a, b) => a.t - b.t);
  for (let i = 0; i < sorted.length; i++) {
    const sample = sorted[i];
    const nextT = i + 1 < sorted.length ? sorted[i + 1].t : nowMs;
    const dt = Math.max(0, nextT - sample.t);
    if (dt === 0) continue;
    for (const [idStr, status] of Object.entries(sample.statuses)) {
      const id = Number(idStr);
      const stat = stats.get(id);
      if (!stat) continue;
      if (status === 'online') {
        stat.onlineMs += dt;
        stat.lastSeen = Math.max(stat.lastSeen, sample.t);
        stat.onlineSampleCount += 1;
      } else if (status === 'idle') {
        stat.idleMs += dt;
      } else {
        stat.offlineMs += dt;
      }
      stat.sampleCount += 1;
      stat.lastStatus = status;
      stat.lastSampleT = sample.t;
    }
  }

  const result: MemberActivityStats[] = [];
  for (const member of members) {
    const stat = stats.get(member.id)!;
    const observedMs = stat.onlineMs + stat.idleMs + stat.offlineMs;
    const denom = observedMs > 0 ? observedMs : totalMs;
    const ratioPercent = stat.sampleCount > 0 ? Math.round((stat.onlineSampleCount / stat.sampleCount) * 100) : 0;
    const activePercent = observedMs > 0 ? Math.round((stat.onlineMs / denom) * 100) : ratioPercent;
    const currentlyOfflineMs =
      stat.lastStatus === 'offline' && stat.lastSampleT > 0 ? nowMs - stat.lastSampleT + stat.offlineMs % 1 : 0;
    // offline duration: if last status offline, time since last seen online
    let offlineDurationMs = 0;
    if (stat.lastStatus === 'offline') {
      // find last online time
      let lastOnline = 0;
      for (const s of sorted) {
        if (s.statuses[member.id] === 'online') lastOnline = Math.max(lastOnline, s.t);
      }
      offlineDurationMs = lastOnline > 0 ? nowMs - lastOnline : nowMs - (sorted[0]?.t ?? nowMs);
    }
    result.push({
      id: member.id,
      name: member.name,
      onlineMinutes: Math.round(stat.onlineMs / 60000),
      idleMinutes: Math.round(stat.idleMs / 60000),
      offlineMinutes: Math.round(stat.offlineMs / 60000),
      activePercent,
      lastSeen: stat.lastSeen,
      currentlyOfflineMs: offlineDurationMs,
    });
  }
  return result;
}

export function rangeMsFor(range: '24h' | '7d' | '30d'): number {
  if (range === '7d') return 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return 30 * 24 * 60 * 60 * 1000;
  return 24 * 60 * 60 * 1000;
}
