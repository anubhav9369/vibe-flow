import React, { useRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { WEB_THEME } from '../constants/webTheme';
import useResponsive from '../hooks/useResponsive';
import TouchableScale from './TouchableScale';

const C = WEB_THEME.colors;

function stop(event) {
  event?.stopPropagation?.();
}

export default function MiniPlayer({ onPress }) {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    currentTime,
    duration,
    playNext,
    playPrev,
    volume,
    setVolume,
    seekTo,
  } = useApp();
  const { isDesktop } = useResponsive();
  const progressWidth = useRef(1);
  const volumeWidth = useRef(1);

  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  const seekFromEvent = (event) => {
    stop(event);
    if (!duration) return;
    const x = event.nativeEvent?.locationX || 0;
    seekTo((x / progressWidth.current) * duration);
  };

  const volumeFromEvent = (event) => {
    stop(event);
    const x = event.nativeEvent?.locationX || 0;
    setVolume(Math.max(0, Math.min(1, x / volumeWidth.current)));
  };

  return (
    <TouchableScale
      accessibilityLabel="Open full player"
      allowNestedControls
      style={styles.shell}
      onPress={onPress}
      scaleTo={0.992}
      activeOpacity={0.96}
    >
      <View style={styles.content}>
        <Image
          source={{ uri: currentTrack.imageSmall || currentTrack.image }}
          style={[styles.art, !isDesktop && styles.artMobile]}
        />

        <View style={styles.info}>
          <Text style={styles.eyebrow}>NOW PLAYING</Text>
          <Text style={styles.title} numberOfLines={1}>{currentTrack.name}</Text>
          <Text style={styles.artist} numberOfLines={1}>
            {currentTrack.artists || currentTrack.artist || 'Unknown artist'}
          </Text>
        </View>

        <View style={styles.controls}>
          {isDesktop && (
            <TouchableScale
              accessibilityLabel="Previous song"
              style={styles.controlButton}
              onPress={(event) => { stop(event); playPrev(); }}
            >
              <Ionicons name="play-skip-back" size={18} color={C.inkSoft} />
            </TouchableScale>
          )}

          <TouchableScale
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            style={styles.playButton}
            scaleTo={0.92}
            onPress={(event) => { stop(event); togglePlay(); }}
          >
            <Ionicons name={isPlaying ? 'pause' : 'play'} size={21} color={C.paper} style={{ marginLeft: isPlaying ? 0 : 2 }} />
          </TouchableScale>

          <TouchableScale
            accessibilityLabel="Next song"
            style={styles.controlButton}
            onPress={(event) => { stop(event); playNext(); }}
          >
            <Ionicons name="play-skip-forward" size={18} color={C.inkSoft} />
          </TouchableScale>
        </View>

        {isDesktop && (
          <View style={styles.volumeWrap}>
            <Ionicons name={volume === 0 ? 'volume-mute-outline' : 'volume-low-outline'} size={18} color={C.muted} />
            <Pressable
              accessibilityRole="adjustable"
              style={styles.volumeHitbox}
              onLayout={(e) => { volumeWidth.current = e.nativeEvent.layout.width; }}
              onPress={volumeFromEvent}
            >
              <View style={styles.volumeTrack}>
                <View style={[styles.volumeFill, { width: `${volume * 100}%` }]} />
              </View>
            </Pressable>
            <Ionicons name="volume-high-outline" size={18} color={C.muted} />
          </View>
        )}

        <TouchableScale
          accessibilityLabel="Open full player"
          style={styles.openButton}
          onPress={(event) => { stop(event); onPress?.(); }}
        >
          <Ionicons name="expand-outline" size={18} color={C.inkSoft} />
        </TouchableScale>
      </View>

      <Pressable
        accessibilityRole="adjustable"
        style={styles.progressHitbox}
        onLayout={(e) => { progressWidth.current = e.nativeEvent.layout.width; }}
        onPress={seekFromEvent}
      >
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>
      </Pressable>
    </TouchableScale>
  );
}

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    maxWidth: 1050,
    backgroundColor: 'rgba(255, 253, 248, 0.97)',
    borderWidth: 1,
    borderColor: C.lineStrong,
    borderRadius: 19,
    overflow: 'hidden',
    ...WEB_THEME.shadow,
  },
  content: { minHeight: 70, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 9 },
  art: { width: 51, height: 51, borderRadius: 12, backgroundColor: C.paperWarm },
  artMobile: { width: 44, height: 44, borderRadius: 10 },
  info: { flex: 1, minWidth: 0, marginLeft: 13, marginRight: 12 },
  eyebrow: { color: C.accent, fontSize: 8, fontWeight: '900', letterSpacing: 1.4, marginBottom: 2 },
  title: { color: C.ink, fontSize: 14, fontWeight: '850', letterSpacing: -0.2 },
  artist: { color: C.muted, fontSize: 11, marginTop: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  controlButton: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  playButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  volumeWrap: { flexDirection: 'row', alignItems: 'center', width: 150, marginLeft: 22, gap: 7 },
  volumeHitbox: { flex: 1, height: 26, justifyContent: 'center', cursor: 'pointer' },
  volumeTrack: { height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden' },
  volumeFill: { height: '100%', borderRadius: 2, backgroundColor: C.accent },
  openButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  progressHitbox: { height: 7, justifyContent: 'flex-end', cursor: 'pointer' },
  progressTrack: { height: 3, backgroundColor: C.line },
  progressFill: { height: '100%', backgroundColor: C.accent, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
});
