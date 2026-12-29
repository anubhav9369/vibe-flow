import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../context/AppContext';
import { WEB_THEME } from '../constants/webTheme';
import TouchableScale from './TouchableScale';

const C = WEB_THEME.colors;

export default function PlaylistSelectorModal() {
  const {
    playlistModalSong,
    closePlaylistSelector,
    userPlaylists,
    createPlaylist,
    toggleSongInPlaylist,
    favorites,
    toggleLike,
  } = useApp();
  const [newName, setNewName] = useState('');

  useEffect(() => {
    if (!playlistModalSong) setNewName('');
  }, [playlistModalSong]);

  if (!playlistModalSong) return null;

  const isLiked = favorites.some((track) => track.id === playlistModalSong.id);

  const createAndAdd = () => {
    const value = newName.trim();
    if (!value) return;
    const id = createPlaylist(value);
    if (id) toggleSongInPlaylist(id, playlistModalSong);
    setNewName('');
  };

  const CollectionRow = ({ playlist, likedCollection = false }) => {
    const added = likedCollection
      ? isLiked
      : playlist.tracks.some((track) => track.id === playlistModalSong.id);
    const cover = likedCollection ? null : playlist.tracks[0]?.image || playlist.tracks[0]?.imageSmall;

    return (
      <TouchableScale
        style={[styles.collectionRow, added && styles.collectionRowAdded]}
        scaleTo={0.99}
        onPress={() => likedCollection ? toggleLike(playlistModalSong) : toggleSongInPlaylist(playlist.id, playlistModalSong)}
      >
        <View style={styles.collectionCover}>
          {likedCollection ? (
            <LinearGradient colors={[C.accent, C.accentDark]} style={styles.fill}>
              <Ionicons name="heart" size={22} color={C.paper} />
            </LinearGradient>
          ) : cover ? (
            <Image source={{ uri: cover }} style={styles.fill} />
          ) : (
            <LinearGradient colors={[C.paperWarm, C.paperDeep]} style={styles.emptyCover}>
              <Ionicons name="musical-notes" size={21} color={C.accentDark} />
            </LinearGradient>
          )}
        </View>
        <View style={styles.collectionInfo}>
          <Text style={styles.collectionName} numberOfLines={1}>{likedCollection ? 'Liked Songs' : playlist.name}</Text>
          <Text style={styles.collectionCount}>{likedCollection ? favorites.length : playlist.tracks.length} song{(likedCollection ? favorites.length : playlist.tracks.length) === 1 ? '' : 's'}</Text>
        </View>
        <View style={[styles.checkCircle, added && styles.checkCircleAdded]}>
          {added && <Ionicons name="checkmark" size={15} color={C.paper} />}
        </View>
      </TouchableScale>
    );
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={closePlaylistSelector}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.songPreview}>
              <Image source={{ uri: playlistModalSong.imageSmall || playlistModalSong.image }} style={styles.songArt} />
              <View style={styles.songInfo}>
                <Text style={styles.kicker}>SAVE THIS SONG</Text>
                <Text style={styles.songTitle} numberOfLines={1}>{playlistModalSong.name}</Text>
                <Text style={styles.songArtist} numberOfLines={1}>{playlistModalSong.artists || playlistModalSong.artist}</Text>
              </View>
            </View>
            <TouchableScale accessibilityLabel="Close" style={styles.closeButton} onPress={closePlaylistSelector}>
              <Ionicons name="close" size={19} color={C.muted} />
            </TouchableScale>
          </View>

          <View style={styles.divider} />

          <Text style={styles.sectionLabel}>CHOOSE A COLLECTION</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
            <CollectionRow likedCollection playlist={{ tracks: [] }} />
            {userPlaylists.map((playlist) => <CollectionRow key={playlist.id} playlist={playlist} />)}
            {userPlaylists.length === 0 && (
              <Text style={styles.emptyText}>You have no custom playlists yet. Create one below and this song will be added automatically.</Text>
            )}
          </ScrollView>

          <View style={styles.createArea}>
            <Text style={styles.createLabel}>OR MAKE A NEW PLAYLIST</Text>
            <View style={styles.createRow}>
              <View style={styles.inputWrap}>
                <Ionicons name="add" size={18} color={C.faint} />
                <TextInput
                  accessibilityLabel="New playlist name"
                  style={styles.input}
                  placeholder="Playlist name"
                  placeholderTextColor={C.faint}
                  value={newName}
                  onChangeText={setNewName}
                  onSubmitEditing={createAndAdd}
                />
              </View>
              <TouchableScale style={styles.createButton} disabled={!newName.trim()} onPress={createAndAdd}>
                <Text style={styles.createButtonText}>Create & add</Text>
              </TouchableScale>
            </View>
          </View>

          <TouchableScale style={styles.doneButton} onPress={closePlaylistSelector}>
            <Text style={styles.doneButtonText}>Done</Text>
          </TouchableScale>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: C.overlay, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 600, maxHeight: '88%', borderRadius: 26, backgroundColor: C.paper, borderWidth: 1, borderColor: C.lineStrong, padding: 24, ...WEB_THEME.shadow },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  songPreview: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  songArt: { width: 58, height: 58, borderRadius: 15, backgroundColor: C.paperWarm, marginRight: 13 },
  songInfo: { flex: 1, minWidth: 0 },
  kicker: { color: C.accentDark, fontSize: 8, fontWeight: '900', letterSpacing: 1.5, marginBottom: 4 },
  songTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 20, fontWeight: '700' },
  songArtist: { color: C.muted, fontSize: 10, marginTop: 3 },
  closeButton: { width: 38, height: 38, borderRadius: 13, backgroundColor: C.canvasSoft, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: C.line, marginVertical: 19 },
  sectionLabel: { color: C.faint, fontSize: 8, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 },
  list: { maxHeight: 285 },
  listContent: { gap: 6, paddingBottom: 5 },
  collectionRow: { minHeight: 65, borderRadius: 15, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, borderWidth: 1, borderColor: 'transparent' },
  collectionRowAdded: { backgroundColor: '#FFF7F2', borderColor: C.accentSoft },
  collectionCover: { width: 46, height: 46, borderRadius: 12, overflow: 'hidden', backgroundColor: C.paperWarm, marginRight: 12 },
  fill: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  emptyCover: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  collectionInfo: { flex: 1, minWidth: 0 },
  collectionName: { color: C.ink, fontSize: 12, fontWeight: '800' },
  collectionCount: { color: C.muted, fontSize: 9, marginTop: 3 },
  checkCircle: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center' },
  checkCircleAdded: { backgroundColor: C.accent, borderColor: C.accent },
  emptyText: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', paddingHorizontal: 25, paddingVertical: 14 },
  createArea: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16, marginTop: 13 },
  createLabel: { color: C.faint, fontSize: 8, fontWeight: '900', letterSpacing: 1.4, marginBottom: 8 },
  createRow: { flexDirection: 'row', gap: 8 },
  inputWrap: { flex: 1, minWidth: 0, height: 46, borderRadius: 13, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.canvasSoft, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, height: '100%', color: C.ink, fontSize: 12, outlineStyle: 'none' },
  createButton: { height: 46, borderRadius: 13, paddingHorizontal: 15, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  createButtonText: { color: C.paper, fontSize: 11, fontWeight: '850' },
  doneButton: { height: 46, borderRadius: 14, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  doneButtonText: { color: C.accentDark, fontSize: 12, fontWeight: '850' },
});
