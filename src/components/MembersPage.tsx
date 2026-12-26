import { useMemo, useState } from 'react';
import { Check, Columns3, Download, Search, Star, Users, X } from 'lucide-react';
import type { MemberInfo, Snapshot } from '../../shared/types';
import { downloadText, toCsv } from '../lib/export';
import { formatClock, formatNumber, pluralize, relativeTime } from '../lib/format';
import { readStore, STORAGE_KEYS, writeStore } from '../lib/storage';
import { ActivityBadge, Avatar, EmptyState, stateLabel } from './ui';

interface MembersPageProps {
  snapshot: Snapshot;
  nowMs: number;
  watchlist: number[];
  onToggleWatch: (memberId: number) => void;
  onOpenMember: (memberId: number) => void;
}

type MemberFilter = 'all' | 'online' | 'idle' | 'offline' | 'unavailable' | 'watched';
type MemberSort = 'activity' | 'name' | 'recent' | 'attacks' | 'level' | 'tenure';
type MemberColumn = 'activity' | 'lastAction' | 'attacks' | 'wins' | 'state' | 'days' | 'level';

const ACTIVITY_ORDER: Record<string, number> = { Online: 0, Idle: 1, Offline: 2 };
const UNAVAILABLE_STATES = new Set(['Hospital', 'Jail', 'Federal', 'Traveling']);

const FILTERS: Array<{ id: MemberFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'online', label: 'Online' },
  { id: 'idle', label: 'Idle' },
  { id: 'offline', label: 'Offline' },
  { id: 'unavailable', label: 'Unavailable' },
  { id: 'watched', label: 'Watched' },
];

const SORT_OPTIONS: Array<{ id: MemberSort; label: string }> = [
  { id: 'activity', label: 'Activity first' },
  { id: 'name', label: 'Name A–Z' },
  { id: 'recent', label: 'Last action (newest)' },
  { id: 'attacks', label: 'Most recent attacks' },
  { id: 'level', label: 'Highest level' },
  { id: 'tenure', label: 'Longest in faction' },
];

const COLUMN_DEFS: Array<{ id: MemberColumn; label: string }> = [
  { id: 'activity', label: 'Activity' },
  { id: 'lastAction', label: 'Last action' },
  { id: 'attacks', label: 'Recent attacks' },
  { id: 'wins', label: 'Win rate' },
  { id: 'state', label: 'State' },
  { id: 'days', label: 'Days in faction' },
  { id: 'level', label: 'Level' },
];

const COLUMN_IDS = COLUMN_DEFS.map((item) => item.id);

const COLUMN_PRESETS: Array<{ id: string; label: string; columns: MemberColumn[] }> = [
  { id: 'default', label: 'Default', columns: ['activity', 'lastAction', 'attacks'] },
  { id: 'activity', label: 'Activity', columns: ['activity', 'lastAction', 'days', 'state'] },
  { id: 'combat', label: 'Combat', columns: ['attacks', 'wins', 'state', 'level'] },
  { id: 'all', label: 'All', columns: COLUMN_IDS },
];

const CSV_HEADER = [
  'Name',
  'Member ID',
  'Position',
  'Level',
  'Days in faction',
  'Activity',
  'State',
  'Status',
  'Last action',
  'Last action (ISO)',
  'Recent attacks',
  'Recent wins',
  'Watched',
];

function readColumns(): MemberColumn[] {
  const saved = readStore<unknown>(STORAGE_KEYS.memberColumns, null);
  if (!Array.isArray(saved)) return COLUMN_PRESETS[0].columns;
  const valid = saved.filter((id): id is MemberColumn => COLUMN_IDS.includes(id as MemberColumn));
  return valid.length > 0 ? valid : COLUMN_PRESETS[0].columns;
}

function stateClass(member: MemberInfo, label: string): string {
  if (UNAVAILABLE_STATES.has(member.state)) return `state-${member.state.toLowerCase()}`;
  return label === 'In OC' ? 'state-inoc' : 'state-onwall';
}

function sortMembers(list: MemberInfo[], sort: MemberSort): MemberInfo[] {
  const byActivity = (a: MemberInfo, b: MemberInfo) =>
    (ACTIVITY_ORDER[a.lastAction.status] ?? 3) - (ACTIVITY_ORDER[b.lastAction.status] ?? 3) ||
    b.lastAction.timestamp - a.lastAction.timestamp;
  const copy = [...list];
  copy.sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name);
    if (sort === 'recent') return b.lastAction.timestamp - a.lastAction.timestamp || a.name.localeCompare(b.name);
    if (sort === 'attacks') {
      return b.recentAttacks - a.recentAttacks || b.recentWins - a.recentWins || a.name.localeCompare(b.name);
    }
    if (sort === 'level') return b.level - a.level || a.name.localeCompare(b.name);
    if (sort === 'tenure') return b.daysInFaction - a.daysInFaction || a.name.localeCompare(b.name);
    return byActivity(a, b);
  });
  return copy;
}

export function MembersPage({ snapshot, nowMs, watchlist, onToggleWatch, onOpenMember }: MembersPageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [sort, setSort] = useState<MemberSort>('activity');
  const [columns, setColumns] = useState<MemberColumn[]>(readColumns);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const { members, warnings } = snapshot;
  const attacksUnavailable = warnings.some((warning) => warning.module === 'attacks');

  const show = (column: MemberColumn) => columns.includes(column);

  const applyColumns = (next: MemberColumn[]) => {
    // Keep the catalog order so the table and the panel read the same way.
    const ordered = COLUMN_IDS.filter((id) => next.includes(id));
    setColumns(ordered);
    writeStore(STORAGE_KEYS.memberColumns, ordered);
  };

  const toggleColumn = (column: MemberColumn) => {
    applyColumns(show(column) ? columns.filter((id) => id !== column) : [...columns, column]);
  };

  const activePreset = COLUMN_PRESETS.find(
    (preset) =>
      preset.columns.length === columns.length && preset.columns.every((id) => columns.includes(id)),
  );

  const winRate = (member: MemberInfo): string => {
    if (attacksUnavailable || member.recentAttacks === 0) return '—';
    return `${Math.round((member.recentWins / member.recentAttacks) * 100)}%`;
  };

  const counts = useMemo(() => {
    const result: Record<MemberFilter, number> = {
      all: members.length,
      online: 0,
      idle: 0,
      offline: 0,
      unavailable: 0,
      watched: 0,
    };
    for (const member of members) {
      if (member.lastAction.status === 'Online') result.online += 1;
      else if (member.lastAction.status === 'Idle') result.idle += 1;
      else result.offline += 1;
      if (UNAVAILABLE_STATES.has(member.state)) result.unavailable += 1;
      if (watchlist.includes(member.id)) result.watched += 1;
    }
    return result;
  }, [members, watchlist]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = members.filter((member) => {
      if (needle && !`${member.name} ${member.position}`.toLowerCase().includes(needle)) return false;
      if (filter === 'all') return true;
      if (filter === 'unavailable') return UNAVAILABLE_STATES.has(member.state);
      if (filter === 'watched') return watchlist.includes(member.id);
      if (filter === 'online') return member.lastAction.status === 'Online';
      if (filter === 'idle') return member.lastAction.status === 'Idle';
      return member.lastAction.status !== 'Online' && member.lastAction.status !== 'Idle';
    });
    return sortMembers(list, sort);
  }, [members, query, filter, sort, watchlist]);

  const filtersActive = query.trim().length > 0 || filter !== 'all' || sort !== 'activity';

  const clearFilters = () => {
    setQuery('');
    setFilter('all');
    setSort('activity');
  };

  const exportCsv = () => {
    if (filtered.length === 0) return;
    const rows = filtered.map((member) => [
      member.name,
      String(member.id),
      member.position,
      String(member.level),
      String(member.daysInFaction),
      member.lastAction.status,
      member.state,
      member.statusDescription,
      formatClock(member.lastAction.timestamp),
      new Date(member.lastAction.timestamp * 1000).toISOString(),
      attacksUnavailable ? '' : String(member.recentAttacks),
      attacksUnavailable ? '' : String(member.recentWins),
      watchlist.includes(member.id) ? 'Yes' : 'No',
    ]);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(`tornwatch-members-${stamp}.csv`, `\uFEFF${toCsv(CSV_HEADER, rows)}`, 'text/csv;charset=utf-8');
  };

  const renderStateCell = (member: MemberInfo) => {
    const state = stateLabel(member);
    if (!state && !member.isRevivable) return <span className="muted">—</span>;
    return (
      <div className="status-cell">
        {state && <span className={`state-tag ${stateClass(member, state)}`}>{state}</span>}
        {member.isRevivable && <span className="state-tag state-revivable">Revivable</span>}
      </div>
    );
  };

  const renderAttacksCell = (member: MemberInfo) => {
    if (attacksUnavailable) return <span className="muted">Unavailable</span>;
    if (member.recentAttacks === 0) return <span className="muted">No attacks</span>;
    return (
      <span className="attack-cell">
        <strong>{member.recentAttacks}</strong> {member.recentAttacks === 1 ? 'attack' : 'attacks'}{' '}
        <span className="muted">· {member.recentWins} won</span>
      </span>
    );
  };

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Roster</span>
          <h1>
            The people behind <em>the tag.</em>
          </h1>
          <p>Who is online, who has gone quiet and who is busy elsewhere. Open any member for their recent activity.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Star size={12} /> {pluralize(counts.watched, 'member')} watched
          </span>
          <span className="chip chip-outline">{pluralize(members.length, 'member')} on roster</span>
        </div>
      </div>

      <section className="card table-card" aria-labelledby="roster-table-title">
        <div className="table-toolbar">
          <div className="search-field">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or position"
              aria-label="Search members by name or position"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="filter-chips" role="group" aria-label="Filter members by activity">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`filter-chip ${filter === item.id ? 'is-active' : ''}`}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label} <span>{counts[item.id]}</span>
              </button>
            ))}
          </div>

          <div className="table-tools">
            <label className="sort-field">
              <span>Sort</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as MemberSort)}
                aria-label="Sort members"
              >
                {SORT_OPTIONS.map((option) => (
                  <option value={option.id} key={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              aria-expanded={columnsOpen}
              aria-controls="member-columns-panel"
              onClick={() => setColumnsOpen((open) => !open)}
              title="Choose which columns the table shows"
            >
              <Columns3 size={14} /> Columns <span className="table-tools-count">{columns.length}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              title="Download a CSV file of the rows shown"
            >
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        {columnsOpen && (
          <div className="column-panel" id="member-columns-panel" role="group" aria-label="Choose table columns">
            <div className="column-panel-row">
              <span className="column-panel-label">Presets</span>
              {COLUMN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`filter-chip ${activePreset?.id === preset.id ? 'is-active' : ''}`}
                  aria-pressed={activePreset?.id === preset.id}
                  onClick={() => applyColumns(preset.columns)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="column-panel-row">
              <span className="column-panel-label">Columns</span>
              {COLUMN_DEFS.map((def) => {
                const on = show(def.id);
                return (
                  <button
                    key={def.id}
                    type="button"
                    className={`filter-chip ${on ? 'is-active' : ''}`}
                    aria-pressed={on}
                    onClick={() => toggleColumn(def.id)}
                  >
                    {on && <Check size={12} aria-hidden="true" />}
                    {def.label}
                  </button>
                );
              })}
            </div>
            <p className="column-panel-note">The member name always stays first. Your column choice is saved in this browser.</p>
          </div>
        )}

        <div className="table-meta">
          <h2 id="roster-table-title" className="sr-only">
            Faction members
          </h2>
          <span>
            Showing {filtered.length} of {members.length} members
          </span>
          {filtersActive && (
            <button type="button" className="card-link" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>

        {members.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title="No members found"
            text="Torn returned an empty roster for this faction. Check the faction ID, then sync again."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search size={22} />}
            title={filter === 'watched' ? 'No watched members match' : 'No members match'}
            text={
              filter === 'watched'
                ? 'Star a member in the roster to add them to your watchlist, or try another filter.'
                : 'Try another name, position or activity filter.'
            }
          >
            <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
              Clear filters
            </button>
          </EmptyState>
        ) : (
          <>
          <div className="table-scroll">
            <table className="member-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  {show('activity') && <th scope="col">Activity</th>}
                  {show('lastAction') && <th scope="col">Last action</th>}
                  {show('attacks') && <th scope="col">Recent attacks</th>}
                  {show('wins') && <th scope="col">Win rate</th>}
                  {show('state') && <th scope="col">State</th>}
                  {show('days') && <th scope="col">Days in faction</th>}
                  {show('level') && <th scope="col">Level</th>}
                  <th scope="col" className="watch-cell">
                    <span className="sr-only">Watchlist</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((member) => {
                  const watched = watchlist.includes(member.id);
                  return (
                    <tr key={member.id}>
                      <td>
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
                      </td>
                      {show('activity') && (
                        <td>
                          <ActivityBadge member={member} />
                        </td>
                      )}
                      {show('lastAction') && (
                        <td>
                          <span className="table-time mono" title={formatClock(member.lastAction.timestamp)}>
                            {relativeTime(member.lastAction.timestamp, nowMs)}
                          </span>
                        </td>
                      )}
                      {show('attacks') && <td>{renderAttacksCell(member)}</td>}
                      {show('wins') && <td className="mono">{winRate(member)}</td>}
                      {show('state') && <td>{renderStateCell(member)}</td>}
                      {show('days') && <td className="mono">{formatNumber(member.daysInFaction)}</td>}
                      {show('level') && <td className="mono">{formatNumber(member.level)}</td>}
                      <td className="watch-cell">
                        <button
                          type="button"
                          className={`star-btn ${watched ? 'is-watched' : ''}`}
                          aria-pressed={watched}
                          aria-label={watched ? `Remove ${member.name} from watchlist` : `Add ${member.name} to watchlist`}
                          title={watched ? 'Remove from watchlist' : 'Add to watchlist'}
                          onClick={() => onToggleWatch(member.id)}
                        >
                          <Star size={17} fill={watched ? 'currentColor' : 'none'} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="member-cards">
            {filtered.map((member) => {
              const state = stateLabel(member);
              const watched = watchlist.includes(member.id);
              const extra: string[] = [];
              if (show('wins')) extra.push(`Win rate ${winRate(member)}`);
              if (show('state') && member.isRevivable) extra.push('Revivable');
              if (show('days')) extra.push(`${formatNumber(member.daysInFaction)} days in faction`);
              return (
                <article className="member-card" key={member.id}>
                  <div className="member-card-top">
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
                    <button
                      type="button"
                      className={`star-btn ${watched ? 'is-watched' : ''}`}
                      aria-pressed={watched}
                      aria-label={watched ? `Remove ${member.name} from watchlist` : `Add ${member.name} to watchlist`}
                      title={watched ? 'Remove from watchlist' : 'Add to watchlist'}
                      onClick={() => onToggleWatch(member.id)}
                    >
                      <Star size={17} fill={watched ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  {(show('activity') || show('state') || show('lastAction')) && (
                    <div className="member-card-meta">
                      <div className="status-cell">
                        {show('activity') && <ActivityBadge member={member} />}
                        {show('state') && state && <span className={`state-tag ${stateClass(member, state)}`}>{state}</span>}
                      </div>
                      {show('lastAction') && (
                        <span className="table-time mono" title={formatClock(member.lastAction.timestamp)}>
                          {relativeTime(member.lastAction.timestamp, nowMs)}
                        </span>
                      )}
                    </div>
                  )}
                  {show('attacks') && (
                    <div className="member-card-attacks">
                      {attacksUnavailable ? (
                        'Attack counts unavailable with this key'
                      ) : member.recentAttacks === 0 ? (
                        'No recent attacks in the latest feed'
                      ) : (
                        <>
                          <strong>{member.recentAttacks}</strong> {member.recentAttacks === 1 ? 'attack' : 'attacks'} ·{' '}
                          {member.recentWins} won
                        </>
                      )}
                    </div>
                  )}
                  {extra.length > 0 && <div className="member-card-attacks member-card-extra">{extra.join(' · ')}</div>}
                </article>
              );
            })}
          </div>
          </>
        )}
      </section>

      <p className="page-note">
        Member activity comes from Torn&rsquo;s last-action field. Recent attack counts use the latest faction attack feed
        {attacksUnavailable ? ', which this key cannot read yet.' : '.'} Star a member to keep them on your watchlist in this browser.
        Export CSV always saves every column for the rows shown, with the current filters and sort.
      </p>
    </div>
  );
}
