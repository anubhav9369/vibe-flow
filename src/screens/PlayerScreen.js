import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  Image,
  PanResponder,
  Alert,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { THEME } from '../constants/theme';
import TouchableScale from '../components/TouchableScale';

const T = THEME.colors;
const { width: SCREEN_W } = Dimensions.get('window');
const ART_SIZE = Math.min(SCREEN_W * 0.82, 330);

function formatTime(ms) {
  if (!ms || ms < 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = (totalSec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function PlayerScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    playNext,
    playPrev,
    toggleShuffle,
    toggleRepeat,
    shuffle,
    repeat,
    toggleLike,
    isLiked,
    seekTo,
    queue,
    queueIndex,
    openPlaylistSelector,
  } = useApp();

  const trackWidthRef = useRef(1);
  const durationRef = useRef(0);
  const seekToRef = useRef(null);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);
  useEffect(() => {
    seekToRef.current = seekTo;
  }, [seekTo]);

  // Scrubber PanResponder
  const scrubberPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const x = evt.nativeEvent.locationX;
        const ratio = Math.max(0, Math.min(1, x / trackWidthRef.current));
        if (seekToRef.current) seekToRef.current(ratio * durationRef.current);
      },
      onPanResponderMove: (evt) => {
        const x = evt.nativeEvent.locationX;
        const ratio = Math.max(0, Math.min(1, x / trackWidthRef.current));
        if (seekToRef.current) seekToRef.current(ratio * durationRef.current);
      },
      onPanResponderRelease: (evt) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        const x = evt.nativeEvent.locationX;
        const ratio = Math.max(0, Math.min(1, x / trackWidthRef.current));
        if (seekToRef.current) seekToRef.current(ratio * durationRef.current);
      },
    })
  ).current;

  // Pull down to dismiss
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 15 && Math.abs(gs.dx) < 20,
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 80) navigation.goBack();
      },
    })
  ).current;

  // Subtle breathing scale for album cover
  const scaleAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (isPlaying) {
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(scaleAnim, {
        toValue: 0.94,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [isPlaying]);

  if (!currentTrack) return null;

  const progress = duration > 0 ? currentTime / duration : 0;
  const liked = isLiked(currentTrack.id);
  const artUri = currentTrack.image || currentTrack.imageSmall;

  const handleToggleLike = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleLike(currentTrack);
  };

  const handleShare = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({
        message: `🎵 Listening to "${currentTrack.name}" by ${
          currentTrack.artists || currentTrack.artist
        } on Vibe Flow`,
      });
    } catch (e) {}
  };

  const handleShowQueue = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const queueList =
      queue.length > 0
        ? queue
            .slice(0, 15)
            .map(
              (song, i) =>
                `${i === queueIndex ? '▶ ' : '   '}${i + 1}. ${song.name}`
            )
            .join('\n')
        : 'Queue is empty';
    Alert.alert('Current Queue', queueList, [{ text: 'Done' }]);
  };

  const onTrackLayout = (e) => {
    trackWidthRef.current = e.nativeEvent.layout.width;
  };

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      {/* Dynamic atmospheric blurred background */}
      <Image
        source={{ uri: artUri }}
        style={StyleSheet.absoluteFillObject}
        blurRadius={65}
      />
      <View style={styles.darkWash} />
      <LinearGradient
        colors={['transparent', 'rgba(0, 0, 0, 0.65)', '#000000']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      <View
        style={[
          styles.safeArea,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 },
        ]}
      >
        {/* Top Navigation Bar */}
        <View style={styles.topBar}>
          <TouchableScale onPress={() => navigation.goBack()} style={styles.iconCircle}>
            <Ionicons name="chevron-down" size={24} color="#FFF" />
          </TouchableScale>

          <View style={styles.topCenter}>
            <Text style={styles.topKicker}>NOW PLAYING</Text>
            <Text style={styles.topAlbum} numberOfLines={1}>
              {currentTrack.album || 'Vibe Flow Music'}
            </Text>
          </View>

          <TouchableScale
            onPress={() => openPlaylistSelector(currentTrack)}
            style={styles.iconCircle}
          >
            <Ionicons name="bookmark-outline" size={20} color="#FFF" />
          </TouchableScale>
        </View>

        {/* Centerpiece Modern Album Cover */}
        <View style={styles.artSection}>
          <Animated.View
            style={[
              styles.artCard,
              { transform: [{ scale: scaleAnim }] },
            ]}
          >
            <Image source={{ uri: artUri }} style={styles.artImage} />
            <LinearGradient
              colors={['rgba(255,255,255,0.1)', 'transparent', 'rgba(0,0,0,0.4)']}
              style={StyleSheet.absoluteFillObject}
            />
          </Animated.View>
        </View>

        {/* Bottom Section */}
        <View style={styles.bottomSection}>
          {/* Song Metadata Row */}
          <View style={styles.metaRow}>
            <View style={styles.metaTextWrap}>
              <Text style={styles.songTitle} numberOfLines={1}>
                {currentTrack.name}
              </Text>
              <Text style={styles.songArtist} numberOfLines={1}>
                {currentTrack.artists || currentTrack.artist}
              </Text>
            </View>

            <TouchableScale onPress={handleToggleLike} style={styles.likeBtn}>
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={28}
                color={liked ? '#EF4444' : 'rgba(255, 255, 255, 0.85)'}
              />
            </TouchableScale>
          </View>

          {/* Clean White Scrubber */}
          <View style={styles.scrubberSection}>
            <View
              style={styles.scrubberHitbox}
              onLayout={onTrackLayout}
              {...scrubberPanResponder.panHandlers}
            >
              <View style={styles.scrubberTrack}>
                <View
                  style={[styles.scrubberFill, { width: `${progress * 100}%` }]}
                />
              </View>
              <View style={[styles.scrubberThumb, { left: `${progress * 100}%` }]} />
            </View>

            <View style={styles.timeRow}>
              <Text style={styles.timeLabel}>{formatTime(currentTime)}</Text>
              <Text style={styles.timeLabel}>{formatTime(duration)}</Text>
            </View>
          </View>

          {/* Core Playback Controls */}
          <View style={styles.playbackControls}>
            <TouchableScale
              onPress={() => {
                Haptics.selectionAsync();
                toggleShuffle();
              }}
            >
              <Ionicons
                name="shuffle"
                size={24}
                color={shuffle ? '#FFFFFF' : 'rgba(255, 255, 255, 0.35)'}
              />
            </TouchableScale>

            <TouchableScale
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                playPrev();
              }}
            >
              <Ionicons name="play-skip-back" size={32} color="#FFF" />
            </TouchableScale>

            {/* Glowing Big Play Button */}
            <TouchableScale
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                togglePlay();
              }}
              scaleTo={0.92}
            >
              <View style={styles.mainPlayBtn}>
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={32}
                  color="#000"
                  style={{ marginLeft: isPlaying ? 0 : 3 }}
                />
              </View>
            </TouchableScale>

            <TouchableScale
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                playNext();
              }}
            >
              <Ionicons name="play-skip-forward" size={32} color="#FFF" />
            </TouchableScale>

            <TouchableScale
              onPress={() => {
                Haptics.selectionAsync();
                toggleRepeat();
              }}
              style={styles.repeatBtnWrap}
            >
              <Ionicons
                name="repeat"
                size={24}
                color={repeat !== 'off' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.35)'}
              />
              {repeat === 'one' && (
                <View style={styles.repeatOneBadge}>
                  <Text style={styles.repeatOneText}>1</Text>
                </View>
              )}
              {repeat !== 'off' && <View style={styles.repeatActiveDot} />}
            </TouchableScale>
          </View>

          {/* Quick Utility Row */}
          <View style={styles.utilityRow}>
            <TouchableScale onPress={handleShare} style={styles.utilityBtn}>
              <Ionicons name="share-social-outline" size={20} color="rgba(255, 255, 255, 0.6)" />
            </TouchableScale>

            <TouchableScale
              onPress={() => openPlaylistSelector(currentTrack)}
              style={styles.utilityBtn}
            >
              <Ionicons name="add" size={24} color="rgba(255, 255, 255, 0.6)" />
            </TouchableScale>

            <TouchableScale onPress={handleShowQueue} style={styles.utilityBtn}>
              <Ionicons name="list" size={20} color="rgba(255, 255, 255, 0.6)" />
            </TouchableScale>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  darkWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  topCenter: {
    alignItems: 'center',
  },
  topKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(255, 255, 255, 0.45)',
    letterSpacing: 1.5,
  },
  topAlbum: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
    marginTop: 2,
    maxWidth: 220,
  },
  artSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  artCard: {
    width: ART_SIZE,
    height: ART_SIZE,
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.8,
    shadowRadius: 28,
    elevation: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  artImage: {
    width: '100%',
    height: '100%',
  },
  bottomSection: {
    paddingHorizontal: 24,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  metaTextWrap: {
    flex: 1,
    marginRight: 16,
  },
  songTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  songArtist: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.65)',
    fontWeight: '600',
  },
  likeBtn: {
    padding: 6,
  },
  scrubberSection: {
    marginBottom: 20,
  },
  scrubberHitbox: {
    height: 30,
    justifyContent: 'center',
  },
  scrubberTrack: {
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  scrubberFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  scrubberThumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFF',
    marginLeft: -6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    shadowRadius: 4,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
    fontWeight: '600',
  },
  playbackControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    marginBottom: 22,
  },
  mainPlayBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 10,
  },
  utilityRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  utilityBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatBtnWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: 0,
    right: -4,
    backgroundColor: '#FFFFFF',
    width: 13,
    height: 13,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: {
    fontSize: 8,
    fontWeight: '900',
    color: '#000000',
  },
  repeatActiveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
    marginTop: 2,
  },
});
