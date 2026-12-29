// server/proxy.js — zero-dependency backend for the VibeFlow app.
//
// It provides a resilient Saavn proxy and a restricted server-side reader for
// public Spotify playlists (browsers cannot read Spotify's embed HTML via CORS).
//
//   cd server && node proxy.js          →  http://localhost:8787
//   Env: PORT (default 8787), TRUST_PROXY=1 (read client IP from X-Forwarded-For,
//        set this when running behind nginx / Caddy / a load balancer),
//        SAAVN_MIRRORS="https://a/api,https://b/api" (override mirror list)
//
// Point the app at it with:
//   EXPO_PUBLIC_VIBEFLOW_API=https://your-host
//   EXPO_PUBLIC_SAAVN_PROXY=https://your-host/api/saavn
//
// Adds per-IP rate limiting so one abusive client can't burn the mirrors for
// everybody. Mirror rotation / caching live in core.js.
import http from 'node:http';
import { fetchSaavn, MIRRORS } from './core.js';
import { fetchSpotifyPlaylistResponse } from './spotify.js';

const PORT = Number(process.env.PORT || 8787);
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

// ── per-IP rate limit: 120 requests / minute ──
const buckets = new Map();
function allowed(ip) {
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b || now - b.start > 60_000) {
    b = { start: now, n: 0 };
    buckets.set(ip, b);
    if (buckets.size > 5000) buckets.clear();
  }
  b.n += 1;
  return b.n <= 120;
}

function clientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function send(res, status, body, extra = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*', // needed for the Expo web build; harmless for native
    ...extra,
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Accept, Content-Type',
    });
    return res.end();
  }
  if (req.method !== 'GET') return send(res, 405, JSON.stringify({ success: false, error: 'method not allowed' }));

  if (req.url === '/health') {
    return send(res, 200, JSON.stringify({ ok: true, mirrors: MIRRORS.length, spotifyImport: true }));
  }

  if (req.url.startsWith('/api/spotify/playlist')) {
    if (!allowed(clientIp(req))) {
      return send(res, 429, JSON.stringify({ success: false, error: 'rate limited, slow down' }), { 'Retry-After': '30' });
    }
    const requestUrl = new URL(req.url, 'http://localhost');
    const input = requestUrl.searchParams.get('id') || requestUrl.searchParams.get('url') || '';
    const { status, body } = await fetchSpotifyPlaylistResponse(input);
    return send(res, status, body, {
      ...(status === 200 ? { 'Cache-Control': 'public, max-age=300' } : {}),
    });
  }

  if (req.url.startsWith('/api/saavn')) {
    if (!allowed(clientIp(req))) {
      return send(res, 429, JSON.stringify({ success: false, error: 'rate limited, slow down' }), { 'Retry-After': '30' });
    }
    const upstreamPath = req.url.replace(/^\/api\/saavn/, '') || '/';
    const { status, body, cache } = await fetchSaavn(upstreamPath);
    return send(res, status, body, {
      'X-VF-Cache': cache,
      ...(status === 200 ? { 'Cache-Control': 'public, max-age=60' } : {}),
    });
  }

  send(res, 404, JSON.stringify({ success: false, error: 'not found' }));
});

server.listen(PORT, () => {
  console.log(`VibeFlow backend on http://localhost:${PORT}  (Saavn: /api/saavn/*, Spotify: /api/spotify/playlist, health: /health)`);
});
