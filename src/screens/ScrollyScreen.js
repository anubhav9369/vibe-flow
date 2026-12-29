import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Dimensions,
  FlatList,
  Pressable,
  ActivityIndicator,
  Platform,
  Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import TouchableScale from '../components/TouchableScale';
import SaavnAPI from '../services/SaavnAPI';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const POSTER_W = Math.min(SCREEN_W * 0.88, 380);
const POSTER_H = POSTER_W * 1.05;
const DOUBLE_TAP_MS = 280;

function formatTime(ms) {
  if (!ms || ms < 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = (totalSec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

const FeedItem = React.memo(
  ({
    item,
    index,
    activeIndex,
    isPlaying,
    togglePlay,
    currentTime,
    duration,
    openPlaylistSelector,
    seekTo,
    cardHeight,
    liked,
    onLike,
    onToggleLike,
  }) => {
    const isActive = index === activeIndex;
    const baseUri = item.image || item.imageSmall || '';
    const artUri = baseUri.replace('150x150', '500x500');

    // Single tap = play/pause, double tap = like (Instagram style).
    // The single-tap action waits a beat so a double tap doesn't also pause the song.
    const lastTapRef = useRef(0);
    const tapTimerRef = useRef(null);
    const heartAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => () => clearTimeout(tapTimerRef.current), []);

    const burstHeart = () => {
      heartAnim.setValue(0);
      Animated.sequence([
        Animated.spring(heartAnim, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
        Animated.delay(320),
        Animated.timing(heartAnim, { toValue: 2, duration: 260, useNativeDriver: true }),
      ]).start();
    };

    const handleScreenTap = () => {
      const now = Date.now();
      if (now - lastTapRef.current < DOUBLE_TAP_MS) {
        clearTimeout(tapTimerRef.current);
        lastTapRef.current = 0;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        burstHeart();
        if (!liked) onLike(item); // double-tap only ever LIKES; the heart button un-likes
        return;
      }
      lastTapRef.current = now;
      tapTimerRef.current = setTimeout(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        togglePlay();
      }, DOUBLE_TAP_MS);
    };

    const heartScale = heartAnim.interpolate({ inputRange: [0, 1, 2], outputRange: [0.2, 1, 1.25] });
    const heartOpacity = heartAnim.interpolate({
      inputRange: [0, 0.3, 1, 2],
      outputRange: [0, 1, 1, 0],
      extrapolate: 'clamp',
    });

    const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

    return (
      <Pressable
        style={[styles.card, { height: cardHeight }]}
        onPress={handleScreenTap}
      >
        {/* Cinematic Backdrop with atmospheric art blur */}
        <LinearGradient
          colors={['#000000', '#09090C', '#000000']}
          locations={[0, 0.5, 1]}
          style={StyleSheet.absoluteFillObject}
        />

        {artUri ? (
          <Image
            source={{ uri: artUri }}
            style={styles.ambientBackground}
            blurRadius={60}
          />
        ) : null}
        <View style={styles.ambientOverlay} />

        {/* Centerpiece Modern Vinyl / Poster Card */}
        <View style={styles.posterWrapper}>
          <View style={styles.artContainer}>
            <Image source={{ uri: artUri }} style={styles.centerArt} />
            <LinearGradient
              colors={['rgba(255,255,255,0.08)', 'transparent', 'rgba(0,0,0,0.55)']}
              style={StyleSheet.absoluteFillObject}
            />

            {/* Big heart that pops on double-tap */}
            <Animated.View
              pointerEvents="none"
              style={[styles.heartBurst, { opacity: heartOpacity, transform: [{ scale: heartScale }] }]}
            >
              <Ionicons name="heart" size={110} color="#FF3B5C" />
            </Animated.View>

            {/* Play/Pause Center Indicator */}
            {isActive && !isPlaying && (
              <View style={styles.centerPlayBadge} pointerEvents="none">
                <Ionicons name="play" size={44} color="#FFF" style={{ marginLeft: 4 }} />
              </View>
            )}
          </View>
        </View>

        {/* Floating Bottom Card */}
        <View style={styles.bottomCard}>
          <View style={styles.trackDetailsRow}>
            <View style={styles.textWrap}>
              <Text style={styles.trackTitle} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.trackArtist} numberOfLines={1}>
                {item.artists || item.artist || 'Unknown Artist'}
              </Text>
            </View>

            <View style={styles.actionsRow}>
              {/* Like — always visible, no need to open the Player screen */}
              <TouchableScale
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onToggleLike(item);
                }}
                style={[styles.likeBtn, liked && styles.likeBtnActive]}
              >
                <Ionicons
                  name={liked ? 'heart' : 'heart-outline'}
                  size={22}
                  color={liked ? '#FF3B5C' : '#FFF'}
                />
              </TouchableScale>

              {/* Add to Playlist Primary Action */}
              <TouchableScale
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  openPlaylistSelector(item);
                }}
                style={styles.addPlaylistBtn}
              >
                <Ionicons name="bookmark" size={20} color="#000" />
                <Text style={styles.addPlaylistText}>Save</Text>
              </TouchableScale>
            </View>
          </View>

          {/* Minimalist Scrubbable Timeline */}
          <Pressable
            style={styles.progressContainer}
            onPress={(e) => {
              if (duration > 0) {
                const clickX = e.nativeEvent.locationX;
                const totalW = SCREEN_W - 48;
                const ratio = Math.max(0, Math.min(1, clickX / totalW));
                seekTo(ratio * duration);
              }
            }}
          >
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
            </View>
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
              <Text style={styles.timeText}>{formatTime(duration)}</Text>
            </View>
          </Pressable>
        </View>
      </Pressable>
    );
  },
  (prev, next) =>
    prev.item.id === next.item.id &&
    prev.activeIndex === next.activeIndex &&
    prev.isPlaying === next.isPlaying &&
    prev.liked === next.liked &&
    prev.currentTime === next.currentTime &&
    prev.duration === next.duration
);

export default function ScrollyScreen() {
  const insets = useSafeAreaInsets();
  const TAB_BAR_HEIGHT = 60;
  const cardHeight = SCREEN_H - TAB_BAR_HEIGHT;

  const {
    currentTrack,
    isPlaying,
    togglePlay,
    playSong,
    setQueue,
    seekTo,
    currentTime,
    duration,
    setIsMiniPlayerVisible,
    openPlaylistSelector,
    fetchFeedBatch,
    addToQueue,
    queue,
    isHydrated,
    showToast,
    favorites,
    toggleLike,
    likeSong,
  } = useApp();

  const [feed, setFeed] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState(false);
  const flatListRef = useRef(null);
  const feedRef = useRef([]);
  const queueRef = useRef([]);
  const loadingMoreRef = useRef(false);
  const firstLoadRef = useRef(true);
  // Assigned during render so they are always current inside callbacks/effects
  const currentTrackRef = useRef(null);
  currentTrackRef.current = currentTrack;
  const activeIndexRef = useRef(0);
  activeIndexRef.current = activeIndex;

  const likedIds = useMemo(() => new Set((favorites || []).map((f) => f.id)), [favorites]);

  useEffect(() => {
    feedRef.current = feed;
  }, [feed]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  // MiniPlayer must remain hidden on Scrolly screen
  useFocusEffect(
    useCallback(() => {
      setIsMiniPlayerVisible(false);
      return () => setIsMiniPlayerVisible(true);
    }, [setIsMiniPlayerVisible])
  );

  // Personalised discovery feed (WaxWarp-style): songs similar to what you
  // liked / finished, from different albums, never repeating. Falls back to
  // charts for brand-new users.
  const runLoadFeed = useCallback(async () => {
    setFeedError(false);

    // First load after opening the app: if a song was saved from last time, show it on the
    // first card straight away (no waiting for the network) and leave the player exactly as
    // it was — paused, same position. Fresh songs are added behind it.
    const resumeTrack = firstLoadRef.current ? currentTrackRef.current : null;
    firstLoadRef.current = false;
    if (resumeTrack) {
      setFeed([resumeTrack]);
      setActiveIndex(0);
      setIsLoadingFeed(false);
    } else {
      setIsLoadingFeed(true);
    }

    let batch = [];
    try {
      const timeout = new Promise((resolve) => setTimeout(() => resolve([]), 10000));
      batch = await Promise.race([fetchFeedBatch(25), timeout]);
    } catch (e) {}

    if (!batch || batch.length === 0) {
      try {
        const topHits = await SaavnAPI.searchSongs('latest hits', 25);
        batch = (topHits || []).filter((s) => s?.id && s?.downloadUrl);
      } catch (e) {}
    }

    batch = batch || [];

    if (resumeTrack) {
      // No setQueue here: the restored queue stays as it was. The feed becomes the queue
      // only when the user swipes to a new card (see onMomentumScrollEnd).
      setFeed([resumeTrack, ...batch.filter((s) => s.id !== resumeTrack.id)]);
      return;
    }

    if (batch.length === 0) {
      setIsLoadingFeed(false);
      if (feedRef.current.length > 0) {
        showToast("Couldn't load songs, try again"); // keep the current feed on a failed refresh
      } else {
        setFeedError(true); // → "Couldn't load songs, tap to retry"
      }
      return;
    }

    setFeedError(false);
    setFeed(batch);
    setActiveIndex(0);
    setIsLoadingFeed(false);
    flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
    setQueue(batch, 0); // also starts playing the first song
  }, [fetchFeedBatch, setQueue, showToast]);

  // "Load more" must not run while the feed itself is (re)loading, or it could be overwritten.
  const loadFeed = useCallback(async () => {
    loadingMoreRef.current = true;
    try {
      await runLoadFeed();
    } finally {
      loadingMoreRef.current = false;
    }
  }, [runLoadFeed]);

  // Endless feed: top up when the user nears the end
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || feedRef.current.length === 0) return;
    loadingMoreRef.current = true;
    try {
      const more = await fetchFeedBatch(20);
      const existing = new Set(feedRef.current.map((s) => s.id));
      const fresh = (more || []).filter((s) => !existing.has(s.id));
      if (fresh.length > 0) {
        // Keep the player's queue in sync, but only while it is still this feed's queue
        const queueIsFeed = queueRef.current[0]?.id === feedRef.current[0]?.id;
        setFeed((prev) => [...prev, ...fresh]);
        if (queueIsFeed) fresh.forEach((s) => addToQueue(s));
      }
    } finally {
      loadingMoreRef.current = false;
    }
  }, [fetchFeedBatch, addToQueue]);

  // Wait until saved data (last song, taste profile…) has been read, then build the feed.
  useEffect(() => {
    if (isHydrated) loadFeed();
  }, [isHydrated]);

  // When the playing song changes on its own (song ended → next one), bring its card into view.
  useEffect(() => {
    if (!currentTrack) return;
    const idx = feedRef.current.findIndex((s) => s.id === currentTrack.id);
    if (idx >= 0 && idx !== activeIndexRef.current) {
      setActiveIndex(idx);
      flatListRef.current?.scrollToIndex?.({ index: idx, animated: true });
    }
  }, [currentTrack?.id]);

  // When swipe ends on a card, immediately play THAT song
  const onMomentumScrollEnd = useCallback(
    (e) => {
      const offsetY = e.nativeEvent.contentOffset.y;
      const index = Math.round(offsetY / cardHeight);
      const currentFeed = feedRef.current;
      if (index >= 0 && index < currentFeed.length) {
        setActiveIndex(index);
        const songToPlay = currentFeed[index];
        if (songToPlay && songToPlay.id !== currentTrack?.id) {
          // Swiping to a card that isn't in the player's queue (e.g. after resuming a
          // saved session) makes the feed the queue; otherwise just play that song.
          const inQueue = queueRef.current.some((s) => s.id === songToPlay.id);
          if (inQueue) playSong(songToPlay);
          else setQueue(currentFeed, index);
        }
      }
    },
    [cardHeight, currentTrack, playSong, setQueue]
  );

  const getItemLayout = useCallback(
    (_, index) => ({
      length: cardHeight,
      offset: cardHeight * index,
      index,
    }),
    [cardHeight]
  );

  if (feedError && feed.length === 0) {
    return (
      <Pressable
        style={[styles.loadingContainer, { paddingTop: insets.top }]}
        onPress={loadFeed}
      >
        <View style={styles.errorIcon}>
          <Ionicons name="cloud-offline-outline" size={34} color="#FFF" />
        </View>
        <Text style={styles.errorTitle}>Couldn't load songs, tap to retry</Text>
        <Text style={styles.errorSub}>Check your connection and try again.</Text>
        <View style={styles.retryBtn}>
          <Ionicons name="refresh" size={16} color="#000" />
          <Text style={styles.retryText}>Retry</Text>
        </View>
      </Pressable>
    );
  }

  if (isLoadingFeed && feed.length === 0) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#FFF" />
        <Text style={styles.loadingText}>Tuning your feed...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Top Floating App Branding & Refresh */}
      <View style={[styles.topBranding, { top: insets.top + 8 }]}>
        <View style={styles.brandBadge}>
          <Text style={styles.brandTitle}>Vibe Flow</Text>
          <View style={styles.liveDot} />
        </View>
        <TouchableScale onPress={loadFeed} style={styles.refreshIconBtn}>
          <Ionicons name="refresh" size={18} color="#FFF" />
        </TouchableScale>
      </View>

      <FlatList
        ref={flatListRef}
        data={feed}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <FeedItem
            item={item}
            index={index}
            activeIndex={activeIndex}
            isPlaying={isPlaying}
            togglePlay={togglePlay}
            currentTime={currentTime}
            duration={duration}
            openPlaylistSelector={openPlaylistSelector}
            seekTo={seekTo}
            cardHeight={cardHeight}
            liked={likedIds.has(item.id)}
            onLike={likeSong}
            onToggleLike={toggleLike}
          />
        )}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={cardHeight}
        snapToAlignment="start"
        decelerationRate="fast"
        onMomentumScrollEnd={onMomentumScrollEnd}
        getItemLayout={getItemLayout}
        onEndReached={loadMore}
        onEndReachedThreshold={3}
        initialNumToRender={2}
        maxToRenderPerBatch={3}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 14,
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  topBranding: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: -0.5,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginLeft: 6,
  },
  refreshIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  card: {
    width: SCREEN_W,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  ambientBackground: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.35,
    transform: [{ scale: 1.4 }],
  },
  ambientOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  posterWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 40,
    paddingBottom: 80,
  },
  artContainer: {
    width: POSTER_W,
    height: POSTER_H,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.85,
    shadowRadius: 30,
    elevation: 25,
    backgroundColor: '#141418',
  },
  centerArt: {
    width: '100%',
    height: '100%',
  },
  centerPlayBadge: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomCard: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(18, 18, 22, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.7,
    shadowRadius: 18,
    elevation: 12,
  },
  trackDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  textWrap: {
    flex: 1,
    marginRight: 14,
  },
  trackTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: -0.4,
    marginBottom: 3,
  },
  trackArtist: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
    fontWeight: '600',
  },
  heartBurst: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  likeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  likeBtnActive: {
    backgroundColor: 'rgba(255, 59, 92, 0.16)',
    borderColor: 'rgba(255, 59, 92, 0.45)',
  },
  errorIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  errorTitle: { color: '#FFF', fontSize: 18, fontWeight: '800', textAlign: 'center', paddingHorizontal: 36 },
  errorSub: { color: 'rgba(255,255,255,0.5)', fontSize: 13, marginTop: 6, textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
    backgroundColor: '#FFF',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 16,
  },
  retryText: { color: '#000', fontWeight: '800', fontSize: 13 },
  addPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  addPlaylistText: {
    color: '#000',
    fontWeight: '800',
    fontSize: 12,
  },
  progressContainer: {
    width: '100%',
    paddingVertical: 2,
  },
  progressBarBg: {
    height: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 1.5,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 1.5,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeText: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.45)',
    fontWeight: '600',
  },
});
