export function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStore(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in private mode. The app still works in memory.
  }
}

export const STORAGE_KEYS = {
  trackers: 'tornwatch:trackers:v1',
  watchlists: 'tornwatch:watchlists:v1',
  rosterPrevious: 'tornwatch:roster-previous:v1',
  rosterEvents: 'tornwatch:roster-events:v1',
  factionId: 'tornwatch:faction-id:v1',
  weather: 'tornwatch:weather:v2',
  realWeather: 'tornwatch:real-weather:v1',
  apiFavorites: 'tornwatch:api-favorites:v1',
  alertLog: 'tornwatch:alert-log:v1',
  alertSeen: 'tornwatch:alert-seen:v1',
  browserAlerts: 'tornwatch:browser-alerts:v1',
  memberColumns: 'tornwatch:member-columns:v1',
  notes: 'tornwatch:notes:v1',
  statsHistory: 'tornwatch:stats-history:v1',
  statsPrefs: 'tornwatch:stats-prefs:v1',
  gym: 'tornwatch:gym:v1',
} as const;

export const SESSION_KEY = 'tornwatch:session-api-key';
