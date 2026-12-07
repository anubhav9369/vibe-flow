import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  Image,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { THEME } from '../constants/theme';
import TouchableScale from '../components/TouchableScale';

const T = THEME.colors;

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const {
    search,
    searchResults,
    isSearching,
    searchError,
    retrySearch,
    lastSearchedQuery,
    hasMoreSearch,
    loadMoreSearchResults,
    playSong,
    currentTrack,
    openPlaylistSelector,
    toggleLike,
    isLiked,
  } = useApp();

  const [query, setQuery] = useState('');
  const debounceRef = useRef(null);

  const handleQueryChange = (text) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (text.trim().length >= 2) {
        search(text.trim());
      }
    }, 350);
  };

  const handleClear = () => {
    setQuery('');
    search('');
    Keyboard.dismiss();
  };

  const handleSongPress = (song) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    playSong(song);
  };

  const renderTrackItem = ({ item }) => {
    const isCurrent = currentTrack?.id === item.id;
    const liked = isLiked(item.id);

    return (
      <TouchableScale
        style={[styles.trackRow, isCurrent && styles.trackRowActive]}
        onPress={() => handleSongPress(item)}
      >
        <Image
          source={{ uri: item.imageSmall || item.image }}
          style={styles.trackImage}
        />

        <View style={styles.trackDetails}>
          <Text
            style={[styles.trackName, isCurrent && styles.activeTrackName]}
            numberOfLines={1}
          >
            {item.name}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>
            {item.artists || item.artist}
          </Text>
        </View>

        {/* Favorite Button */}
        <TouchableScale
          style={styles.actionIconBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            toggleLike(item);
          }}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={22}
            color={liked ? '#EF4444' : 'rgba(255, 255, 255, 0.4)'}
          />
        </TouchableScale>

        {/* Add to Playlist Button */}
        <TouchableScale
          style={styles.actionIconBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            openPlaylistSelector(item);
          }}
        >
          <Ionicons name="bookmark-outline" size={22} color="rgba(255, 255, 255, 0.75)" />
        </TouchableScale>
      </TouchableScale>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <LinearGradient
        colors={['#000000', '#09090C', '#000000']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header & Search Bar */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Search</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color="rgba(255, 255, 255, 0.5)" style={{ marginRight: 10 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search songs, artists, hits..."
            placeholderTextColor="rgba(255, 255, 255, 0.35)"
            value={query}
            onChangeText={handleQueryChange}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableScale onPress={handleClear} style={{ padding: 4 }}>
              <Ionicons name="close-circle" size={18} color="rgba(255, 255, 255, 0.45)" />
            </TouchableScale>
          )}
        </View>
      </View>

      {/* Results / Error / Empty / Loading State */}
      {searchError ? (
        <TouchableScale style={styles.centeredState} onPress={retrySearch} scaleTo={0.97}>
          <View style={styles.searchPlaceholderIcon}>
            <Ionicons name="cloud-offline-outline" size={36} color="#FFFFFF" />
          </View>
          <Text style={styles.stateTitle}>Couldn't load songs, tap to retry</Text>
          <Text style={styles.stateSubtitle}>Check your connection and try again.</Text>
          <View style={styles.retryBtn}>
            <Ionicons name="refresh" size={16} color="#000" />
            <Text style={styles.retryText}>Retry</Text>
          </View>
        </TouchableScale>
      ) : isSearching && searchResults.length === 0 ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={styles.stateSubtitle}>Finding music...</Text>
        </View>
      ) : searchResults.length > 0 ? (
        <FlatList
          data={searchResults}
          keyExtractor={(item, index) => item.id + index}
          renderItem={renderTrackItem}
          contentContainerStyle={{ paddingBottom: 160, paddingHorizontal: 16 }}
          showsVerticalScrollIndicator={false}
          onEndReached={() => {
            if (hasMoreSearch && !isSearching) {
              loadMoreSearchResults(query);
            }
          }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            hasMoreSearch && isSearching ? (
              <View style={{ paddingVertical: 20 }}>
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            ) : null
          }
        />
      ) : query.trim().length >= 2 && lastSearchedQuery === query.trim() ? (
        <View style={styles.centeredState}>
          <View style={styles.searchPlaceholderIcon}>
            <Ionicons name="search-outline" size={36} color="#FFFFFF" />
          </View>
          <Text style={styles.stateTitle}>No songs found</Text>
          <Text style={styles.stateSubtitle}>Try a different song, artist or spelling.</Text>
        </View>
      ) : (
        <View style={styles.centeredState}>
          <View style={styles.searchPlaceholderIcon}>
            <Ionicons name="musical-notes-outline" size={38} color="#FFFFFF" />
          </View>
          <Text style={styles.stateTitle}>Find Any Track</Text>
          <Text style={styles.stateSubtitle}>
            Search your favorite songs and tap bookmark to add them directly to your custom playlists!
          </Text>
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
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: -0.5,
    marginBottom: 14,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 14,
    height: 50,
  },
  searchInput: {
    flex: 1,
    color: '#FFF',
    fontSize: 15,
    fontWeight: '500',
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  trackRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  activeTrackName: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  trackImage: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#141418',
    marginRight: 14,
  },
  trackDetails: {
    flex: 1,
    marginRight: 8,
  },
  trackName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 3,
  },
  trackArtist: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    fontWeight: '500',
  },
  actionIconBtn: {
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centeredState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 36,
  },
  searchPlaceholderIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 20,
    backgroundColor: '#FFF',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 16,
  },
  retryText: { color: '#000', fontWeight: '800', fontSize: 13 },
  stateTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 6,
  },
  stateSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
    lineHeight: 19,
  },
});
