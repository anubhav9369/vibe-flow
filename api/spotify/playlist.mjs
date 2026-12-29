// Vercel function: browser-safe public Spotify playlist reader.
// Same project as the website, so the site calls it on its own origin.
import { fetchSpotifyPlaylistResponse } from '../../server/spotify.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Accept, Content-Type');

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ success: false, error: 'method not allowed' });
    return;
  }

  const input = String(req.query.id || req.query.url || '');
  const { status, body } = await fetchSpotifyPlaylistResponse(input);
  res.setHeader('Content-Type', 'application/json');
  if (status === 200) res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(status).send(body);
}
