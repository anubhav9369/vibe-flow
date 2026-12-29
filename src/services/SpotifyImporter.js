/**
 * SpotifyImporter — import a PUBLIC Spotify playlist link into VibeFlow.
 *
 * No login, API key or client secret is needed (and none is shipped in the
 * app): Spotify's public embed page exposes a playlist's track titles and
 * artists. Each track is then matched to the Saavn catalogue (which is what
 * VibeFlow actually streams) using title + artist + duration scoring.
 *
 * Limits (worth knowing):
 *  - Playlist must be PUBLIC (private ones can't be read without login).
 *  - Spotify's embed exposes only the first ~50-100 tracks of a long playlist.
 *  - Some songs may not exist in the Saavn catalogue; they are reported back.
 */
import SaavnAPI from './SaavnAPI';
import { cleanTitle } from './RecommendationEngine';
import { VIBEFLOW_API } from '../constants/config';

const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

export class ImportError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

// ───────────────────────── link parsing ─────────────────────────

const ID_RE = '([A-Za-z0-9]{15,30})';

/** Returns the playlist id for any common Spotify playlist link/URI, else null. */
export function parseSpotifyPlaylistId(input) {
  if (!input) return null;
  const text = String(input).trim();
  const patterns = [
    new RegExp(`spotify:playlist:${ID_RE}`, 'i'),
    new RegExp(`open\\.spotify\\.com/(?:intl-[a-z-]+/)?(?:embed/)?playlist/${ID_RE}`, 'i'),
    new RegExp(`open\\.spotify\\.com/user/[^/\\s]+/playlist/${ID_RE}`, 'i'),
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return null;
}

export function isSpotifyShortLink(input) {
  return /(?:spotify\.link|spotify\.app\.link)\//i.test(String(input || ''));
}

const IS_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined';

async function fetchPlaylistThroughService(input, knownId) {
  if (!VIBEFLOW_API) {
    throw new ImportError(
      'Spotify import is not configured for this website. Set EXPO_PUBLIC_VIBEFLOW_API to the deployed VibeFlow server.',
      'service_not_configured'
    );
  }

  const query = knownId
    ? `id=${encodeURIComponent(knownId)}`
    : `url=${encodeURIComponent(String(input).trim())}`;

  let response;
  try {
    response = await fetchWithTimeout(`${VIBEFLOW_API}/api/spotify/playlist?${query}`, {
      headers: { Accept: 'application/json' },
    }, 20000);
  } catch (error) {
    throw new ImportError(
      'Couldn\'t reach the VibeFlow playlist import service. If you are running locally, restart with “npm run web” and try again.',
      'service_network'
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    // A static host returning its HTML 404 page means its backend endpoint was not deployed.
  }

  if (!response.ok || !payload?.success) {
    if (!payload && response.status === 404) {
      throw new ImportError(
        'Spotify import is not configured on this deployment. Deploy the server folder and set EXPO_PUBLIC_VIBEFLOW_API.',
        'service_not_configured'
      );
    }
    throw new ImportError(
      payload?.error || `The playlist import service returned HTTP ${response.status}. Try again in a moment.`,
      payload?.code || 'service_http'
    );
  }

  const playlist = payload.data;
  if (!playlist?.id || !Array.isArray(playlist.tracks) || playlist.tracks.length === 0) {
    throw new ImportError('The playlist import service returned an incomplete playlist. Try again in a moment.', 'service_payload');
  }
  return playlist;
}

async function fetchWithTimeout(url, opts = {}, ms = 12000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    return await fetch(url, { ...opts, signal: ctrl?.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** spotify.link/xyz style share links → real playlist id (follows the redirect). */
async function resolveShortLink(input) {
  const urlMatch = String(input).match(/https?:\/\/(?:spotify\.link|spotify\.app\.link)\/[^\s]+/i);
  if (!urlMatch) return null;
  try {
    const res = await fetchWithTimeout(urlMatch[0], { headers: { 'User-Agent': BROWSER_UA } });
    const fromUrl = parseSpotifyPlaylistId(res.url);
    if (fromUrl) return fromUrl;
    const body = await res.text();
    return parseSpotifyPlaylistId(decodeURIComponent(body.replace(/\\u002F/g, '/')));
  } catch (e) {
    return null;
  }
}

// ───────────────────────── fetching the playlist ─────────────────────────

const decodeEntities = (str = '') =>
  String(str)
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Depth-first search for the first object property called `key`. */
function findKey(node, key, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return undefined;
  if (Object.prototype.hasOwnProperty.call(node, key)) return node[key];
  for (const k of Object.keys(node)) {
    const found = findKey(node[k], key, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function splitArtists(subtitle) {
  return String(subtitle || '')
    .replace(/\u00a0/g, ' ')
    .split(/\s*(?:,|&|\band\b| x )\s*/i)
    .map(a => a.trim())
    .filter(Boolean);
}

function parseEmbedHtml(html) {
  // Newer embed pages: Next.js payload
  const next = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (next) {
    try {
      const json = JSON.parse(next[1]);
      const entity = findKey(json, 'entity') || json;
      const trackList = findKey(entity, 'trackList') || findKey(json, 'trackList');
      if (Array.isArray(trackList) && trackList.length) {
        const tracks = trackList
          .filter(t => t && t.title)
          .map(t => ({
            title: decodeEntities(t.title),
            artists: splitArtists(decodeEntities(t.subtitle)),
            durationMs: Number(t.duration) || 0,
          }));
        return {
          name: decodeEntities(entity?.name || entity?.title || ''),
          owner: decodeEntities(entity?.subtitle || ''),
          tracks,
        };
      }
    } catch (e) { /* fall through */ }
  }

  // Older embed pages: <script id="resource"> holding the Web API shape
  const resource = html.match(/<script id="resource"[^>]*>([\s\S]*?)<\/script>/);
  if (resource) {
    let json = null;
    try { json = JSON.parse(resource[1]); } catch (e) {
      try { json = JSON.parse(decodeURIComponent(resource[1])); } catch (e2) { /* ignore */ }
    }
    const items = json?.tracks?.items || json?.tracks;
    if (Array.isArray(items) && items.length) {
      const tracks = items
        .map(i => i.track || i)
        .filter(t => t && t.name)
        .map(t => ({
          title: decodeEntities(t.name),
          artists: (t.artists || []).map(a => a.name).filter(Boolean),
          durationMs: Number(t.duration_ms) || 0,
        }));
      return { name: decodeEntities(json?.name || ''), owner: json?.owner?.display_name || '', tracks };
    }
  }
  return null;
}

/** Fetches playlist name + tracks from Spotify. Throws ImportError with a friendly message. */
export async function fetchSpotifyPlaylist(input) {
  let id = parseSpotifyPlaylistId(input);
  const shortLink = isSpotifyShortLink(input);

  // Spotify's embed page intentionally omits CORS headers. Browsers therefore
  // use VibeFlow's restricted server endpoint; native apps can keep fetching
  // the public embed directly.
  if (IS_BROWSER) {
    if (!id && !shortLink) {
      throw new ImportError(
        'That doesn\'t look like a Spotify playlist link. Open the playlist in Spotify → Share → Copy link.',
        'bad_link'
      );
    }
    return fetchPlaylistThroughService(input, id);
  }

  if (!id && shortLink) id = await resolveShortLink(input);
  if (!id) {
    throw new ImportError(
      'That doesn\'t look like a Spotify playlist link. Open the playlist in Spotify → Share → Copy link.',
      'bad_link'
    );
  }

  let res;
  try {
    res = await fetchWithTimeout(`https://open.spotify.com/embed/playlist/${id}`, {
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en', Accept: 'text/html' },
    });
  } catch (e) {
    throw new ImportError('Couldn\'t reach Spotify. Check your internet connection and try again.', 'network');
  }
  if (res.status === 404 || res.status === 403) {
    throw new ImportError('This playlist is private or doesn\'t exist. Make it public in Spotify and try again.', 'private');
  }
  if (!res.ok) {
    throw new ImportError(`Spotify didn't respond properly (HTTP ${res.status}). Try again in a moment.`, 'http');
  }

  const html = await res.text();
  const parsed = parseEmbedHtml(html);
  if (!parsed || parsed.tracks.length === 0) {
    throw new ImportError(
      'No songs could be read from this link. The playlist may be private, empty, or an editorial/algorithmic mix that Spotify doesn\'t expose.',
      'empty'
    );
  }

  // Name fallback via oEmbed
  let name = parsed.name;
  if (!name) {
    try {
      const o = await fetchWithTimeout(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/playlist/${id}`)}`, {}, 6000
      );
      if (o.ok) name = (await o.json())?.title || '';
    } catch (e) { /* ignore */ }
  }

  return {
    id,
    name: name || 'Imported from Spotify',
    owner: parsed.owner,
    tracks: parsed.tracks,
    // Spotify's embed caps long playlists, so a result this size may be truncated.
    maybeTruncated: parsed.tracks.length >= 50,
  };
}

// ───────────────────────── matching to Saavn ─────────────────────────

const norm = (s = '') => cleanTitle(s) || String(s).toLowerCase().replace(/[\s\-_.,'"!?()[\]]/g, '');
const words = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 1);
const VERSION_RE = /\b(remix|lo-?fi|slowed|reverb|karaoke|instrumental|cover|unplugged|live|mashup|sped up|8d|acoustic|reprise)\b/i;

/** Strip "- From ...", "(feat. ...)" etc. so the search query is cleaner. */
function simplifyTitle(title) {
  return String(title)
    .replace(/\s*[-–—]\s*(from|feat|ft|remaster|re-?master|.*version|.*edit|.*mix).*$/i, '')
    .replace(/\s*\((from|feat|ft|with)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .trim();
}

function scoreCandidate(spot, cand) {
  const sTitle = norm(spot.title);
  const cTitle = norm(cand.name);
  let titleScore = 0;
  if (sTitle && cTitle) {
    if (sTitle === cTitle) titleScore = 60;
    else if (Math.min(sTitle.length, cTitle.length) >= 4 && (cTitle.includes(sTitle) || sTitle.includes(cTitle))) titleScore = 42;
    else {
      const a = new Set(words(spot.title));
      const b = new Set(words(cand.name));
      const inter = [...a].filter(w => b.has(w)).length;
      const union = new Set([...a, ...b]).size || 1;
      titleScore = Math.round((inter / union) * 35);
    }
  }

  let artistScore = 0;
  const candArtists = String(cand.artists || cand.artist || '').toLowerCase();
  if (spot.artists.length && candArtists) {
    const hits = spot.artists.filter(a => candArtists.includes(a.toLowerCase())).length;
    if (hits > 0) artistScore = 30;
    else {
      const sw = new Set(spot.artists.flatMap(words));
      if ([...sw].some(w => w.length > 2 && candArtists.includes(w))) artistScore = 15;
    }
  }

  let durScore = 0;
  const cd = Number(cand.duration) || 0;
  if (spot.durationMs && cd) {
    const diff = Math.abs(spot.durationMs / 1000 - cd);
    if (diff <= 5) durScore = 10;
    else if (diff <= 15) durScore = 5;
    else if (diff > 45) durScore = -10;
  }

  // Don't swap a studio track for a remix/lofi/live cover unless Spotify's title asks for it
  let versionPenalty = 0;
  const cv = String(cand.name).match(VERSION_RE);
  if (cv && !new RegExp(`\\b${cv[1]}\\b`, 'i').test(spot.title)) versionPenalty = -20;

  return { total: titleScore + artistScore + durScore + versionPenalty, titleScore, artistScore };
}

async function matchOne(spot) {
  const artist1 = spot.artists[0] || '';
  const simple = simplifyTitle(spot.title);
  const queries = [...new Set([
    `${spot.title} ${artist1}`.trim(),
    `${simple} ${artist1}`.trim(),
    simple,
  ])];

  let best = null;
  for (const q of queries) {
    const results = await SaavnAPI.searchSongsRaw(q, 20);
    for (const cand of results) {
      if (!cand.downloadUrl) continue;
      const sc = scoreCandidate(spot, cand);
      if (sc.titleScore < 30) continue; // title must genuinely match
      if (!best || sc.total > best.total) best = { ...sc, song: cand };
    }
    if (best && best.total >= 85) break; // confident enough, skip remaining queries
  }
  return best && best.total >= 60 ? best.song : null;
}

/**
 * Matches Spotify tracks to Saavn songs.
 * @param tracks    output of fetchSpotifyPlaylist().tracks
 * @param opts.onProgress({done,total,matched,current})
 * @param opts.signal   { cancelled: boolean } — set cancelled=true to stop early
 * @returns { matched: Song[] (original order), missed: {title, artist}[] }
 */
export async function matchTracksToSaavn(tracks, { onProgress, signal, concurrency = 4 } = {}) {
  const total = tracks.length;
  const results = new Array(total).fill(null);
  let next = 0;
  let done = 0;
  let matchedCount = 0;

  const worker = async () => {
    while (!signal?.cancelled) {
      const i = next++;
      if (i >= total) return;
      let song = null;
      try { song = await matchOne(tracks[i]); } catch (e) { /* treat as unmatched */ }
      results[i] = song;
      done++;
      if (song) matchedCount++;
      onProgress?.({ done, total, matched: matchedCount, current: tracks[i].title });
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));

  const matched = [];
  const missed = [];
  const seen = new Set();
  results.forEach((song, i) => {
    if (song) {
      if (!seen.has(song.id)) { seen.add(song.id); matched.push(song); }
    } else if (!signal?.cancelled) {
      missed.push({ title: tracks[i].title, artist: tracks[i].artists[0] || '' });
    }
  });
  return { matched, missed };
}
