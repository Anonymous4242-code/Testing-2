import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  browserTimezone,
  cityFromTimezone,
  WEATHER_LABEL,
  WEATHER_OPTIONS,
  type RealWeather,
  type WeatherMode,
  type WeatherSettings,
} from '../lib/weather';

const MENU_WIDTH = 304;
const EDGE = 8;

interface WeatherMenuProps {
  open: boolean;
  anchor: HTMLElement | null;
  settings: WeatherSettings;
  real: RealWeather | null;
  realState: 'loading' | 'ready' | 'error';
  onChange: (next: WeatherSettings) => void;
  onClose: () => void;
}

function formatTemp(temp: number): string {
  return `${temp < 0 ? '−' : ''}${Math.abs(temp)} °C`;
}

/** Popover under the topbar weather button. It lists every preset and two effect switches. */
export function WeatherMenu({ open, anchor, settings, real, realState, onChange, onClose }: WeatherMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const city = real?.city ?? cityFromTimezone(browserTimezone());

  useLayoutEffect(() => {
    if (!open || !anchor) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      // clientWidth leaves out the page scrollbar, so the menu stays inside the visible area.
      const viewWidth = document.documentElement.clientWidth || window.innerWidth;
      const width = Math.min(MENU_WIDTH, viewWidth - EDGE * 2);
      const right = Math.max(EDGE, Math.min(viewWidth - rect.right, viewWidth - width - EDGE));
      setPos({ top: rect.bottom + 8, right });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchor?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, anchor, onClose]);

  if (!open || !anchor) return null;

  const select = (mode: WeatherMode) => {
    onChange({ ...settings, mode });
  };

  const realStatus =
    realState === 'ready' && real
      ? `${real.condition}, ${formatTemp(real.tempC)}`
      : realState === 'error'
        ? 'No data'
        : 'Loading…';

  return createPortal(
    <div
      ref={menuRef}
      className="weather-menu"
      role="dialog"
      aria-label="Weather"
      style={pos ? { top: pos.top, right: pos.right } : { visibility: 'hidden' }}
    >
      <div className="weather-menu-eyebrow">Your weather</div>
      <div className="weather-list" role="listbox" aria-label="Weather effect">
        {WEATHER_OPTIONS.map((option) => {
          const active = settings.mode === option.id;
          const isReal = option.id === 'real';
          const temp = isReal ? null : option.temp;
          return (
            <button
              key={option.id}
              type="button"
              role="option"
              aria-selected={active}
              className={`weather-row ${active ? 'is-active' : ''}`}
              title={option.hint}
              onClick={() => select(option.id)}
            >
              <span className="weather-row-main">
                {isReal ? (
                  <>
                    {option.label} <span className="weather-row-city">· {city}</span>
                  </>
                ) : (
                  option.label
                )}
              </span>
              {isReal ? (
                <span className={`weather-row-temp ${realState === 'error' ? 'is-error' : ''}`}>{realStatus}</span>
              ) : (
                <span className="weather-row-temp">{temp !== null ? formatTemp(temp) : WEATHER_LABEL[option.id]}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="weather-divider" />

      <div className="weather-toggle-row">
        <span className="weather-toggle-copy">
          <strong>Weather</strong>
          <small>Snow, rain, storms, fog and frost</small>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.weatherOn}
          aria-label="Weather effects"
          className="weather-switch"
          onClick={() => onChange({ ...settings, weatherOn: !settings.weatherOn })}
        >
          <span />
        </button>
      </div>
      <div className="weather-toggle-row">
        <span className="weather-toggle-copy">
          <strong>Characters</strong>
          <small>Santa, reindeer, elf, robin, snowman...</small>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.charactersOn}
          aria-label="Weather characters"
          className="weather-switch"
          onClick={() => onChange({ ...settings, charactersOn: !settings.charactersOn })}
        >
          <span />
        </button>
      </div>

      <div className="weather-menu-note">
        Real weather uses your time zone and open-meteo.com. It never uses your address. Every choice is saved in
        this browser.
      </div>
    </div>,
    document.body,
  );
}
