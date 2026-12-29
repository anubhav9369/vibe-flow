import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../context/AppContext';
import SaavnAPI from '../services/SaavnAPI';
import { isSpotifyShortLink, parseSpotifyPlaylistId } from '../services/SpotifyImporter';
import { WEB_THEME } from '../constants/webTheme';
import useResponsive from '../hooks/useResponsive';
import TouchableScale from '../components/TouchableScale';

const C = WEB_THEME.colors;

function formatDuration(seconds) {
  const value = Number(seconds || 0);
  if (!value) return '—';
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
}

function stop(event) {
  event?.stopPropagation?.();
}

export default function PlaylistScreen({ route, navigation }) {
  const playlist = route.params?.playlist;
  const { isDesktop, isTablet, pageGutter, contentMaxWidth } = useResponsive();
  const {
    setQueue,
    isPlaying,
    currentTrack,
    togglePlay,
    toggleShuffle,
    shuffle,
    toggleLike,
    isLiked,
    openPlaylistSelector,
    removeSongFromPlaylist,
  } = useApp();

  const [tracks, setTracks] = useState(playlist?.tracks || []);
  const [loadingMore, setLoadingMore] = useState(false);
  const seenIdsRef = useRef(new Set((playlist?.tracks || []).map((track) => track.id)));

  useEffect(() => {
    setTracks(playlist?.tracks || []);
    seenIdsRef.current = new Set((playlist?.tracks || []).map((track) => track.id));
  }, [playlist?.id, playlist?.tracks]);

  const loadMore = useCallback(async () => {
    if (!playlist?.loadMoreQuery || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await SaavnAPI.getHybridPlaylist(playlist.loadMoreQuery);
      const fresh = next.filter((track) => {
        if (!track?.id || seenIdsRef.current.has(track.id)) return false;
        seenIdsRef.current.add(track.id);
        return true;
      });
      if (fresh.length) setTracks((previous) => [...previous, ...fresh]);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, playlist?.loadMoreQuery]);

  if (!playlist) return null;

  const playlistIsPlaying = isPlaying && !!currentTrack && tracks.some((track) => track.id === currentTrack.id);
  const misplacedSpotifyLink =
    tracks.length === 0 &&
    (!!parseSpotifyPlaylistId(playlist.name) || isSpotifyShortLink(playlist.name));
  const displayTitle = misplacedSpotifyLink ? 'Spotify playlist ready to import' : playlist.name;
  const firstImage = tracks[0]?.image || tracks[0]?.imageSmall;
  const totalMinutes = Math.round(tracks.reduce((sum, track) => sum + Number(track.duration || 0), 0) / 60);

  const playAll = () => {
    if (!tracks.length) return;
    if (playlistIsPlaying) togglePlay();
    else setQueue(tracks, 0);
  };

  const playTrack = (index) => {
    const track = tracks[index];
    if (!track) return;
    if (currentTrack?.id === track.id) togglePlay();
    else setQueue(tracks, index);
  };

  const handleLike = (track) => {
    const wasLiked = isLiked(track.id);
    toggleLike(track);
    if (playlist.isLikedCollection && wasLiked) {
      setTracks((previous) => previous.filter((item) => item.id !== track.id));
    }
  };

  const removeTrack = (trackId) => {
    if (playlist.isCustom) removeSongFromPlaylist(playlist.id, trackId);
    setTracks((previous) => previous.filter((track) => track.id !== trackId));
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        { paddingHorizontal: pageGutter, paddingBottom: 135 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.content, { maxWidth: contentMaxWidth }]}>
        <View style={styles.topBar}>
          <TouchableScale style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={18} color={C.ink} />
            <Text style={styles.backText}>Back to library</Text>
          </TouchableScale>
          <View style={styles.brandHint}>
            <View style={styles.brandDot} />
            <Text style={styles.brandHintText}>VIBEFLOW COLLECTION</Text>
          </View>
        </View>

        <View style={[styles.hero, !isDesktop && styles.heroStacked]}>
          <View style={[styles.artFrame, !isTablet && styles.artFrameMobile]}>
            {playlist.isLikedCollection ? (
              <LinearGradient colors={[C.accent, C.accentDark]} style={styles.fill}>
                <View style={styles.heartRing}><Ionicons name="heart" size={64} color={C.paper} /></View>
              </LinearGradient>
            ) : firstImage ? (
              <Image source={{ uri: firstImage }} style={styles.fill} />
            ) : (
              <LinearGradient colors={[C.paperWarm, C.paperDeep]} style={styles.fillCentered}>
                <Ionicons name="musical-notes" size={58} color={C.accentDark} />
              </LinearGradient>
            )}
          </View>

          <View style={styles.heroInfo}>
            <View style={styles.heroKickerRow}>
              <Text style={styles.heroKicker}>
                {misplacedSpotifyLink
                  ? 'SPOTIFY LINK DETECTED'
                  : playlist.isLikedCollection
                    ? 'AUTOMATIC COLLECTION'
                    : playlist.importedFrom === 'spotify'
                      ? 'IMPORTED PLAYLIST'
                      : 'YOUR PLAYLIST'}
              </Text>
              <View style={styles.heroRule} />
            </View>
            <Text style={[styles.title, !isDesktop && styles.titleMobile]} numberOfLines={2}>{displayTitle}</Text>
            <Text style={styles.description}>
              {misplacedSpotifyLink
                ? 'Return to your library and Vibe Flow will import every available track from this link.'
                : playlist.desc || 'A collection made by you.'}
            </Text>

            <View style={styles.metadata}>
              <Text style={styles.metadataStrong}>{tracks.length} song{tracks.length === 1 ? '' : 's'}</Text>
              <View style={styles.metaDot} />
              <Text style={styles.metadataText}>{totalMinutes > 0 ? `about ${totalMinutes} min` : 'ready when you are'}</Text>
            </View>

            <View style={styles.heroActions}>
              {misplacedSpotifyLink ? (
                <TouchableScale style={styles.playAllButton} onPress={() => navigation.goBack()}>
                  <Ionicons name="download-outline" size={19} color={C.paper} />
                  <Text style={styles.playAllText}>Import this Spotify playlist</Text>
                </TouchableScale>
              ) : (
                <>
                  <TouchableScale style={styles.playAllButton} disabled={!tracks.length} onPress={playAll}>
                    <Ionicons name={playlistIsPlaying ? 'pause' : 'play'} size={20} color={C.paper} style={{ marginLeft: playlistIsPlaying ? 0 : 2 }} />
                    <Text style={styles.playAllText}>{playlistIsPlaying ? 'Pause' : 'Play all'}</Text>
                  </TouchableScale>
                  <TouchableScale
                    accessibilityLabel={shuffle ? 'Turn shuffle off' : 'Turn shuffle on'}
                    style={[styles.roundButton, shuffle && styles.roundButtonActive]}
                    onPress={toggleShuffle}
                    disabled={!tracks.length}
                  >
                    <Ionicons name="shuffle" size={19} color={shuffle ? C.accentDark : C.ink} />
                  </TouchableScale>
                </>
              )}
            </View>
          </View>
        </View>

        <View style={styles.listHeader}>
          <View>
            <Text style={styles.listKicker}>TRACK LIST</Text>
            <Text style={styles.listTitle}>Inside this collection</Text>
          </View>
          {playlist.loadMoreQuery && (
            <TouchableScale style={styles.moreButton} onPress={loadMore} disabled={loadingMore}>
              {loadingMore ? <ActivityIndicator color={C.accentDark} size="small" /> : <Ionicons name="add" size={17} color={C.accentDark} />}
              <Text style={styles.moreText}>{loadingMore ? 'Finding tracks…' : 'Add recommendations'}</Text>
            </TouchableScale>
          )}
        </View>

        {tracks.length > 0 ? (
          <View style={styles.trackList}>
            {isDesktop && (
              <View style={styles.tableHeader}>
                <Text style={[styles.tableLabel, { width: 40 }]}>#</Text>
                <Text style={[styles.tableLabel, { flex: 1 }]}>TITLE</Text>
                <Text style={[styles.tableLabel, { width: 220 }]}>ALBUM</Text>
                <Text style={[styles.tableLabel, { width: 55, textAlign: 'right' }]}>TIME</Text>
                <View style={{ width: 104 }} />
              </View>
            )}

            {tracks.map((track, index) => {
              const active = currentTrack?.id === track.id;
              const liked = isLiked(track.id);
              return (
                <TouchableScale
                  key={`${track.id}-${index}`}
                  accessibilityLabel={`Play ${track.name}`}
                  allowNestedControls
                  style={[styles.trackRow, active && styles.trackRowActive]}
                  onPress={() => playTrack(index)}
                  scaleTo={0.995}
                  activeOpacity={0.9}
                >
                  {isDesktop && (
                    <View style={styles.indexCell}>
                      {active && isPlaying
                        ? <Ionicons name="volume-medium" size={15} color={C.accent} />
                        : <Text style={styles.indexText}>{String(index + 1).padStart(2, '0')}</Text>}
                    </View>
                  )}
                  <Image source={{ uri: track.imageSmall || track.image }} style={styles.rowArt} />
                  <View style={styles.rowMain}>
                    <Text style={[styles.rowTitle, active && styles.rowTitleActive]} numberOfLines={1}>{track.name}</Text>
                    <Text style={styles.rowArtist} numberOfLines={1}>{track.artists || track.artist || 'Unknown artist'}</Text>
                  </View>
                  {isDesktop && <Text style={styles.rowAlbum} numberOfLines={1}>{track.album || 'Single'}</Text>}
                  {isDesktop && <Text style={styles.rowTime}>{formatDuration(track.duration)}</Text>}
                  <View style={styles.rowActions}>
                    <TouchableScale
                      accessibilityLabel={liked ? 'Unlike song' : 'Like song'}
                      style={[styles.rowAction, liked && styles.rowActionLiked]}
                      onPress={(event) => { stop(event); handleLike(track); }}
                    >
                      <Ionicons name={liked ? 'heart' : 'heart-outline'} size={18} color={liked ? C.rose : C.muted} />
                    </TouchableScale>
                    <TouchableScale
                      accessibilityLabel={playlist.isCustom ? 'Remove from playlist' : 'Save to playlist'}
                      style={styles.rowAction}
                      onPress={(event) => {
                        stop(event);
                        if (playlist.isCustom) removeTrack(track.id);
                        else openPlaylistSelector(track);
                      }}
                    >
                      <Ionicons name={playlist.isCustom ? 'close' : 'bookmark-outline'} size={18} color={playlist.isCustom ? C.rose : C.muted} />
                    </TouchableScale>
                  </View>
                </TouchableScale>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name={misplacedSpotifyLink ? 'download-outline' : 'musical-note-outline'} size={31} color={C.accentDark} />
            </View>
            <Text style={styles.emptyTitle}>
              {misplacedSpotifyLink ? 'This is a Spotify link, not an empty playlist.' : 'This playlist is waiting for its first song.'}
            </Text>
            <Text style={styles.emptyText}>
              {misplacedSpotifyLink
                ? 'Return to the library. The import will start automatically and replace this mistaken entry.'
                : 'Head to Search or Discover, then use the bookmark button to add something here.'}
            </Text>
            <TouchableScale style={styles.backToLibraryButton} onPress={() => navigation.goBack()}>
              <Text style={styles.backToLibraryText}>{misplacedSpotifyLink ? 'Import correctly' : 'Back to library'}</Text>
            </TouchableScale>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  page: { alignItems: 'center', paddingTop: 23 },
  content: { width: '100%' },
  topBar: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 26 },
  backButton: { height: 42, borderRadius: 14, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  backText: { color: C.ink, fontSize: 11, fontWeight: '800' },
  brandHint: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  brandDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.accent },
  brandHintText: { color: C.faint, fontSize: 8, fontWeight: '900', letterSpacing: 1.4 },
  hero: { minHeight: 390, borderRadius: 29, backgroundColor: C.paperWarm, borderWidth: 1, borderColor: C.line, padding: 35, flexDirection: 'row', alignItems: 'center', gap: 54, overflow: 'hidden' },
  heroStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 29, padding: 25 },
  artFrame: { width: 310, height: 310, flexShrink: 0, borderRadius: 25, overflow: 'hidden', backgroundColor: C.paperDeep, borderWidth: 7, borderColor: C.paper, ...WEB_THEME.shadow },
  artFrameMobile: { width: '100%', maxWidth: 310, height: undefined, aspectRatio: 1, alignSelf: 'center' },
  fill: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  fillCentered: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  heartRing: { width: 125, height: 125, borderRadius: 42, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(41,37,31,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroInfo: { flex: 1, minWidth: 0 },
  heroKickerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  heroKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.8 },
  heroRule: { width: 34, height: 1, backgroundColor: C.lineStrong, marginLeft: 10 },
  title: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 48, lineHeight: 52, fontWeight: '700', letterSpacing: -1.7 },
  titleMobile: { fontSize: 34, lineHeight: 39, letterSpacing: -1 },
  description: { color: C.muted, fontSize: 13, lineHeight: 20, marginTop: 11 },
  metadata: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  metadataStrong: { color: C.inkSoft, fontSize: 11, fontWeight: '850' },
  metadataText: { color: C.muted, fontSize: 10 },
  metaDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: C.accent, marginHorizontal: 9 },
  heroActions: { flexDirection: 'row', gap: 9, marginTop: 26 },
  playAllButton: { height: 48, borderRadius: 15, backgroundColor: C.ink, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  playAllText: { color: C.paper, fontSize: 12, fontWeight: '850' },
  roundButton: { width: 48, height: 48, borderRadius: 15, backgroundColor: C.paper, borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center' },
  roundButtonActive: { backgroundColor: C.accentSoft, borderColor: C.accentSoft },
  listHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 15, marginTop: 39, marginBottom: 16 },
  listKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.6, marginBottom: 5 },
  listTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 27, fontWeight: '700', letterSpacing: -0.7 },
  moreButton: { height: 41, borderRadius: 13, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  moreText: { color: C.accentDark, fontSize: 10, fontWeight: '800' },
  trackList: { borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, overflow: 'hidden' },
  tableHeader: { minHeight: 41, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.canvasSoft },
  tableLabel: { color: C.faint, fontSize: 8, fontWeight: '900', letterSpacing: 1.2 },
  trackRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 12, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.paper },
  trackRowActive: { backgroundColor: '#FFF7F2' },
  indexCell: { width: 40, alignItems: 'center' },
  indexText: { color: C.faint, fontSize: 10, fontWeight: '750' },
  rowArt: { width: 47, height: 47, borderRadius: 12, backgroundColor: C.paperWarm },
  rowMain: { flex: 1, minWidth: 0 },
  rowTitle: { color: C.ink, fontSize: 13, fontWeight: '800' },
  rowTitleActive: { color: C.accentDark },
  rowArtist: { color: C.muted, fontSize: 10, marginTop: 4 },
  rowAlbum: { width: 220, color: C.muted, fontSize: 10 },
  rowTime: { width: 55, color: C.faint, fontSize: 10, textAlign: 'right' },
  rowActions: { width: 104, flexDirection: 'row', justifyContent: 'flex-end', gap: 5 },
  rowAction: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowActionLiked: { backgroundColor: '#F7E6E3' },
  emptyState: { minHeight: 320, borderRadius: 24, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center', padding: 28 },
  emptyIcon: { width: 67, height: 67, borderRadius: 22, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  emptyTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 25, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: 'center', maxWidth: 440, marginTop: 8 },
  backToLibraryButton: { height: 42, borderRadius: 13, backgroundColor: C.ink, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  backToLibraryText: { color: C.paper, fontSize: 11, fontWeight: '850' },
});
