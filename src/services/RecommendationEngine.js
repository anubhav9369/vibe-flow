import AsyncStorage from '@react-native-async-storage/async-storage';
import SaavnAPI from './SaavnAPI';

const STORAGE_KEY = 'vibeflow_rec_data';

class RecommendationEngine {
  constructor() {
    this.playCount = {};
    this.liked = {};
    this.recentlyPlayed = [];
    this.searchHistory = [];
    this._initialized = false;
  }

  async init() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        this.playCount = d.playCount || {};
        this.liked = d.liked || {};
        this.recentlyPlayed = d.recentlyPlayed || [];
        this.searchHistory = d.searchHistory || [];
      }
      this._initialized = true;
    } catch (e) { this._initialized = true; }
  }

  async save() {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
        playCount: this.playCount, liked: this.liked,
        recentlyPlayed: this.recentlyPlayed, searchHistory: this.searchHistory,
      }));
    } catch (e) { /* silent */ }
  }

  addPlay(song) {
    if (!song?.id) return;
    this.playCount[song.id] = (this.playCount[song.id] || 0) + 1;
    this.recentlyPlayed = this.recentlyPlayed.filter(s => s.id !== song.id);
    this.recentlyPlayed.unshift({
      id: song.id, name: song.name, artist: song.artist, artists: song.artists,
      album: song.album, image: song.image, imageSmall: song.imageSmall,
      downloadUrl: song.downloadUrl, duration: song.duration, language: song.language,
      genre: song.genre, timestamp: Date.now(),
    });
    if (this.recentlyPlayed.length > 100) this.recentlyPlayed = this.recentlyPlayed.slice(0, 100);
    this.save();
  }

  toggleLike(song) {
    if (!song?.id) return false;
    if (this.liked[song.id]) {
      delete this.liked[song.id];
      this.save();
      return false;
    } else {
      this.liked[song.id] = {
        id: song.id, name: song.name, artist: song.artist, artists: song.artists,
        album: song.album, image: song.image, imageSmall: song.imageSmall,
        downloadUrl: song.downloadUrl, duration: song.duration, language: song.language, genre: song.genre,
      };
      this.save();
      return true;
    }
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

  getTopGenres(limit = 5) {
    const genrePlays = {};
    for (const s of this.recentlyPlayed) {
      const g = s.genre || s.language || 'Other';
      genrePlays[g] = (genrePlays[g] || 0) + (this.playCount[s.id] || 1);
    }
    return Object.entries(genrePlays).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([genre, count]) => ({ genre, count }));
  }

  getTopArtists(limit = 5) {
    const artistPlays = {};
    for (const s of this.recentlyPlayed) {
      if (!s.artist) continue;
      artistPlays[s.artist] = (artistPlays[s.artist] || 0) + (this.playCount[s.id] || 1);
    }
    return Object.entries(artistPlays).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([artist, count]) => ({ artist, count }));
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

  async getRecommendations(limit = 20) {
    const topArtists = this.getTopArtists(3).map(a => a.artist);
    const topGenres = this.getTopGenres(3).map(g => g.genre);
    const recentSearches = this.searchHistory.slice(0, 3);

    const queries = [];
    topArtists.forEach(a => queries.push(`${a} latest songs`));
    topGenres.forEach(g => queries.push(`best ${g} songs 2025`));
    recentSearches.forEach(q => queries.push(q));
    if (queries.length === 0) queries.push('trending hindi songs', 'top bollywood hits', 'latest english songs');

    const allSongs = [];
    const seenIds = new Set();
    const seenNames = new Set(); // Prevent same song from different albums
    const recentIds = new Set(this.recentlyPlayed.map(s => s.id));
    const likedIds = new Set(Object.keys(this.liked));

    for (const q of queries.slice(0, 5)) {
      try {
        const songs = await SaavnAPI.searchSongs(q, 10);
        for (const s of songs) {
          const normName = (s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!seenIds.has(s.id) && !seenNames.has(normName)) {
            seenIds.add(s.id);
            seenNames.add(normName);
            allSongs.push(s);
          }
        }
      } catch (e) { /* skip */ }
    }

    const scored = allSongs.map(song => {
      let score = 0;
      const topGenreNames = topGenres.map(g => g.toLowerCase());
      if (topGenreNames.includes((song.genre || '').toLowerCase())) score += 30;
      if (topArtists.some(a => (song.artists || '').toLowerCase().includes(a.toLowerCase()))) score += 20;
      const preferredLangs = this.recentlyPlayed.slice(0, 10).map(s => s.language).filter(Boolean);
      if (preferredLangs.includes(song.language)) score += 15;
      if (song.playCount > 10000000) score += 10;
      else if (song.playCount > 1000000) score += 7;
      else if (song.playCount > 100000) score += 4;
      score += Math.random() * 5;
      // Heavily penalize songs the user already played or liked — recommend SIMILAR, not SAME
      if (recentIds.has(song.id) || likedIds.has(song.id)) score -= 50;
      return { ...song, score: Math.max(0, Math.round(score)) };
    });

    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

export default new RecommendationEngine();
