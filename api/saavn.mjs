// Vercel function: cached, mirror-rotating Saavn proxy (same logic as server/proxy.js).
// vercel.json rewrites /api/saavn/<anything> to this file with ?path=<anything>.
import { fetchSaavn } from '../server/core.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ success: false, error: 'method not allowed' });
    return;
  }

  const raw = Array.isArray(req.query.path) ? req.query.path.join('/') : String(req.query.path || '');
  const parts = raw.split('/').filter(Boolean);
  const url = new URL(req.url, 'http://localhost');
  url.searchParams.delete('path');
  const qs = url.searchParams.toString();
  const upstreamPath = '/' + parts.map(encodeURIComponent).join('/') + (qs ? `?${qs}` : '');

  const { status, body, cache } = await fetchSaavn(upstreamPath);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-VF-Cache', cache);
  if (status === 200) res.setHeader('Cache-Control', 'public, max-age=60');
  res.status(status).send(body);
}
