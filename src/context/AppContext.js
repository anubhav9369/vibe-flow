import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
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
const PLAYBACK_STORAGE_KEY = 'vibeflow_playback_state';
const IS_EXPO_GO = Constants.appOwnership === 'expo' || !MediaControl;

// A track that hasn't loaded after this long is treated as a dead link.
const LOAD_TIMEOUT_MS = 10000;
// After this many dead songs in a row we stop instead of skipping forever (offline, etc).
const MAX_CONSECUTIVE_FAILS = 3;
// Saved queue window around the current song (keeps storage small).
const SAVE_BEFORE = 10;
const SAVE_AFTER = 90;

// Fisher–Yates. Returns a NEW array, never picks the same song twice.
const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// expo-audio is synchronous on native, while its web implementation can return
// a promise that rejects when a browser blocks playback. The watchdog already
// handles a track that did not start, so prevent that web-only rejection from
// becoming an unhandled promise error.
const settlePlayerCall = (result) => {
  if (result && typeof result.catch === 'function') result.catch(() => {});
  return result;
};

const slimSong = (s) => ({
  id: s.id, name: s.name, artist: s.artist, artists: s.artists,
  artistId: s.artistId, album: s.album, albumId: s.albumId,
  image: s.image, imageSmall: s.imageSmall, downloadUrl: s.downloadUrl,
  duration: s.duration, language: s.language, genre: s.genre, year: s.year,
});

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
  const [searchError, setSearchError] = useState(false);
  const [lastSearchedQuery, setLastSearchedQuery] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [hasMoreSearch, setHasMoreSearch] = useState(true);
  const [isMiniPlayerVisible, setIsMiniPlayerVisible] = useState(true);
  const [isHydrated, setIsHydrated] = useState(false);
  const [toast, setToast] = useState(null);

  // Global Playlist System State
  const [userPlaylists, setUserPlaylists] = useState([]);
  const [playlistModalSong, setPlaylistModalSong] = useState(null);

  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const queueRef = useRef([]);
  const originalQueueRef = useRef([]); // un-shuffled order, so turning shuffle off restores it
  const queueIndexRef = useRef(-1);
  const repeatRef = useRef('off');
  const shuffleRef = useRef(false);
  const volumeRef = useRef(1.0);
  const currentTrackRef = useRef(null);
  const isPlayingNextRef = useRef(false); // Prevent double-trigger of track end
  const playNextRef = useRef(() => {});
  const playPrevRef = useRef(() => {});
  const resumeSongRef = useRef(() => {});
  const handleTrackEndRef = useRef(() => {});
  const handleFailureRef = useRef(() => {});
  const watchdogRef = useRef(null);       // "did this song load?" timer
  const failCountRef = useRef(0);         // consecutive songs that failed to play
  const retriedRef = useRef(new Set());   // song ids already retried with a fresh link
  const networkDownRef = useRef(false);   // last link-refresh couldn't reach the server
  const pendingSeekRef = useRef(null);    // seconds to jump to once the track has loaded
  const hydratedRef = useRef(false);
  const searchReqRef = useRef(0);         // ignore out-of-order search responses
  const lastQueryRef = useRef('');

  // Derived state from player status
  const [timeState, setTimeState] = useState(0);
  const duration = status.duration * 1000 || 0;

  // While the browser loads audio for a newly sought position, expo-audio on web
  // briefly reports playing=false (its check needs readyState > 2) even though
  // playback was never paused. Hold the "playing" state through that gap so the
  // UI does not flash paused/playing and the time polling keeps running.
  const [seekHold, setSeekHold] = useState(false);
  const seekHoldRef = useRef({ active: false, sawDrop: false, minTimer: null, maxTimer: null });
  const isPlaying = status.playing || seekHold;

  const releaseSeekHold = () => {
    const hold = seekHoldRef.current;
    clearTimeout(hold.minTimer);
    clearTimeout(hold.maxTimer);
    hold.active = false;
    hold.sawDrop = false;
    setSeekHold(false);
  };

  const beginSeekHold = () => {
    const hold = seekHoldRef.current;
    clearTimeout(hold.minTimer);
    clearTimeout(hold.maxTimer);
    hold.active = true;
    hold.sawDrop = false;
    setSeekHold(true);
    // No drop ever reported: the seek was instant, so stop holding shortly after.
    hold.minTimer = setTimeout(() => { if (!hold.sawDrop) releaseSeekHold(); }, 1200);
    // Never hold longer than this, even if the audio genuinely stalls.
    hold.maxTimer = setTimeout(releaseSeekHold, 5000);
  };

  useEffect(() => {
    const hold = seekHoldRef.current;
    if (!hold.active) return;
    if (!status.playing) hold.sawDrop = true;
    else if (hold.sawDrop) releaseSeekHold(); // buffered and playing again
  }, [status.playing]);

  useEffect(() => () => {
    clearTimeout(seekHoldRef.current.minTimer);
    clearTimeout(seekHoldRef.current.maxTimer);
  }, []);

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
  useEffect(() => { volumeRef.current = volume; }, [volume]);

  // ───────────────────────── toast ─────────────────────────
  const showToast = useCallback((message, ms = 2600) => {
    setToast({ id: Date.now() + Math.random(), message, ms });
  }, []);

  // ───────────────────────── startup: audio mode + notification controls ─────────────────────────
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
    })();

    // Cleanup on unmount
    return () => {
      if (!IS_EXPO_GO) {
        MediaControl.disableMediaControls().catch(() => {});
      }
    };
  }, []);

  // ───────────────────────── startup: load everything that was saved ─────────────────────────
  useEffect(() => {
    (async () => {
      try {
        await RecommendationEngine.init();
        setRecentlyPlayed(RecommendationEngine.getRecentlyPlayed());
        setFavorites(RecommendationEngine.getFavorites());
      } catch (e) { /* silent */ }
      try {
        const savedPlaylists = await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY);
        if (savedPlaylists) setUserPlaylists(JSON.parse(savedPlaylists));
      } catch (e) { /* silent */ }
      try {
        await restorePlayback();
      } catch (e) { /* a corrupt save must never block the app */ }
      hydratedRef.current = true;
      setIsHydrated(true);
    })();
  }, []);

  // Put the last song + queue back exactly as the user left them — paused, at the saved position.
  const restorePlayback = async () => {
    const raw = await AsyncStorage.getItem(PLAYBACK_STORAGE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (!d?.track?.id || !d.track.downloadUrl) return;

    const q = Array.isArray(d.queue) ? d.queue.filter((s) => s?.id) : [];
    let idx = Number.isInteger(d.queueIndex) ? d.queueIndex : -1;
    if (q[idx]?.id !== d.track.id) idx = q.findIndex((s) => s.id === d.track.id);

    const shuffleOn = !!d.shuffle;
    let original = q;
    if (shuffleOn && Array.isArray(d.originalIds)) {
      const byId = new Map(q.map((s) => [s.id, s]));
      const o = d.originalIds.map((id) => byId.get(id)).filter(Boolean);
      if (o.length) original = o;
    }
    const rep = ['off', 'all', 'one'].includes(d.repeat) ? d.repeat : 'off';

    queueRef.current = q;
    originalQueueRef.current = original;
    queueIndexRef.current = idx;
    shuffleRef.current = shuffleOn;
    repeatRef.current = rep;
    currentTrackRef.current = d.track;
    setQueueState(q);
    setQueueIndex(idx);
    setShuffle(shuffleOn);
    setRepeat(rep);
    setCurrentTrack(d.track);

    // Load it into the player (no autoplay, no watchdog, not counted as a new play).
    const pos = Number(d.position) || 0;
    pendingSeekRef.current = pos > 1 ? pos : null;
    try {
      player.replace(d.track.downloadUrl);
      player.volume = volumeRef.current;
      player.pause();
    } catch (e) { /* the first Play press will retry the load */ }
    updateNotification(d.track, PlaybackState.PAUSED);
  };

  // Seek to the saved position as soon as the restored track has loaded.
  useEffect(() => {
    if (status.isLoaded && pendingSeekRef.current != null) {
      const pos = pendingSeekRef.current;
      pendingSeekRef.current = null;
      try {
        if (!(status.duration > 0) || pos < status.duration - 3) player.seekTo(pos);
      } catch (e) { /* ignore */ }
    }
  }, [status.isLoaded, status.duration]);

  // ───────────────────────── saving playback state ─────────────────────────
  const persistPlayback = useCallback(() => {
    if (!hydratedRef.current) return; // never overwrite the save before we've read it
    const track = currentTrackRef.current;
    if (!track) return;
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    const start = Math.max(0, idx - SAVE_BEFORE);
    const end = Math.min(q.length, Math.max(idx, 0) + SAVE_AFTER);
    const windowQ = q.slice(start, end);
    const inWindow = new Set(windowQ.map((s) => s.id));

    let position = 0;
    if (pendingSeekRef.current != null) position = pendingSeekRef.current; // not applied yet
    else {
      try { position = player.currentTime || 0; } catch (e) { /* ignore */ }
    }

    AsyncStorage.setItem(
      PLAYBACK_STORAGE_KEY,
      JSON.stringify({
        v: 1,
        track: slimSong(track),
        queue: windowQ.map(slimSong),
        queueIndex: idx >= 0 ? idx - start : -1,
        originalIds: shuffleRef.current
          ? originalQueueRef.current.map((s) => s.id).filter((id) => inWindow.has(id))
          : null,
        position,
        shuffle: shuffleRef.current,
        repeat: repeatRef.current,
        savedAt: Date.now(),
      })
    ).catch(() => {});
  }, [player]);

  // Save shortly after anything important changes…
  useEffect(() => {
    const t = setTimeout(persistPlayback, 800);
    return () => clearTimeout(t);
  }, [currentTrack, queue, queueIndex, shuffle, repeat, isPlaying, persistPlayback]);

  // …keep the position fresh while playing…
  useEffect(() => {
    if (!isPlaying) return;
    const i = setInterval(persistPlayback, 5000);
    return () => clearInterval(i);
  }, [isPlaying, persistPlayback]);

  // …and always when the app goes to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') persistPlayback();
    });
    return () => sub.remove();
  }, [persistPlayback]);

  // Listen for notification panel commands (next, prev, play, pause, seek)
  useEffect(() => {
    if (IS_EXPO_GO) return;
    const removeListener = MediaControl.addListener((event) => {
      switch (event.command) {
        case Command.PLAY: resumeSongRef.current(); break;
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

  // A song that is really playing proves the link + network are fine.
  useEffect(() => {
    if (status.playing && status.currentTime > 0) {
      failCountRef.current = 0;
      networkDownRef.current = false;
      const id = currentTrackRef.current?.id;
      if (id) retriedRef.current.delete(id);
    }
  }, [status.playing, status.currentTime]);

  // Some platforms report a load error on the status object — fail fast when they do.
  useEffect(() => {
    if (status.error && currentTrackRef.current) handleFailureRef.current(currentTrackRef.current);
  }, [status.error]);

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
      handleTrackEndRef.current();
    }
  }, [status.currentTime, status.playing, status.isLoaded, status.duration]);

  // ───────────────────────── queue helpers ─────────────────────────
  const commitQueue = (nextQueue, nextIdx) => {
    queueRef.current = nextQueue;
    queueIndexRef.current = nextIdx;
    setQueueState(nextQueue);
    setQueueIndex(nextIdx);
  };

  const replaceInQueue = (song) => {
    const swap = (list) => list.map((s) => (s.id === song.id ? song : s));
    originalQueueRef.current = swap(originalQueueRef.current);
    queueRef.current = swap(queueRef.current);
    setQueueState(queueRef.current);
  };

  const autoplayNext = async () => {
    const track = currentTrackRef.current;
    if (!track) {
      isPlayingNextRef.current = false;
      return;
    }
    try {
      setIsLoading(true);
      const q = queueRef.current;
      // Seed-based similarity (songs similar to the current track, from
      // different albums), not "<artist> best" search which clumps albums.
      const uniqueNew = await RecommendationEngine.getAutoplayBatch(track, q, 15);
      if (currentTrackRef.current?.id !== track.id) return; // user moved on while we were fetching

      if (uniqueNew.length > 0) {
        const next = [...q, ...uniqueNew];
        originalQueueRef.current = [...originalQueueRef.current, ...uniqueNew];
        commitQueue(next, q.length);
        startTrack(next[q.length], { auto: true });
      } else {
        isPlayingNextRef.current = false;
        showToast("Couldn't load more songs");
      }
    } catch (e) {
      console.warn("Autoplay error", e);
      isPlayingNextRef.current = false;
    } finally {
      setIsLoading(false);
    }
  };

  // Go to the song after `idx` (wrap on repeat-all, otherwise autoplay similar songs).
  const goNextFrom = (idx, auto) => {
    const q = queueRef.current;
    if (q.length === 0) { isPlayingNextRef.current = false; return; }
    let nextIdx = idx + 1;
    if (nextIdx >= q.length) {
      if (repeatRef.current === 'all') nextIdx = 0;
      else { autoplayNext(); return; }
    }
    queueIndexRef.current = nextIdx;
    setQueueIndex(nextIdx);
    startTrack(q[nextIdx], { auto });
  };

  const handleTrackEnd = () => {
    const track = currentTrackRef.current;
    if (repeatRef.current === 'one' && track) {
      try {
        player.seekTo(0);
        settlePlayerCall(player.play());
      } catch (e) {
        startTrack(track, { auto: true });
      }
      setTimeout(() => { isPlayingNextRef.current = false; }, 1000);
      return;
    }
    goNextFrom(queueIndexRef.current, true);
  };
  useEffect(() => { handleTrackEndRef.current = handleTrackEnd; });

  // ───────────────────────── playback ─────────────────────────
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

  // Tell the recommender how the previous song went (skip / long listen / finished)
  const reportPreviousListen = (nextSong) => {
    const prev = currentTrackRef.current;
    if (!prev || prev.id === nextSong?.id) return;
    try {
      RecommendationEngine.endPlay(prev, player.currentTime, player.duration);
    } catch (e) { /* player in transition */ }
  };

  const clearWatchdog = () => {
    if (watchdogRef.current) { clearTimeout(watchdogRef.current); watchdogRef.current = null; }
  };

  // The single place a song actually starts playing.
  //   auto     — started by the app (track end / skip), not by a user tap
  //   isRetry  — second attempt with a fresh link; don't double-count the play
  //   resumeAt — seconds to jump to once loaded
  const startTrack = (song, { auto = false, isRetry = false, resumeAt = null } = {}) => {
    clearWatchdog();
    releaseSeekHold();
    if (!song) { isPlayingNextRef.current = false; return; }
    if (!song.downloadUrl) {
      currentTrackRef.current = song;
      setCurrentTrack(song);
      handleFailure(song);
      return;
    }
    try {
      if (!isRetry) reportPreviousListen(song);
      pendingSeekRef.current = resumeAt && resumeAt > 1 ? resumeAt : null;
      currentTrackRef.current = song;
      setCurrentTrack(song);
      player.replace(song.downloadUrl);
      player.volume = volumeRef.current;
      settlePlayerCall(player.play());

      updateNotification(song, PlaybackState.PLAYING);
      if (!isRetry) {
        RecommendationEngine.addPlay(song);
        setRecentlyPlayed(RecommendationEngine.getRecentlyPlayed());
      }
      // Dead link? If it hasn't loaded in time, handleFailure() deals with it.
      watchdogRef.current = setTimeout(() => {
        let ok = false;
        try { ok = !!(player.isLoaded || player.playing || player.currentTime > 0); } catch (e) { /* ignore */ }
        if (!ok) handleFailureRef.current(song);
      }, LOAD_TIMEOUT_MS);
    } catch (e) {
      console.warn('Play error:', e);
      handleFailure(song);
      return;
    } finally {
      if (auto) setTimeout(() => { isPlayingNextRef.current = false; }, 1000);
      else isPlayingNextRef.current = false;
    }
  };

  // A song couldn't be played. First try once with a fresh link (they expire),
  // then give up on it: "Couldn't play, skipping…" and move to the next one.
  const handleFailure = async (song) => {
    clearWatchdog();
    if (!song || currentTrackRef.current?.id !== song.id) return; // user already moved on

    if (song.id && song.downloadUrl && !retriedRef.current.has(song.id) && !networkDownRef.current) {
      retriedRef.current.add(song.id);
      try {
        const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 5000));
        const found = await Promise.race([SaavnAPI.getSongById(song.id), timeout]);
        if (currentTrackRef.current?.id !== song.id) return;
        const fresh = Array.isArray(found) ? found[0] : null;
        if (!fresh) networkDownRef.current = true; // can't even reach the server — don't wait on it again
        if (fresh?.downloadUrl && fresh.downloadUrl !== song.downloadUrl) {
          const merged = { ...song, downloadUrl: fresh.downloadUrl, downloadUrls: fresh.downloadUrls || song.downloadUrls };
          replaceInQueue(merged);
          startTrack(merged, { isRetry: true, auto: true });
          return;
        }
      } catch (e) { /* fall through to skipping */ }
      if (currentTrackRef.current?.id !== song.id) return;
    }

    failCountRef.current += 1;
    if (failCountRef.current >= MAX_CONSECUTIVE_FAILS) {
      failCountRef.current = 0;
      isPlayingNextRef.current = false;
      try { player.pause(); } catch (e) {}
      showToast("Couldn't play songs. Check your connection.", 3600);
      return;
    }
    showToast("Couldn't play, skipping…");
    const q = queueRef.current;
    const at = q.findIndex((s) => s.id === song.id);
    goNextFrom(at >= 0 ? at : queueIndexRef.current, true);
  };
  useEffect(() => { handleFailureRef.current = handleFailure; });

  const playSong = (song) => {
    if (!song) return;
    failCountRef.current = 0; // a deliberate tap resets the "too many failures" counter
    // Keep the queue position in sync when the song is already in the queue
    // (e.g. swiping through the Feed), so "next" continues from the right place.
    const at = queueRef.current.findIndex((s) => s.id === song.id);
    if (at >= 0) {
      queueIndexRef.current = at;
      setQueueIndex(at);
    }
    startTrack(song, { auto: false });
  };

  const pauseSong = () => {
    releaseSeekHold();
    try { player.pause(); } catch(e) {}
    if (!IS_EXPO_GO) {
      MediaControl.updatePlaybackState(PlaybackState.PAUSED, currentTime / 1000, 0).catch(() => {});
    }
  };
  const resumeSong = () => {
    const track = currentTrackRef.current;
    // Restored from last session (or load failed): the player has nothing loaded yet → load it now.
    if (track && !status.isLoaded) {
      failCountRef.current = 0;
      startTrack(track, { resumeAt: pendingSeekRef.current ?? currentTime / 1000 });
      return;
    }
    try { settlePlayerCall(player.play()); } catch(e) {}
    if (!IS_EXPO_GO) {
      MediaControl.updatePlaybackState(PlaybackState.PLAYING, currentTime / 1000, 1.0).catch(() => {});
    }
  };
  const togglePlay = () => { isPlaying ? pauseSong() : resumeSong(); };
  useEffect(() => { resumeSongRef.current = resumeSong; });

  const playNext = () => {
    failCountRef.current = 0;
    goNextFrom(queueIndexRef.current, false);
  };

  const playPrev = () => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    if (currentTime > 3000 && currentTrack) { seekTo(0); return; }
    const prevIdx = Math.max(0, idx - 1);
    queueIndexRef.current = prevIdx;
    setQueueIndex(prevIdx);
    failCountRef.current = 0;
    startTrack(q[prevIdx], { auto: false });
  };

  // Keep refs in sync for notification listener
  useEffect(() => { playNextRef.current = playNext; });
  useEffect(() => { playPrevRef.current = playPrev; });

  const seekTo = async (ms) => {
    let total = 0;
    try { total = (player.duration || 0) * 1000; } catch (e) { total = duration; }
    let target = Math.max(0, Number(ms) || 0);
    // Stay just inside the end so a click on the far right does not skip the song.
    if (total > 0) target = Math.min(target, Math.max(0, total - 300));

    const wasPlaying = isPlaying;
    setTimeState(target); // show the new position immediately instead of waiting for the next poll
    if (wasPlaying) beginSeekHold();
    try {
      player.seekTo(target / 1000);
    } catch (e) {
      releaseSeekHold();
    }
  };

  const setVolume = async (v) => {
    setVolumeState(v);
    volumeRef.current = v;
    try { player.volume = v; } catch(e) {}
  };

  // Shuffle = shuffle the queue ONCE. "Next" then just walks the shuffled list,
  // so no song repeats until the whole queue has been played.
  // Turning it on keeps what's already been played in place and shuffles only what's coming;
  // turning it off restores the original order, with the current song as the anchor.
  const toggleShuffle = () => {
    const on = !shuffleRef.current;
    shuffleRef.current = on;
    setShuffle(on);

    const q = queueRef.current;
    if (q.length === 0) return;
    const idx = queueIndexRef.current;

    if (on) {
      originalQueueRef.current = q;
      commitQueue([...q.slice(0, idx + 1), ...shuffled(q.slice(idx + 1))], idx);
    } else {
      const original = originalQueueRef.current.length ? originalQueueRef.current : q;
      const curId = currentTrackRef.current?.id;
      const at = original.findIndex((s) => s.id === curId);
      commitQueue(original, at >= 0 ? at : idx);
    }
  };
  const toggleRepeat = () => setRepeat(p => p === 'off' ? 'all' : p === 'all' ? 'one' : 'off');

  // Replace the queue. With shuffle ON the chosen song plays first and the rest are shuffled once.
  // opts.autoplay = false loads the queue without starting playback.
  const setQueue = (songs, startIndex = 0, { autoplay = true } = {}) => {
    const list = Array.isArray(songs) ? songs : [];
    originalQueueRef.current = list;
    let nextQueue = list;
    let nextIdx = startIndex;
    if (shuffleRef.current && list.length > 1) {
      const first = list[startIndex];
      const rest = shuffled(list.filter((_, i) => i !== startIndex));
      nextQueue = first ? [first, ...rest] : rest;
      nextIdx = first ? 0 : -1;
    }
    commitQueue(nextQueue, nextIdx);
    if (autoplay && nextQueue[nextIdx]) {
      failCountRef.current = 0;
      startTrack(nextQueue[nextIdx], { auto: false });
    }
  };

  const addToQueue = (song) => {
    const next = [...queueRef.current, song];
    queueRef.current = next;
    originalQueueRef.current = [...originalQueueRef.current, song];
    setQueueState(next);
  };

  const toggleLike = (song) => {
    const liked = RecommendationEngine.toggleLike(song);
    setFavorites(RecommendationEngine.getFavorites());
    return liked;
  };

  // Like only (never un-likes) — used by double-tap in the Feed.
  const likeSong = (song) => {
    if (RecommendationEngine.isLiked(song.id)) return true;
    return toggleLike(song);
  };

  const isLiked = (songId) => RecommendationEngine.isLiked(songId);

  // ───────────────────────── search ─────────────────────────
  const search = async (query) => {
    const reqId = ++searchReqRef.current; // newer search supersedes older ones
    lastQueryRef.current = query || '';
    setSearchError(false);
    if (!query || query.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      setLastSearchedQuery('');
      return;
    }
    setIsSearching(true);
    setSearchPage(1);
    setHasMoreSearch(true);
    try {
      const results = await SaavnAPI.searchSongsStrict(query, 30, 1);
      if (reqId !== searchReqRef.current) return;
      setSearchResults(results);
      setLastSearchedQuery(query);
      if (results.length < 30) setHasMoreSearch(false);
      RecommendationEngine.addSearchQuery(query);
    } catch (e) {
      if (reqId !== searchReqRef.current) return;
      setSearchResults([]);
      setSearchError(true); // → "Couldn't load songs, tap to retry"
    } finally {
      if (reqId === searchReqRef.current) setIsSearching(false);
    }
  };

  const retrySearch = () => search(lastQueryRef.current);

  const loadMoreSearchResults = async (query) => {
    if (isSearching || !hasMoreSearch || !query || query.length < 2) return;
    const reqId = searchReqRef.current;
    setIsSearching(true);
    try {
      const nextPage = searchPage + 1;
      const results = await SaavnAPI.searchSongsStrict(query, 30, nextPage);
      if (reqId !== searchReqRef.current) return;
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
    } catch (e) {
      // Network blip while paging: keep what we have and let the user scroll again to retry.
    } finally {
      if (reqId === searchReqRef.current) setIsSearching(false);
    }
  };

  const loadTrending = async () => {
    try { const t = await SaavnAPI.getTrending(); setTrending(t); } catch (e) { /* */ }
  };

  // Tracks from the user's own playlists (incl. imported Spotify ones) act as
  // extra taste seeds for recommendations.
  const getTasteSeedSongs = () => {
    const out = [...favorites];
    userPlaylists.forEach(p => (p.tracks || []).forEach(t => out.push(t)));
    return out;
  };

  const loadRecommendations = async () => {
    try {
      const r = await RecommendationEngine.getRecommendations(20, getTasteSeedSongs());
      setRecommendations(r);
    } catch (e) { /* */ }
  };

  // Next batch for the discovery feed (similar-to-your-taste, no repeats)
  const fetchFeedBatch = async (size = 25) => {
    try {
      return await RecommendationEngine.getFeedBatch({ extraSeedSongs: getTasteSeedSongs(), size });
    } catch (e) { return []; }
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

  // Create a playlist that already contains tracks (used by Spotify import).
  const importPlaylist = (name, tracks) => {
    const trimmed = (name || '').trim() || 'Imported Playlist';
    const newId = `custom_${Date.now()}`;
    const seen = new Set();
    const unique = (tracks || []).filter(t => t?.id && !seen.has(t.id) && seen.add(t.id));
    const newPlaylist = { id: newId, name: trimmed, tracks: unique, isCustom: true, importedFrom: 'spotify' };
    setUserPlaylists(prev => {
      const next = [...prev, newPlaylist];
      AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    return newPlaylist;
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
    searchError, retrySearch, lastSearchedQuery, isHydrated, toast, showToast, likeSong,
    playSong, pauseSong, resumeSong, togglePlay, playNext, playPrev,
    seekTo, setVolume, toggleShuffle, toggleRepeat, setQueue, addToQueue,
    toggleLike, isLiked, search, hasMoreSearch, loadMoreSearchResults, loadTrending, loadRecommendations,
    userPlaylists, playlistModalSong, openPlaylistSelector, closePlaylistSelector,
    createPlaylist, deletePlaylist, renamePlaylist, removeSongFromPlaylist, toggleSongInPlaylist,
    importPlaylist, fetchFeedBatch,
    setRecentlyPlayed, setFavorites, setIsMiniPlayerVisible,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => { const ctx = useContext(AppContext); if (!ctx) throw new Error('useApp must be used within AppProvider'); return ctx; };
