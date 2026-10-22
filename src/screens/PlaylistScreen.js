import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useApp } from '../context/AppContext';
import { THEME } from '../constants/theme';
import TouchableScale from '../components/TouchableScale';
import MiniPlayer from '../components/MiniPlayer';
import SaavnAPI from '../services/SaavnAPI';

const T = THEME.colors;
const { width: SW } = Dimensions.get('window');
const ART_CARD_SIZE = Math.min(SW * 0.52, 220);

export default function PlaylistScreen({ route, navigation }) {
  const { playlist } = route.params;
  const {
    playSong,
    setQueue,
    isPlaying,
    currentTrack,
    toggleLike,
    isLiked,
    openPlaylistSelector,
    removeSongFromPlaylist,
  } = useApp();

  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;

  const [tracks, setTracks] = useState(playlist.tracks || []);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const seenIdsRef = useRef(new Set((playlist.tracks || []).map((t) => t.id)));

  useEffect(() => {
    setTracks(playlist.tracks || []);
    seenIdsRef.current = new Set((playlist.tracks || []).map((t) => t.id));
  }, [playlist.tracks]);

  if (!playlist) return null;

  const isCurrentPlaylistPlaying =
    tracks.length > 0 &&
    currentTrack &&
    tracks.some((t) => t.id === currentTrack.id) &&
    isPlaying;

  const handleRemoveTrack = (trackId) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    removeSongFromPlaylist(playlist.id, trackId);
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
  };

  const handlePlayAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (tracks.length > 0) {
      setQueue(tracks, 0);
      playSong(tracks[0]);
    }
  };

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || !playlist.loadMoreQuery) return;
    setLoadingMore(true);
    try {
      const newTracks = await SaavnAPI.getHybridPlaylist(playlist.loadMoreQuery);
      const uniqueNew = newTracks.filter((t) => {
        if (seenIdsRef.current.has(t.id)) return false;
        seenIdsRef.current.add(t.id);
        return true;
      });
      if (uniqueNew.length > 0) {
        setTracks((prev) => [...prev, ...uniqueNew]);
        setPage((p) => p + 1);
      }
    } catch (e) {
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, page, playlist.loadMoreQuery]);

  const renderTrack = ({ item, index }) => {
    const active = currentTrack?.id === item.id;
    const liked = isLiked(item.id);

    return (
      <TouchableScale
        key={item.id + index}
        style={[styles.row, active && styles.rowActive]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setQueue(tracks, index);
          playSong(item);
        }}
      >
        <Image
          source={{ uri: item.imageSmall || item.image }}
          style={styles.rowImg}
        />
        <View style={styles.rowInfo}>
          <Text
            style={[styles.rowTitle, active && styles.rowTitleActive]}
            numberOfLines={1}
          >
            {item.name}
          </Text>
          <Text style={styles.rowArtist} numberOfLines={1}>
            {item.artists || item.artist}
          </Text>
        </View>

        <TouchableScale
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            toggleLike(item);
          }}
          style={{ padding: 8 }}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={22}
            color={liked ? '#EF4444' : 'rgba(255, 255, 255, 0.4)'}
          />
        </TouchableScale>

        {playlist.isCustom ? (
          <TouchableScale
            style={{ padding: 8 }}
            onPress={() => handleRemoveTrack(item.id)}
          >
            <Ionicons name="trash-outline" size={20} color="rgba(255, 59, 48, 0.75)" />
          </TouchableScale>
        ) : (
          <TouchableScale
            style={{ padding: 8 }}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              openPlaylistSelector(item);
            }}
          >
            <Ionicons name="ellipsis-horizontal" size={20} color="rgba(255, 255, 255, 0.4)" />
          </TouchableScale>
        )}
      </TouchableScale>
    );
  };

  const navBarOpacity = scrollY.interpolate({
    inputRange: [120, 200],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const firstTrackImage = tracks.length > 0 ? tracks[0].image : null;

  return (
    <View style={styles.container}>
      {/* Sticky Top Header Bar */}
      <Animated.View
        style={[
          styles.stickyNav,
          {
            paddingTop: insets.top,
            height: insets.top + 54,
            opacity: navBarOpacity,
          },
        ]}
      >
        <BlurView intensity={70} tint="dark" style={StyleSheet.absoluteFillObject} />
        <View style={styles.stickyNavBorder} />
        <Text style={styles.stickyTitle} numberOfLines={1}>
          {playlist.name}
        </Text>
      </Animated.View>

      {/* Back Button Floating on top */}
      <TouchableScale
        onPress={() => navigation.goBack()}
        style={[styles.backBtn, { top: insets.top + 8 }]}
      >
        <View style={styles.backBtnCircle}>
          <Ionicons name="chevron-back" size={24} color="#FFF" />
        </View>
      </TouchableScale>

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: 160,
        }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
          const isNearEnd =
            layoutMeasurement.height + contentOffset.y >= contentSize.height - 300;
          if (isNearEnd && playlist.loadMoreQuery) handleLoadMore();
        }}
      >
        {/* Curated Modern Center Header Artwork */}
        <View style={styles.headerHero}>
          <View style={styles.artCard}>
            {playlist.isLikedCollection ? (
              <LinearGradient
                colors={['#1F1F24', '#0A0A0C']}
                style={styles.heroGradientBox}
              >
                <Ionicons name="heart" size={68} color="#EF4444" />
              </LinearGradient>
            ) : firstTrackImage ? (
              <Image source={{ uri: firstTrackImage }} style={styles.heroArtImage} />
            ) : (
              <LinearGradient
                colors={['#18181D', '#0C0C0F']}
                style={styles.heroGradientBox}
              >
                <Ionicons name="musical-notes" size={54} color="rgba(255,255,255,0.4)" />
              </LinearGradient>
            )}
          </View>

          {/* Playlist Metadata */}
          <Text style={styles.title} numberOfLines={2}>
            {playlist.name}
          </Text>
          <Text style={styles.subtitle}>
            {playlist.desc || `${tracks.length} track${tracks.length === 1 ? '' : 's'}`}
          </Text>
        </View>

        {/* Action Bar with High-Contrast Bold Play Button */}
        <View style={styles.actionRow}>
          <View style={styles.actionLeft}>
            <Text style={styles.trackCountLabel}>
              {tracks.length} SONG{tracks.length === 1 ? '' : 'S'}
            </Text>
          </View>

          {/* Solid White Big Play Button */}
          <TouchableScale
            onPress={handlePlayAll}
            disabled={tracks.length === 0}
            style={[
              styles.playBtn,
              tracks.length === 0 && { opacity: 0.4 },
            ]}
            scaleTo={0.92}
          >
            <Ionicons
              name={isCurrentPlaylistPlaying ? 'pause' : 'play'}
              size={28}
              color="#000000"
              style={{ marginLeft: isCurrentPlaylistPlaying ? 0 : 3 }}
            />
          </TouchableScale>
        </View>

        {/* Track List */}
        <View style={styles.trackList}>
          {tracks.length > 0 ? (
            tracks.map((track, i) => renderTrack({ item: track, index: i }))
          ) : (
            <View style={styles.emptyWrap}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="musical-note-outline" size={36} color="rgba(255, 255, 255, 0.3)" />
              </View>
              <Text style={styles.emptyTitle}>This playlist is empty</Text>
              <Text style={styles.emptySubtitle}>
                Search any song and tap the bookmark icon to add it here.
              </Text>
            </View>
          )}

          {/* Load More Indicator */}
          {loadingMore && (
            <View style={styles.loadMoreWrap}>
              <ActivityIndicator color="#FFFFFF" size="small" />
              <Text style={styles.loadMoreText}>Loading more tracks...</Text>
            </View>
          )}
        </View>
      </Animated.ScrollView>

      {/* Floating MiniPlayer */}
      {currentTrack && (
        <View
          style={[
            styles.miniPlayerWrap,
            { bottom: Math.max(insets.bottom, 16) + 10 },
          ]}
        >
          <MiniPlayer onPress={() => navigation.navigate('Player')} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  stickyNav: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 15,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 60,
  },
  stickyNavBorder: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  stickyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  backBtn: {
    position: 'absolute',
    left: 16,
    zIndex: 25,
  },
  backBtnCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  headerHero: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 20,
  },
  artCard: {
    width: ART_CARD_SIZE,
    height: ART_CARD_SIZE,
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.8,
    shadowRadius: 28,
    elevation: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    marginBottom: 20,
  },
  heroArtImage: {
    width: '100%',
    height: '100%',
  },
  heroGradientBox: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.55)',
    fontWeight: '600',
    textAlign: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginBottom: 10,
  },
  actionLeft: {
    flex: 1,
  },
  trackCountLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255, 255, 255, 0.45)',
    letterSpacing: 1.5,
  },
  playBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  trackList: {
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  rowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  rowImg: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#141418',
  },
  rowInfo: {
    flex: 1,
    marginHorizontal: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 3,
  },
  rowTitleActive: {
    fontWeight: '900',
  },
  rowArtist: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.55)',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
    lineHeight: 18,
  },
  loadMoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  loadMoreText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    fontWeight: '600',
    marginLeft: 10,
  },
  miniPlayerWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 10,
  },
});
