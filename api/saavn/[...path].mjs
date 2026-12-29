// Vercel function: cached, mirror-rotating Saavn proxy (same logic as server/proxy.js).
import { fetchSaavn } from '../../server/core.js';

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

  const segs = req.query.path;
  const parts = Array.isArray(segs) ? segs : segs ? [segs] : [];
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  // Drop the catch-all param Vercel appends so it is not forwarded upstream.
  const cleanQs = qs
    .replace(/([?&])path=[^&]*&?/g, '$1')
    .replace(/[?&]$/, '');
  const upstreamPath = '/' + parts.map(encodeURIComponent).join('/') + cleanQs;

  const { status, body, cache } = await fetchSaavn(upstreamPath);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-VF-Cache', cache);
  if (status === 200) res.setHeader('Cache-Control', 'public, max-age=60');
  res.status(status).send(body);
}
