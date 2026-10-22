import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import RecommendationEngine from '../services/RecommendationEngine';
import SaavnAPI from '../services/SaavnAPI';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

let MediaControl = null;
let PlaybackState = { NONE: 0, STOPPED: 1, PLAYING: 2, PAUSED: 3, BUFFERING: 4 };
let Command = {};

try {
  const mc = require('expo-media-control');
  MediaControl = mc.MediaControl || mc.default;
  if (mc.PlaybackState) PlaybackState = mc.PlaybackState;
  if (mc.Command) Command = mc.Command;
} catch (e) {
  // Not supported in Expo Go or native module not found
}

const AppContext = createContext(null);
const PLAYLISTS_STORAGE_KEY = 'vibeflow_user_playlists';
const IS_EXPO_GO = Constants.appOwnership === 'expo' || !MediaControl;

export function AppProvider({ children }) {
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [queue, setQueueState] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('off');
  const [volume, setVolumeState] = useState(1.0);
  const [trending, setTrending] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchPage, setSearchPage] = useState(1);
  const [hasMoreSearch, setHasMoreSearch] = useState(true);
  const [isMiniPlayerVisible, setIsMiniPlayerVisible] = useState(true);

  // Global Playlist System State
  const [userPlaylists, setUserPlaylists] = useState([]);
  const [playlistModalSong, setPlaylistModalSong] = useState(null);

  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const queueRef = useRef([]);
  const queueIndexRef = useRef(-1);
  const repeatRef = useRef('off');
  const shuffleRef = useRef(false);
  const currentTrackRef = useRef(null);
  const isPlayingNextRef = useRef(false); // Prevent double-trigger of track end
  const playNextRef = useRef(() => {});
  const playPrevRef = useRef(() => {});

  // Derived state from player status
  const [timeState, setTimeState] = useState(0);
  const duration = status.duration * 1000 || 0;
  const isPlaying = status.playing;

  // Polling interval for current time
  useEffect(() => {
    let interval;
    if (isPlaying) {
      interval = setInterval(() => {
        try {
          setTimeState((player.currentTime * 1000) || 0);
        } catch (e) { /* player might be in transition */ }
      }, 500);
    } else {
      try {
        setTimeState((player.currentTime * 1000) || 0);
      } catch (e) { /* ignore */ }
    }
    return () => clearInterval(interval);
  }, [isPlaying, player]);

  const currentTime = timeState;

  // Keep all refs in sync and configure native player loop
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { queueIndexRef.current = queueIndex; }, [queueIndex]);
  useEffect(() => {
    repeatRef.current = repeat;
    try {
      if (player) {
        player.loop = repeat === 'one';
      }
    } catch (e) {}
  }, [repeat, player]);
  useEffect(() => { shuffleRef.current = shuffle; }, [shuffle]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);

  useEffect(() => {
    (async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: !IS_EXPO_GO,
          interruptionMode: 'doNotMix',
        });
      } catch (e) { console.warn('AudioMode err:', e); }

      // Initialize expo-media-control for notification panel (only in dev/prod builds)
      if (!IS_EXPO_GO) {
        try {
          await MediaControl.enableMediaControls({
            capabilities: [
              Command.PLAY, Command.PAUSE, Command.NEXT_TRACK,
              Command.PREVIOUS_TRACK, Command.SEEK, Command.STOP,
            ],
            compactCapabilities: [Command.PLAY, Command.PAUSE, Command.NEXT_TRACK],
            notification: {
              color: '#0F969C',  // Match VibeFlow teal accent
              showWhenClosed: true,
            },
          });
        } catch (e) { console.warn('MediaControl init err:', e); }
      }

      await RecommendationEngine.init();
      setRecentlyPlayed(RecommendationEngine.getRecentlyPlayed());
      setFavorites(RecommendationEngine.getFavorites());
      try {
        const savedPlaylists = await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY);
        if (savedPlaylists) setUserPlaylists(JSON.parse(savedPlaylists));
      } catch (e) { /* silent */ }
    })();

    // Cleanup on unmount
    return () => {
      if (!IS_EXPO_GO) {
        MediaControl.disableMediaControls().catch(() => {});
      }
    };
  }, []);

  // Listen for notification panel commands (next, prev, play, pause, seek)
  useEffect(() => {
    if (IS_EXPO_GO) return;
    const removeListener = MediaControl.addListener((event) => {
      switch (event.command) {
        case Command.PLAY: try { player.play(); } catch(e) {} break;
        case Command.PAUSE: try { player.pause(); } catch(e) {} break;
        case Command.NEXT_TRACK: playNextRef.current(); break;
        case Command.PREVIOUS_TRACK: playPrevRef.current(); break;
        case Command.SEEK:
          if (event.data?.position != null) {
            try { player.seekTo(event.data.position); } catch(e) {}
          }
          break;
        case Command.STOP:
          try { player.pause(); } catch(e) {}
          break;
      }
    });
    return removeListener;
  }, [player]);

  // Sync seek bar position to notification every 2 seconds
  useEffect(() => {
    if (IS_EXPO_GO || !isPlaying) return;
    const syncInterval = setInterval(() => {
      if (currentTime > 0) {
        MediaControl.updatePlaybackState(PlaybackState.PLAYING, currentTime / 1000, 1.0).catch(() => {});
      }
    }, 2000);
    return () => clearInterval(syncInterval);
  }, [isPlaying, currentTime]);

  useEffect(() => {
    if (userPlaylists.length > 0) {
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(userPlaylists)).catch(() => {});
    }
  }, [userPlaylists]);

  // Handle track ending — uses ONLY refs to avoid stale closures
  useEffect(() => {
    if (
      status.isLoaded &&
      !status.playing &&
      status.currentTime > 0 &&
      status.duration > 0 &&
      Math.abs(status.currentTime - status.duration) < 0.5 &&
      !isPlayingNextRef.current
    ) {
      isPlayingNextRef.current = true;
      handleTrackEnd();
    }
  }, [status.currentTime, status.playing, status.isLoaded, status.duration]);

  const autoplayNext = async () => {
    const track = currentTrackRef.current;
    if (!track) {
      isPlayingNextRef.current = false;
      return;
    }
    try {
      setIsLoading(true);
      const seedQuery = track.artists || track.artist || track.name;
      // Fetch recommended songs based on the current track's artist
      const newSongs = await SaavnAPI.searchSongs(`${seedQuery} best`, 15);
      const q = queueRef.current;
      
      // Filter out songs we've already queued AND the current track to prevent exact repeats
      const queuedIds = new Set(q.map(s => s.id));
      const queuedNames = new Set(q.map(s => (s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
      const currentName = (track.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const uniqueNew = newSongs.filter(s => {
        const normName = (s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return !queuedIds.has(s.id) && !queuedNames.has(normName) && normName !== currentName;
      });
      
      if (uniqueNew.length > 0) {
        const nextSong = uniqueNew[0];
        setQueue([...q, ...uniqueNew]);
        setQueueIndex(q.length);
        playSongInternal(nextSong);
      } else {
        isPlayingNextRef.current = false;
      }
    } catch (e) {
      console.warn("Autoplay error", e);
      isPlayingNextRef.current = false;
    }
  };

  const handleTrackEnd = useCallback(() => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    const rep = repeatRef.current;
    const shuf = shuffleRef.current;
    const track = currentTrackRef.current;

    if (rep === 'one' && track) {
      try {
        player.seekTo(0);
        player.play();
      } catch (e) {
        if (track) playSongInternal(track);
      }
      setTimeout(() => { isPlayingNextRef.current = false; }, 1000);
      return;
    }

    if (idx < q.length - 1) {
      const nextIdx = shuf ? Math.floor(Math.random() * q.length) : idx + 1;
      setQueueIndex(nextIdx);
      playSongInternal(q[nextIdx]);
    } else if (rep === 'all' && q.length > 0) {
      const nextIdx = shuf ? Math.floor(Math.random() * q.length) : 0;
      setQueueIndex(nextIdx);
      playSongInternal(q[nextIdx]);
    } else {
      // Queue finished, Autoplay similar songs instead of stopping
      autoplayNext();
    }
  }, [player]);

  // Helper: update notification panel with song metadata
  const updateNotification = async (song, state = PlaybackState.PLAYING) => {
    if (IS_EXPO_GO) return;
    try {
      const artworkUrl = (song.image || '').replace('http://', 'https://');
      await MediaControl.updateMetadata({
        title: song.name || 'Unknown',
        artist: song.artists || song.artist || 'Unknown',
        album: song.album || '',
        duration: song.duration ? Number(song.duration) : 0,
        artwork: artworkUrl ? { uri: artworkUrl } : undefined,
        color: '#0F969C',
        colorized: true,
      });
      await MediaControl.updatePlaybackState(state, 0, 1.0);
    } catch (e) { /* silent */ }
  };

  // Internal play function that doesn't depend on external state
  const playSongInternal = (song) => {
    if (!song?.downloadUrl) {
      isPlayingNextRef.current = false;
      return;
    }
    try {
      setCurrentTrack(song);
      player.replace(song.downloadUrl);
      player.volume = 1.0;
      player.play();

      updateNotification(song, PlaybackState.PLAYING);
      RecommendationEngine.addPlay(song);
      setRecentlyPlayed(RecommendationEngine.getRecentlyPlayed());
    } catch (e) {
      console.warn('Play error:', e);
    } finally {
      setTimeout(() => { isPlayingNextRef.current = false; }, 1000);
    }
  };

  const playSong = (song) => {
    if (!song?.downloadUrl) return;
    isPlayingNextRef.current = false; // Reset guard for manual play
    try {
      setCurrentTrack(song);
      player.replace(song.downloadUrl);
      player.volume = volume;
      player.play();

      updateNotification(song, PlaybackState.PLAYING);
      RecommendationEngine.addPlay(song);
      setRecentlyPlayed(RecommendationEngine.getRecentlyPlayed());
    } catch (e) {
      console.warn('Play error:', e);
    }
  };

  const pauseSong = () => {
    try { player.pause(); } catch(e) {}
    if (!IS_EXPO_GO) {
      MediaControl.updatePlaybackState(PlaybackState.PAUSED, currentTime / 1000, 0).catch(() => {});
    }
  };
  const resumeSong = () => {
    try { player.play(); } catch(e) {}
    if (!IS_EXPO_GO) {
      MediaControl.updatePlaybackState(PlaybackState.PLAYING, currentTime / 1000, 1.0).catch(() => {});
    }
  };
  const togglePlay = () => { isPlaying ? pauseSong() : resumeSong(); };

  const playNext = () => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    let nextIdx = shuffle ? Math.floor(Math.random() * q.length) : idx + 1;
    if (nextIdx >= q.length) { 
      if (repeat === 'all') {
        nextIdx = 0; 
        setQueueIndex(nextIdx);
        playSong(q[nextIdx]);
      } else {
        // Trigger Autoplay if manually skipping at end of queue
        autoplayNext();
      }
    } else {
      setQueueIndex(nextIdx);
      playSong(q[nextIdx]);
    }
  };

  const playPrev = () => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    if (currentTime > 3000 && currentTrack) { seekTo(0); return; }
    const prevIdx = Math.max(0, idx - 1);
    setQueueIndex(prevIdx);
    playSong(q[prevIdx]);
  };

  // Keep refs in sync for notification listener
  useEffect(() => { playNextRef.current = playNext; });
  useEffect(() => { playPrevRef.current = playPrev; });

  const seekTo = async (ms) => {
    try { player.seekTo(ms / 1000); } catch(e) {}
  };

  const setVolume = async (v) => {
    setVolumeState(v);
    try { player.volume = v; } catch(e) {}
  };

  const toggleShuffle = () => setShuffle(p => !p);
  const toggleRepeat = () => setRepeat(p => p === 'off' ? 'all' : p === 'all' ? 'one' : 'off');

  const setQueue = (songs, startIndex = 0) => {
    setQueueState(songs);
    setQueueIndex(startIndex);
    if (songs[startIndex]) playSong(songs[startIndex]);
  };

  const addToQueue = (song) => { setQueueState(prev => [...prev, song]); };

  const toggleLike = (song) => {
    const liked = RecommendationEngine.toggleLike(song);
    setFavorites(RecommendationEngine.getFavorites());
    return liked;
  };

  const isLiked = (songId) => RecommendationEngine.isLiked(songId);

  const search = async (query) => {
    if (!query || query.length < 2) { setSearchResults([]); return; }
    setIsSearching(true);
    setSearchPage(1);
    setHasMoreSearch(true);
    try {
      const results = await SaavnAPI.searchSongs(query, 30, 1);
      setSearchResults(results);
      if (results.length < 30) setHasMoreSearch(false);
      RecommendationEngine.addSearchQuery(query);
    } catch (e) { setSearchResults([]); }
    finally { setIsSearching(false); }
  };

  const loadMoreSearchResults = async (query) => {
    if (isSearching || !hasMoreSearch || !query || query.length < 2) return;
    setIsSearching(true);
    try {
      const nextPage = searchPage + 1;
      const results = await SaavnAPI.searchSongs(query, 30, nextPage);
      if (results.length > 0) {
        setSearchResults(prev => {
          // Prevent duplicates just in case
          const existingIds = new Set(prev.map(s => s.id));
          const uniqueResults = results.filter(s => !existingIds.has(s.id));
          return [...prev, ...uniqueResults];
        });
        setSearchPage(nextPage);
      }
      if (results.length < 30) {
        setHasMoreSearch(false);
      }
    } catch (e) {}
    finally { setIsSearching(false); }
  };

  const loadTrending = async () => {
    try { const t = await SaavnAPI.getTrending(); setTrending(t); } catch (e) { /* */ }
  };

  const loadRecommendations = async () => {
    try { const r = await RecommendationEngine.getRecommendations(); setRecommendations(r); } catch (e) { /* */ }
  };

  // --- Playlist System Methods ---
  const openPlaylistSelector = (song) => setPlaylistModalSong(song);
  const closePlaylistSelector = () => setPlaylistModalSong(null);

  const createPlaylist = (name) => {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    const newId = `custom_${Date.now()}`;
    const newPlaylist = { id: newId, name: trimmed, tracks: [], isCustom: true };
    setUserPlaylists(prev => {
      const next = [...prev, newPlaylist];
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    return newId;
  };

  const deletePlaylist = (playlistId) => {
    setUserPlaylists(prev => {
      const next = prev.filter(p => p.id !== playlistId);
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const renamePlaylist = (playlistId, newName) => {
    const trimmed = (newName || '').trim();
    if (!trimmed) return;
    setUserPlaylists(prev => {
      const next = prev.map(p => (p.id === playlistId ? { ...p, name: trimmed } : p));
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const removeSongFromPlaylist = (playlistId, songId) => {
    setUserPlaylists(prev => {
      const next = prev.map(p => {
        if (p.id !== playlistId) return p;
        return { ...p, tracks: p.tracks.filter(t => t.id !== songId) };
      });
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const toggleSongInPlaylist = (playlistId, song) => {
    setUserPlaylists(prev => {
      const next = prev.map(p => {
        if (p.id !== playlistId) return p;
        const exists = p.tracks.some(t => t.id === song.id);
        if (exists) {
          return { ...p, tracks: p.tracks.filter(t => t.id !== song.id) };
        } else {
          return { ...p, tracks: [...p.tracks, song] };
        }
      });
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const value = {
    currentTrack, isPlaying, isLoading, currentTime, duration,
    queue, queueIndex, shuffle, repeat, volume,
    trending, recommendations, recentlyPlayed, favorites, searchResults, isSearching, isMiniPlayerVisible,
    playSong, pauseSong, resumeSong, togglePlay, playNext, playPrev,
    seekTo, setVolume, toggleShuffle, toggleRepeat, setQueue, addToQueue,
    toggleLike, isLiked, search, hasMoreSearch, loadMoreSearchResults, loadTrending, loadRecommendations,
    userPlaylists, playlistModalSong, openPlaylistSelector, closePlaylistSelector,
    createPlaylist, deletePlaylist, renamePlaylist, removeSongFromPlaylist, toggleSongInPlaylist,
    setRecentlyPlayed, setFavorites, setIsMiniPlayerVisible,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => { const ctx = useContext(AppContext); if (!ctx) throw new Error('useApp must be used within AppProvider'); return ctx; };
