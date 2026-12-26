import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Clock, RefreshCw, Search, Settings2 } from 'lucide-react';
import type { SnapshotSource } from '../../shared/types';
import { relativeTime } from '../lib/format';
import type { Page } from '../App';
import {
  activeEffect,
  WEATHER_LABEL,
  WEATHER_SHORT,
  type RealWeather,
  type WeatherSettings,
} from '../lib/weather';
import { weatherIcon } from './Weather';
import { WeatherMenu } from './WeatherMenu';

const PAGE_LABELS: Record<Page, string> = {
  overview: 'Overview',
  player: 'Player',
  merits: 'Merits',
  company: 'Company',
  members: 'Members',
  activity: 'Activity',
  stats: 'Faction stats',
  stocks: 'Stock market',
  gym: 'Gym training',
  war: 'War room',
  ai: 'AI desk',
  data: 'All data',
  trackers: 'Trackers',
  notes: 'Notes',
};

/** Torn City Time runs on UTC-6 all year. */
function tctClock(nowMs: number): string {
  const time = new Date(nowMs - 6 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(time.getUTCHours())}:${pad(time.getUTCMinutes())}:${pad(time.getUTCSeconds())}`;
}

interface TopbarProps {
  page: Page;
  source: SnapshotSource;
  fetchedAt: number;
  syncing: boolean;
  nowMs: number;
  weather: WeatherSettings;
  realWeather: RealWeather | null;
  realWeatherState: 'loading' | 'ready' | 'error';
  onSync: () => void;
  onChangeWeather: (next: WeatherSettings) => void;
  onOpenConnect: () => void;
  onOpenPalette: () => void;
}

export function Topbar({
  page,
  source,
  fetchedAt,
  syncing,
  nowMs,
  weather,
  realWeather,
  realWeatherState,
  onSync,
  onChangeWeather,
  onOpenConnect,
  onOpenPalette,
}: TopbarProps) {
  const synced = relativeTime(Math.floor(fetchedAt / 1000), nowMs);
  const [clockMs, setClockMs] = useState(() => Date.now());
  const [shortcut, setShortcut] = useState('Ctrl K');
  const [menuOpen, setMenuOpen] = useState(false);
  const weatherButtonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setClockMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (/Mac|iPhone|iPad|iPod/.test(navigator.platform)) setShortcut('⌘K');
  }, []);

  const effect = activeEffect(weather, realWeather);
  const WeatherIcon = weatherIcon(effect, weather.weatherOn);
  const weatherName = weather.weatherOn
    ? weather.mode === 'real'
      ? realWeather?.condition ?? 'Real weather'
      : WEATHER_LABEL[weather.mode]
    : 'Weather off';
  const weatherLabel = weather.weatherOn ? (weather.mode === 'real' ? 'Real' : WEATHER_SHORT[effect]) : 'Off';
  const weatherTitle = `Weather: ${weatherName}. Click to open the weather menu.`;

  return (
    <header className="topbar">
      <div className="breadcrumb">
        <span>Operations desk</span>
        <ChevronRight size={13} />
        <strong>{PAGE_LABELS[page]}</strong>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="cmd-trigger"
          onClick={onOpenPalette}
          aria-label="Search pages, data and members"
          title={`Search (${shortcut})`}
        >
          <Search size={15} aria-hidden="true" />
          <span className="cmd-trigger-label">Search</span>
          <kbd className="cmd-trigger-key">{shortcut}</kbd>
        </button>
        <span className="tct-pill" title="Torn City Time (UTC-6)">
          <Clock size={13} aria-hidden="true" />
          <span>{tctClock(clockMs)}</span>
          <span className="tct-tag">TCT</span>
        </span>
        <button
          ref={weatherButtonRef}
          type="button"
          className={`icon-btn weather-btn ${menuOpen ? 'is-open' : ''}`}
          onClick={() => setMenuOpen((open) => !open)}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-label={weatherTitle}
          title={weatherTitle}
        >
          <WeatherIcon size={16} aria-hidden="true" />
          <span className="weather-label">{weatherLabel}</span>
        </button>
        <span className={`sync-pill ${source === 'live' ? 'is-live' : ''}`}>
          <span className="sync-dot" />
          <span className="sync-pill-text">
            {source === 'live' ? 'Live data' : 'Demo data'} · synced {synced}
          </span>
        </span>
        <button type="button" className="btn btn-dark" onClick={onSync} disabled={syncing}>
          <RefreshCw size={15} className={syncing ? 'spin' : undefined} />
          <span>{syncing ? 'Syncing' : 'Sync now'}</span>
        </button>
        <button type="button" className="icon-btn" onClick={onOpenConnect} aria-label="Open API connection settings">
          <Settings2 size={17} />
        </button>
      </div>

      <WeatherMenu
        open={menuOpen}
        anchor={weatherButtonRef.current}
        settings={weather}
        real={realWeather}
        realState={realWeatherState}
        onChange={onChangeWeather}
        onClose={() => setMenuOpen(false)}
      />
    </header>
  );
}
