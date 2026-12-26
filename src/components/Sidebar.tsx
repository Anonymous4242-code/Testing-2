import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Building2,
  ChevronDown,
  Database,
  Dumbbell,
  Globe2,
  KeyRound,
  LayoutDashboard,
  Medal,
  Radar,
  Shield,
  Sparkles,
  StickyNote,
  Store,
  Swords,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import { API_CATALOG, API_SECTIONS } from '../../shared/catalog';
import type { ApiSection, FactionInfo, SnapshotSource } from '../../shared/types';
import type { DataSection, Page } from '../App';

interface SidebarProps {
  faction: FactionInfo;
  source: SnapshotSource;
  page: Page;
  dataSection: DataSection;
  alertCount: number;
  onNavigate: (page: Page, section?: DataSection) => void;
  onOpenConnect: () => void;
}

const NAV_ITEMS: Array<{ id: Page; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'player', label: 'Player', icon: UserRound },
  { id: 'merits', label: 'Merits', icon: Medal },
  { id: 'company', label: 'Company', icon: Building2 },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'stats', label: 'Faction stats', icon: BarChart3 },
  { id: 'stocks', label: 'Stock market', icon: TrendingUp },
  { id: 'gym', label: 'Gym training', icon: Dumbbell },
  { id: 'war', label: 'War room', icon: Swords },
  { id: 'ai', label: 'AI desk', icon: Sparkles },
  { id: 'data', label: 'All data', icon: Database },
  { id: 'trackers', label: 'Trackers', icon: Radar },
  { id: 'notes', label: 'Notes', icon: StickyNote },
];

const SECTION_ICON: Record<ApiSection, typeof Database> = {
  user: UserRound,
  faction: Shield,
  company: Building2,
  torn: Globe2,
  market: Store,
  key: KeyRound,
};

const SECTION_COUNTS: Record<string, number> = {};
for (const entry of API_CATALOG) SECTION_COUNTS[entry.section] = (SECTION_COUNTS[entry.section] ?? 0) + 1;

export function Sidebar({
  faction,
  source,
  page,
  dataSection,
  alertCount,
  onNavigate,
  onOpenConnect,
}: SidebarProps) {
  const [dataOpen, setDataOpen] = useState(page === 'data');

  useEffect(() => {
    if (page === 'data') setDataOpen(true);
  }, [page]);

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">
          <Radar size={19} strokeWidth={2.4} />
        </span>
        <span className="brand-copy">
          <span className="brand-name">tornwatch</span>
          <span className="brand-sub">Faction operations desk</span>
        </span>
      </div>

      <div className="sidebar-faction">
        <span className="faction-emblem">{faction.tag.slice(0, 4).toUpperCase()}</span>
        <div className="faction-copy">
          <strong>{faction.name}</strong>
          <span>{source === 'live' ? `Live faction · #${faction.id}` : 'Demo faction · fictional data'}</span>
        </div>
      </div>

      <nav className="nav" aria-label="Main navigation">
        <span className="nav-label">Workspace</span>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;

          if (item.id !== 'data') {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <Icon size={17} strokeWidth={2} />
                <span>{item.label}</span>
                {item.id === 'trackers' && alertCount > 0 && <span className="nav-badge">{alertCount}</span>}
              </button>
            );
          }

          const inData = page === 'data';
          const atRoot = inData && dataSection === 'all';
          return (
            <div className="nav-group" key={item.id}>
              <div className="nav-group-row">
                <button
                  type="button"
                  className={`nav-item ${atRoot ? 'is-active' : inData ? 'is-parent' : ''}`}
                  aria-current={atRoot ? 'page' : undefined}
                  aria-expanded={dataOpen}
                  onClick={() => onNavigate('data', 'all')}
                >
                  <Icon size={17} strokeWidth={2} />
                  <span>{item.label}</span>
                </button>
                <button
                  type="button"
                  className="nav-caret"
                  aria-expanded={dataOpen}
                  aria-label={dataOpen ? 'Hide data categories' : 'Show data categories'}
                  onClick={() => setDataOpen((open) => !open)}
                >
                  <ChevronDown size={15} className={dataOpen ? 'is-open' : undefined} />
                </button>
              </div>

              {dataOpen && (
                <div className="nav-sub" role="group" aria-label="All data categories">
                  {API_SECTIONS.map((section) => {
                    const SubIcon = SECTION_ICON[section.id];
                    const subActive = inData && dataSection === section.id;
                    return (
                      <button
                        key={section.id}
                        type="button"
                        className={`nav-sub-item ${subActive ? 'is-active' : ''}`}
                        aria-current={subActive ? 'page' : undefined}
                        onClick={() => onNavigate('data', section.id)}
                      >
                        <SubIcon size={14} strokeWidth={2} />
                        <span>{section.label}</span>
                        <span className="nav-sub-count">{SECTION_COUNTS[section.id] ?? 0}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="sidebar-foot">
        <div className="datalink-card">
          <div className="datalink-head">
            <span className={`datalink-dot ${source === 'live' ? 'is-live' : ''}`} />
            <span>{source === 'live' ? 'Torn API connected' : 'Demo mode'}</span>
          </div>
          <p>
            {source === 'live'
              ? 'Live faction, company and player data from Torn API v2, refreshed every 30 seconds. Your key stays in this browser.'
              : 'Explore every view with a fictional faction, company, player and sample activity.'}
          </p>
          <button type="button" className="btn btn-sidebar" onClick={onOpenConnect}>
            <KeyRound size={15} />
            {source === 'live' ? 'API settings' : 'Connect Torn API'}
          </button>
        </div>

        <div className="sidebar-links">
          <a href="https://www.torn.com/api.html" target="_blank" rel="noreferrer">
            Torn API docs <ArrowUpRight size={12} />
          </a>
          <span>Not affiliated with Torn</span>
        </div>
      </div>
    </aside>
  );
}
