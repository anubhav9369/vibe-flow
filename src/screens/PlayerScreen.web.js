import React, { useEffect, useRef } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../context/AppContext';
import { WEB_THEME } from '../constants/webTheme';
import useResponsive from '../hooks/useResponsive';
import TouchableScale from '../components/TouchableScale';

const C = WEB_THEME.colors;
const APP_LOGO = require('../../assets/icon.png');

function formatTime(ms) {
  if (!ms || ms < 0) return '0:00';
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export default function PlayerScreen({ navigation }) {
  const { isDesktop, isTablet, pageGutter, contentMaxWidth } = useResponsive();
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
    playSong,
    openPlaylistSelector,
    volume,
    setVolume,
    showToast,
  } = useApp();

  const progressWidthRef = useRef(1);
  const volumeWidthRef = useRef(1);
  const actionsRef = useRef({ togglePlay, playNext, playPrev });
  actionsRef.current = { togglePlay, playNext, playPrev };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKeyDown = (event) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        actionsRef.current.togglePlay();
      } else if (event.code === 'ArrowRight') {
        actionsRef.current.playNext();
      } else if (event.code === 'ArrowLeft') {
        actionsRef.current.playPrev();
      } else if (event.code === 'Escape') {
        navigation.goBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [navigation]);

  if (!currentTrack) {
    return (
      <View style={styles.emptyScreen}>
        <View style={styles.emptyIcon}><Ionicons name="musical-notes-outline" size={32} color={C.accentDark} /></View>
        <Text style={styles.emptyTitle}>Choose something to play first.</Text>
        <TouchableScale style={styles.emptyButton} onPress={() => navigation.goBack()}><Text style={styles.emptyButtonText}>Return to Vibe Flow</Text></TouchableScale>
      </View>
    );
  }

  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const liked = isLiked(currentTrack.id);
  const artUri = currentTrack.image || currentTrack.imageSmall;

  const seekFromEvent = (event) => {
    if (!duration) return;
    const x = event.nativeEvent?.locationX || 0;
    seekTo(Math.max(0, Math.min(duration, (x / progressWidthRef.current) * duration)));
  };

  const volumeFromEvent = (event) => {
    const x = event.nativeEvent?.locationX || 0;
    setVolume(Math.max(0, Math.min(1, x / volumeWidthRef.current)));
  };

  const shareTrack = async () => {
    const text = `Listening to “${currentTrack.name}” by ${currentTrack.artists || currentTrack.artist} on Vibe Flow`;
    try {
      if (navigator.share) await navigator.share({ title: currentTrack.name, text });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast('Track details copied to your clipboard.');
      }
    } catch (e) {
      // The browser throws when the user closes the share sheet. No action is needed.
    }
  };

  return (
    <View style={styles.screen}>
      <Image source={{ uri: artUri }} style={styles.ambientArt} blurRadius={70} />
      <View style={styles.ambientWash} />

      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingHorizontal: pageGutter, paddingBottom: 38 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { maxWidth: contentMaxWidth }]}>
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <Image source={APP_LOGO} style={styles.brandLogo} resizeMode="cover" />
              <View>
                <Text style={styles.brandName}>Vibe Flow</Text>
                <Text style={styles.brandMeta}>FULL PLAYER</Text>
              </View>
            </View>
            <TouchableScale style={styles.closeButton} onPress={() => navigation.goBack()}>
              <Text style={styles.closeText}>Close</Text>
              <Ionicons name="close" size={18} color={C.ink} />
            </TouchableScale>
          </View>

          <View style={[styles.playerGrid, !isDesktop && styles.playerGridStacked]}>
            <View style={[styles.nowPlayingCard, !isDesktop && styles.nowPlayingCardMobile]}>
              <View style={styles.cardTopRow}>
                <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveText}>NOW PLAYING</Text></View>
                <TouchableScale style={styles.cardIconButton} onPress={() => openPlaylistSelector(currentTrack)}>
                  <Ionicons name="bookmark-outline" size={18} color={C.paper} />
                </TouchableScale>
              </View>

              <View style={[styles.artWrap, !isTablet && styles.artWrapMobile]}>
                <Image source={{ uri: artUri }} style={styles.art} />
                <LinearGradient colors={['rgba(255,255,255,0.10)', 'transparent', 'rgba(0,0,0,0.24)']} style={StyleSheet.absoluteFillObject} />
              </View>

              <View style={styles.cardTrackInfo}>
                <View style={styles.cardTextWrap}>
                  <Text style={[styles.songTitle, !isTablet && styles.songTitleMobile]} numberOfLines={1}>{currentTrack.name}</Text>
                  <Text style={styles.songArtist} numberOfLines={1}>{currentTrack.artists || currentTrack.artist || 'Unknown artist'}</Text>
                </View>
                <TouchableScale style={[styles.likeButton, liked && styles.likeButtonActive]} onPress={() => toggleLike(currentTrack)}>
                  <Ionicons name={liked ? 'heart' : 'heart-outline'} size={23} color={liked ? '#F3A8A0' : C.paper} />
                </TouchableScale>
              </View>
            </View>

            <View style={styles.controlColumn}>
              <View style={styles.controlCard}>
                <Text style={styles.controlKicker}>LISTENING NOW</Text>
                <Text style={styles.controlTitle} numberOfLines={2}>{currentTrack.name}</Text>
                <Text style={styles.controlArtist} numberOfLines={1}>{currentTrack.artists || currentTrack.artist}</Text>
                <Text style={styles.controlAlbum} numberOfLines={1}>{currentTrack.album || 'Vibe Flow selection'}</Text>

                <View style={styles.scrubberSection}>
                  <Pressable
                    accessibilityRole="adjustable"
                    style={styles.scrubberHitbox}
                    onLayout={(event) => { progressWidthRef.current = event.nativeEvent.layout.width; }}
                    onPress={seekFromEvent}
                  >
                    <View style={styles.scrubberTrack}><View style={[styles.scrubberFill, { width: `${progress * 100}%` }]} /></View>
                    <View style={[styles.scrubberThumb, { left: `${progress * 100}%` }]} />
                  </Pressable>
                  <View style={styles.timeRow}>
                    <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
                    <Text style={styles.timeText}>{formatTime(duration)}</Text>
                  </View>
                </View>

                <View style={styles.coreControls}>
                  <TouchableScale accessibilityLabel="Shuffle" style={[styles.sideControl, shuffle && styles.sideControlActive]} onPress={toggleShuffle}>
                    <Ionicons name="shuffle" size={20} color={shuffle ? C.accentDark : C.muted} />
                  </TouchableScale>
                  <TouchableScale accessibilityLabel="Previous song" style={styles.skipControl} onPress={playPrev}>
                    <Ionicons name="play-skip-back" size={25} color={C.ink} />
                  </TouchableScale>
                  <TouchableScale accessibilityLabel={isPlaying ? 'Pause' : 'Play'} style={styles.mainPlay} onPress={togglePlay} scaleTo={0.93}>
                    <Ionicons name={isPlaying ? 'pause' : 'play'} size={31} color={C.paper} style={{ marginLeft: isPlaying ? 0 : 3 }} />
                  </TouchableScale>
                  <TouchableScale accessibilityLabel="Next song" style={styles.skipControl} onPress={playNext}>
                    <Ionicons name="play-skip-forward" size={25} color={C.ink} />
                  </TouchableScale>
                  <TouchableScale accessibilityLabel="Repeat mode" style={[styles.sideControl, repeat !== 'off' && styles.sideControlActive]} onPress={toggleRepeat}>
                    <Ionicons name={repeat === 'one' ? 'repeat' : 'repeat-outline'} size={20} color={repeat !== 'off' ? C.accentDark : C.muted} />
                    {repeat === 'one' && <Text style={styles.repeatOne}>1</Text>}
                  </TouchableScale>
                </View>

                <View style={styles.utilityBar}>
                  <View style={styles.volumeControl}>
                    <Ionicons name={volume === 0 ? 'volume-mute-outline' : 'volume-low-outline'} size={18} color={C.muted} />
                    <Pressable
                      accessibilityRole="adjustable"
                      style={styles.volumeHitbox}
                      onLayout={(event) => { volumeWidthRef.current = event.nativeEvent.layout.width; }}
                      onPress={volumeFromEvent}
                    >
                      <View style={styles.volumeTrack}><View style={[styles.volumeFill, { width: `${volume * 100}%` }]} /></View>
                    </Pressable>
                    <Ionicons name="volume-high-outline" size={18} color={C.muted} />
                  </View>
                  <View style={styles.utilityActions}>
                    <TouchableScale style={styles.utilityButton} onPress={shareTrack}><Ionicons name="share-outline" size={18} color={C.inkSoft} /></TouchableScale>
                    <TouchableScale style={styles.utilityButton} onPress={() => openPlaylistSelector(currentTrack)}><Ionicons name="add" size={20} color={C.inkSoft} /></TouchableScale>
                  </View>
                </View>

                <View style={styles.keyboardHint}>
                  <Ionicons name="keypad-outline" size={15} color={C.faint} />
                  <Text style={styles.keyboardText}>Space to play · Arrow keys to skip · Esc to close</Text>
                </View>
              </View>

              <View style={styles.queueCard}>
                <View style={styles.queueHeader}>
                  <View>
                    <Text style={styles.queueKicker}>CURRENT SESSION</Text>
                    <Text style={styles.queueTitle}>Up next</Text>
                  </View>
                  <Text style={styles.queueCount}>{queue.length} tracks</Text>
                </View>
                <ScrollView style={styles.queueList} nestedScrollEnabled showsVerticalScrollIndicator={false}>
                  {queue.length > 0 ? queue.map((track, index) => {
                    const active = index === queueIndex || track.id === currentTrack.id;
                    return (
                      <TouchableScale key={`${track.id}-${index}`} style={[styles.queueRow, active && styles.queueRowActive]} onPress={() => playSong(track)} scaleTo={0.99}>
                        <Text style={styles.queueIndex}>{active ? '●' : String(index + 1).padStart(2, '0')}</Text>
                        <Image source={{ uri: track.imageSmall || track.image }} style={styles.queueArt} />
                        <View style={styles.queueInfo}>
                          <Text style={[styles.queueName, active && styles.queueNameActive]} numberOfLines={1}>{track.name}</Text>
                          <Text style={styles.queueArtist} numberOfLines={1}>{track.artists || track.artist}</Text>
                        </View>
                        {active && isPlaying && <Ionicons name="volume-medium" size={16} color={C.accent} />}
                      </TouchableScale>
                    );
                  }) : (
                    <Text style={styles.queueEmpty}>Your queue will appear here as you start listening.</Text>
                  )}
                </ScrollView>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  ambientArt: { ...StyleSheet.absoluteFillObject, opacity: 0.12, transform: [{ scale: 1.12 }] },
  ambientWash: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(244,239,229,0.88)' },
  page: { alignItems: 'center', paddingTop: 22 },
  content: { width: '100%' },
  topBar: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandLogo: { width: 39, height: 39, borderRadius: 13, backgroundColor: C.ink },
  brandName: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 19, fontWeight: '700', letterSpacing: -0.5 },
  brandMeta: { color: C.faint, fontSize: 7, fontWeight: '900', letterSpacing: 1.3, marginTop: 1 },
  closeButton: { height: 42, borderRadius: 14, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  closeText: { color: C.ink, fontSize: 11, fontWeight: '800' },
  playerGrid: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  playerGridStacked: { flexDirection: 'column' },
  nowPlayingCard: { width: '48%', borderRadius: 29, backgroundColor: C.ink, padding: 23, ...WEB_THEME.shadow },
  nowPlayingCardMobile: { width: '100%' },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 19 },
  liveBadge: { height: 29, borderRadius: 10, backgroundColor: '#3A3530', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.accentSoft },
  liveText: { color: '#D6CFC5', fontSize: 8, fontWeight: '900', letterSpacing: 1.3 },
  cardIconButton: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#3A3530', alignItems: 'center', justifyContent: 'center' },
  artWrap: { width: '100%', aspectRatio: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#3A3530' },
  artWrapMobile: { borderRadius: 19 },
  art: { width: '100%', height: '100%' },
  cardTrackInfo: { flexDirection: 'row', alignItems: 'center', marginTop: 21, paddingHorizontal: 2 },
  cardTextWrap: { flex: 1, minWidth: 0, marginRight: 13 },
  songTitle: { color: C.paper, fontFamily: WEB_THEME.fonts.display, fontSize: 29, fontWeight: '700', letterSpacing: -0.8 },
  songTitleMobile: { fontSize: 23 },
  songArtist: { color: '#BEB6AB', fontSize: 12, marginTop: 5 },
  likeButton: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#3A3530', alignItems: 'center', justifyContent: 'center' },
  likeButtonActive: { backgroundColor: '#573C39' },
  controlColumn: { flex: 1, minWidth: 0, gap: 18 },
  controlCard: { borderRadius: 29, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, padding: 29, ...WEB_THEME.shadowSmall },
  controlKicker: { color: C.accentDark, fontSize: 8, fontWeight: '900', letterSpacing: 1.7, marginBottom: 9 },
  controlTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 34, lineHeight: 39, fontWeight: '700', letterSpacing: -1 },
  controlArtist: { color: C.inkSoft, fontSize: 13, fontWeight: '750', marginTop: 9 },
  controlAlbum: { color: C.muted, fontSize: 10, marginTop: 4 },
  scrubberSection: { marginTop: 27 },
  scrubberHitbox: { height: 28, justifyContent: 'center', cursor: 'pointer' },
  scrubberTrack: { height: 5, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  scrubberFill: { height: '100%', borderRadius: 3, backgroundColor: C.accent },
  scrubberThumb: { position: 'absolute', width: 13, height: 13, borderRadius: 7, marginLeft: -6, backgroundColor: C.accent, borderWidth: 3, borderColor: C.paper, ...WEB_THEME.shadowSmall },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  timeText: { color: C.faint, fontSize: 9, fontWeight: '750' },
  coreControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22 },
  sideControl: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  sideControlActive: { backgroundColor: C.accentSoft },
  repeatOne: { position: 'absolute', right: 6, top: 5, color: C.accentDark, fontSize: 7, fontWeight: '900' },
  skipControl: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  mainPlay: { width: 66, height: 66, borderRadius: 22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', ...WEB_THEME.shadowSmall },
  utilityBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, marginTop: 23, paddingTop: 18, gap: 15 },
  volumeControl: { flex: 1, maxWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 7 },
  volumeHitbox: { flex: 1, height: 25, justifyContent: 'center', cursor: 'pointer' },
  volumeTrack: { height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden' },
  volumeFill: { height: '100%', borderRadius: 2, backgroundColor: C.accent },
  utilityActions: { flexDirection: 'row', gap: 5 },
  utilityButton: { width: 37, height: 37, borderRadius: 12, backgroundColor: C.canvasSoft, alignItems: 'center', justifyContent: 'center' },
  keyboardHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 17 },
  keyboardText: { color: C.faint, fontSize: 8, fontWeight: '650' },
  queueCard: { borderRadius: 24, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, padding: 20 },
  queueHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 13 },
  queueKicker: { color: C.accentDark, fontSize: 8, fontWeight: '900', letterSpacing: 1.5, marginBottom: 4 },
  queueTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 24, fontWeight: '700' },
  queueCount: { color: C.muted, fontSize: 9 },
  queueList: { maxHeight: 250 },
  queueRow: { minHeight: 57, borderRadius: 13, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 10 },
  queueRowActive: { backgroundColor: '#FFF4EC' },
  queueIndex: { width: 24, color: C.faint, fontSize: 8, fontWeight: '800', textAlign: 'center' },
  queueArt: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.paperWarm },
  queueInfo: { flex: 1, minWidth: 0 },
  queueName: { color: C.ink, fontSize: 11, fontWeight: '750' },
  queueNameActive: { color: C.accentDark, fontWeight: '850' },
  queueArtist: { color: C.muted, fontSize: 9, marginTop: 3 },
  queueEmpty: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', paddingVertical: 25 },
  emptyScreen: { flex: 1, backgroundColor: C.canvas, alignItems: 'center', justifyContent: 'center', padding: 25 },
  emptyIcon: { width: 70, height: 70, borderRadius: 23, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  emptyTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 26, fontWeight: '700', textAlign: 'center' },
  emptyButton: { height: 43, borderRadius: 14, backgroundColor: C.ink, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  emptyButtonText: { color: C.paper, fontSize: 11, fontWeight: '850' },
});
