import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Database,
  Dumbbell,
  Globe2,
  KeyRound,
  LayoutDashboard,
  Medal,
  Radar,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  StickyNote,
  Store,
  Swords,
  TrendingUp,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { API_CATALOG, API_SECTIONS } from '../../shared/catalog';
import type { ApiSection, Snapshot } from '../../shared/types';
import type { DataSection, Page } from '../App';
import { cycleWeatherMode, WEATHER_SHORT, type WeatherMode } from '../lib/weather';
import { weatherIcon } from './Weather';

const PAGE_ENTRIES: Array<{ id: Page; label: string; hint: string; icon: LucideIcon }> = [
  { id: 'overview', label: 'Overview', hint: 'Faction pulse, chain, ranked war and live feed', icon: LayoutDashboard },
  { id: 'player', label: 'Player', hint: 'Your profile, money, bars, stats and more', icon: UserRound },
  { id: 'merits', label: 'Merits', hint: 'Honor and medal progress, rarity and closest awards', icon: Medal },
  { id: 'company', label: 'Company', hint: 'Company profile, staff, stock and income', icon: Building2 },
  { id: 'members', label: 'Members', hint: 'Roster, roles and activity filters', icon: Users },
  { id: 'activity', label: 'Activity', hint: 'Attacks, crimes, news and roster changes', icon: Activity },
  { id: 'stats', label: 'Faction stats', hint: 'Daily member stat snapshots, leaderboard and daily pace', icon: BarChart3 },
  { id: 'stocks', label: 'Stock market', hint: 'All stocks, your holdings, ROI and live chart', icon: TrendingUp },
  { id: 'gym', label: 'Gym training', hint: 'Stat analyser, builds, gym calculator and energy planner', icon: Dumbbell },
  { id: 'war', label: 'War room', hint: 'Ranked war, outgoing hits and payout calculator', icon: Swords },
  { id: 'ai', label: 'AI desk', hint: 'Assistant, war analyzer, payout planner and company advisor', icon: Sparkles },
  { id: 'data', label: 'All data', hint: 'Every read-only Torn API v2 selection', icon: Database },
  { id: 'trackers', label: 'Trackers', hint: 'Alerts for chain, inactivity, online and respect', icon: Radar },
  { id: 'notes', label: 'Notes', hint: 'Single-browser notes for your faction', icon: StickyNote },
];

const SECTION_ICON: Record<ApiSection, LucideIcon> = {
  user: UserRound,
  faction: Shield,
  company: Building2,
  torn: Globe2,
  market: Store,
  key: KeyRound,
};

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  kind: string;
  icon: LucideIcon;
  haystack: string;
  run: () => void;
}

interface PaletteGroup {
  label: string;
  items: PaletteItem[];
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  snapshot: Snapshot;
  weather: WeatherMode;
  onNavigate: (page: Page, section?: DataSection) => void;
  onOpenSelection: (section: ApiSection, query: string) => void;
  onOpenMember: (memberId: number) => void;
  onSync: () => void;
  onCycleWeather: () => void;
  onOpenConnect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  snapshot,
  weather,
  onNavigate,
  onOpenSelection,
  onOpenMember,
  onSync,
  onCycleWeather,
  onOpenConnect,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  const groups = useMemo<PaletteGroup[]>(() => {
    if (!open) return [];
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (item: PaletteItem) => tokens.every((token) => item.haystack.includes(token));

    const pageItems: PaletteItem[] = PAGE_ENTRIES.map((page) => ({
      id: `page:${page.id}`,
      label: page.label,
      hint: page.hint,
      kind: 'Page',
      icon: page.icon,
      haystack: `${page.id} ${page.label} ${page.hint} page open go`.toLowerCase(),
      run: () => onNavigate(page.id),
    }));

    const sectionItems: PaletteItem[] = API_SECTIONS.map((section) => ({
      id: `section:${section.id}`,
      label: `All data / ${section.label}`,
      hint: 'Open this workspace section',
      kind: 'Data',
      icon: SECTION_ICON[section.id],
      haystack: `all data ${section.id} ${section.label} selections workspace section`.toLowerCase(),
      run: () => onNavigate('data', section.id),
    }));

    const selectionItems: PaletteItem[] = API_CATALOG.map((entry) => ({
      id: `selection:${entry.id}`,
      label: entry.label,
      hint: `${entry.path} · ${entry.access} access`,
      kind: 'API',
      icon: SECTION_ICON[entry.section],
      haystack: `${entry.id} ${entry.label} ${entry.path} ${entry.section} ${entry.category} ${entry.access} ${entry.description}`.toLowerCase(),
      run: () => onOpenSelection(entry.section, entry.id),
    }));

    const memberItems: PaletteItem[] = snapshot.members.map((member) => ({
      id: `member:${member.id}`,
      label: member.name,
      hint: `${member.position} · Lv ${member.level} · active ${member.lastAction.relative}`,
      kind: 'Member',
      icon: UserRound,
      haystack: `${member.name} ${member.position} member level ${member.level} ${member.id}`.toLowerCase(),
      run: () => onOpenMember(member.id),
    }));

    const nextWeather = cycleWeatherMode(weather);
    const WeatherIcon = weatherIcon(nextWeather, true);
    const actionItems: PaletteItem[] = [
      {
        id: 'action:sync',
        label: 'Sync now',
        hint: 'Fetch a fresh snapshot',
        kind: 'Action',
        icon: RefreshCw,
        haystack: 'sync now refresh reload snapshot fetch'.toLowerCase(),
        run: onSync,
      },
      {
        id: 'action:weather',
        label: `Weather: switch to ${WEATHER_SHORT[nextWeather]}`,
        hint: 'Open the weather button to pick any effect',
        kind: 'Action',
        icon: WeatherIcon,
        haystack: `weather snow blizzard frost freezing rain hail heavy thunderstorm fog clear characters christmas effects ${WEATHER_SHORT[nextWeather]}`.toLowerCase(),
        run: onCycleWeather,
      },
      {
        id: 'action:key',
        label: snapshot.source === 'live' ? 'API settings' : 'Connect Torn API',
        hint: 'Manage the read-only API key',
        kind: 'Action',
        icon: KeyRound,
        haystack: 'api key settings connect torn connection token'.toLowerCase(),
        run: onOpenConnect,
      },
    ];

    const out: PaletteGroup[] = [];
    const push = (label: string, items: PaletteItem[], max: number) => {
      const found = items.filter(matches).slice(0, max);
      if (found.length > 0) out.push({ label, items: found });
    };

    push('Pages', pageItems, 10);
    if (tokens.length > 0) push('Torn API selections', selectionItems, 12);
    push('Members', memberItems, tokens.length > 0 ? 8 : 4);
    push('Data workspaces', sectionItems, 6);
    push('Actions', actionItems, 5);
    return out;
  }, [open, query, snapshot, weather, onNavigate, onOpenSelection, onOpenMember, onSync, onCycleWeather, onOpenConnect]);

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  useEffect(() => {
    setActive((current) => Math.min(current, Math.max(0, flat.length - 1)));
  }, [flat.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (flat.length > 0) setActive((current) => (current + 1) % flat.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (flat.length > 0) setActive((current) => (current - 1 + flat.length) % flat.length);
        return;
      }
      if (event.key === 'Enter') {
        const item = flat[active];
        if (item) {
          event.preventDefault();
          onClose();
          item.run();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, flat, active, onClose]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    node?.scrollIntoView({ block: 'nearest' });
  }, [active, open, groups]);

  if (!open) return null;

  let running = 0;
  const rows = groups.map((group) => {
    const start = running;
    running += group.items.length;
    return (
      <div className="cmd-group" key={group.label} role="group" aria-label={group.label}>
        <span className="cmd-group-label">{group.label}</span>
        {group.items.map((item, index) => {
          const itemIndex = start + index;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={itemIndex === active}
              data-active={itemIndex === active ? 'true' : undefined}
              className={`cmd-item ${itemIndex === active ? 'is-active' : ''}`}
              onMouseMove={() => setActive(itemIndex)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onClose();
                item.run();
              }}
            >
              <span className="cmd-item-icon">
                <Icon size={15} aria-hidden="true" />
              </span>
              <span className="cmd-item-copy">
                <strong>{item.label}</strong>
                {item.hint && <span>{item.hint}</span>}
              </span>
              <span className="cmd-item-kind">{item.kind}</span>
            </button>
          );
        })}
      </div>
    );
  });

  return (
    <div
      className="cmd-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="cmd-panel" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="cmd-search">
          <Search size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            placeholder="Search pages, members and Torn API selections"
            aria-label="Search pages, members and Torn API selections"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="cmd-kbd">Esc</kbd>
        </div>

        <div className="cmd-list" role="listbox" aria-label="Results" ref={listRef}>
          {rows.length > 0 ? (
            rows
          ) : (
            <p className="cmd-empty">No matches. Try a page, a member name or an API selection.</p>
          )}
        </div>

        <div className="cmd-foot">
          <span className="cmd-foot-keys">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd> move
            </span>
            <span>
              <kbd>↵</kbd> open
            </span>
            <span>
              <kbd>Esc</kbd> close
            </span>
          </span>
          <span>
            {API_CATALOG.length} selections · {snapshot.members.length} members
          </span>
        </div>
      </div>
    </div>
  );
}
