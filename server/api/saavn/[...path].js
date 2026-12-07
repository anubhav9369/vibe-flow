// server/api/saavn/[...path].js — Vercel serverless version of the proxy.
// Deploy: create a Vercel project with "Root Directory" = server/ .
// Your endpoint is then  https://<project>.vercel.app/api/saavn
import { fetchSaavn } from '../../core.js';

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
  const upstreamPath = '/' + parts.map(encodeURIComponent).join('/') + qs;

  const { status, body, cache } = await fetchSaavn(upstreamPath);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-VF-Cache', cache);
  if (status === 200) res.setHeader('Cache-Control', 'public, max-age=60');
  res.status(status).send(body);
}
