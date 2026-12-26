import type { ActivityItem, MemberInfo } from '../../shared/types';

export type RosterFingerprint = Record<string, string>;

interface MemberSnapshot {
  status: string;
  state: string;
  description: string;
  name: string;
}

function parseSnapshot(value: string): MemberSnapshot {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) {
      return {
        status: String(parsed[0] ?? 'Offline'),
        state: String(parsed[1] ?? 'Okay'),
        description: String(parsed[2] ?? 'Okay'),
        name: String(parsed[3] ?? 'A member'),
      };
    }
  } catch {
    // Older or malformed entries are treated as unknown.
  }
  return { status: 'Offline', state: 'Okay', description: 'Okay', name: 'A member' };
}

export function fingerprintMembers(members: MemberInfo[]): RosterFingerprint {
  const result: RosterFingerprint = {};
  for (const member of members) {
    result[String(member.id)] = JSON.stringify([
      member.lastAction.status,
      member.state,
      member.statusDescription,
      member.name,
    ]);
  }
  return result;
}

export function diffRoster(
  previous: RosterFingerprint | undefined,
  members: MemberInfo[],
  nowSeconds: number,
): ActivityItem[] {
  if (!previous) return [];
  const events: ActivityItem[] = [];
  const currentIds = new Set<string>();

  for (const member of members) {
    const key = String(member.id);
    currentIds.add(key);
    const oldValue = previous[key];

    if (!oldValue) {
      events.push({
        id: `roster-${nowSeconds}-${key}-joined`,
        kind: 'roster',
        tone: 'good',
        title: `${member.name} joined the faction`,
        detail: `New on the roster since your last sync · ${member.position}.`,
        timestamp: nowSeconds,
        actorIds: [member.id],
        tag: 'Roster',
      });
      continue;
    }

    const old = parseSnapshot(oldValue);

    if (old.status !== member.lastAction.status) {
      events.push({
        id: `roster-${nowSeconds}-${key}-activity`,
        kind: 'roster',
        tone: member.lastAction.status === 'Online' ? 'good' : 'neutral',
        title: `${member.name} is now ${member.lastAction.status.toLowerCase()}`,
        detail: `Activity changed from ${old.status} to ${member.lastAction.status} since your last sync.`,
        timestamp: nowSeconds,
        actorIds: [member.id],
        tag: 'Roster',
      });
    }

    if (old.state !== member.state || old.description !== member.statusDescription) {
      const down = ['Hospital', 'Jail', 'Federal', 'Fallen'].includes(member.state);
      events.push({
        id: `roster-${nowSeconds}-${key}-state`,
        kind: 'roster',
        tone: down ? 'loss' : member.state === 'Okay' ? 'good' : 'neutral',
        title: `${member.name}: ${member.statusDescription}`,
        detail: `Status changed from ${old.description} to ${member.statusDescription} since your last sync.`,
        timestamp: nowSeconds,
        actorIds: [member.id],
        tag: 'Roster',
      });
    }
  }

  for (const [key, oldValue] of Object.entries(previous)) {
    if (currentIds.has(key)) continue;
    const old = parseSnapshot(oldValue);
    events.push({
      id: `roster-${nowSeconds}-${key}-left`,
      kind: 'roster',
      tone: 'loss',
      title: `${old.name} is no longer on the roster`,
      detail: 'Left or removed since your last sync.',
      timestamp: nowSeconds,
      actorIds: [Number(key)].filter((id) => Number.isFinite(id)),
      tag: 'Roster',
    });
  }

  return events;
}
