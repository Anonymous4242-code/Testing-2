import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { ApiDataSelection, FactionStatsMember } from '../shared/types';
import { buildDemoMerits, buildDemoSnapshot, buildDemoStats, buildDemoStocks } from './demo';
import { fetchApiSelections, fetchLiveFactionStats, fetchLiveMerits, fetchLiveSnapshot, fetchLiveStocks, tornGet, TornProxyError } from './torn';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function stripHtml(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&(?:amp|#0*38);/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&(?:apos|#0*39);/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(express.json({ limit: '12kb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Gzip JSON responses that are large enough to gain from it.
app.use((req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body: unknown) => {
    const acceptsGzip = String(req.headers['accept-encoding'] ?? '').includes('gzip');
    if (!acceptsGzip) return sendJson(body);
    const text = JSON.stringify(body);
    if (text.length < 1024) return sendJson(body);
    const packed = gzipSync(text);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', String(packed.length));
    return res.end(packed);
  };
  next();
});

// Simple in-memory limits per client. A snapshot fans out to at most thirty-one
// Torn requests (seven for the faction, six for the company and eighteen for the
// key owner's player profile), all in parallel. Name lookups for honors, medals
// and courses are cached for twelve hours, so they rarely run. The data explorer
// sends at most eight selections per request, so it gets its own, smaller limit.
const requestLog = new Map<string, number[]>();
const dataRequestLog = new Map<string, number[]>();
const meritsRequestLog = new Map<string, number[]>();
const statsRequestLog = new Map<string, number[]>();
const armoryRequestLog = new Map<string, number[]>();

function isOverLimit(log: Map<string, number[]>, clientId: string, max: number): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (log.get(clientId) ?? []).filter((stamp) => stamp > windowStart);
  recent.push(now);
  log.set(clientId, recent);

  if (log.size > 500) {
    for (const [client, stamps] of log) {
      if (!stamps.some((stamp) => stamp > windowStart)) log.delete(client);
    }
  }

  return recent.length > max;
}

function isRateLimited(clientId: string): boolean {
  return isOverLimit(requestLog, clientId, 20);
}

function isDataRateLimited(clientId: string): boolean {
  return isOverLimit(dataRequestLog, clientId, 12);
}

function isMeritsRateLimited(clientId: string): boolean {
  return isOverLimit(meritsRequestLog, clientId, 8);
}

function isStatsRateLimited(clientId: string): boolean {
  return isOverLimit(statsRequestLog, clientId, 6);
}

function isArmoryRateLimited(clientId: string): boolean {
  return isOverLimit(armoryRequestLog, clientId, 10);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tornwatch' });
});

app.get('/api/demo', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildDemoSnapshot());
});

app.get('/api/demo/merits', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildDemoMerits());
});

app.get('/api/demo/stats', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildDemoStats());
});

app.get('/api/demo/stocks', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildDemoStocks());
});

// Capture every faction member's public stats once. The server reuses a capture
// for five minutes, so a page refresh does not spend more Torn requests.
app.post('/api/stats', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (req.header('x-torn-api-key') ?? '').trim();
  if (!apiKey) {
    res.status(400).json({ error: 'Enter your Torn API key.' });
    return;
  }
  if (!/^[A-Za-z0-9]{16}$/.test(apiKey)) {
    res.status(400).json({ error: 'A Torn API key must be 16 letters and numbers. Copy the whole key from Torn API settings.' });
    return;
  }

  const body = (req.body ?? {}) as { factionId?: unknown; members?: unknown };
  const factionId = Number(body.factionId);
  if (!Number.isInteger(factionId) || factionId <= 0) {
    res.status(400).json({ error: 'Faction ID must be a number.' });
    return;
  }
  if (!Array.isArray(body.members) || body.members.length === 0) {
    res.status(400).json({ error: 'Choose at least one faction member.' });
    return;
  }
  if (body.members.length > 60) {
    res.status(400).json({ error: 'A stats capture can hold at most 60 members.' });
    return;
  }

  const members: FactionStatsMember[] = [];
  for (const raw of body.members) {
    const entry = (raw ?? {}) as { id?: unknown; name?: unknown; position?: unknown; level?: unknown };
    const id = Number(entry.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Send a valid member list.' });
      return;
    }
    members.push({
      id,
      name: String(entry.name ?? `Player #${id}`).slice(0, 60),
      position: String(entry.position ?? 'Member').slice(0, 60),
      level: Number.isFinite(Number(entry.level)) ? Number(entry.level) : 0,
    });
  }

  if (isStatsRateLimited(req.ip ?? 'unknown')) {
    res.status(429).json({ error: 'Too many stats captures. Wait a minute, then try again.' });
    return;
  }

  try {
    const payload = await fetchLiveFactionStats(apiKey, factionId, members);
    res.json(payload);
  } catch (error) {
    if (error instanceof TornProxyError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Stats capture failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Could not capture member stats. Try again in a moment.' });
  }
});

app.post('/api/snapshot', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (req.header('x-torn-api-key') ?? '').trim();
  const rawFactionId = String((req.body as { factionId?: unknown } | undefined)?.factionId ?? '').trim();

  if (!apiKey) {
    res.status(400).json({ error: 'Enter your Torn API key.' });
    return;
  }
  // Torn API keys are 16 letters and numbers.
  if (!/^[A-Za-z0-9]{16}$/.test(apiKey)) {
    res.status(400).json({ error: 'A Torn API key must be 16 letters and numbers. Copy the whole key from Torn API settings.' });
    return;
  }
  if (rawFactionId && !/^\d{1,10}$/.test(rawFactionId)) {
    res.status(400).json({ error: 'Faction ID must be a number. Leave it empty to detect your faction from the key.' });
    return;
  }

  if (isRateLimited(req.ip ?? 'unknown')) {
    res.status(429).json({ error: 'Too many sync attempts. Wait a minute, then try again.' });
    return;
  }

  try {
    const factionId = rawFactionId ? Number(rawFactionId) : null;
    const snapshot = await fetchLiveSnapshot(apiKey, factionId);
    res.json(snapshot);
  } catch (error) {
    if (error instanceof TornProxyError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Snapshot failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Could not build the snapshot. Try again in a moment.' });
  }
});

// Load the stock market list plus the key owner's holdings.
app.post('/api/stocks', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (req.header('x-torn-api-key') ?? '').trim();
  if (!apiKey) {
    res.status(400).json({ error: 'Enter your Torn API key.' });
    return;
  }
  if (!/^[A-Za-z0-9]{16}$/.test(apiKey)) {
    res.status(400).json({ error: 'A Torn API key must be 16 letters and numbers. Copy the whole key from Torn API settings.' });
    return;
  }

  try {
    const payload = await fetchLiveStocks(apiKey);
    res.json(payload);
  } catch (error) {
    if (error instanceof TornProxyError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Stocks load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Could not load the stock market. Try again in a moment.' });
  }
});

// Load the key owner's honors, medals, progress, rarity and holder counts for the Merits page.
app.post('/api/merits', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (req.header('x-torn-api-key') ?? '').trim();
  if (!apiKey) {
    res.status(400).json({ error: 'Enter your Torn API key.' });
    return;
  }
  if (!/^[A-Za-z0-9]{16}$/.test(apiKey)) {
    res.status(400).json({ error: 'A Torn API key must be 16 letters and numbers. Copy the whole key from Torn API settings.' });
    return;
  }
  if (isMeritsRateLimited(req.ip ?? 'unknown')) {
    res.status(429).json({ error: 'Too many merits refreshes. Wait a minute, then try again.' });
    return;
  }

  try {
    const info = await fetchLiveMerits(apiKey);
    res.json(info);
  } catch (error) {
    if (error instanceof TornProxyError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Merits load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Could not load merits. Try again in a moment.' });
  }
});

// Load any of the catalogued Torn API v2 selections for the data explorer.
app.post('/api/data', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (req.header('x-torn-api-key') ?? '').trim();
  if (!apiKey) {
    res.status(400).json({ error: 'Enter your Torn API key.' });
    return;
  }
  if (!/^[A-Za-z0-9]{16}$/.test(apiKey)) {
    res.status(400).json({ error: 'A Torn API key must be 16 letters and numbers. Copy the whole key from Torn API settings.' });
    return;
  }

  const body = (req.body ?? {}) as { selections?: unknown };
  if (!Array.isArray(body.selections) || body.selections.length === 0) {
    res.status(400).json({ error: 'Choose at least one selection to load.' });
    return;
  }
  if (body.selections.length > 8) {
    res.status(400).json({ error: 'Load at most 8 selections at a time.' });
    return;
  }

  const selections: ApiDataSelection[] = [];
  for (const raw of body.selections) {
    const id = typeof raw === 'string' ? raw : raw && typeof raw === 'object' ? (raw as { id?: unknown }).id : undefined;
    const choice =
      raw && typeof raw === 'object' ? (raw as { choice?: unknown }).choice : undefined;
    if (typeof id !== 'string' || !id || id.length > 80) {
      res.status(400).json({ error: 'Send valid selection IDs.' });
      return;
    }
    if (choice !== undefined && (typeof choice !== 'string' || choice.length > 80)) {
      res.status(400).json({ error: 'Send valid selection choices.' });
      return;
    }
    selections.push({ id, choice: choice as string | undefined });
  }

  if (isDataRateLimited(req.ip ?? 'unknown')) {
    res.status(429).json({ error: 'Too many data loads. Wait a minute, then try again.' });
    return;
  }

  try {
    const results = await fetchApiSelections(apiKey, selections);
    if (results.length === 0) {
      res.status(400).json({ error: 'No known Torn selections were sent.' });
      return;
    }
    res.json({ results });
  } catch (error) {
    if (error instanceof TornProxyError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Data load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Could not load that Torn selection. Try again in a moment.' });
  }
});

// Armory news cache (raw news entries, 60s TTL).
const armoryCache = new Map<string, { expiresAt: number; payload: { factionId: number; entries: Array<{ id: string; timestamp: number; userId: string | null; userName: string | null; action: string; quantity: number; itemName: string | null; rawText: string }>; fetchedAt: number } }>();

function parseArmoryEntry(news: { id?: unknown; text?: unknown; timestamp?: unknown }): {
  id: string;
  timestamp: number;
  userId: string | null;
  userName: string | null;
  action: string;
  quantity: number;
  itemName: string | null;
  rawText: string;
} | null {
  const rawText = stripHtml(String(news.text ?? ''));
  const anchorMatch = /<a[^>]*href="[^"]*XID=(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(String(news.text ?? ''));
  const userId = anchorMatch ? anchorMatch[1] : null;
  const userName = anchorMatch ? stripHtml(anchorMatch[2]) : null;
  const text = rawText;

  let m: RegExpExecArray | null;
  let action = '';
  let quantity = 1;
  let itemName: string | null = null;

  m = /\bopened a\s+(.+?)\s+and gained\s+(\d+)x\s+(.+?)\s+which has been placed in the armory\b/i.exec(text);
  if (m) { action = 'opened'; quantity = parseInt(m[2], 10); itemName = m[3].trim(); }
  else {
    m = /\bdeposited\s+(\d+)x\s+(.+?)\s*$/i.exec(text);
    if (m) { action = 'deposit'; quantity = parseInt(m[1], 10); itemName = m[2].trim(); }
    else {
      m = /\bdeposited\s+(\d+)\s+points?\b/i.exec(text);
      if (m) { action = 'deposit'; quantity = parseInt(m[1], 10); itemName = 'Points'; }
      else {
        m = /\bused one of the faction's\s+(.+?)\s+items?\b/i.exec(text);
        if (m) { action = 'used'; quantity = 1; itemName = m[1].trim(); }
        else {
          m = /\bfilled one of the faction's\s+(.+?)\s+to create a\s+(.+?)\s*$/i.exec(text);
          if (m) { action = 'filled'; quantity = 1; itemName = m[1].trim(); }
          else {
            m = /\bloaned\s+(\d+)x\s+(.+?)\s+to\s+.+?\s+from the faction armo[u]?ry\b/i.exec(text);
            if (m) { action = 'loaned'; quantity = parseInt(m[1], 10); itemName = m[2].trim(); }
            else {
              m = /\bretrieved\s+(\d+)x\s+(.+?)\s+from\s+.+?\s*$/i.exec(text);
              if (m) { action = 'retrieved'; quantity = parseInt(m[1], 10); itemName = m[2].trim(); }
              else {
                m = /\breturned\s+(\d+)x\s+(.+?)\s*$/i.exec(text);
                if (m) { action = 'returned'; quantity = parseInt(m[1], 10); itemName = m[2].trim(); }
                else {
                  m = /\bgave\s+(\d+)x\s+(.+?)\s+to\s+.+?\s*$/i.exec(text);
                  if (m) { action = 'gave'; quantity = parseInt(m[1], 10); itemName = m[2].trim(); }
                  else {
                    m = /\btook\s+(\d+)x\s+(.+?)\s+from the faction armo[u]?ry\b/i.exec(text);
                    if (m) { action = 'took'; quantity = parseInt(m[1], 10); itemName = m[2].trim(); }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  if (!action) return null;
  return {
    id: String(news.id ?? `armory-${news.timestamp}`),
    timestamp: Number(news.timestamp) || 0,
    userId,
    userName,
    action,
    quantity,
    itemName,
    rawText: text,
  };
}

// Load faction armory news (deposit + action categories) parsed into transactions.
app.post('/api/armory', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  const apiKey = (req.header('x-torn-api-key') ?? '').trim();
  if (!apiKey) {
    res.status(400).json({ error: 'Enter your Torn API key.' });
    return;
  }
  if (!/^[A-Za-z0-9]{16}$/.test(apiKey)) {
    res.status(400).json({ error: 'A Torn API key must be 16 letters and numbers.' });
    return;
  }

  const body = (req.body ?? {}) as { factionId?: unknown };
  const rawFactionId = String(body.factionId ?? '').trim();

  if (isArmoryRateLimited(req.ip ?? 'unknown')) {
    res.status(429).json({ error: 'Too many armory refreshes. Wait a minute, then try again.' });
    return;
  }

  try {
    let factionId = rawFactionId ? Number(rawFactionId) : 0;
    if (!factionId) {
      try {
        const profileData = await tornGet('/user/profile', apiKey);
        factionId = asNumber(profileData?.profile?.faction_id ?? 0);
      } catch {
        factionId = 0;
      }
      if (!factionId) {
        const user = await tornGet('/user/faction', apiKey);
        factionId = asNumber(user?.faction?.id ?? 0);
      }
    }
    if (!factionId) {
      res.status(400).json({ error: 'No faction was found for this key.' });
      return;
    }

    const cacheKey = `${apiKey}:${factionId}`;
    const cached = armoryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const [depositResult, actionResult] = await Promise.allSettled([
      tornGet(`/faction/${factionId}/news`, apiKey, { cat: 'armoryDeposit', limit: 100, sort: 'DESC' }),
      tornGet(`/faction/${factionId}/news`, apiKey, { cat: 'armoryAction', limit: 100, sort: 'DESC' }),
    ]);

    const rawEntries: Array<{ id: string; text: string; timestamp: number }> = [];
    if (depositResult.status === 'fulfilled') {
      const list = Array.isArray(depositResult.value?.news) ? depositResult.value.news : [];
      for (const item of list) rawEntries.push({ id: String(item.id), text: String(item.text ?? ''), timestamp: Number(item.timestamp) || 0 });
    }
    if (actionResult.status === 'fulfilled') {
      const list = Array.isArray(actionResult.value?.news) ? actionResult.value.news : [];
      for (const item of list) rawEntries.push({ id: String(item.id), text: String(item.text ?? ''), timestamp: Number(item.timestamp) || 0 });
    }

    // Dedupe by id.
    const seen = new Set<string>();
    const unique = rawEntries.filter((e) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });

    const parsed = unique
      .map((e) => parseArmoryEntry(e))
      .filter((e): e is NonNullable<ReturnType<typeof parseArmoryEntry>> => e !== null)
      .sort((a, b) => b.timestamp - a.timestamp);

    const payload = { factionId, entries: parsed, fetchedAt: Date.now() };
    armoryCache.set(cacheKey, { expiresAt: Date.now() + 60_000, payload });
    res.json(payload);
  } catch (error) {
    if (error instanceof TornProxyError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Armory load failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).json({ error: 'Could not load armory history. Try again in a moment.' });
  }
});

// Demo armory entries.
app.get('/api/demo/armory', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const now = Math.floor(Date.now() / 1000);
  const DAY = 86400;
  const demo = [
    { id: 'demo-armory-1', timestamp: now - Math.round(0.3 * DAY), text: '<a href="profiles.php?XID=3804115">Ada Thorne</a> deposited 12x Medkit', raw: null },
    { id: 'demo-armory-2', timestamp: now - Math.round(0.8 * DAY), text: '<a href="profiles.php?XID=3804107">Tess Arden</a> loaned 2x Xanax to Milo Varga from the faction armory', raw: null },
    { id: 'demo-armory-3', timestamp: now - Math.round(1.5 * DAY), text: '<a href="profiles.php?XID=3804114">Milo Varga</a> returned 2x Xanax', raw: null },
    { id: 'demo-armory-4', timestamp: now - Math.round(2.1 * DAY), text: '<a href="profiles.php?XID=3804115">Ada Thorne</a> used one of the faction\'s First Aid Kit items', raw: null },
    { id: 'demo-armory-5', timestamp: now - Math.round(3.0 * DAY), text: '<a href="profiles.php?XID=3804107">Tess Arden</a> retrieved 1x Morphine from Milo Varga', raw: null },
  ];
  const entries = demo
    .map((d) => parseArmoryEntry({ id: d.id, text: d.text, timestamp: d.timestamp }))
    .filter((e): e is NonNullable<ReturnType<typeof parseArmoryEntry>> => e !== null)
    .sort((a, b) => b.timestamp - a.timestamp);
  res.json({ factionId: 0, entries, fetchedAt: Date.now() });
});

// Return JSON when the request body is malformed, such as invalid JSON.
app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(400).json({ error: 'Send a valid JSON request body.' });
});

async function start() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '../dist');
    // Built files have a content hash in the name, so browsers can cache them for a year.
    app.use(express.static(distDir, { index: false, maxAge: '1y', immutable: true }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Tornwatch is running on http://localhost:${port} (${isProduction ? 'production' : 'development'})`);
  });
}

start().catch((error) => {
  console.error('Could not start Tornwatch:', error);
  process.exit(1);
});
