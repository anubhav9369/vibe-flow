import React, { useRef, useState, useCallback, useEffect } from 'react';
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
  }) => {
    const isActive = index === activeIndex;
    const baseUri = item.image || item.imageSmall || '';
    const artUri = baseUri.replace('150x150', '500x500');

    const handleScreenTap = () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      togglePlay();
    };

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
    userPlaylists,
    favorites,
  } = useApp();

  const [feed, setFeed] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const flatListRef = useRef(null);
  const feedRef = useRef([]);

  useEffect(() => {
    feedRef.current = feed;
  }, [feed]);

  // MiniPlayer must remain hidden on Scrolly screen
  useFocusEffect(
    useCallback(() => {
      setIsMiniPlayerVisible(false);
      return () => setIsMiniPlayerVisible(true);
    }, [setIsMiniPlayerVisible])
  );

  // Discover fresh songs without duplicate repeats
  const loadFeed = useCallback(async () => {
    setIsLoadingFeed(true);
    const combined = [];
    const seenIds = new Set();
    const seenNames = new Set();

    const addTrack = (s) => {
      if (!s?.id || !s?.downloadUrl) return;
      const norm = (s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seenIds.has(s.id) && !seenNames.has(norm)) {
        seenIds.add(s.id);
        seenNames.add(norm);
        combined.push(s);
      }
    };

    const discoveryQueries = [
      'top songs 2025',
      'trending hits hindi english',
      'latest viral songs',
      'best bollywood',
      'popular chill songs',
    ];

    try {
      const randomQuery = discoveryQueries[Math.floor(Math.random() * discoveryQueries.length)];
      const searchPromise = SaavnAPI.searchSongs(randomQuery, 30);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 4000)
      );
      const freshTracks = await Promise.race([searchPromise, timeoutPromise]);
      (freshTracks || []).forEach(addTrack);
    } catch (e) {}

    // Add up to 3 tracks from user library if present
    (favorites || []).slice(0, 3).forEach(addTrack);
    (userPlaylists || []).forEach((p) => (p.tracks || []).slice(0, 2).forEach(addTrack));

    // Fallback if needed
    if (combined.length === 0) {
      try {
        const topHits = await SaavnAPI.searchSongs('latest hits', 25);
        topHits.forEach(addTrack);
      } catch (e) {}
    }

    // Shuffle for clean spontaneity
    for (let i = combined.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [combined[i], combined[j]] = [combined[j], combined[i]];
    }

    setFeed(combined);
    setIsLoadingFeed(false);

    if (combined.length > 0) {
      setQueue(combined, 0);
      playSong(combined[0]);
    }
  }, [favorites, userPlaylists, setQueue, playSong]);

  useEffect(() => {
    loadFeed();
  }, []);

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
          playSong(songToPlay);
        }
      }
    },
    [cardHeight, currentTrack, playSong]
  );

  const getItemLayout = useCallback(
    (_, index) => ({
      length: cardHeight,
      offset: cardHeight * index,
      index,
    }),
    [cardHeight]
  );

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
          <Text style={styles.brandTitle}>VibeFlow</Text>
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
          />
        )}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={cardHeight}
        snapToAlignment="start"
        decelerationRate="fast"
        onMomentumScrollEnd={onMomentumScrollEnd}
        getItemLayout={getItemLayout}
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
