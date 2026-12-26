import type { ApiDataResult } from '../../shared/types';
import { formatNumber } from './format';

export type ExplorerStatus = 'loading' | 'done' | 'error';

export interface ExplorerEntry {
  status: ExplorerStatus;
  data?: unknown;
  error?: string;
  fetchedAt?: number;
  choice?: string;
}

// Data stays in page memory only. It is cleared on a new connection, on demo mode
// and when the page reloads. It never goes to localStorage or the server disk.
let explorerMemory: Record<string, ExplorerEntry> = {};

export function readExplorerMemory(): Record<string, ExplorerEntry> {
  return explorerMemory;
}

export function saveExplorerMemory(next: Record<string, ExplorerEntry>): void {
  explorerMemory = next;
}

export function clearExplorerMemory(): void {
  explorerMemory = {};
}

export function applyApiResults(
  entries: Record<string, ExplorerEntry>,
  results: ApiDataResult[],
): Record<string, ExplorerEntry> {
  const next = { ...entries };
  for (const result of results) {
    next[result.id] = result.ok
      ? {
          status: 'done',
          data: result.data,
          fetchedAt: result.fetchedAt,
          choice: result.choice ?? undefined,
        }
      : {
          status: 'error',
          error: result.error ?? 'This selection could not be loaded.',
          fetchedAt: result.fetchedAt,
          choice: result.choice ?? undefined,
        };
  }
  return next;
}

/** `faction_id` becomes `Faction id`. Keeps keys short and readable. */
export function prettyKey(key: string): string {
  if (!key) return key;
  const words = key.replace(/[._-]+/g, ' ').trim();
  if (!words) return key;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const ID_KEY = /(^|_)(id|ids|nanostamp|version)$/i;
const DATE_KEY =
  /(^|_)(at|time|timestamp|until|started|ended|expires|expiry|arrival|departure|ready|joined|created|updated|start|end|signed_up|signup)$/i;

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Turn common Torn timestamp fields into readable dates. */
export function dateHint(key: string, value: number): string | null {
  if (!Number.isFinite(value) || value < 1_000_000_000 || value > 4_200_000_000) return null;
  if (!DATE_KEY.test(key)) return null;
  return dateFormatter.format(new Date(value * 1000));
}

export function formatApiNumber(key: string, value: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (!Number.isInteger(value)) return String(Math.round(value * 100) / 100);
  if (ID_KEY.test(key)) return String(value);
  return formatNumber(value);
}

export function fieldSummary(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length === 1 ? '1 item' : `${formatNumber(value.length)} items`;
  }
  if (value && typeof value === 'object') {
    const count = Object.keys(value as Record<string, unknown>).length;
    return count === 1 ? '1 field' : `${formatNumber(count)} fields`;
  }
  return String(value);
}
