import { useMemo, useState } from 'react';
import { Activity, CircleAlert, Info } from 'lucide-react';
import type { ActivityItem, ActivityKind, ModuleWarning, Snapshot } from '../../shared/types';
import { dayKey, dayLabel, pluralize } from '../lib/format';
import { EmptyState, FeedItem } from './ui';

interface ActivityPageProps {
  snapshot: Snapshot;
  nowMs: number;
}

type ActivityFilter = 'all' | ActivityKind;

const TABS: Array<{ id: ActivityFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'attack', label: 'Combat' },
  { id: 'crime', label: 'Organized crime' },
  { id: 'news', label: 'Faction news' },
  { id: 'roster', label: 'Roster' },
];

const MODULE_LABELS: Record<ModuleWarning['module'], string> = {
  rankedwars: 'Ranked wars',
  attacks: 'Attacks',
  crimes: 'Organized crimes',
  news: 'Faction news',
};

export function ActivityPage({ snapshot, nowMs }: ActivityPageProps) {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const { activities, warnings } = snapshot;

  const counts = useMemo(() => {
    const result: Record<ActivityFilter, number> = {
      all: activities.length,
      attack: 0,
      crime: 0,
      news: 0,
      roster: 0,
    };
    for (const item of activities) result[item.kind] += 1;
    return result;
  }, [activities]);

  const groups = useMemo(() => {
    const sorted = [...activities]
      .filter((item) => filter === 'all' || item.kind === filter)
      .sort((a, b) => b.timestamp - a.timestamp);
    const result: Array<{ key: string; label: string; items: ActivityItem[] }> = [];
    for (const item of sorted) {
      const key = dayKey(item.timestamp);
      const last = result[result.length - 1];
      if (!last || last.key !== key) {
        result.push({ key, label: dayLabel(item.timestamp, nowMs), items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return result;
  }, [activities, filter, nowMs]);

  const filteredCount = counts[filter];

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Activity log</span>
          <h1>
            What just happened, <em>in order.</em>
          </h1>
          <p>Attacks, organized crimes, faction news and roster changes from the current feed. Newest first.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Activity size={12} /> {pluralize(counts.all, 'event')} logged
          </span>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="notice notice-warn" role="status">
          <Info size={18} />
          <div>
            <strong>Some sources are not available with this key.</strong>
            <ul>
              {warnings.map((warning) => (
                <li key={warning.module}>
                  <b>{MODULE_LABELS[warning.module]}:</b> {warning.message}
                </li>
              ))}
            </ul>
            <p>The feed below uses every source that Torn returned.</p>
          </div>
        </div>
      )}

      <div className="filter-tabs" role="group" aria-label="Filter activity by type">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`filter-tab ${filter === tab.id ? 'is-active' : ''}`}
            aria-pressed={filter === tab.id}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label} <span>{counts[tab.id]}</span>
          </button>
        ))}
      </div>

      <section className="card activity-card" aria-label="Activity feed">
        {groups.length === 0 ? (
          <EmptyState
            icon={<Activity size={22} />}
            title={filter === 'all' ? 'No activity in this feed yet' : 'Nothing in this lane yet'}
            text={
              filter === 'all'
                ? snapshot.warnings.some((warning) => warning.module === 'attacks' || warning.module === 'crimes' || warning.module === 'news')
                  ? 'Your key may not have access to the optional activity sources. Check the note above, or sync again later.'
                  : 'Torn returned no recent attacks, crimes or faction news. Sync again after your faction becomes active.'
                : 'Try another filter, or sync again after Torn records new activity.'
            }
          >
            {filter !== 'all' && counts.all > 0 && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setFilter('all')}>
                Show all activity
              </button>
            )}
          </EmptyState>
        ) : (
          <div className="activity-groups">
            {groups.map((group) => (
              <section className="activity-group" key={group.key} aria-label={group.label}>
                <div className="day-heading">
                  <h2>{group.label}</h2>
                  <span>{pluralize(group.items.length, 'event')}</span>
                </div>
                <div className="feed-list feed-list-activity">
                  {group.items.map((item) => (
                    <FeedItem key={item.id} item={item} nowMs={nowMs} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <div className="activity-footnotes">
        <p>
          <Info size={14} /> Showing {filteredCount} of {counts.all} events. Roster changes are found by comparing this sync with the previous one in this browser, and are kept locally.
        </p>
        <p>
          <CircleAlert size={14} /> Respect amounts and outcomes are shown as Torn reports them. Tornwatch does not change any game data.
        </p>
      </div>
    </div>
  );
}
