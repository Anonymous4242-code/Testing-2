import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, Radar, X } from 'lucide-react';
import type { ActivityItem, ApiSection, Snapshot, TrackerSettings } from '../shared/types';
import { ApiError, fetchDemoSnapshot, fetchLiveSnapshot } from './api';
import { CommandPalette } from './components/CommandPalette';
import { ConnectModal } from './components/ConnectModal';
import { LoginReveal } from './components/LoginReveal';
import { MemberDrawer } from './components/MemberDrawer';
import { Overview } from './components/Overview';
import { MembersPage } from './components/MembersPage';
import { MeritsPage } from './components/MeritsPage';
import { NotesPage } from './components/NotesPage';
import { FactionActivityPage } from './components/FactionActivityPage';
import { AiPage } from './components/AiPage';
import { CompanyPage } from './components/CompanyPage';
import { DataPage } from './components/DataPage';
import { PlayerIntelPage } from './components/PlayerIntelPage';
import { Sidebar } from './components/Sidebar';
import { StatsPage } from './components/StatsPage';
import { StocksPage } from './components/StocksPage';
import { GymPage } from './components/GymPage';
import { Topbar } from './components/Topbar';
import { TrackersPage } from './components/TrackersPage';
import { WarPage } from './components/WarPage';
import { Weather } from './components/Weather';
import {
  cycleWeatherSettings,
  readWeatherSettings,
  useRealWeather,
  type WeatherSettings,
} from './lib/weather';
import { ALERT_LOG_LIMIT, scanAlerts, type AlertLogEntry } from './lib/alerts';
import { clearExplorerMemory } from './lib/explorer';
import { DEFAULT_TRACKERS, evaluateTrackers, openAlertCount } from './lib/trackers';
import { diffRoster, fingerprintMembers, type RosterFingerprint } from './lib/roster';
import { readStore, SESSION_KEY, STORAGE_KEYS, writeStore } from './lib/storage';
import { DEFAULT_PAYOUT_SETTINGS, type PayoutSettings } from './lib/war';

export type Page =
  | 'overview'
  | 'player'
  | 'merits'
  | 'company'
  | 'members'
  | 'activity'
  | 'stats'
  | 'stocks'
  | 'gym'
  | 'war'
  | 'ai'
  | 'data'
  | 'trackers'
  | 'notes';
export type DataSection = 'all' | ApiSection;

const PAGES: Page[] = [
  'overview',
  'player',
  'merits',
  'company',
  'members',
  'activity',
  'stats',
  'stocks',
  'gym',
  'war',
  'ai',
  'data',
  'trackers',
  'notes',
];
const DATA_SECTIONS: ApiSection[] = ['user', 'faction', 'company', 'torn', 'market', 'key'];

function dataHash(section: DataSection): string {
  return section === 'all' ? '#data' : `#data/${section}`;
}

// Hashes look like #data (all selections) or #data/faction (one workspace category).
function routeFromHash(): { page: Page; dataSection: DataSection } {
  const [base, sub] = window.location.hash.replace(/^#/, '').split('/');
  const page = PAGES.includes(base as Page) ? (base as Page) : 'overview';
  const dataSection: DataSection =
    page === 'data' && DATA_SECTIONS.includes(sub as ApiSection) ? (sub as ApiSection) : 'all';
  return { page, dataSection };
}

interface Connection {
  apiKey: string;
  factionId: string;
  remember: boolean;
}

interface LoginRevealInfo {
  id: number;
  playerName: string | null;
  factionName: string;
  memberCount: number | null;
}

function trimRecord<T>(record: Record<string, T>, max: number): Record<string, T> {
  const keys = Object.keys(record);
  if (keys.length <= max) return record;
  const next: Record<string, T> = {};
  for (const key of keys.slice(-max)) next[key] = record[key];
  return next;
}

function readSessionKey(): string {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) ?? '';
  } catch {
    return '';
  }
}

function clearSessionKey(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage access problems.
  }
}

export default function App() {
  const [initialRoute] = useState(routeFromHash);
  const [page, setPage] = useState<Page>(initialRoute.page);
  const [dataSection, setDataSection] = useState<DataSection>(initialRoute.dataSection);
  const [weather, setWeather] = useState<WeatherSettings>(readWeatherSettings);
  const { real: realWeather, state: realWeatherState } = useRealWeather();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [connectOpen, setConnectOpen] = useState(false);
  const [loginReveal, setLoginReveal] = useState<LoginRevealInfo | null>(null);
  const closeLoginReveal = useCallback(() => setLoginReveal(null), []);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dataSearch, setDataSearch] = useState<{ query: string; nonce: number } | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [savedFactionId, setSavedFactionId] = useState<string>(() => readStore<string>(STORAGE_KEYS.factionId, ''));
  const [payout, setPayout] = useState<PayoutSettings>(DEFAULT_PAYOUT_SETTINGS);
  const [trackers, setTrackers] = useState<TrackerSettings>(() => ({
    ...DEFAULT_TRACKERS,
    ...readStore<Partial<TrackerSettings>>(STORAGE_KEYS.trackers, {}),
  }));
  const [watchlists, setWatchlists] = useState<Record<string, number[]>>(() =>
    readStore<Record<string, number[]>>(STORAGE_KEYS.watchlists, {}),
  );
  const [alertLog, setAlertLog] = useState<AlertLogEntry[]>(() => {
    const saved = readStore<AlertLogEntry[]>(STORAGE_KEYS.alertLog, []);
    return Array.isArray(saved) ? saved : [];
  });
  const alertSeenRef = useRef<Record<string, Record<string, string>> | null>(null);
  const [browserAlerts, setBrowserAlerts] = useState<boolean>(() => readStore<boolean>(STORAGE_KEYS.browserAlerts, false));
  const [notifyPermission, setNotifyPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );

  const applySnapshot = useCallback((incoming: Snapshot) => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const rosterKey = `${incoming.source}:${incoming.faction.id}`;
    const previousMap = readStore<Record<string, RosterFingerprint>>(STORAGE_KEYS.rosterPrevious, {});
    const previous = previousMap[rosterKey];
    const detected = diffRoster(previous, incoming.members, nowSeconds);

    const eventMap = readStore<Record<string, ActivityItem[]>>(STORAGE_KEYS.rosterEvents, {});
    let storedEvents = eventMap[rosterKey] ?? [];
    if (detected.length > 0) {
      storedEvents = [...detected, ...storedEvents].slice(0, 30);
      eventMap[rosterKey] = storedEvents;
      writeStore(STORAGE_KEYS.rosterEvents, trimRecord(eventMap, 8));
    }

    const nextFingerprint = fingerprintMembers(incoming.members);
    if (!previous || JSON.stringify(previous) !== JSON.stringify(nextFingerprint)) {
      previousMap[rosterKey] = nextFingerprint;
      writeStore(STORAGE_KEYS.rosterPrevious, trimRecord(previousMap, 8));
    }

    const merged = new Map<string, ActivityItem>();
    for (const item of [...storedEvents, ...incoming.activities]) merged.set(item.id, item);
    const activities = [...merged.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, 180);

    setSnapshot({ ...incoming, activities });
    setSelectedMemberId((current) =>
      current !== null && incoming.members.some((member) => member.id === current) ? current : null,
    );
    setNowMs(Date.now());
  }, []);

  // First load: restore a tab-only key when present, otherwise show the demo faction.
  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      setLoading(true);
      const rememberedKey = readSessionKey();
      const rememberedFaction = readStore<string>(STORAGE_KEYS.factionId, '');

      if (rememberedKey) {
        try {
          const live = await fetchLiveSnapshot(rememberedKey, rememberedFaction);
          if (cancelled) return;
          setConnection({ apiKey: rememberedKey, factionId: String(live.faction.id), remember: true });
          setSavedFactionId(String(live.faction.id));
          writeStore(STORAGE_KEYS.factionId, String(live.faction.id));
          applySnapshot(live);
          setLoginReveal({
            id: Date.now(),
            playerName: live.player?.profile.name ?? null,
            factionName: live.faction.name,
            memberCount: live.faction.memberCount || null,
          });
          setLoading(false);
          return;
        } catch (caught) {
          if (cancelled) return;
          clearSessionKey();
          const message = caught instanceof Error ? caught.message : 'The saved API key could not be used.';
          try {
            const demo = await fetchDemoSnapshot();
            if (cancelled) return;
            applySnapshot(demo);
            setError(`Saved tab connection failed: ${message} Showing demo data instead.`);
          } catch (demoError) {
            if (cancelled) return;
            setError(demoError instanceof Error ? demoError.message : 'Could not load data. Try again.');
          }
          setLoading(false);
          return;
        }
      }

      try {
        const demo = await fetchDemoSnapshot();
        if (cancelled) return;
        applySnapshot(demo);
        setLoading(false);
      } catch (caught) {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : 'Could not load data. Try again.');
        setLoading(false);
      }
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, [applySnapshot]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = routeFromHash();
      setPage(next.page);
      setDataSection(next.dataSection);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Ctrl+K or Cmd+K opens the command palette from anywhere on the page.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!connectOpen) setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectOpen]);

  useEffect(() => {
    document.body.style.overflow = connectOpen || paletteOpen || selectedMemberId !== null ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [connectOpen, paletteOpen, selectedMemberId]);

  const navigate = useCallback((next: Page, section: DataSection = 'all') => {
    setPage(next);
    if (next === 'data') setDataSection(section);
    setDataSearch(null);
    const hash = next === 'data' ? dataHash(section) : `#${next}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openSelection = useCallback(
    (section: ApiSection, query: string) => {
      navigate('data', section);
      setDataSearch({ query, nonce: Date.now() });
    },
    [navigate],
  );

  // The AI desk sends a payout plan to the War room calculator and opens the page.
  const applyPayout = useCallback(
    (next: PayoutSettings) => {
      setPayout(next);
      navigate('war');
    },
    [navigate],
  );

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openConnect = useCallback(() => {
    setPaletteOpen(false);
    setConnectOpen(true);
  }, []);

  // Section chips change the URL in place, so the back button stays clean.
  const changeDataSection = useCallback((section: DataSection) => {
    setDataSection(section);
    const hash = dataHash(section);
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }, []);

  const changeWeather = useCallback((next: WeatherSettings) => {
    setWeather(next);
    writeStore(STORAGE_KEYS.weather, next);
  }, []);

  const cycleWeather = useCallback(() => {
    setWeather((previous) => {
      const next = cycleWeatherSettings(previous);
      writeStore(STORAGE_KEYS.weather, next);
      return next;
    });
  }, []);

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    setError(null);
    try {
      if (connection) {
        const live = await fetchLiveSnapshot(connection.apiKey, connection.factionId);
        applySnapshot(live);
        const detectedId = String(live.faction.id);
        if (detectedId !== connection.factionId) {
          setConnection({ ...connection, factionId: detectedId });
          setSavedFactionId(detectedId);
          writeStore(STORAGE_KEYS.factionId, detectedId);
        }
      } else {
        const demo = await fetchDemoSnapshot();
        applySnapshot(demo);
      }
    } catch (caught) {
      if (connection && caught instanceof ApiError && caught.status === 401) {
        // Torn rejected the key. Drop it and show demo data so auto-refresh stops.
        clearSessionKey();
        clearExplorerMemory();
        setConnection(null);
        try {
          const demo = await fetchDemoSnapshot();
          applySnapshot(demo);
          setError(`${caught.message} The saved key was removed. Showing demo data instead.`);
        } catch {
          setError(`${caught.message} Open API settings to enter a new key.`);
        }
      } else {
        setError(caught instanceof Error ? caught.message : 'Sync failed. Try again.');
      }
      setNowMs(Date.now());
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [connection, applySnapshot]);

  // Live mode refreshes every 30 seconds while the tab is visible. Demo stays manual.
  useEffect(() => {
    if (!connection) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void syncNow();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [connection, syncNow]);

  const handleConnect = useCallback(
    async (apiKey: string, factionId: string, remember: boolean) => {
      const live = await fetchLiveSnapshot(apiKey, factionId);
      clearExplorerMemory();
      applySnapshot(live);
      const detectedId = String(live.faction.id);
      setConnection({ apiKey, factionId: detectedId, remember });
      setSavedFactionId(detectedId);
      writeStore(STORAGE_KEYS.factionId, detectedId);
      try {
        if (remember) window.sessionStorage.setItem(SESSION_KEY, apiKey);
        else window.sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // If session storage is blocked, the key stays in memory for this page only.
      }
      setError(null);
      setConnectOpen(false);
      setPage('overview');
      if (window.location.hash !== '#overview') window.history.replaceState(null, '', '#overview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setLoginReveal({
        id: Date.now(),
        playerName: live.player?.profile.name ?? null,
        factionName: live.faction.name,
        memberCount: live.faction.memberCount || null,
      });
    },
    [applySnapshot],
  );

  const useDemo = useCallback(async () => {
    clearSessionKey();
    clearExplorerMemory();
    setConnection(null);
    setConnectOpen(false);
    setSelectedMemberId(null);
    setError(null);
    setSyncing(true);
    try {
      const demo = await fetchDemoSnapshot();
      applySnapshot(demo);
      setPage('overview');
      if (window.location.hash !== '#overview') window.history.replaceState(null, '', '#overview');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the demo data.');
    } finally {
      setSyncing(false);
    }
  }, [applySnapshot]);

  const factionKey = snapshot ? String(snapshot.faction.id) : '';
  const watchlist = factionKey ? watchlists[factionKey] ?? [] : [];

  const toggleWatch = useCallback(
    (memberId: number) => {
      if (!factionKey) return;
      setWatchlists((previous) => {
        const current = previous[factionKey] ?? [];
        const nextList = current.includes(memberId)
          ? current.filter((id) => id !== memberId)
          : [...current, memberId];
        const next = { ...previous, [factionKey]: nextList };
        writeStore(STORAGE_KEYS.watchlists, next);
        return next;
      });
    },
    [factionKey],
  );

  const updateTrackers = useCallback((next: TrackerSettings) => {
    setTrackers(next);
    writeStore(STORAGE_KEYS.trackers, next);
  }, []);

  const toggleBrowserAlerts = useCallback(async (next: boolean) => {
    if (!next || typeof Notification === 'undefined') {
      if (typeof Notification === 'undefined') setNotifyPermission('unsupported');
      setBrowserAlerts(false);
      writeStore(STORAGE_KEYS.browserAlerts, false);
      return;
    }
    let permission = Notification.permission;
    if (permission === 'default') {
      try {
        permission = await Notification.requestPermission();
      } catch {
        permission = Notification.permission;
      }
    }
    setNotifyPermission(permission);
    const enabled = permission === 'granted';
    setBrowserAlerts(enabled);
    writeStore(STORAGE_KEYS.browserAlerts, enabled);
  }, []);

  const clearAlertLog = useCallback(() => {
    setAlertLog([]);
    writeStore(STORAGE_KEYS.alertLog, []);
  }, []);

  const alertSnapshot = useMemo(() => {
    if (!snapshot) return null;
    const elapsed = Math.max(0, Math.floor((nowMs - snapshot.fetchedAt) / 1000));
    return {
      ...snapshot,
      chain: {
        ...snapshot.chain,
        timeout: snapshot.chain.current > 0 ? Math.max(0, snapshot.chain.timeout - elapsed) : 0,
      },
    };
  }, [snapshot, nowMs]);

  const alerts = useMemo(
    () => (alertSnapshot ? evaluateTrackers(alertSnapshot, trackers, Math.floor(nowMs / 1000)) : []),
    [alertSnapshot, trackers, nowMs],
  );

  // Record tracker alerts when they change state, then notify through the browser when turned on.
  useEffect(() => {
    if (!snapshot) return;
    if (!alertSeenRef.current) {
      alertSeenRef.current = readStore<Record<string, Record<string, string>>>(STORAGE_KEYS.alertSeen, {});
    }
    const scope = `${snapshot.source}:${snapshot.faction.id}`;
    const seenAll = alertSeenRef.current;
    const scan = scanAlerts(alerts, seenAll[scope] ?? {}, snapshot.source, Date.now());
    if (!scan.changed) return;
    alertSeenRef.current = { ...seenAll, [scope]: scan.lastSeen };
    writeStore(STORAGE_KEYS.alertSeen, alertSeenRef.current);
    if (scan.entries.length === 0) return;

    setAlertLog((previous) => {
      const next = [...scan.entries, ...previous].slice(0, ALERT_LOG_LIMIT);
      writeStore(STORAGE_KEYS.alertLog, next);
      return next;
    });

    if (!browserAlerts || notifyPermission !== 'granted' || typeof Notification === 'undefined') return;
    for (const entry of scan.entries.slice(0, 3)) {
      try {
        const note = new Notification(`Tornwatch: ${entry.title}`, {
          body: entry.detail,
          tag: `tornwatch-${entry.tracker}`,
        });
        note.onclick = () => {
          window.focus();
          note.close();
        };
      } catch {
        // Some browsers block page notifications. The alert log still keeps the entry.
      }
    }
  }, [alerts, snapshot, browserAlerts, notifyPermission]);

  const selectedMember =
    snapshot && selectedMemberId !== null
      ? snapshot.members.find((member) => member.id === selectedMemberId) ?? null
      : null;

  if (loading && !snapshot) {
    return (
      <div className="boot-screen" role="status" aria-live="polite">
        <div className="boot-mark">
          <span className="boot-ring" aria-hidden="true" />
          <span className="boot-ring boot-ring-2" aria-hidden="true" />
          <Radar size={25} strokeWidth={2.2} />
        </div>
        <span className="boot-name">tornwatch</span>
        <p>Reading the field&hellip;</p>
        <span className="boot-bar" aria-hidden="true">
          <span />
        </span>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="boot-screen">
        <div className="boot-mark">
          <Radar size={25} strokeWidth={2.2} />
        </div>
        <span className="boot-name">tornwatch</span>
        <h1>Could not load the field.</h1>
        <p>{error ?? 'The data service did not answer. Try again.'}</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <Weather settings={weather} real={realWeather} />

      {loginReveal && (
        <LoginReveal
          key={loginReveal.id}
          playerName={loginReveal.playerName}
          factionName={loginReveal.factionName}
          memberCount={loginReveal.memberCount}
          onDone={closeLoginReveal}
        />
      )}

      <div className={`app-frame ${loginReveal ? 'is-login-reveal' : ''}`}>
      <Sidebar
        faction={snapshot.faction}
        source={snapshot.source}
        page={page}
        dataSection={dataSection}
        alertCount={openAlertCount(alerts)}
        onNavigate={navigate}
        onOpenConnect={openConnect}
      />

      <div className="main">
        <Topbar
          page={page}
          source={snapshot.source}
          fetchedAt={snapshot.fetchedAt}
          syncing={syncing}
          nowMs={nowMs}
          weather={weather}
          realWeather={realWeather}
          realWeatherState={realWeatherState}
          onSync={() => void syncNow()}
          onChangeWeather={changeWeather}
          onOpenConnect={openConnect}
          onOpenPalette={openPalette}
        />

        {error && (
          <div className="notice notice-error app-notice" role="alert">
            <CircleAlert size={17} />
            <span>{error}</span>
            <button type="button" className="card-link" onClick={() => void syncNow()} disabled={syncing}>
              Try again
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {page === 'overview' && (
          <Overview
            snapshot={snapshot}
            nowMs={nowMs}
            alerts={alerts}
            trackers={trackers}
            onOpenMember={setSelectedMemberId}
            onNavigate={navigate}
          />
        )}

        {page === 'player' && (
          <PlayerIntelPage
            player={snapshot.player}
            warnings={snapshot.playerWarnings}
            source={snapshot.source}
            nowMs={nowMs}
            onOpenConnect={() => setConnectOpen(true)}
          />
        )}

        {page === 'merits' && (
          <MeritsPage source={snapshot.source} apiKey={connection?.apiKey ?? null} onOpenConnect={() => setConnectOpen(true)} />
        )}

        {page === 'company' && (
          <CompanyPage
            company={snapshot.company}
            warnings={snapshot.companyWarnings}
            source={snapshot.source}
            nowMs={nowMs}
            onOpenConnect={() => setConnectOpen(true)}
          />
        )}

        {page === 'members' && (
          <MembersPage
            snapshot={snapshot}
            nowMs={nowMs}
            watchlist={watchlist}
            onToggleWatch={toggleWatch}
            onOpenMember={setSelectedMemberId}
          />
        )}

        {page === 'activity' && (
          <FactionActivityPage
            snapshot={snapshot}
            nowMs={nowMs}
            apiKey={connection?.apiKey ?? null}
            source={snapshot.source}
            onOpenConnect={() => setConnectOpen(true)}
          />
        )}

        {page === 'stats' && (
          <StatsPage
            snapshot={snapshot}
            apiKey={connection?.apiKey ?? null}
            source={snapshot.source}
            onOpenMember={setSelectedMemberId}
            onOpenConnect={() => setConnectOpen(true)}
          />
        )}

        {page === 'stocks' && (
          <StocksPage
            snapshot={snapshot}
            apiKey={connection?.apiKey ?? null}
            source={snapshot.source}
            onOpenConnect={() => setConnectOpen(true)}
          />
        )}

        {page === 'gym' && (
          <GymPage
            snapshot={snapshot}
            apiKey={connection?.apiKey ?? null}
            source={snapshot.source}
            onOpenConnect={() => setConnectOpen(true)}
            nowMs={nowMs}
          />
        )}

        {page === 'war' && (
          <WarPage
            snapshot={snapshot}
            payout={payout}
            onPayoutChange={setPayout}
            onOpenMember={setSelectedMemberId}
            onNavigate={navigate}
          />
        )}

        {page === 'ai' && (
          <AiPage
            snapshot={snapshot}
            payout={payout}
            nowMs={nowMs}
            onUsePayout={applyPayout}
            onNavigate={navigate}
          />
        )}

        {page === 'data' && (
          <DataPage
            apiKey={connection?.apiKey ?? null}
            source={snapshot.source}
            nowMs={nowMs}
            section={dataSection}
            searchRequest={dataSearch}
            onSectionChange={changeDataSection}
            onOpenConnect={openConnect}
          />
        )}

        {page === 'trackers' && (
          <TrackersPage
            snapshot={snapshot}
            nowMs={nowMs}
            settings={trackers}
            alerts={alerts}
            watchlist={watchlist}
            alertLog={alertLog}
            browserAlerts={browserAlerts}
            notifyPermission={notifyPermission}
            onChange={updateTrackers}
            onToggleWatch={toggleWatch}
            onToggleBrowserAlerts={(next) => void toggleBrowserAlerts(next)}
            onClearAlertLog={clearAlertLog}
            onOpenMember={setSelectedMemberId}
            onNavigate={navigate}
            onOpenConnect={openConnect}
          />
        )}

        {page === 'notes' && <NotesPage snapshot={snapshot} nowMs={nowMs} />}
      </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        snapshot={snapshot}
        weather={weather.mode}
        onNavigate={navigate}
        onOpenSelection={openSelection}
        onOpenMember={setSelectedMemberId}
        onSync={() => void syncNow()}
        onCycleWeather={cycleWeather}
        onOpenConnect={openConnect}
      />

      <MemberDrawer
        member={selectedMember}
        snapshot={snapshot}
        nowMs={nowMs}
        watched={selectedMember ? watchlist.includes(selectedMember.id) : false}
        onToggleWatch={toggleWatch}
        onClose={() => setSelectedMemberId(null)}
      />

      <ConnectModal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        onConnect={handleConnect}
        onUseDemo={() => void useDemo()}
        initialFactionId={connection?.factionId || savedFactionId}
        source={snapshot.source}
      />
    </>
  );
}
