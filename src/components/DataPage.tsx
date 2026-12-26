import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Copy,
  Database,
  Download,
  Globe2,
  Info,
  KeyRound,
  LayoutGrid,
  LockKeyhole,
  Package,
  RefreshCw,
  Search,
  Shield,
  Star,
  Store,
  UserRound,
  X,
} from 'lucide-react';
import { API_CATALOG, API_SECTIONS } from '../../shared/catalog';
import type { ApiAccess, ApiCatalogEntry, ApiSection, SnapshotSource } from '../../shared/types';
import { fetchApiData } from '../api';
import type { DataSection } from '../App';
import { formatNumber, pluralize, relativeTime } from '../lib/format';
import {
  applyApiResults,
  clearExplorerMemory,
  readExplorerMemory,
  saveExplorerMemory,
  type ExplorerEntry,
} from '../lib/explorer';
import { copyText, downloadJson } from '../lib/export';
import { DATA_PACKS, PACK_BY_ID } from '../lib/packs';
import { readStore, STORAGE_KEYS, writeStore } from '../lib/storage';
import { DataView } from './DataView';
import { EmptyState } from './ui';

interface DataPageProps {
  apiKey: string | null;
  source: SnapshotSource;
  nowMs: number;
  section: DataSection;
  searchRequest: { query: string; nonce: number } | null;
  onSectionChange: (section: DataSection) => void;
  onOpenConnect: () => void;
}

const BATCH_SIZE = 8;

const ACCESS_CHIP: Record<ApiAccess, string> = {
  Public: 'chip-good',
  Minimal: 'chip-soft',
  Limited: 'chip-lime-soft',
  Full: 'chip-warn',
};

const SECTION_LABEL = new Map(API_SECTIONS.map((section) => [section.id, section.label]));
const SECTION_ICON: Record<DataSection, typeof Database> = {
  all: LayoutGrid,
  user: UserRound,
  faction: Shield,
  company: Building2,
  torn: Globe2,
  market: Store,
  key: KeyRound,
};
const SECTION_BLURB: Record<ApiSection, string> = {
  user: 'Data for the player who owns the API key. Some selections need Minimal, Limited or Full Access.',
  faction: 'Data for your faction. It needs the Faction API role on the key, and each selection needs its own access level.',
  company: 'Data for the company the key owner works for. Staff data also needs the right company permissions.',
  torn: 'Public game-wide data for everyone: items, shops, crimes, factions, companies and city facts.',
  market: 'Open market data: item market, bazaar and points market listings and price history.',
  key: 'Details about the key itself: its access level, owner and recent use.',
};

interface Group {
  key: string;
  label: string;
  blurb?: string;
  entries: ApiCatalogEntry[];
}

const groupDomId = (key: string) => `api-group-${key.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;

function SelectionCard({
  entry,
  state,
  choice,
  onChoice,
  onLoad,
  canLoad,
  onOpenConnect,
  nowMs,
  collapsed,
  onToggleFold,
  favorite,
  onToggleFavorite,
}: {
  entry: ApiCatalogEntry;
  state: ExplorerEntry | undefined;
  choice: string;
  onChoice: (next: string) => void;
  onLoad: () => void;
  canLoad: boolean;
  onOpenConnect: () => void;
  nowMs: number;
  collapsed: boolean;
  onToggleFold: () => void;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const status = state?.status;

  const handleCopy = async () => {
    const ok = await copyText(JSON.stringify(state?.data ?? null, null, 2));
    setCopied(ok);
    window.setTimeout(() => setCopied(false), 1600);
  };
  const loadedForChoice = status === 'done' && (!entry.choice || state?.choice === choice);
  const loadedAnother = status === 'done' && !loadedForChoice;

  return (
    <article className="card api-entry" aria-label={`${entry.label} (${entry.access} access)`}>
      <div className="api-entry-head">
        <div className="api-entry-title">
          <strong>{entry.label}</strong>
          <code>{entry.path}</code>
        </div>
        <div className="api-entry-tools">
          <button
            type="button"
            className={`api-star ${favorite ? 'is-on' : ''}`}
            aria-pressed={favorite}
            aria-label={favorite ? `Remove ${entry.label} from favorites` : `Add ${entry.label} to favorites`}
            title={favorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={onToggleFavorite}
          >
            <Star size={14} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
          <span className={`chip ${ACCESS_CHIP[entry.access]}`}>{entry.access}</span>
          {loadedForChoice && (
            <button
              type="button"
              className="api-fold api-copy"
              aria-label={copied ? 'JSON copied' : `Copy JSON for ${entry.label}`}
              title={copied ? 'Copied' : 'Copy JSON'}
              onClick={() => void handleCopy()}
            >
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            </button>
          )}
          {loadedForChoice && (
            <button
              type="button"
              className="api-fold"
              aria-expanded={!collapsed}
              aria-label={collapsed ? `Show data for ${entry.label}` : `Hide data for ${entry.label}`}
              title={collapsed ? 'Show data' : 'Hide data'}
              onClick={onToggleFold}
            >
              {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>
          )}
        </div>
      </div>

      {entry.description && <p className="api-entry-desc">{entry.description}</p>}

      {entry.choice && (
        <label className="api-choice">
          <span>{entry.choice.param === 'cat' ? 'Category' : entry.choice.param === 'stat' ? 'Stat' : entry.choice.param}</span>
          <select value={choice} onChange={(event) => onChoice(event.target.value)} disabled={status === 'loading'}>
            {entry.choice.options.map((option) => (
              <option value={option} key={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="api-entry-actions">
        {canLoad ? (
          <button type="button" className="btn btn-outline btn-sm" onClick={onLoad} disabled={status === 'loading'}>
            {status === 'loading' ? (
              <>
                <RefreshCw size={13} className="spin" /> Loading
              </>
            ) : loadedForChoice ? (
              'Reload'
            ) : status === 'error' ? (
              'Retry'
            ) : loadedAnother ? (
              'Load this choice'
            ) : (
              'Load'
            )}
          </button>
        ) : (
          <button type="button" className="btn btn-outline btn-sm" onClick={onOpenConnect}>
            <KeyRound size={13} /> Connect key
          </button>
        )}

        {status === 'loading' && <span className="api-entry-status">Reading from Torn…</span>}
        {status === 'done' && loadedForChoice && (
          <span className="api-entry-status">
            Loaded {relativeTime(Math.floor((state?.fetchedAt ?? Date.now()) / 1000), nowMs)}
          </span>
        )}
        {loadedAnother && state?.choice && (
          <span className="api-entry-status">
            Loaded for <b>{state.choice}</b>
          </span>
        )}
      </div>

      {status === 'error' && (
        <div className="api-entry-error" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{state?.error ?? 'This selection could not be loaded.'}</span>
        </div>
      )}

      {status === 'done' && loadedForChoice && !collapsed && (
        <div className="api-entry-body">
          <DataView value={state?.data} />
        </div>
      )}
    </article>
  );
}

export function DataPage({ apiKey, source, nowMs, section, searchRequest, onSectionChange, onOpenConnect }: DataPageProps) {
  const [entries, setEntries] = useState<Record<string, ExplorerEntry>>(() => readExplorerMemory());
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [banner, setBanner] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [choices, setChoices] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const entry of API_CATALOG) {
      if (entry.choice) initial[entry.id] = entry.choice.default;
    }
    return initial;
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    const saved = readStore<unknown>(STORAGE_KEYS.apiFavorites, []);
    if (!Array.isArray(saved)) return [];
    return saved.filter((id): id is string => typeof id === 'string' && API_CATALOG.some((entry) => entry.id === id));
  });
  const [favOnly, setFavOnly] = useState(false);
  const [packId, setPackId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState<'idle' | 'done' | 'failed'>('idle');
  const copyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  // A new section starts at "All categories".
  useEffect(() => {
    setCategory('all');
    setFavOnly(false);
    setPackId(null);
  }, [section]);

  // The command palette can jump straight to one selection.
  useEffect(() => {
    if (!searchRequest) return;
    setCategory('all');
    setFavOnly(false);
    setPackId(null);
    setQuery(searchRequest.query);
  }, [searchRequest]);

  const storeEntries = useCallback(
    (updater: (previous: Record<string, ExplorerEntry>) => Record<string, ExplorerEntry>) => {
      setEntries((previous) => {
        const next = updater(previous);
        saveExplorerMemory(next);
        return next;
      });
    },
    [],
  );

  const loadBatch = useCallback(
    async (items: Array<{ id: string; choice?: string }>): Promise<void> => {
      if (!apiKey || items.length === 0) return;
      for (let index = 0; index < items.length; index += BATCH_SIZE) {
        const chunk = items.slice(index, index + BATCH_SIZE);
        storeEntries((previous) => {
          const next = { ...previous };
          for (const item of chunk) next[item.id] = { status: 'loading', choice: item.choice };
          return next;
        });
        try {
          const results = await fetchApiData(apiKey, chunk);
          storeEntries((previous) => applyApiResults(previous, results));
          if (results.some((result) => !result.ok && /rate limit/i.test(result.error ?? ''))) {
            setBanner('Torn rate limit reached. Wait a minute, then load the rest.');
            return;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Could not load data. Try again.';
          storeEntries((previous) => {
            const next = { ...previous };
            for (const item of chunk) next[item.id] = { status: 'error', error: message, choice: item.choice };
            return next;
          });
          setBanner(message);
          return;
        }
      }
    },
    [apiKey, storeEntries],
  );

  const needle = query.trim().toLowerCase();

  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entry of API_CATALOG) counts[entry.section] = (counts[entry.section] ?? 0) + 1;
    return counts;
  }, []);

  const categories = useMemo(() => {
    if (section === 'all') return [];
    const list: Array<{ name: string; count: number }> = [];
    for (const entry of API_CATALOG) {
      if (entry.section !== section) continue;
      const found = list.find((item) => item.name === entry.category);
      if (found) found.count += 1;
      else list.push({ name: entry.category, count: 1 });
    }
    return list;
  }, [section]);

  const pack = packId ? PACK_BY_ID.get(packId) ?? null : null;

  const filtered = useMemo(() => {
    if (pack) {
      const ids = new Set(pack.entries.map((item) => item.id));
      return API_CATALOG.filter((entry) => ids.has(entry.id));
    }
    return API_CATALOG.filter((entry) => {
      if (section !== 'all' && entry.section !== section) return false;
      if (section !== 'all' && category !== 'all' && entry.category !== category) return false;
      if (favOnly && !favorites.includes(entry.id)) return false;
      if (!needle) return true;
      return `${entry.id} ${entry.label} ${entry.path} ${entry.description} ${entry.section} ${entry.category} ${entry.access}`
        .toLowerCase()
        .includes(needle);
    });
  }, [pack, section, category, needle, favOnly, favorites]);

  // One pack is one group. All sections: one group per section. One section: one group per category.
  const groups = useMemo<Group[]>(() => {
    if (pack) return [{ key: `pack:${pack.id}`, label: pack.label, blurb: pack.blurb, entries: filtered }];
    if (section === 'all') {
      const bySection = new Map<ApiSection, ApiCatalogEntry[]>();
      for (const entry of filtered) {
        const list = bySection.get(entry.section);
        if (list) list.push(entry);
        else bySection.set(entry.section, [entry]);
      }
      return API_SECTIONS.filter((item) => bySection.has(item.id)).map((item) => ({
        key: item.id,
        label: item.label,
        blurb: SECTION_BLURB[item.id],
        entries: bySection.get(item.id) ?? [],
      }));
    }
    const list: Group[] = [];
    for (const entry of filtered) {
      const last = list[list.length - 1];
      if (last && last.label === entry.category) last.entries.push(entry);
      else list.push({ key: `${section}:${entry.category}`, label: entry.category, entries: [entry] });
    }
    return list;
  }, [filtered, section, pack]);

  const loadedCount = Object.values(entries).filter((entry) => entry.status === 'done').length;
  const loadedInView = filtered.filter((entry) => entries[entry.id]?.status === 'done').length;
  // Pending means never tried. Failed selections are retried only with their card
  // button or with the retry button, so one missing access level does not block the rest.
  const pending = filtered.filter((entry) => !entries[entry.id]);
  const failed = filtered.filter((entry) => entries[entry.id]?.status === 'error');
  const toLoad = [...pending, ...failed];
  const canBatch = Boolean(apiKey) && toLoad.length > 0 && (section !== 'all' || needle.length > 0 || favOnly || Boolean(pack));
  const allShownTried = Boolean(apiKey) && pending.length === 0 && filtered.length > 0 && (section !== 'all' || needle.length > 0 || favOnly || Boolean(pack));
  const favInView = API_CATALOG.filter(
    (entry) => (section === 'all' || entry.section === section) && favorites.includes(entry.id),
  ).length;
  const allShownText =
    failed.length > 0
      ? `All shown selections were tried. ${formatNumber(failed.length)} failed.`
      : 'All shown selections are loaded.';

  const sectionChoices: Array<{ id: DataSection; label: string; count: number }> = [
    { id: 'all', label: 'All', count: API_CATALOG.length },
    ...API_SECTIONS.map((item) => ({
      id: item.id as DataSection,
      label: item.label,
      count: sectionCounts[item.id] ?? 0,
    })),
  ];
  const sectionLabel = section === 'all' ? null : SECTION_LABEL.get(section) ?? section;
  const batchLabel = (count: number) =>
    pack
      ? `Load pack (${formatNumber(count)})`
      : section === 'all'
        ? `Load ${formatNumber(count)} matches`
        : `Load ${formatNumber(count)} in ${SECTION_LABEL.get(section) ?? section}`;

  const choosePack = (id: string | null) => {
    setPackId(id);
    setCategory('all');
    setFavOnly(false);
    setQuery('');
    setBanner(null);
  };

  const handleLoadOne = (entry: ApiCatalogEntry) => {
    setBanner(null);
    setCollapsed((previous) => ({ ...previous, [entry.id]: false }));
    void loadBatch([{ id: entry.id, choice: choices[entry.id] ?? entry.choice?.default }]);
  };

  const handleLoadVisible = async () => {
    setBanner(null);
    setBatchBusy(true);
    try {
      await loadBatch(toLoad.map((entry) => ({ id: entry.id, choice: choices[entry.id] ?? entry.choice?.default })));
    } finally {
      setBatchBusy(false);
    }
  };

  const handleLoadFavorites = async () => {
    if (!apiKey || favorites.length === 0 || batchBusy) return;
    setBanner(null);
    setBatchBusy(true);
    setCollapsed((previous) => {
      const next = { ...previous };
      for (const id of favorites) delete next[id];
      return next;
    });
    try {
      const items = favorites.flatMap((id) => {
        const entry = API_CATALOG.find((item) => item.id === id);
        return entry ? [{ id, choice: choices[id] ?? entry.choice?.default }] : [];
      });
      await loadBatch(items);
    } finally {
      setBatchBusy(false);
    }
  };

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((previous) => {
      const next = previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id];
      writeStore(STORAGE_KEYS.apiFavorites, next);
      return next;
    });
  }, []);

  // Export and copy include only the selections that loaded in this tab.
  const doneIds = Object.keys(entries).filter((id) => entries[id]?.status === 'done');
  const buildPayload = () => {
    const payload: Record<string, unknown> = {};
    for (const id of doneIds) {
      const entry = entries[id];
      const meta = API_CATALOG.find((item) => item.id === id);
      payload[id] = {
        label: meta?.label ?? id,
        path: meta?.path ?? null,
        section: meta?.section ?? null,
        category: meta?.category ?? null,
        choice: entry.choice ?? null,
        fetchedAt: entry.fetchedAt ? new Date(entry.fetchedAt).toISOString() : null,
        data: entry.data ?? null,
      };
    }
    return payload;
  };

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`tornwatch-${section === 'all' ? 'all-data' : section}-${stamp}.json`, buildPayload());
  };

  const handleCopyAll = async () => {
    const ok = await copyText(JSON.stringify(buildPayload(), null, 2));
    setCopiedAll(ok ? 'done' : 'failed');
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedAll('idle'), 1800);
  };

  const handleClear = () => {
    clearExplorerMemory();
    setEntries({});
    setCollapsed({});
    setBanner(null);
    setCopiedAll('idle');
  };

  const clearFilters = () => {
    setQuery('');
    setCategory('all');
    setFavOnly(false);
    setPackId(null);
    onSectionChange('all');
  };

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">All data{sectionLabel ? ` / ${sectionLabel}` : ''}</span>
          <h1>
            {sectionLabel ? (
              <>
                <em>{sectionLabel}</em> selections.
              </>
            ) : (
              <>
                Every Torn API v2 <em>selection.</em>
              </>
            )}
          </h1>
          <p>
            {section === 'all'
              ? 'Load any read-only selection for the key owner: player, faction, company, Torn, market and key data.'
              : SECTION_BLURB[section]}
          </p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Database size={12} /> {formatNumber(API_CATALOG.length)} selections
          </span>
          <span className="chip chip-lime-soft">
            <LockKeyhole size={12} /> Read-only
          </span>
        </div>
      </div>

      {!apiKey && (
        <div className="notice notice-warn" role="status">
          <KeyRound size={18} />
          <div>
            <strong>{source === 'live' ? 'The API key is needed to load data.' : 'Demo mode has no Torn API key.'}</strong>
            <p>Connect a read-only Torn API key to load live data on this page. The list below shows what is available.</p>
            <button type="button" className="card-link notice-link" onClick={onOpenConnect}>
              Open API settings <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}

      <div className="notice api-notice" role="note">
        <Info size={18} />
        <div>
          <p>
            Selections load only when you press Load. Each load uses one Torn request. Torn allows about 100 requests
            per minute per key. Some selections need Minimal, Limited or Full Access, and faction data also needs the
            Faction API role. A missing level shows a warning on that selection only.
          </p>
        </div>
      </div>

      <section className="card api-toolbar" aria-label="Find selections">
        <div className="api-toolbar-row">
          <div className="search-field">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPackId(null);
              }}
              placeholder="Search selections, paths, categories or access"
              aria-label="Search Torn selections"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>

          <span className="api-toolbar-meta">
            Showing {formatNumber(filtered.length)} of {formatNumber(API_CATALOG.length)} selections
            {loadedCount > 0 ? ` · ${formatNumber(loadedCount)} loaded` : ''}
            {failed.length > 0 ? ` · ${formatNumber(failed.length)} failed` : ''}
          </span>

          <div className="api-toolbar-actions">
            {apiKey && favorites.length > 0 && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => void handleLoadFavorites()}
                disabled={batchBusy}
                title="Load every starred selection"
              >
                <Star size={14} aria-hidden="true" /> Load {formatNumber(favorites.length)} favorites
              </button>
            )}
            {canBatch && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleLoadVisible()}
                disabled={batchBusy}
              >
                {batchBusy ? (
                  <>
                    <RefreshCw size={14} className="spin" /> Loading
                  </>
                ) : pending.length > 0 ? (
                  batchLabel(toLoad.length)
                ) : (
                  `Retry ${formatNumber(failed.length)} failed`
                )}
              </button>
            )}
            {allShownTried && <span className="api-toolbar-meta">{allShownText}</span>}
            {loadedCount > 0 && (
              <>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleExport}
                  title="Download every loaded selection as a JSON file"
                >
                  <Download size={14} aria-hidden="true" /> Export JSON
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void handleCopyAll()}
                  title="Copy every loaded selection as JSON"
                >
                  {copiedAll === 'done' ? (
                    <Check size={14} aria-hidden="true" />
                  ) : copiedAll === 'failed' ? (
                    <CircleAlert size={14} aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  {copiedAll === 'done' ? 'Copied' : copiedAll === 'failed' ? 'Copy failed' : 'Copy JSON'}
                </button>
                <button type="button" className="card-link" onClick={handleClear}>
                  Clear loaded data
                </button>
              </>
            )}
          </div>
        </div>

        <div className="filter-chips api-section-chips" role="group" aria-label="Filter selections by section">
          {sectionChoices.map((item) => {
            const Icon = SECTION_ICON[item.id];
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`filter-chip ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => {
                  setPackId(null);
                  onSectionChange(item.id);
                }}
              >
                <Icon size={13} aria-hidden="true" /> {item.label} <span>{item.count}</span>
              </button>
            );
          })}
          {(favInView > 0 || favOnly) && (
            <button
              type="button"
              className={`filter-chip api-fav-chip ${favOnly ? 'is-active' : ''}`}
              aria-pressed={favOnly}
              onClick={() => setFavOnly((value) => !value)}
            >
              <Star size={12} fill={favOnly ? 'currentColor' : 'none'} aria-hidden="true" /> Favorites{' '}
              <span>{favInView}</span>
            </button>
          )}
        </div>

        <div className="filter-chips api-pack-row" role="group" aria-label="Quick data packs">
          <span className="api-pack-label">
            <Package size={13} aria-hidden="true" /> Packs
          </span>
          {DATA_PACKS.map((item) => {
            const active = packId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`filter-chip api-pack-chip ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => choosePack(active ? null : item.id)}
              >
                {item.label} <span>{item.entries.length}</span>
              </button>
            );
          })}
        </div>

        {section !== 'all' && categories.length > 1 && (
          <div className="filter-chips api-category-chips" role="group" aria-label="Filter selections by category">
            <button
              type="button"
              className={`filter-chip ${category === 'all' ? 'is-active' : ''}`}
              aria-pressed={category === 'all'}
              onClick={() => {
                setPackId(null);
                setCategory('all');
              }}
            >
              All categories <span>{sectionCounts[section] ?? 0}</span>
            </button>
            {categories.map((item) => (
              <button
                key={item.name}
                type="button"
                className={`filter-chip ${category === item.name ? 'is-active' : ''}`}
                aria-pressed={category === item.name}
                onClick={() => {
                  setPackId(null);
                  setCategory(item.name);
                }}
              >
                {item.name} <span>{item.count}</span>
              </button>
            ))}
          </div>
        )}

        {filtered.length > 0 && (loadedInView > 0 || failed.length > 0) && (
          <div className="api-progress" role="presentation">
            <span className="is-done" style={{ width: `${(loadedInView / filtered.length) * 100}%` }} />
            <span className="is-failed" style={{ width: `${(failed.length / filtered.length) * 100}%` }} />
          </div>
        )}
      </section>

      {banner && (
        <div className="notice notice-error api-banner" role="alert">
          <CircleAlert size={17} />
          <span>{banner}</span>
          <button type="button" className="card-link" onClick={() => setBanner(null)}>
            Dismiss
          </button>
        </div>
      )}

      {groups.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={favOnly ? <Star size={22} /> : <Search size={22} />}
            title={favOnly ? 'No favorites to show' : 'No selections match'}
            text={favOnly ? 'Press the star on any selection to keep it in this list.' : 'Try another word, or choose All.'}
          >
            <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
              Clear filters
            </button>
          </EmptyState>
        </section>
      ) : (
        <div className="api-groups">
          {groups.map((group) => (
            <section className="api-group" key={group.key} aria-labelledby={groupDomId(group.key)}>
              <div className="api-group-head">
                <h2 id={groupDomId(group.key)}>{group.label}</h2>
                <span>{pluralize(group.entries.length, 'selection')}</span>
                {group.blurb && <p className="api-group-blurb">{group.blurb}</p>}
              </div>
              <div className="api-grid">
                {group.entries.map((entry) => (
                  <SelectionCard
                    key={entry.id}
                    entry={entry}
                    state={entries[entry.id]}
                    choice={choices[entry.id] ?? entry.choice?.default ?? ''}
                    onChoice={(value) => setChoices((previous) => ({ ...previous, [entry.id]: value }))}
                    onLoad={() => handleLoadOne(entry)}
                    canLoad={Boolean(apiKey)}
                    onOpenConnect={onOpenConnect}
                    nowMs={nowMs}
                    collapsed={Boolean(collapsed[entry.id])}
                    onToggleFold={() => setCollapsed((previous) => ({ ...previous, [entry.id]: !previous[entry.id] }))}
                    favorite={favorites.includes(entry.id)}
                    onToggleFavorite={() => toggleFavorite(entry.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <p className="page-note">
        <Info size={14} /> Data comes from Torn API v2 and is read-only. Each selection loads on demand. Loaded data
        stays in this tab&rsquo;s memory, and the server keeps each answer for one minute per key. Selections that need a
        specific ID in the path (another player, one item, one faction by ID) are not in this list. A pack loads a
        curated group of related selections with one press.
      </p>
    </div>
  );
}
