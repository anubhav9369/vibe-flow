import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import SaavnAPI from '../services/SaavnAPI';
import { cleanTitle } from '../services/RecommendationEngine';
import { WEB_THEME } from '../constants/webTheme';
import useResponsive from '../hooks/useResponsive';
import TouchableScale from '../components/TouchableScale';

const C = WEB_THEME.colors;

function formatTime(ms) {
  if (!ms || ms < 0) return '0:00';
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function cleanLabel(value, fallback) {
  const text = String(value || fallback || '').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

export default function ScrollyScreen() {
  const { isDesktop, isTablet, pageGutter, contentMaxWidth } = useResponsive();
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    setQueue,
    seekTo,
    currentTime,
    duration,
    openPlaylistSelector,
    fetchFeedBatch,
    isHydrated,
    showToast,
    favorites,
    toggleLike,
  } = useApp();

  const [feed, setFeed] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const loadedRef = useRef(false);
  const feedRef = useRef([]);
  const fetchFeedRef = useRef(fetchFeedBatch);
  const progressWidthRef = useRef(1);

  useEffect(() => { fetchFeedRef.current = fetchFeedBatch; }, [fetchFeedBatch]);
  useEffect(() => { feedRef.current = feed; }, [feed]);

  const likedIds = useMemo(
    () => new Set((favorites || []).map((track) => track.id)),
    [favorites]
  );

  const loadFeed = useCallback(async ({ refresh = false } = {}) => {
    setError(false);
    const previousFeed = feedRef.current;
    if (refresh || previousFeed.length === 0) setLoading(true);

    try {
      const blockedIds = refresh
        ? new Set([...previousFeed.map((song) => song.id), currentTrack?.id].filter(Boolean))
        : new Set();
      const blockedTitles = refresh
        ? new Set([...previousFeed, currentTrack].filter(Boolean).map((song) => cleanTitle(song.name)).filter(Boolean))
        : new Set();
      const seenIds = new Set(blockedIds);
      const seenTitles = new Set(blockedTitles);
      const next = [];

      const collectFresh = (songs) => {
        for (const song of songs || []) {
          if (!song?.id || !song?.downloadUrl || seenIds.has(song.id)) continue;
          const normalizedTitle = cleanTitle(song.name);
          if (normalizedTitle && seenTitles.has(normalizedTitle)) continue;
          seenIds.add(song.id);
          if (normalizedTitle) seenTitles.add(normalizedTitle);
          next.push(song);
        }
      };

      collectFresh(await fetchFeedRef.current(20));

      // A fallback search keeps manual refresh useful even if the recommender's
      // current seed pool is temporarily exhausted. Old mix IDs and titles stay blocked.
      if (next.length < 6) {
        const refreshQueries = ['new hindi hits', 'trending bollywood', 'popular english hits', 'punjabi hits'];
        const query = refreshQueries[Math.floor(Math.random() * refreshQueries.length)];
        collectFresh(await SaavnAPI.searchSongs(query, 25));
      }
      if (!next.length) throw new Error('No fresh songs returned');

      if (!refresh && currentTrack?.id) {
        const currentTitle = cleanTitle(currentTrack.name);
        for (let index = next.length - 1; index >= 0; index -= 1) {
          if (next[index].id === currentTrack.id || (currentTitle && cleanTitle(next[index].name) === currentTitle)) {
            next.splice(index, 1);
          }
        }
        next.unshift(currentTrack);
      }

      setFeed(next);
      feedRef.current = next;
      setActiveIndex(0);

      if (refresh) {
        // Refresh is a direct user action, so tune to the first genuinely fresh song now.
        setQueue(next, 0);
      } else if (!currentTrack) {
        setQueue(next, 0, { autoplay: false });
      }
    } catch (e) {
      setError(true);
      if (previousFeed.length) showToast("Couldn't find a fresh mix. Keeping the current one.");
    } finally {
      setLoading(false);
    }
  }, [currentTrack, setQueue, showToast]);

  useEffect(() => {
    if (!isHydrated || loadedRef.current) return;
    loadedRef.current = true;
    loadFeed();
  }, [isHydrated, loadFeed]);

  useEffect(() => {
    if (!currentTrack?.id || !feed.length) return;
    const index = feed.findIndex((track) => track.id === currentTrack.id);
    if (index >= 0) setActiveIndex(index);
  }, [currentTrack?.id, feed]);

  const activeTrack = feed[activeIndex] || null;
  const activeIsCurrent = !!activeTrack && currentTrack?.id === activeTrack.id;
  const activeIsPlaying = activeIsCurrent && isPlaying;
  const progress = activeIsCurrent && duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const displayedDuration = activeIsCurrent && duration > 0
    ? duration
    : Number(activeTrack?.duration || 0) * 1000;

  const playAt = useCallback((index) => {
    const track = feed[index];
    if (!track) return;
    setActiveIndex(index);
    if (currentTrack?.id === track.id) togglePlay();
    else setQueue(feed, index);
  }, [currentTrack?.id, feed, setQueue, togglePlay]);

  const move = (direction) => {
    if (!feed.length) return;
    const next = (activeIndex + direction + feed.length) % feed.length;
    playAt(next);
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const batch = await fetchFeedRef.current(16);
      setFeed((previous) => {
        const ids = new Set(previous.map((song) => song.id));
        return [...previous, ...(batch || []).filter((song) => song?.id && song?.downloadUrl && !ids.has(song.id) && ids.add(song.id))];
      });
    } catch (e) {
      showToast("Couldn't add more songs right now.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSeek = (event) => {
    if (!activeIsCurrent || !duration) return;
    const x = event.nativeEvent?.locationX || 0;
    seekTo(Math.max(0, Math.min(duration, (x / progressWidthRef.current) * duration)));
  };

  if (loading && feed.length === 0) {
    return (
      <View style={styles.centerState}>
        <View style={styles.loadingMark}>
          <ActivityIndicator color={C.accent} size="large" />
        </View>
        <Text style={styles.stateTitle}>Composing your first mix</Text>
        <Text style={styles.stateText}>Finding a thoughtful blend of familiar and unexpected tracks.</Text>
      </View>
    );
  }

  if (error && feed.length === 0) {
    return (
      <View style={styles.centerState}>
        <View style={styles.stateIcon}><Ionicons name="cloud-offline-outline" size={30} color={C.accentDark} /></View>
        <Text style={styles.stateTitle}>Your radio is taking a pause</Text>
        <Text style={styles.stateText}>Check your connection, then try tuning in again.</Text>
        <TouchableScale style={styles.primaryButton} onPress={() => loadFeed({ refresh: true })}>
          <Ionicons name="refresh" size={17} color={C.paper} />
          <Text style={styles.primaryButtonText}>Try again</Text>
        </TouchableScale>
      </View>
    );
  }

  if (!activeTrack) return null;

  const artUri = (activeTrack.image || activeTrack.imageSmall || '').replace('150x150', '500x500');
  const liked = likedIds.has(activeTrack.id);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        { paddingHorizontal: pageGutter, paddingBottom: isDesktop ? 132 : 165 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.content, { maxWidth: contentMaxWidth }]}>
        <View style={[styles.pageHeader, !isTablet && styles.pageHeaderMobile]}>
          <View style={styles.headerCopy}>
            <View style={styles.eyebrowRow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrow}>PERSONAL RADIO</Text>
            </View>
            <Text style={[styles.heading, !isDesktop && styles.headingMobile]}>
              Music that meets you{isDesktop ? '\n' : ' '}where you are.
            </Text>
            <Text style={styles.headingSub}>
              A living mix shaped by the songs you save, skip, and play all the way through.
            </Text>
          </View>

          <TouchableScale
            style={styles.refreshButton}
            onPress={() => loadFeed({ refresh: true })}
            disabled={loading}
          >
            <Ionicons name="refresh-outline" size={18} color={C.ink} />
            <Text style={styles.refreshText}>{loading ? 'Tuning…' : 'Refresh mix'}</Text>
          </TouchableScale>
        </View>

        <View style={[styles.hero, !isDesktop && styles.heroStacked]}>
          <View style={[styles.artColumn, !isDesktop && styles.artColumnMobile]}>
            <View style={[styles.artHalo, !isTablet && styles.artHaloMobile]} />
            <View style={[styles.artFrame, !isTablet && styles.artFrameMobile]}>
              <Image source={{ uri: artUri }} style={styles.heroArt} resizeMode="cover" />
              <LinearGradient
                colors={['rgba(255,255,255,0.16)', 'transparent', 'rgba(41,37,31,0.20)']}
                locations={[0, 0.55, 1]}
                style={StyleSheet.absoluteFillObject}
              />
              <TouchableScale
                accessibilityLabel={activeIsPlaying ? 'Pause song' : 'Play song'}
                style={styles.artPlayButton}
                onPress={() => playAt(activeIndex)}
                scaleTo={0.92}
              >
                <Ionicons name={activeIsPlaying ? 'pause' : 'play'} size={28} color={C.ink} style={{ marginLeft: activeIsPlaying ? 0 : 3 }} />
              </TouchableScale>
            </View>
            <View style={styles.trackPosition}>
              <Text style={styles.trackPositionText}>{String(activeIndex + 1).padStart(2, '0')}</Text>
              <View style={styles.trackPositionLine} />
              <Text style={styles.trackPositionText}>{String(feed.length).padStart(2, '0')}</Text>
            </View>
          </View>

          <View style={[styles.heroInfo, !isDesktop && styles.heroInfoMobile]}>
            <View style={styles.badges}>
              <View style={styles.genreBadge}>
                <Ionicons name="radio-outline" size={13} color={C.accentDark} />
                <Text style={styles.genreText}>{cleanLabel(activeTrack.genre, activeTrack.language || 'Daily mix')}</Text>
              </View>
              {activeTrack.year ? <Text style={styles.yearText}>{activeTrack.year}</Text> : null}
            </View>

            <Text
              testID="active-track-title"
              style={[styles.trackTitle, !isDesktop && styles.trackTitleMobile]}
              numberOfLines={2}
            >
              {activeTrack.name}
            </Text>
            <Text style={styles.trackArtist} numberOfLines={1}>
              {activeTrack.artists || activeTrack.artist || 'Unknown artist'}
            </Text>
            <Text style={styles.albumText} numberOfLines={1}>
              {activeTrack.album || 'Vibe Flow selection'}
            </Text>

            <View style={styles.heroActions}>
              <TouchableScale style={styles.heroPlayButton} onPress={() => playAt(activeIndex)} scaleTo={0.95}>
                <Ionicons name={activeIsPlaying ? 'pause' : 'play'} size={20} color={C.paper} style={{ marginLeft: activeIsPlaying ? 0 : 2 }} />
                <Text style={styles.heroPlayText}>{activeIsPlaying ? 'Pause' : 'Play song'}</Text>
              </TouchableScale>
              <TouchableScale
                accessibilityLabel={liked ? 'Unlike song' : 'Like song'}
                style={[styles.roundAction, liked && styles.roundActionLiked]}
                onPress={() => toggleLike(activeTrack)}
              >
                <Ionicons name={liked ? 'heart' : 'heart-outline'} size={21} color={liked ? C.rose : C.ink} />
              </TouchableScale>
              <TouchableScale style={styles.saveButton} onPress={() => openPlaylistSelector(activeTrack)}>
                <Ionicons name="bookmark-outline" size={18} color={C.ink} />
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableScale>
            </View>

            <View style={styles.timeline}>
              <Pressable
                accessibilityRole="adjustable"
                style={styles.timelineHitbox}
                onLayout={(event) => { progressWidthRef.current = event.nativeEvent.layout.width; }}
                onPress={handleSeek}
              >
                <View style={styles.timelineTrack}>
                  <View style={[styles.timelineFill, { width: `${progress * 100}%` }]} />
                </View>
              </Pressable>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatTime(activeIsCurrent ? currentTime : 0)}</Text>
                <Text style={styles.timeText}>{formatTime(displayedDuration)}</Text>
              </View>
            </View>

            <View style={styles.skipRow}>
              <TouchableScale style={styles.skipButton} onPress={() => move(-1)}>
                <Ionicons name="arrow-back" size={17} color={C.inkSoft} />
                <Text style={styles.skipText}>Previous</Text>
              </TouchableScale>
              <View style={styles.recommendationNote}>
                <Ionicons name="sparkles-outline" size={15} color={C.sage} />
                <Text style={styles.recommendationText}>Selected for your taste</Text>
              </View>
              <TouchableScale style={styles.skipButton} onPress={() => move(1)}>
                <Text style={styles.skipText}>Next</Text>
                <Ionicons name="arrow-forward" size={17} color={C.inkSoft} />
              </TouchableScale>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionKicker}>YOUR CURRENT MIX</Text>
            <Text style={styles.sectionTitle}>Coming up next</Text>
          </View>
          <Text style={styles.sectionMeta}>Tap any cover to play</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rail}
        >
          {feed.map((track, index) => {
            const isActive = index === activeIndex;
            return (
              <TouchableScale
                key={`${track.id}-${index}`}
                style={[styles.railCard, isActive && styles.railCardActive, { width: isTablet ? 188 : 148 }]}
                onPress={() => playAt(index)}
              >
                <View style={styles.railArtWrap}>
                  <Image source={{ uri: track.image || track.imageSmall }} style={styles.railArt} />
                  <View style={[styles.railPlay, isActive && styles.railPlayActive]}>
                    <Ionicons
                      name={isActive && activeIsPlaying ? 'pause' : 'play'}
                      size={15}
                      color={isActive ? C.paper : C.ink}
                      style={{ marginLeft: isActive && activeIsPlaying ? 0 : 2 }}
                    />
                  </View>
                </View>
                <Text style={styles.railTitle} numberOfLines={1}>{track.name}</Text>
                <Text style={styles.railArtist} numberOfLines={1}>{track.artists || track.artist}</Text>
              </TouchableScale>
            );
          })}

          <TouchableScale style={[styles.moreCard, { width: isTablet ? 188 : 148 }]} onPress={loadMore} disabled={loadingMore}>
            <View style={styles.moreIcon}>
              {loadingMore
                ? <ActivityIndicator color={C.accent} />
                : <Ionicons name="add" size={26} color={C.accentDark} />}
            </View>
            <Text style={styles.moreTitle}>{loadingMore ? 'Finding more…' : 'Extend the mix'}</Text>
            <Text style={styles.moreText}>Add fresh recommendations</Text>
          </TouchableScale>
        </ScrollView>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  page: { alignItems: 'center', paddingTop: 34 },
  content: { width: '100%' },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 30, gap: 30 },
  pageHeaderMobile: { alignItems: 'flex-start', flexDirection: 'column', marginBottom: 22, gap: 18 },
  headerCopy: { flex: 1, maxWidth: 760 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  eyebrowDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent, marginRight: 9 },
  eyebrow: { color: C.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 2 },
  heading: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 48, lineHeight: 53, fontWeight: '700', letterSpacing: -1.8 },
  headingMobile: { fontSize: 35, lineHeight: 39, letterSpacing: -1.2 },
  headingSub: { color: C.muted, fontSize: 14, lineHeight: 22, maxWidth: 620, marginTop: 13 },
  refreshButton: { height: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 8 },
  refreshText: { color: C.ink, fontSize: 12, fontWeight: '800' },
  hero: { minHeight: 520, borderRadius: 30, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, overflow: 'hidden', flexDirection: 'row', ...WEB_THEME.shadow },
  heroStacked: { minHeight: 0, flexDirection: 'column' },
  artColumn: { width: '46%', minHeight: 520, backgroundColor: C.paperWarm, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: 42 },
  artColumnMobile: { width: '100%', minHeight: 0, paddingVertical: 36, paddingHorizontal: 24 },
  artHalo: { position: 'absolute', width: 440, height: 440, borderRadius: 220, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: 'rgba(255,253,248,0.38)' },
  artHaloMobile: { width: 310, height: 310, borderRadius: 155 },
  artFrame: { width: '100%', maxWidth: 340, aspectRatio: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: C.paperDeep, borderWidth: 8, borderColor: C.paper, ...WEB_THEME.shadow },
  artFrameMobile: { maxWidth: 280, borderRadius: 22, borderWidth: 6 },
  heroArt: { width: '100%', height: '100%' },
  artPlayButton: { position: 'absolute', right: 16, bottom: 16, width: 56, height: 56, borderRadius: 20, backgroundColor: 'rgba(255,253,248,0.93)', alignItems: 'center', justifyContent: 'center', ...WEB_THEME.shadowSmall },
  trackPosition: { position: 'absolute', left: 24, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  trackPositionText: { color: C.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  trackPositionLine: { width: 26, height: 1, backgroundColor: C.lineStrong },
  heroInfo: { flex: 1, justifyContent: 'center', paddingHorizontal: 54, paddingVertical: 48 },
  heroInfoMobile: { paddingHorizontal: 23, paddingVertical: 30 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 23 },
  genreBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accentSoft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  genreText: { color: C.accentDark, fontSize: 10, fontWeight: '850' },
  yearText: { color: C.faint, fontSize: 10, fontWeight: '800' },
  trackTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 45, lineHeight: 50, letterSpacing: -1.7, fontWeight: '700' },
  trackTitleMobile: { fontSize: 32, lineHeight: 36, letterSpacing: -1 },
  trackArtist: { color: C.inkSoft, fontSize: 17, fontWeight: '750', marginTop: 13 },
  albumText: { color: C.muted, fontSize: 12, marginTop: 5 },
  heroActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 28 },
  heroPlayButton: { height: 48, borderRadius: 15, paddingHorizontal: 20, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroPlayText: { color: C.paper, fontSize: 13, fontWeight: '850' },
  roundAction: { width: 48, height: 48, borderRadius: 15, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.canvasSoft, alignItems: 'center', justifyContent: 'center' },
  roundActionLiked: { backgroundColor: '#F5E2DF', borderColor: '#E0B8B4' },
  saveButton: { height: 48, borderRadius: 15, borderWidth: 1, borderColor: C.lineStrong, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: C.paper },
  saveButtonText: { color: C.ink, fontSize: 12, fontWeight: '800' },
  timeline: { marginTop: 31 },
  timelineHitbox: { height: 22, justifyContent: 'center', cursor: 'pointer' },
  timelineTrack: { height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden' },
  timelineFill: { height: '100%', borderRadius: 2, backgroundColor: C.accent },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  timeText: { color: C.faint, fontSize: 9, fontWeight: '750' },
  skipRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, marginTop: 22, paddingTop: 18, gap: 8 },
  skipButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  skipText: { color: C.inkSoft, fontSize: 11, fontWeight: '800' },
  recommendationNote: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  recommendationText: { color: C.sage, fontSize: 9, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 42, marginBottom: 17 },
  sectionKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.6, marginBottom: 6 },
  sectionTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 27, fontWeight: '700', letterSpacing: -0.7 },
  sectionMeta: { color: C.muted, fontSize: 11 },
  rail: { gap: 13, paddingBottom: 8, paddingRight: 8 },
  railCard: { backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 10 },
  railCardActive: { borderColor: C.accent, backgroundColor: '#FFF9F4' },
  railArtWrap: { width: '100%', aspectRatio: 1, borderRadius: 13, overflow: 'hidden', backgroundColor: C.paperWarm, marginBottom: 11 },
  railArt: { width: '100%', height: '100%' },
  railPlay: { position: 'absolute', right: 8, bottom: 8, width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,253,248,0.93)' },
  railPlayActive: { backgroundColor: C.ink },
  railTitle: { color: C.ink, fontSize: 12, fontWeight: '800', marginHorizontal: 2 },
  railArtist: { color: C.muted, fontSize: 10, marginTop: 4, marginHorizontal: 2, marginBottom: 3 },
  moreCard: { minHeight: 225, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineStrong, borderRadius: 18, backgroundColor: 'rgba(255,253,248,0.50)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  moreIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  moreTitle: { color: C.ink, fontSize: 12, fontWeight: '850', textAlign: 'center' },
  moreText: { color: C.muted, fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 5 },
  centerState: { flex: 1, backgroundColor: C.canvas, alignItems: 'center', justifyContent: 'center', padding: 30 },
  loadingMark: { width: 78, height: 78, borderRadius: 25, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginBottom: 18, ...WEB_THEME.shadowSmall },
  stateIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  stateTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 26, fontWeight: '700', textAlign: 'center' },
  stateText: { color: C.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', maxWidth: 420, marginTop: 8 },
  primaryButton: { marginTop: 20, height: 46, borderRadius: 15, paddingHorizontal: 18, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryButtonText: { color: C.paper, fontSize: 12, fontWeight: '850' },
});
