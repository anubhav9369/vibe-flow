/**
 * RecommendationEngine — taste profile + seed-based similarity.
 *
 * Ported from the WaxWarp engine. How it works:
 *
 * 1. Seeds: songs you LIKE or listen to (almost) fully become "seeds".
 *    JioSaavn's /songs/{id}/suggestions returns per-track similar songs from
 *    DIFFERENT albums. (Plain search results come back album-ordered, which is
 *    what caused albums to clump together before.)
 * 2. Signals: finishing a song / liking it boosts that artist + language,
 *    skipping it quickly lowers them.
 * 3. Duplicate control: song ID + normalised title, per session and per queue.
 * 4. Album de-clumping: batches are interleaved round-robin by album, and
 *    recently played albums / artists are down-ranked.
 * 5. Cold start (no history): verified chart playlists, picked by the
 *    language you listen to most.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import SaavnAPI from './SaavnAPI';

const STORAGE_KEY = 'vibeflow_rec_data';
const NOW_YEAR = new Date().getFullYear();

// Strips (From "..."), [Remix], &quot;, feat., etc. so alternate versions of
// the same song are treated as duplicates.
export function cleanTitle(title = '') {
  return String(title)
    .toLowerCase()
    .replace(/&quot;/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/[-–—].*$/, '')
    .replace(/\b(feat|ft|from|version|reprise|audio|video|lyrics)\b.*$/i, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

// Official verified chart playlists (same IDs WaxWarp uses), by language.
const CHARTS = {
  hindi: ['1302009764', '1134543272', '1265126272', '1265126631'],
  punjabi: ['1302026326', '1302031647', '1134543511'],
  english: ['303128179', '1134595537'],
  tamil: ['1302055776', '1134651042'],
  telugu: ['1302089242'],
  gujarati: ['1134743773'],
  mix: ['1134543272', '1302026326', '303128179'],
};

const ARTIST_WINDOW = 4; // don't repeat an artist within the last N plays
const SEED_LIMIT = 24;

const shuffleInPlace = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const slim = (song) => ({
  id: song.id, name: song.name, artist: song.artist, artists: song.artists,
  artistId: song.artistId, album: song.album, albumId: song.albumId,
  image: song.image, imageSmall: song.imageSmall, downloadUrl: song.downloadUrl,
  duration: song.duration, language: song.language, genre: song.genre, year: song.year,
});

class RecommendationEngine {
  constructor() {
    // Persisted
    this.playCount = {};
    this.liked = {};
    this.recentlyPlayed = [];
    this.searchHistory = [];
    this.seedSongs = [];      // [{id, name, artist}] most-recent-first: liked or finished
    this.artistAffinity = {}; // lower-cased artist -> score
    this.artistMeta = {};     // lower-cased artist -> { id, name }
    this.langAffinity = {};   // lower-cased language -> score
    // Session only
    this.activeSignals = {};
    this.sessionIds = new Set();
    this.sessionTitles = new Set();
    this.recentArtists = [];
    this.recentAlbums = [];
    this._chartCursor = {};
    this._initialized = false;
    this._initPromise = null;
  }

  init() {
    if (!this._initPromise) this._initPromise = this._doInit();
    return this._initPromise;
  }

  async _doInit() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        this.playCount = d.playCount || {};
        this.liked = d.liked || {};
        this.recentlyPlayed = d.recentlyPlayed || [];
        this.searchHistory = d.searchHistory || [];
        this.seedSongs = Array.isArray(d.seedSongs) ? d.seedSongs.slice(0, SEED_LIMIT) : [];
        this.artistAffinity = d.artistAffinity || {};
        this.artistMeta = d.artistMeta || {};
        this.langAffinity = d.langAffinity || {};
      }
      // Liked songs are always valid seeds, even for data saved before seeds existed.
      if (this.seedSongs.length === 0) {
        Object.values(this.liked).slice(-6).forEach((s) => this._addSeed(s, false));
      }
      this._initialized = true;
    } catch (e) { this._initialized = true; }
  }

  async save() {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
        playCount: this.playCount, liked: this.liked,
        recentlyPlayed: this.recentlyPlayed, searchHistory: this.searchHistory,
        seedSongs: this.seedSongs, artistAffinity: this.artistAffinity,
        artistMeta: this.artistMeta, langAffinity: this.langAffinity,
      }));
    } catch (e) { /* silent */ }
  }

  // ───────────────────────── listening signals ─────────────────────────

  addPlay(song) {
    if (!song?.id) return;
    this.playCount[song.id] = (this.playCount[song.id] || 0) + 1;
    this.recentlyPlayed = this.recentlyPlayed.filter(s => s.id !== song.id);
    this.recentlyPlayed.unshift({ ...slim(song), timestamp: Date.now() });
    if (this.recentlyPlayed.length > 100) this.recentlyPlayed = this.recentlyPlayed.slice(0, 100);

    this.activeSignals[song.id] = { start: Date.now(), done: false };
    this._pushRecent(song);
    this._record(song, 'play');
  }

  /**
   * Call when a song stops being the current one. Classifies the listen:
   * quick skip (negative), long listen, or complete (the strongest positive).
   */
  endPlay(song, listenedSec, totalDur) {
    if (!song?.id) return;
    const sig = this.activeSignals[song.id];
    if (!sig || sig.done) return;
    sig.done = true;
    const listened = Number(listenedSec) || 0;
    const total = Number(totalDur) || 0;
    const ratio = total > 0 ? listened / total : 0;
    if (listened < 8 && ratio < 0.15) this._record(song, 'skip');
    else if (ratio > 0.75) this._record(song, 'complete');
    else if (ratio > 0.4) this._record(song, 'long');
  }

  toggleLike(song) {
    if (!song?.id) return false;
    if (this.liked[song.id]) {
      delete this.liked[song.id];
      this.save();
      return false;
    }
    this.liked[song.id] = slim(song);
    this._record(song, 'like');
    return true;
  }

  isLiked(songId) { return !!this.liked[songId]; }
  getPlayCount(songId) { return this.playCount[songId] || 0; }

  addSearchQuery(query) {
    if (!query) return;
    this.searchHistory = this.searchHistory.filter(q => q !== query);
    this.searchHistory.unshift(query);
    if (this.searchHistory.length > 30) this.searchHistory = this.searchHistory.slice(0, 30);
    this.save();
  }

  _record(song, type) {
    const w = { like: 5, complete: 3, long: 2, play: 1, skip: -2.5 }[type] || 0;
    if (!w) return;
    const artist = (song.artist || '').toLowerCase().trim();
    if (artist) {
      this.artistAffinity[artist] = (this.artistAffinity[artist] || 0) + w;
      if (song.artistId) this.artistMeta[artist] = { id: song.artistId, name: song.artist };
    }
    const lang = (song.language || '').toLowerCase().trim();
    if (lang) this.langAffinity[lang] = (this.langAffinity[lang] || 0) + w;
    if (type === 'like' || type === 'complete') this._addSeed(song, false);
    this.save();
  }

  _addSeed(song, save = true) {
    if (!song?.id) return;
    this.seedSongs = this.seedSongs.filter(s => s.id !== song.id);
    this.seedSongs.unshift({ id: song.id, name: song.name || '', artist: song.artist || '' });
    if (this.seedSongs.length > SEED_LIMIT) this.seedSongs.length = SEED_LIMIT;
    if (save) this.save();
  }

  _pushRecent(song) {
    const a = (song.artist || '').toLowerCase().trim();
    if (a) {
      this.recentArtists.push(a);
      if (this.recentArtists.length > 30) this.recentArtists.shift();
    }
    const ak = this._albumKey(song);
    if (ak !== 'unknown') {
      this.recentAlbums.push(ak);
      if (this.recentAlbums.length > 30) this.recentAlbums.shift();
    }
  }

  // ───────────────────────── profile helpers ─────────────────────────

  getTopGenres(limit = 5) {
    const genrePlays = {};
    for (const s of this.recentlyPlayed) {
      const g = s.genre || s.language || 'Other';
      genrePlays[g] = (genrePlays[g] || 0) + (this.playCount[s.id] || 1);
    }
    return Object.entries(genrePlays).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([genre, count]) => ({ genre, count }));
  }

  getTopArtists(limit = 5) {
    return Object.entries(this.artistAffinity)
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1]).slice(0, limit)
      .map(([key, count]) => ({ artist: this.artistMeta[key]?.name || key, key, count }));
  }

  getTopLanguages(limit = 2) {
    return Object.entries(this.langAffinity)
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1]).slice(0, limit).map(([lang]) => lang);
  }

  getStats() {
    const totalPlays = Object.values(this.playCount).reduce((s, c) => s + c, 0);
    const topGenres = this.getTopGenres(1);
    return {
      totalPlays, totalLikes: Object.keys(this.liked).length,
      topGenre: topGenres[0]?.genre || 'None', songsPlayed: Object.keys(this.playCount).length,
    };
  }

  getRecentlyPlayed(limit = 20) { return this.recentlyPlayed.slice(0, limit); }
  getFavorites() { return Object.values(this.liked); }

  getMostPlayed(limit = 20) {
    return Object.entries(this.playCount)
      .sort((a, b) => b[1] - a[1]).slice(0, limit)
      .map(([id, count]) => {
        const song = this.recentlyPlayed.find(s => s.id === id) || this.liked[id];
        return song ? { ...song, playCountNum: count } : null;
      }).filter(Boolean);
  }

  /**
   * Seeds = ids of songs to ask "what's similar?" about. Always includes the
   * 2 most recent liked/finished songs, then random picks from older seeds,
   * then (if still short) tracks from the user's playlists, so a freshly
   * imported Spotify playlist immediately shapes recommendations.
   */
  getSeeds(count = 4, extraSongs = []) {
    const ids = [];
    const push = (id) => { if (id && !ids.includes(id)) ids.push(id); };

    const pool = this.seedSongs.slice(0, 12);
    pool.slice(0, 2).forEach(s => push(s.id));
    shuffleInPlace(pool.slice(2)).forEach(s => { if (ids.length < count) push(s.id); });

    if (ids.length < count && extraSongs.length) {
      shuffleInPlace([...extraSongs]).forEach(s => { if (ids.length < count) push(s.id); });
    }
    if (ids.length < count) {
      this.recentlyPlayed.slice(0, 6).forEach(s => { if (ids.length < count) push(s.id); });
    }
    return ids.slice(0, count);
  }

  // ───────────────────────── ranking ─────────────────────────

  _albumKey(song) {
    return String(song.albumId || song.album || 'unknown').toLowerCase().trim();
  }

  /** Round-robin interleave by album so no album plays back-to-back. */
  interleaveByAlbum(songs) {
    const groups = new Map();
    const order = [];
    for (const s of songs) {
      const key = this._albumKey(s);
      if (!groups.has(key)) { groups.set(key, []); order.push(key); }
      groups.get(key).push(s);
    }
    const out = [];
    let i = 0;
    let remaining = true;
    while (remaining) {
      remaining = false;
      for (const key of order) {
        const g = groups.get(key);
        if (i < g.length) { out.push(g[i]); remaining = true; }
      }
      i++;
    }
    return out;
  }

  _score(song) {
    let sc = 0;
    const artist = (song.artist || '').toLowerCase().trim();
    const lang = (song.language || '').toLowerCase().trim();

    // Popularity (log scale so mega-hits don't drown everything else)
    if (song.playCount > 0) sc += Math.log10(song.playCount) * 2.2;

    // Mild freshness bonus; no penalty for older songs (people love classics).
    const y = parseInt(song.year, 10);
    if (y >= NOW_YEAR) sc += 3;
    else if (y >= NOW_YEAR - 1) sc += 2;

    // Down-rank albums just played
    if (this.recentAlbums.slice(-8).includes(this._albumKey(song))) sc -= 4;

    // Taste alignment
    sc += Math.min(this.artistAffinity[artist] || 0, 20) * 0.8;
    if (lang) {
      const total = Object.values(this.langAffinity).reduce((a, b) => a + Math.max(b, 0), 0) || 1;
      sc += (Math.max(this.langAffinity[lang] || 0, 0) / total) * 6;
    }

    sc += Math.random() * 1.5;
    return sc;
  }

  /**
   * Filter + rank a raw candidate list.
   * opts.exclude : Set of ids to drop · opts.excludeTitles : Set of cleaned titles to drop
   */
  rankAndFilter(songs, opts = {}) {
    const exclude = opts.exclude || new Set();
    const excludeTitles = opts.excludeTitles || new Set();

    const base = songs
      .filter(s => s && s.id && s.downloadUrl)
      // reject ringtones/previews (<80s) and corrupt long files (>12m)
      .filter((s) => {
        const dur = Number(s.duration) || 0;
        return dur === 0 || (dur >= 80 && dur <= 720);
      })
      .filter(s => !exclude.has(s.id))
      .filter((s) => {
        const norm = cleanTitle(s.name);
        return norm.length === 0 || !excludeTitles.has(norm);
      });

    const recent = this.recentArtists.slice(-ARTIST_WINDOW);
    const diverse = base.filter((s) => {
      const a = (s.artist || '').toLowerCase().trim();
      return !(a && recent.includes(a));
    });
    // Don't starve the list when the user's taste is concentrated on few artists.
    const pool = diverse.length >= 6 ? diverse : base;

    return pool
      .map(s => ({ s, sc: this._score(s) }))
      .sort((a, b) => b.sc - a.sc)
      .map(e => e.s);
  }

  /** Drop duplicates inside one candidate list (ID + cleaned title). */
  _dedupe(songs, seenIds = new Set(), seenTitles = new Set()) {
    const out = [];
    for (const s of songs) {
      if (!s || !s.id || !s.downloadUrl) continue;
      if (seenIds.has(s.id)) continue;
      const norm = cleanTitle(s.name);
      if (norm && seenTitles.has(norm)) continue;
      seenIds.add(s.id);
      if (norm) seenTitles.add(norm);
      out.push(s);
    }
    return out;
  }

  // ───────────────────────── candidate sources ─────────────────────────

  async _chartSongs() {
    const langs = this.getTopLanguages(2);
    const keys = langs.filter(l => CHARTS[l]);
    const key = keys.length ? keys[Math.floor(Math.random() * keys.length)] : 'mix';
    const ids = CHARTS[key];
    const cursor = this._chartCursor[key] || 0;
    this._chartCursor[key] = cursor + 1;
    const chartId = ids[cursor % ids.length];

    let songs = await SaavnAPI.getPlaylistById(chartId);
    if (songs.length === 0 && langs[0] && !CHARTS[langs[0]]) {
      // No verified chart for this language (e.g. Malayalam) — search instead.
      songs = await SaavnAPI.searchSongs(`top ${langs[0]} songs`, 25);
    }
    return songs;
  }

  async _artistSongs() {
    const top = this.getTopArtists(3).filter(a => this.artistMeta[a.key]?.id);
    if (top.length === 0) return [];
    const pick = top[Math.floor(Math.random() * top.length)];
    return SaavnAPI.getArtistTopSongs(this.artistMeta[pick.key].id, 8);
  }

  // ───────────────────────── public: feeds ─────────────────────────

  /**
   * A batch for the discovery feed. Seeds → per-track similar songs; tops up
   * with "more from artists you love", then charts. Interleaved by album.
   * Songs are remembered for the session so batches never repeat.
   */
  async getFeedBatch({ extraSeedSongs = [], size = 25 } = {}) {
    await this.init(); // make sure saved taste data is loaded first
    const localIds = new Set(this.sessionIds);
    const localTitles = new Set(this.sessionTitles);
    const collected = [];

    const take = (raw) => {
      const fresh = this._dedupe(raw, localIds, localTitles);
      collected.push(...this.rankAndFilter(fresh));
    };

    const seeds = this.getSeeds(4, extraSeedSongs);
    if (seeds.length > 0) {
      take(await SaavnAPI.getSuggestionsParallel(seeds, 15));
    }
    if (collected.length < 14) {
      const [artistRaw, chartRaw] = await Promise.all([
        this._artistSongs(),
        seeds.length ? Promise.resolve([]) : this._chartSongs(),
      ]);
      take(artistRaw);
      take(chartRaw);
    }
    if (collected.length < 10) {
      take(await this._chartSongs());
    }
    if (collected.length < 6) {
      const q = this.searchHistory[0] || 'top hits';
      take(await SaavnAPI.searchSongs(q, 25));
    }

    const batch = this.interleaveByAlbum(collected).slice(0, size);
    for (const s of batch) {
      this.sessionIds.add(s.id);
      const n = cleanTitle(s.name);
      if (n) this.sessionTitles.add(n);
    }
    return batch;
  }

  /** Back-compat: used by loadRecommendations(). */
  async getRecommendations(limit = 20, extraSeedSongs = []) {
    return this.getFeedBatch({ extraSeedSongs, size: limit });
  }

  /**
   * "What should play next?" — songs similar to the one that just played,
   * excluding anything already in the queue or recently played.
   */
  async getAutoplayBatch(track, queue = [], size = 15) {
    await this.init();
    const exclude = new Set(queue.map(s => s.id));
    const excludeTitles = new Set(queue.map(s => cleanTitle(s.name)).filter(Boolean));
    this.recentlyPlayed.slice(0, 30).forEach((s) => {
      exclude.add(s.id);
      const n = cleanTitle(s.name);
      if (n) excludeTitles.add(n);
    });
    if (track?.id) {
      exclude.add(track.id);
      const n = cleanTitle(track.name);
      if (n) excludeTitles.add(n);
    }

    // The current track is the strongest seed; add one taste seed for variety.
    const seedIds = [];
    if (track?.id) seedIds.push(track.id);
    this.getSeeds(2).forEach(id => { if (!seedIds.includes(id)) seedIds.push(id); });

    let raw = await SaavnAPI.getSuggestionsParallel(seedIds.slice(0, 3), 15);
    let ranked = this.rankAndFilter(this._dedupe(raw), { exclude, excludeTitles });

    if (ranked.length < 3 && track) {
      // Fallback for tracks without suggestions: same artist, different songs.
      const q = track.artists || track.artist || track.name;
      raw = await SaavnAPI.searchSongs(`${q} best`, 25);
      ranked = this.rankAndFilter(this._dedupe(raw), { exclude, excludeTitles });
    }
    return this.interleaveByAlbum(ranked).slice(0, size);
  }
}

export default new RecommendationEngine();
