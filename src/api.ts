import type {
  ApiDataResult,
  ApiDataSelection,
  ArmoryTransaction,
  FactionStatsMember,
  FactionStatsPayload,
  MeritsInfo,
  Snapshot,
  StocksPayload,
} from '../shared/types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // Ignore malformed error bodies and use the fallback below.
  }
  return `Request failed (${response.status}). Try again in a moment.`;
}

export async function fetchDemoSnapshot(signal?: AbortSignal): Promise<Snapshot> {
  const response = await fetch('/api/demo', { cache: 'no-store', signal });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as Snapshot;
}

export async function fetchApiData(
  apiKey: string,
  selections: ApiDataSelection[],
  signal?: AbortSignal,
): Promise<ApiDataResult[]> {
  const response = await fetch('/api/data', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Torn-Api-Key': apiKey,
    },
    body: JSON.stringify({ selections }),
  });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  const data = (await response.json()) as { results?: ApiDataResult[] };
  return Array.isArray(data.results) ? data.results : [];
}

export async function fetchDemoMerits(signal?: AbortSignal): Promise<MeritsInfo> {
  const response = await fetch('/api/demo/merits', { cache: 'no-store', signal });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as MeritsInfo;
}

export async function fetchMerits(apiKey: string, signal?: AbortSignal): Promise<MeritsInfo> {
  const response = await fetch('/api/merits', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Torn-Api-Key': apiKey,
    },
    body: '{}',
  });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as MeritsInfo;
}

export async function fetchDemoStats(signal?: AbortSignal): Promise<FactionStatsPayload> {
  const response = await fetch('/api/demo/stats', { cache: 'no-store', signal });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as FactionStatsPayload;
}

export async function fetchLiveStats(
  apiKey: string,
  factionId: number,
  members: FactionStatsMember[],
  signal?: AbortSignal,
): Promise<FactionStatsPayload> {
  const response = await fetch('/api/stats', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Torn-Api-Key': apiKey,
    },
    body: JSON.stringify({
      factionId,
      members: members.map((member) => ({
        id: member.id,
        name: member.name,
        position: member.position,
        level: member.level,
      })),
    }),
  });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as FactionStatsPayload;
}

export async function fetchDemoStocks(signal?: AbortSignal): Promise<StocksPayload> {
  const response = await fetch('/api/demo/stocks', { cache: 'no-store', signal });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as StocksPayload;
}

export async function fetchLiveStocks(apiKey: string, signal?: AbortSignal): Promise<StocksPayload> {
  const response = await fetch('/api/stocks', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Torn-Api-Key': apiKey,
    },
    body: '{}',
  });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as StocksPayload;
}

export async function fetchLiveArmory(
  apiKey: string,
  factionId?: string,
  signal?: AbortSignal,
): Promise<{ factionId: number; entries: ArmoryTransaction[]; fetchedAt: number }> {
  const response = await fetch('/api/armory', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Torn-Api-Key': apiKey,
    },
    body: JSON.stringify({ factionId }),
  });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as { factionId: number; entries: ArmoryTransaction[]; fetchedAt: number };
}

export async function fetchDemoArmory(signal?: AbortSignal): Promise<{ factionId: number; entries: ArmoryTransaction[]; fetchedAt: number }> {
  const response = await fetch('/api/demo/armory', { cache: 'no-store', signal });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as { factionId: number; entries: ArmoryTransaction[]; fetchedAt: number };
}

export async function fetchLiveSnapshot(
  apiKey: string,
  factionId: string,
  signal?: AbortSignal,
): Promise<Snapshot> {
  const response = await fetch('/api/snapshot', {
    method: 'POST',
    cache: 'no-store',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Torn-Api-Key': apiKey,
    },
    body: JSON.stringify({ factionId }),
  });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as Snapshot;
}
