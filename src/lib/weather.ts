import { useEffect, useState } from 'react';
import { readStore, STORAGE_KEYS, writeStore } from './storage';

export type WeatherEffect =
  | 'light-snow'
  | 'snow'
  | 'blizzard'
  | 'frost'
  | 'freezing-rain'
  | 'hail'
  | 'rain'
  | 'heavy-rain'
  | 'thunderstorm'
  | 'fog'
  | 'clear';

export type WeatherMode = 'real' | WeatherEffect;

export interface WeatherSettings {
  mode: WeatherMode;
  weatherOn: boolean;
  charactersOn: boolean;
}

export const DEFAULT_WEATHER: WeatherSettings = { mode: 'real', weatherOn: true, charactersOn: true };

export interface WeatherOption {
  id: WeatherMode;
  label: string;
  /** Sample temperature shown for manual presets. Real weather shows the live value. */
  temp: number | null;
  hint: string;
}

export const WEATHER_OPTIONS: WeatherOption[] = [
  { id: 'real', label: 'Real weather', temp: null, hint: 'Live conditions for your time zone' },
  { id: 'light-snow', label: 'Light snow', temp: -1, hint: 'Few soft flakes' },
  { id: 'snow', label: 'Snow', temp: -3, hint: 'Steady falling snow' },
  { id: 'blizzard', label: 'Blizzard', temp: -6, hint: 'Dense snow and strong wind' },
  { id: 'frost', label: 'Frost', temp: -12, hint: 'Cold haze and ice on the screen edges' },
  { id: 'freezing-rain', label: 'Freezing rain', temp: -2, hint: 'Fast streaks and ice drops' },
  { id: 'hail', label: 'Hail', temp: 3, hint: 'Hard ice stones' },
  { id: 'rain', label: 'Rain', temp: 6, hint: 'Steady rain' },
  { id: 'heavy-rain', label: 'Heavy rain', temp: 7, hint: 'Dense, fast rain' },
  { id: 'thunderstorm', label: 'Thunderstorm', temp: 8, hint: 'Heavy rain and lightning' },
  { id: 'fog', label: 'Fog', temp: 2, hint: 'Slow drifting fog' },
  { id: 'clear', label: 'Clear sky', temp: 2, hint: 'No particles' },
];

export const WEATHER_LABEL: Record<WeatherMode, string> = WEATHER_OPTIONS.reduce(
  (map, option) => ({ ...map, [option.id]: option.label }),
  {} as Record<WeatherMode, string>,
);

export const WEATHER_SHORT: Record<WeatherEffect, string> = {
  'light-snow': 'Light snow',
  snow: 'Snow',
  blizzard: 'Blizzard',
  frost: 'Frost',
  'freezing-rain': 'Freezing rain',
  hail: 'Hail',
  rain: 'Rain',
  'heavy-rain': 'Heavy rain',
  thunderstorm: 'Thunderstorm',
  fog: 'Fog',
  clear: 'Clear',
};

const PRESET_CYCLE: WeatherEffect[] = [
  'light-snow',
  'snow',
  'blizzard',
  'frost',
  'freezing-rain',
  'hail',
  'rain',
  'heavy-rain',
  'thunderstorm',
  'fog',
  'clear',
];

export function cycleWeatherMode(mode: WeatherMode): WeatherEffect {
  if (mode === 'real') return PRESET_CYCLE[0];
  const index = PRESET_CYCLE.indexOf(mode);
  return PRESET_CYCLE[(index + 1) % PRESET_CYCLE.length];
}

export function cycleWeatherSettings(settings: WeatherSettings): WeatherSettings {
  return { ...settings, mode: cycleWeatherMode(settings.mode), weatherOn: true };
}

function isEffect(value: unknown): value is WeatherEffect {
  return typeof value === 'string' && (PRESET_CYCLE as string[]).includes(value);
}

export function readWeatherSettings(): WeatherSettings {
  const saved = readStore<unknown>(STORAGE_KEYS.weather, null);
  if (saved && typeof saved === 'object') {
    const raw = saved as Partial<WeatherSettings>;
    const mode: WeatherMode = raw.mode === 'real' || isEffect(raw.mode) ? raw.mode : DEFAULT_WEATHER.mode;
    return {
      mode,
      weatherOn: typeof raw.weatherOn === 'boolean' ? raw.weatherOn : DEFAULT_WEATHER.weatherOn,
      charactersOn: typeof raw.charactersOn === 'boolean' ? raw.charactersOn : DEFAULT_WEATHER.charactersOn,
    };
  }
  // Old versions saved one word: snow, rain or off.
  const legacy = readStore<unknown>('tornwatch:weather:v1', null);
  if (legacy === 'snow') return { ...DEFAULT_WEATHER, mode: 'snow' };
  if (legacy === 'rain') return { ...DEFAULT_WEATHER, mode: 'rain' };
  if (legacy === 'off') return { ...DEFAULT_WEATHER, weatherOn: false };
  return DEFAULT_WEATHER;
}

/** The effect that runs now. Real weather falls back to clear when no data is ready. */
export function activeEffect(settings: WeatherSettings, real: RealWeather | null): WeatherEffect {
  if (!settings.weatherOn) return 'clear';
  if (settings.mode === 'real') return real?.effect ?? 'clear';
  return settings.mode;
}

/* ---------- Real weather (Open-Meteo, no address and no key) ---------- */

export interface RealWeather {
  city: string;
  tempC: number;
  code: number;
  isDay: boolean;
  effect: WeatherEffect;
  condition: string;
  fetchedAt: number;
}

const REAL_TTL = 30 * 60 * 1000;
const REAL_URL_GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const REAL_URL_FORECAST = 'https://api.open-meteo.com/v1/forecast';

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Asia/Karachi -> Karachi. UTC and Etc zones use London as a neutral default. */
export function cityFromTimezone(timezone: string): string {
  const part = timezone.split('/').filter(Boolean).pop() ?? '';
  if (!part || part === 'UTC' || part === 'GMT' || part === 'Zulu' || /^(Etc|GMT[+-])/i.test(part) || timezone === 'UTC') {
    return 'London';
  }
  return part.replace(/_/g, ' ');
}

export function effectFromCode(code: number, tempC = 10): WeatherEffect {
  const freezing = tempC <= 0.5;
  if (code === 0 || code === 1 || code === 2 || code === 3) return 'clear';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return code >= 56 ? 'freezing-rain' : freezing ? 'light-snow' : 'rain';
  if (code >= 61 && code <= 67) {
    if (code >= 66) return 'freezing-rain';
    if (freezing) return code === 65 ? 'blizzard' : 'snow';
    return code === 65 ? 'heavy-rain' : 'rain';
  }
  if (code >= 71 && code <= 77) return code === 75 || code === 77 ? 'snow' : 'light-snow';
  if (code >= 80 && code <= 82) {
    if (freezing) return code === 82 ? 'blizzard' : 'snow';
    return code === 82 ? 'heavy-rain' : 'rain';
  }
  if (code === 85) return 'light-snow';
  if (code === 86) return 'blizzard';
  if (code >= 95 && code <= 99) return 'thunderstorm';
  return 'clear';
}

export function describeCondition(code: number, isDay: boolean, tempC = 10): string {
  const day = isDay ? 'day' : 'night';
  const freezing = tempC <= 0.5;
  if (code === 0) return `Clear ${day}`;
  if (code === 1) return `Mainly clear ${day}`;
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 55) return freezing ? 'Light snow' : 'Light drizzle';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'Freezing rain';
  if (code >= 61 && code <= 63) return freezing ? 'Snow' : 'Rain';
  if (code === 65) return freezing ? 'Blizzard' : 'Heavy rain';
  if (code === 71 || code === 77) return 'Light snow';
  if (code === 73) return 'Snow';
  if (code === 75) return 'Heavy snow';
  if (code === 80 || code === 81) return freezing ? 'Snow showers' : 'Rain showers';
  if (code === 82) return freezing ? 'Heavy snow showers' : 'Heavy showers';
  if (code === 85) return 'Snow showers';
  if (code === 86) return 'Heavy snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

function readRealCache(): RealWeather | null {
  const cached = readStore<{ at: number; data: RealWeather } | null>(STORAGE_KEYS.realWeather, null);
  if (!cached || typeof cached.at !== 'number' || !cached.data) return null;
  if (Date.now() - cached.at > REAL_TTL) return null;
  return cached.data;
}

export async function fetchRealWeather(): Promise<RealWeather> {
  const city = cityFromTimezone(browserTimezone());
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    const geoRes = await fetch(
      `${REAL_URL_GEO}?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      { signal: controller.signal },
    );
    if (!geoRes.ok) throw new Error('Could not find the city');
    const geo = (await geoRes.json()) as {
      results?: Array<{ name: string; latitude: number; longitude: number }>;
    };
    const place = geo.results?.[0];
    if (!place) throw new Error('Could not find the city');

    const forecastRes = await fetch(
      `${REAL_URL_FORECAST}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,is_day&timezone=auto`,
      { signal: controller.signal },
    );
    if (!forecastRes.ok) throw new Error('Weather service did not answer');
    const forecast = (await forecastRes.json()) as {
      current?: { temperature_2m: number; weather_code: number; is_day: number };
    };
    const current = forecast.current;
    if (!current) throw new Error('Weather service did not answer');

    const tempC = Math.round(current.temperature_2m);
    const isDay = current.is_day === 1;
    return {
      city: place.name,
      tempC,
      code: current.weather_code,
      isDay,
      effect: effectFromCode(current.weather_code, current.temperature_2m),
      condition: describeCondition(current.weather_code, isDay, current.temperature_2m),
      fetchedAt: Date.now(),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface RealWeatherState {
  real: RealWeather | null;
  state: 'loading' | 'ready' | 'error';
}

/** Live weather for the browser time zone. It refreshes every 30 minutes. */
export function useRealWeather(): RealWeatherState {
  const [real, setReal] = useState<RealWeather | null>(() => readRealCache());
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(() => (readRealCache() ? 'ready' : 'loading'));

  useEffect(() => {
    let alive = true;
    const load = () => {
      const cached = readRealCache();
      if (cached) {
        setReal(cached);
        setState('ready');
        return;
      }
      fetchRealWeather()
        .then((data) => {
          if (!alive) return;
          writeStore(STORAGE_KEYS.realWeather, { at: Date.now(), data });
          setReal(data);
          setState('ready');
        })
        .catch(() => {
          if (!alive) return;
          setState((prev) => (prev === 'ready' ? prev : 'error'));
        });
    };
    load();
    const timer = window.setInterval(load, REAL_TTL);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return { real, state };
}
