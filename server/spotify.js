// Server-side Spotify playlist reader.
//
// Browsers cannot fetch open.spotify.com/embed/* directly because Spotify does
// not return Access-Control-Allow-Origin. This module reads only public Spotify
// playlist pages on the server and returns the small, normalized payload the
// client needs. It is deliberately not a general-purpose proxy.

const SPOTIFY_ID_RE = '([A-Za-z0-9]{15,30})';
const SPOTIFY_HOSTS = new Set(['open.spotify.com', 'spotify.link', 'spotify.app.link']);
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const FETCH_TIMEOUT_MS = 15_000;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 100;

const cache = new Map();
const inflight = new Map();

export function parseSpotifyPlaylistId(input) {
  if (!input) return null;
  const text = String(input).trim();
  const patterns = [
    new RegExp(`spotify:playlist:${SPOTIFY_ID_RE}`, 'i'),
    new RegExp(`open\\.spotify\\.com/(?:intl-[a-z-]+/)?(?:embed/)?playlist/${SPOTIFY_ID_RE}`, 'i'),
    new RegExp(`open\\.spotify\\.com/user/[^/\\s]+/playlist/${SPOTIFY_ID_RE}`, 'i'),
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  return /^[A-Za-z0-9]{15,30}$/.test(text) ? text : null;
}

function isSpotifyShortLink(input) {
  try {
    const url = new URL(String(input).trim());
    return url.protocol === 'https:' && (url.hostname === 'spotify.link' || url.hostname === 'spotify.app.link');
  } catch (error) {
    return false;
  }
}

function decodeEntities(value = '') {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function findKey(node, key, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 14) return undefined;
  if (Object.prototype.hasOwnProperty.call(node, key)) return node[key];
  for (const childKey of Object.keys(node)) {
    const found = findKey(node[childKey], key, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function splitArtists(subtitle) {
  return String(subtitle || '')
    .replace(/\u00a0/g, ' ')
    .split(/\s*(?:,|&|\band\b| x )\s*/i)
    .map((artist) => artist.trim())
    .filter(Boolean);
}

export function parseSpotifyEmbedHtml(html) {
  const nextData = String(html || '').match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (nextData) {
    try {
      const json = JSON.parse(nextData[1]);
      const entity = findKey(json, 'entity') || json;
      const trackList = findKey(entity, 'trackList') || findKey(json, 'trackList');
      if (Array.isArray(trackList) && trackList.length) {
        return {
          name: decodeEntities(entity?.name || entity?.title || ''),
          owner: decodeEntities(entity?.subtitle || ''),
          tracks: trackList
            .filter((track) => track?.title)
            .map((track) => ({
              title: decodeEntities(track.title),
              artists: splitArtists(decodeEntities(track.subtitle)),
              durationMs: Number(track.duration) || 0,
            })),
        };
      }
    } catch (error) {
      // Fall through to the legacy resource payload.
    }
  }

  const resource = String(html || '').match(/<script id="resource"[^>]*>([\s\S]*?)<\/script>/);
  if (resource) {
    let json = null;
    try {
      json = JSON.parse(resource[1]);
    } catch (error) {
      try {
        json = JSON.parse(decodeURIComponent(resource[1]));
      } catch (decodeError) {
        json = null;
      }
    }
    const items = json?.tracks?.items || json?.tracks;
    if (Array.isArray(items) && items.length) {
      return {
        name: decodeEntities(json?.name || ''),
        owner: decodeEntities(json?.owner?.display_name || ''),
        tracks: items
          .map((item) => item.track || item)
          .filter((track) => track?.name)
          .map((track) => ({
            title: decodeEntities(track.name),
            artists: (track.artists || []).map((artist) => artist.name).filter(Boolean),
            durationMs: Number(track.duration_ms) || 0,
          })),
      };
    }
  }

  return null;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function resolvePlaylistId(input) {
  const direct = parseSpotifyPlaylistId(input);
  if (direct) return direct;
  if (!isSpotifyShortLink(input)) return null;

  const url = new URL(String(input).trim());
  if (!SPOTIFY_HOSTS.has(url.hostname)) return null;
  const response = await fetchWithTimeout(url.toString(), {
    redirect: 'follow',
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
  });
  const fromRedirect = parseSpotifyPlaylistId(response.url);
  if (fromRedirect) return fromRedirect;
  const body = await response.text();
  return parseSpotifyPlaylistId(decodeURIComponent(body.replace(/\\u002F/g, '/')));
}

function remember(id, data) {
  cache.delete(id);
  cache.set(id, { expiresAt: Date.now() + CACHE_TTL_MS, data });
  if (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
}

function cached(id) {
  const entry = cache.get(id);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(id);
    return null;
  }
  return entry.data;
}

async function readPublicPlaylist(id) {
  const existing = cached(id);
  if (existing) return existing;

  let pending = inflight.get(id);
  if (!pending) {
    pending = (async () => {
      const response = await fetchWithTimeout(`https://open.spotify.com/embed/playlist/${id}`, {
        headers: {
          'User-Agent': USER_AGENT,
          'Accept-Language': 'en',
          Accept: 'text/html',
        },
      });

      if (response.status === 403 || response.status === 404) {
        const error = new Error('This playlist is private or does not exist. Make it public in Spotify and try again.');
        error.status = response.status;
        error.code = 'private';
        throw error;
      }
      if (!response.ok) {
        const error = new Error(`Spotify did not respond properly (HTTP ${response.status}). Try again in a moment.`);
        error.status = 502;
        error.code = 'http';
        throw error;
      }

      const parsed = parseSpotifyEmbedHtml(await response.text());
      if (!parsed?.tracks?.length) {
        const error = new Error('No songs could be read from this link. The playlist may be private, empty, or unavailable for embedding.');
        error.status = 422;
        error.code = 'empty';
        throw error;
      }

      let name = parsed.name;
      if (!name) {
        try {
          const oembed = await fetchWithTimeout(
            `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/playlist/${id}`)}`,
            { headers: { Accept: 'application/json' } },
            6000
          );
          if (oembed.ok) name = (await oembed.json())?.title || '';
        } catch (error) {
          // The playlist remains usable without the optional oEmbed name.
        }
      }

      const data = {
        id,
        name: name || 'Imported from Spotify',
        owner: parsed.owner || '',
        tracks: parsed.tracks,
        maybeTruncated: parsed.tracks.length >= 50,
      };
      remember(id, data);
      return data;
    })().finally(() => inflight.delete(id));
    inflight.set(id, pending);
  }
  return pending;
}

export async function fetchSpotifyPlaylistResponse(input) {
  let id;
  try {
    id = await resolvePlaylistId(input);
  } catch (error) {
    return {
      status: 502,
      body: JSON.stringify({ success: false, code: 'network', error: 'Could not resolve that Spotify share link. Try copying the full playlist link.' }),
    };
  }

  if (!id) {
    return {
      status: 400,
      body: JSON.stringify({ success: false, code: 'bad_link', error: 'That does not look like a Spotify playlist link.' }),
    };
  }

  try {
    const data = await readPublicPlaylist(id);
    return { status: 200, body: JSON.stringify({ success: true, data }) };
  } catch (error) {
    return {
      status: Number(error.status) || 502,
      body: JSON.stringify({
        success: false,
        code: error.code || 'network',
        error: error.message || 'Could not reach Spotify. Try again in a moment.',
      }),
    };
  }
}
