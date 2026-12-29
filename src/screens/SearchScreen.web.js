import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { WEB_THEME } from '../constants/webTheme';
import useResponsive from '../hooks/useResponsive';
import TouchableScale from '../components/TouchableScale';

const C = WEB_THEME.colors;
const QUICK_SEARCHES = ['Arijit Singh', 'Indie pop', 'A.R. Rahman', 'Punjabi hits', 'Lo-fi'];

function formatDuration(seconds) {
  const value = Number(seconds || 0);
  if (!value) return '—';
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
}

function stop(event) {
  event?.stopPropagation?.();
}

export default function SearchScreen() {
  const { isDesktop, isTablet, pageGutter, contentMaxWidth } = useResponsive();
  const {
    search,
    searchResults,
    isSearching,
    searchError,
    retrySearch,
    lastSearchedQuery,
    hasMoreSearch,
    loadMoreSearchResults,
    setQueue,
    currentTrack,
    isPlaying,
    togglePlay,
    openPlaylistSelector,
    toggleLike,
    isLiked,
  } = useApp();

  const [query, setQuery] = useState('');
  const debounceRef = useRef(null);

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  const runSearch = (value) => {
    const next = value.trim();
    setQuery(value);
    clearTimeout(debounceRef.current);
    if (next.length >= 2) search(next);
  };

  const handleQueryChange = (value) => {
    setQuery(value);
    clearTimeout(debounceRef.current);
    if (value.trim().length < 2) {
      search('');
      return;
    }
    debounceRef.current = setTimeout(() => search(value.trim()), 320);
  };

  const clearSearch = () => {
    clearTimeout(debounceRef.current);
    setQuery('');
    search('');
  };

  const playResult = (index) => {
    const track = searchResults[index];
    if (!track) return;
    if (currentTrack?.id === track.id) togglePlay();
    else setQueue(searchResults, index);
  };

  const hasQuery = query.trim().length >= 2;
  const showEmptyResult = hasQuery && lastSearchedQuery === query.trim() && !isSearching && searchResults.length === 0 && !searchError;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        { paddingHorizontal: pageGutter, paddingBottom: isDesktop ? 132 : 165 },
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.content, { maxWidth: contentMaxWidth }]}>
        <View style={styles.header}>
          <Text style={styles.kicker}>THE WHOLE CATALOGUE</Text>
          <Text style={[styles.heading, !isDesktop && styles.headingMobile]}>Find a song for{isTablet ? '\n' : ' '}every feeling.</Text>
          <Text style={styles.subtitle}>Search by track, artist, album, or the words you remember.</Text>
        </View>

        <View style={[styles.searchShell, hasQuery && styles.searchShellActive]}>
          <View style={styles.searchIconWrap}>
            <Ionicons name="search" size={22} color={C.accentDark} />
          </View>
          <TextInput
            accessibilityLabel="Search music"
            style={styles.searchInput}
            placeholder="What do you want to listen to?"
            placeholderTextColor={C.faint}
            value={query}
            onChangeText={handleQueryChange}
            onSubmitEditing={() => query.trim().length >= 2 && search(query.trim())}
            returnKeyType="search"
            autoCorrect={false}
          />
          {isSearching && <ActivityIndicator color={C.accent} size="small" style={{ marginRight: 12 }} />}
          {query.length > 0 && (
            <TouchableScale accessibilityLabel="Clear search" style={styles.clearButton} onPress={clearSearch}>
              <Ionicons name="close" size={18} color={C.muted} />
            </TouchableScale>
          )}
          <View style={styles.searchHint}><Text style={styles.searchHintText}>ENTER</Text></View>
        </View>

        {!hasQuery && searchResults.length === 0 ? (
          <View style={styles.discoveryArea}>
            <View style={[styles.promptCard, !isDesktop && styles.promptCardMobile]}>
              <View style={styles.promptArtwork}>
                <View style={styles.promptDiscOuter}>
                  <View style={styles.promptDiscMiddle}>
                    <View style={styles.promptDiscInner} />
                  </View>
                </View>
                <Ionicons name="musical-note" size={31} color={C.paper} style={styles.promptNote} />
              </View>
              <View style={styles.promptCopy}>
                <Text style={styles.promptKicker}>START WITH A NAME</Text>
                <Text style={styles.promptTitle}>Your next repeat-worthy track is two letters away.</Text>
                <Text style={styles.promptText}>
                  Play instantly, save it to a playlist, or like it to make your personal radio sharper.
                </Text>
              </View>
            </View>

            <View style={styles.quickSection}>
              <Text style={styles.quickLabel}>TRY A QUICK SEARCH</Text>
              <View style={styles.quickChips}>
                {QUICK_SEARCHES.map((item) => (
                  <TouchableScale key={item} style={styles.quickChip} onPress={() => runSearch(item)}>
                    <Text style={styles.quickChipText}>{item}</Text>
                    <Ionicons name="arrow-up-outline" size={14} color={C.muted} style={{ transform: [{ rotate: '45deg' }] }} />
                  </TouchableScale>
                ))}
              </View>
            </View>
          </View>
        ) : searchError ? (
          <View style={styles.stateCard}>
            <View style={styles.stateIcon}><Ionicons name="cloud-offline-outline" size={30} color={C.accentDark} /></View>
            <Text style={styles.stateTitle}>We couldn’t reach the music catalogue</Text>
            <Text style={styles.stateText}>Your connection may have paused. Try the search again.</Text>
            <TouchableScale style={styles.primaryButton} onPress={retrySearch}>
              <Ionicons name="refresh" size={17} color={C.paper} />
              <Text style={styles.primaryButtonText}>Retry search</Text>
            </TouchableScale>
          </View>
        ) : showEmptyResult ? (
          <View style={styles.stateCard}>
            <View style={styles.stateIcon}><Ionicons name="search-outline" size={30} color={C.accentDark} /></View>
            <Text style={styles.stateTitle}>No close matches for “{query.trim()}”</Text>
            <Text style={styles.stateText}>Try an artist name, a shorter title, or a different spelling.</Text>
          </View>
        ) : searchResults.length > 0 ? (
          <View style={styles.resultsSection}>
            <View style={styles.resultsHeader}>
              <View>
                <Text style={styles.resultsKicker}>SEARCH RESULTS</Text>
                <Text style={styles.resultsTitle}>Songs for “{lastSearchedQuery || query.trim()}”</Text>
              </View>
              <Text style={styles.resultsCount}>{searchResults.length} tracks</Text>
            </View>

            <View style={styles.resultList}>
              {isDesktop && (
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableLabel, { width: 38 }]}>#</Text>
                  <Text style={[styles.tableLabel, { flex: 1 }]}>TITLE</Text>
                  <Text style={[styles.tableLabel, { width: 210 }]}>ALBUM</Text>
                  <Text style={[styles.tableLabel, { width: 56, textAlign: 'right' }]}>TIME</Text>
                  <View style={{ width: 100 }} />
                </View>
              )}

              {searchResults.map((track, index) => {
                const active = currentTrack?.id === track.id;
                const liked = isLiked(track.id);
                return (
                  <TouchableScale
                    key={`${track.id}-${index}`}
                    accessibilityLabel={`Play ${track.name}`}
                    allowNestedControls
                    style={[styles.trackRow, active && styles.trackRowActive]}
                    onPress={() => playResult(index)}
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
                    <Image source={{ uri: track.imageSmall || track.image }} style={styles.trackArt} />
                    <View style={styles.trackMain}>
                      <Text style={[styles.trackName, active && styles.trackNameActive]} numberOfLines={1}>{track.name}</Text>
                      <Text style={styles.trackArtist} numberOfLines={1}>{track.artists || track.artist || 'Unknown artist'}</Text>
                    </View>
                    {isDesktop && <Text style={styles.trackAlbum} numberOfLines={1}>{track.album || 'Single'}</Text>}
                    {isDesktop && <Text style={styles.trackTime}>{formatDuration(track.duration)}</Text>}
                    <View style={styles.rowActions}>
                      <TouchableScale
                        accessibilityLabel={liked ? 'Unlike song' : 'Like song'}
                        style={[styles.rowAction, liked && styles.rowActionLiked]}
                        onPress={(event) => { stop(event); toggleLike(track); }}
                      >
                        <Ionicons name={liked ? 'heart' : 'heart-outline'} size={18} color={liked ? C.rose : C.muted} />
                      </TouchableScale>
                      <TouchableScale
                        accessibilityLabel="Save to playlist"
                        style={styles.rowAction}
                        onPress={(event) => { stop(event); openPlaylistSelector(track); }}
                      >
                        <Ionicons name="bookmark-outline" size={18} color={C.muted} />
                      </TouchableScale>
                    </View>
                  </TouchableScale>
                );
              })}
            </View>

            {hasMoreSearch && (
              <TouchableScale
                style={styles.loadMoreButton}
                disabled={isSearching}
                onPress={() => loadMoreSearchResults(query.trim() || lastSearchedQuery)}
              >
                {isSearching ? <ActivityIndicator color={C.accentDark} size="small" /> : <Ionicons name="add" size={18} color={C.accentDark} />}
                <Text style={styles.loadMoreText}>{isSearching ? 'Finding more…' : 'Show more songs'}</Text>
              </TouchableScale>
            )}
          </View>
        ) : (
          <View style={styles.stateCard}>
            <ActivityIndicator color={C.accent} size="large" />
            <Text style={[styles.stateText, { marginTop: 14 }]}>Searching the catalogue…</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  page: { alignItems: 'center', paddingTop: 40 },
  content: { width: '100%' },
  header: { marginBottom: 25 },
  kicker: { color: C.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 11 },
  heading: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 47, lineHeight: 51, fontWeight: '700', letterSpacing: -1.7 },
  headingMobile: { fontSize: 34, lineHeight: 39, letterSpacing: -1.1 },
  subtitle: { color: C.muted, fontSize: 14, marginTop: 12, lineHeight: 21 },
  searchShell: { minHeight: 70, borderRadius: 22, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, ...WEB_THEME.shadowSmall },
  searchShellActive: { borderColor: C.lineStrong },
  searchIconWrap: { width: 44, height: 44, borderRadius: 15, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 7 },
  searchInput: { flex: 1, minWidth: 0, height: 54, color: C.ink, fontSize: 16, fontWeight: '650', paddingHorizontal: 10, outlineStyle: 'none' },
  clearButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  searchHint: { height: 28, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: C.canvasSoft, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', marginLeft: 5 },
  searchHintText: { color: C.faint, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  discoveryArea: { marginTop: 28 },
  promptCard: { minHeight: 280, borderRadius: 26, backgroundColor: C.paperWarm, borderWidth: 1, borderColor: C.line, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 56, gap: 62 },
  promptCardMobile: { flexDirection: 'column', alignItems: 'flex-start', paddingHorizontal: 25, paddingVertical: 31, gap: 28 },
  promptArtwork: { width: 190, height: 190, alignItems: 'center', justifyContent: 'center' },
  promptDiscOuter: { width: 180, height: 180, borderRadius: 90, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.inkSoft },
  promptDiscMiddle: { width: 112, height: 112, borderRadius: 56, borderWidth: 1, borderColor: '#5A544C', alignItems: 'center', justifyContent: 'center' },
  promptDiscInner: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.accent },
  promptNote: { position: 'absolute' },
  promptCopy: { flex: 1, maxWidth: 590 },
  promptKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.7, marginBottom: 10 },
  promptTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 30, lineHeight: 35, fontWeight: '700', letterSpacing: -0.8 },
  promptText: { color: C.muted, fontSize: 13, lineHeight: 21, marginTop: 12 },
  quickSection: { marginTop: 28 },
  quickLabel: { color: C.faint, fontSize: 9, fontWeight: '900', letterSpacing: 1.7, marginBottom: 12 },
  quickChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  quickChip: { minHeight: 43, paddingHorizontal: 15, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 9 },
  quickChipText: { color: C.inkSoft, fontSize: 12, fontWeight: '750' },
  resultsSection: { marginTop: 34 },
  resultsHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 17, gap: 15 },
  resultsKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.6, marginBottom: 6 },
  resultsTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 27, fontWeight: '700', letterSpacing: -0.7 },
  resultsCount: { color: C.muted, fontSize: 11 },
  resultList: { borderWidth: 1, borderColor: C.line, borderRadius: 21, backgroundColor: C.paper, overflow: 'hidden' },
  tableHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: C.line, gap: 12, backgroundColor: C.canvasSoft },
  tableLabel: { color: C.faint, fontSize: 8, fontWeight: '900', letterSpacing: 1.2 },
  trackRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: C.line, gap: 12, backgroundColor: C.paper },
  trackRowActive: { backgroundColor: '#FFF7F2' },
  indexCell: { width: 38, alignItems: 'center' },
  indexText: { color: C.faint, fontSize: 10, fontWeight: '750' },
  trackArt: { width: 48, height: 48, borderRadius: 12, backgroundColor: C.paperWarm },
  trackMain: { flex: 1, minWidth: 0 },
  trackName: { color: C.ink, fontSize: 13, fontWeight: '800' },
  trackNameActive: { color: C.accentDark },
  trackArtist: { color: C.muted, fontSize: 10, marginTop: 4 },
  trackAlbum: { width: 210, color: C.muted, fontSize: 11 },
  trackTime: { width: 56, color: C.faint, fontSize: 10, textAlign: 'right' },
  rowActions: { width: 100, flexDirection: 'row', justifyContent: 'flex-end', gap: 5 },
  rowAction: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowActionLiked: { backgroundColor: '#F7E6E3' },
  loadMoreButton: { alignSelf: 'center', minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  loadMoreText: { color: C.accentDark, fontSize: 12, fontWeight: '800' },
  stateCard: { minHeight: 330, alignItems: 'center', justifyContent: 'center', marginTop: 28, paddingHorizontal: 24, borderRadius: 24, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper },
  stateIcon: { width: 68, height: 68, borderRadius: 22, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  stateTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  stateText: { color: C.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', maxWidth: 430, marginTop: 7 },
  primaryButton: { height: 44, borderRadius: 14, paddingHorizontal: 17, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 18 },
  primaryButtonText: { color: C.paper, fontSize: 12, fontWeight: '850' },
});
