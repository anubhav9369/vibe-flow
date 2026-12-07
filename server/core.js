// server/core.js — shared logic for the VibeFlow protective proxy.
// Used by both the stand-alone Node server (proxy.js) and the Vercel
// serverless function (api/saavn/[...path].js), so they behave identically.
//
// What it gives the app:
//  1. Resilience  — mirrors are tried in rotation. A mirror that fails is put
//                   on a short cool-down so we stop wasting time on it.
//  2. Fewer hits  — responses are cached (and identical in-flight requests are
//                   merged), so the free mirrors see far less traffic.
//  3. Stale-if-error — if EVERY mirror is down, the last good answer (up to
//                   24h old) is served instead of an error.
//  4. Identity hiding — no Referer/Origin is forwarded, generic User-Agent.
//
// It does NOT make unlicensed streaming legal. Nothing does.

const DEFAULT_MIRRORS = [
  'https://saavnapi-six.vercel.app/api',
  'https://saavn-api-eight.vercel.app/api',
  'https://saavn-api.vercel.app',
];

// Override without redeploying code:  SAAVN_MIRRORS="https://a/api,https://b/api"
export const MIRRORS = (process.env.SAAVN_MIRRORS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
if (MIRRORS.length === 0) MIRRORS.push(...DEFAULT_MIRRORS);

const PER_MIRROR_TIMEOUT_MS = 4000;
const TOTAL_BUDGET_MS = 9000;      // never keep the app waiting longer than this
const MIRROR_COOLDOWN_MS = 30_000; // skip a failing mirror for this long
const STALE_MAX_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 1000;

const PATH_OK = /^\/(search|songs|albums|playlists|artists|lyrics)(\/|\?|$)/;

/** Cache lifetime by kind of request: charts/suggestions change slowly. */
function ttlFor(path) {
  if (path.startsWith('/playlists')) return 30 * 60_000;
  if (/\/suggestions/.test(path)) return 10 * 60_000;
  if (path.startsWith('/artists')) return 15 * 60_000;
  if (path.startsWith('/search')) return 5 * 60_000;
  return 2 * 60_000;
}

const cache = new Map(); // path -> { t, ttl, body }
const inflight = new Map(); // path -> Promise
const downUntil = new Map(); // mirror -> timestamp
let rr = 0;

function cacheGet(key, { allowStale = false } = {}) {
  const e = cache.get(key);
  if (!e) return null;
  const age = Date.now() - e.t;
  if (age < e.ttl) return e.body;
  if (allowStale && age < STALE_MAX_MS) return e.body;
  if (age >= STALE_MAX_MS) cache.delete(key);
  return null;
}

function cacheSet(key, body) {
  cache.delete(key); // re-insert → most recent
  cache.set(key, { t: Date.now(), ttl: ttlFor(key), body });
  if (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
}

/** Basic sanity so the proxy can't be used as an open relay. */
export function isAllowedPath(p) {
  return (
    typeof p === 'string' &&
    p.length < 1500 &&
    p.startsWith('/') &&
    !p.includes('..') &&
    !p.startsWith('//') &&
    PATH_OK.test(p)
  );
}

function looksValid(body) {
  try {
    const j = JSON.parse(body);
    if (j && j.success === false) return false;
    return !!(j && (j.success || j.data || Array.isArray(j)));
  } catch (e) {
    return false;
  }
}

async function fromMirrors(path) {
  const started = Date.now();
  const now = Date.now();
  // Healthy mirrors first (in rotation order), cooling-down mirrors last.
  const order = MIRRORS.map((_, i) => MIRRORS[(rr + i) % MIRRORS.length]);
  const healthy = order.filter((m) => (downUntil.get(m) || 0) <= now);
  const cooling = order.filter((m) => (downUntil.get(m) || 0) > now);

  for (const mirror of [...healthy, ...cooling]) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - started);
    if (remaining < 500) break;
    try {
      const r = await fetch(mirror + path, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(Math.min(PER_MIRROR_TIMEOUT_MS, remaining)),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.text();
      if (!looksValid(body)) throw new Error('bad payload');
      downUntil.delete(mirror);
      rr = (MIRRORS.indexOf(mirror) + 1) % MIRRORS.length; // next request starts at the next mirror
      return body;
    } catch (e) {
      downUntil.set(mirror, Date.now() + MIRROR_COOLDOWN_MS);
    }
  }
  return null;
}

/**
 * Resolve an upstream Saavn path (e.g. "/search/songs?query=arijit").
 * Returns { status, body, cache } where body is a JSON string.
 */
export async function fetchSaavn(path) {
  if (!isAllowedPath(path)) {
    return { status: 400, body: JSON.stringify({ success: false, error: 'bad path' }), cache: 'NONE' };
  }

  const fresh = cacheGet(path);
  if (fresh) return { status: 200, body: fresh, cache: 'HIT' };

  // Merge identical simultaneous requests into one upstream call.
  let pending = inflight.get(path);
  if (!pending) {
    pending = fromMirrors(path).finally(() => inflight.delete(path));
    inflight.set(path, pending);
  }
  const body = await pending;

  if (body) {
    cacheSet(path, body);
    return { status: 200, body, cache: 'MISS' };
  }

  const stale = cacheGet(path, { allowStale: true });
  if (stale) return { status: 200, body: stale, cache: 'STALE' };

  return {
    status: 502,
    body: JSON.stringify({ success: false, error: 'all mirrors unreachable' }),
    cache: 'NONE',
  };
}
