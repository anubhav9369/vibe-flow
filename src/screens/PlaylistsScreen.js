import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  Alert,
  TextInput,
  Modal,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { THEME } from '../constants/theme';
import TouchableScale from '../components/TouchableScale';
import ImportPlaylistModal from '../components/ImportPlaylistModal';

const T = THEME.colors;
const { width: SW } = Dimensions.get('window');

export default function PlaylistsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const {
    favorites,
    userPlaylists,
    createPlaylist,
    deletePlaylist,
    renamePlaylist,
  } = useApp();

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [activeRenamePlaylist, setActiveRenamePlaylist] = useState(null);
  const [renameText, setRenameText] = useState('');

  const handleOpenLiked = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate('Playlist', {
      playlist: {
        id: 'liked_songs',
        name: 'Liked Songs',
        desc: 'Favorite tracks curated by you',
        image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&fit=crop',
        tracks: favorites,
        isLikedCollection: true,
      },
    });
  };

  const handleOpenCustomPlaylist = (playlist) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const coverImage =
      playlist.tracks.length > 0
        ? playlist.tracks[0].image
        : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&fit=crop';

    navigation.navigate('Playlist', {
      playlist: {
        id: playlist.id,
        name: playlist.name,
        desc: `${playlist.tracks.length} track${playlist.tracks.length === 1 ? '' : 's'}`,
        image: coverImage,
        tracks: playlist.tracks,
        isCustom: true,
      },
    });
  };

  const handleCreateSubmit = () => {
    if (!newPlaylistName.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setCreateModalVisible(false);
  };

  const handleRenameSubmit = () => {
    if (!renameText.trim() || !activeRenamePlaylist) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    renamePlaylist(activeRenamePlaylist.id, renameText.trim());
    setActiveRenamePlaylist(null);
    setRenameText('');
  };

  const handlePlaylistLongPress = (playlist) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      playlist.name,
      'Manage playlist options',
      [
        {
          text: 'Rename',
          onPress: () => {
            setActiveRenamePlaylist(playlist);
            setRenameText(playlist.name);
          },
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Delete Playlist?',
              `Are you sure you want to delete "${playlist.name}"?`,
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    deletePlaylist(playlist.id);
                  },
                },
              ]
            );
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const renderPlaylistItem = ({ item }) => {
    const cover =
      item.tracks.length > 0 ? item.tracks[0].image || item.tracks[0].imageSmall : null;

    return (
      <TouchableScale
        style={styles.playlistCard}
        onPress={() => handleOpenCustomPlaylist(item)}
        onLongPress={() => handlePlaylistLongPress(item)}
      >
        <View style={styles.cardCoverWrap}>
          {cover ? (
            <Image source={{ uri: cover }} style={styles.cardCover} />
          ) : (
            <LinearGradient
              colors={['#1F1F24', '#0A0A0C']}
              style={[styles.cardCover, styles.emptyCover]}
            >
              <Ionicons name="musical-notes" size={30} color={T.accentNeon} />
            </LinearGradient>
          )}
        </View>

        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.cardSubtitle}>
            {item.tracks.length} song{item.tracks.length === 1 ? '' : 's'} • Playlist
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.25)" />
      </TouchableScale>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <LinearGradient
        colors={['#121218', '#0A0A0C', '#000000']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerKicker}>YOUR LIBRARY</Text>
          <Text style={styles.headerTitle}>Playlists</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableScale
            style={styles.newPlaylistBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setImportModalVisible(true);
            }}
          >
            <Ionicons name="download-outline" size={20} color="#FFF" />
            <Text style={styles.newPlaylistText}>Import</Text>
          </TouchableScale>
          <TouchableScale
            style={styles.newPlaylistBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setCreateModalVisible(true);
            }}
          >
            <Ionicons name="add" size={24} color="#FFF" />
            <Text style={styles.newPlaylistText}>New</Text>
          </TouchableScale>
        </View>
      </View>

      <FlatList
        data={userPlaylists}
        keyExtractor={(item) => item.id}
        renderItem={renderPlaylistItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 140, paddingHorizontal: 16 }}
        ListHeaderComponent={
          <View style={styles.topSection}>
            {/* Liked Songs Special Card */}
            <TouchableScale style={styles.likedCard} onPress={handleOpenLiked}>
              <LinearGradient
                colors={['#1F1F24', '#0A0A0C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.likedIconWrap}
              >
                <Ionicons name="heart" size={26} color="#EF4444" />
              </LinearGradient>
              <View style={styles.cardInfo}>
                <Text style={styles.likedTitle}>Liked Songs</Text>
                <Text style={styles.cardSubtitle}>
                  {favorites.length} song{favorites.length === 1 ? '' : 's'} • Auto Collection
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.3)" />
            </TouchableScale>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Created By You</Text>
              <Text style={styles.sectionCount}>{userPlaylists.length}</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="folder-open-outline" size={38} color={T.accentNeon} />
            </View>
            <Text style={styles.emptyTitle}>No Playlists Yet</Text>
            <Text style={styles.emptyText}>
              Create your own playlist or search any track and tap add to save it to your personal collection.
            </Text>
            <TouchableScale
              style={styles.emptyActionBtn}
              onPress={() => setCreateModalVisible(true)}
            >
              <Ionicons name="add-circle-outline" size={20} color={T.onAccent} />
              <Text style={styles.emptyActionText}>Create First Playlist</Text>
            </TouchableScale>
            <TouchableScale
              style={styles.emptyImportBtn}
              onPress={() => setImportModalVisible(true)}
            >
              <Ionicons name="download-outline" size={20} color="#FFF" />
              <Text style={styles.emptyImportText}>Import from Spotify</Text>
            </TouchableScale>
          </View>
        }
      />

      {/* Import from Spotify */}
      <ImportPlaylistModal
        visible={importModalVisible}
        onClose={() => setImportModalVisible(false)}
        onOpenPlaylist={handleOpenCustomPlaylist}
      />

      {/* Create Playlist Modal */}
      <Modal
        visible={createModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>New Playlist</Text>
            <Text style={styles.dialogSubtitle}>Give your collection a great title</Text>
            <TextInput
              style={styles.dialogInput}
              placeholder="e.g. Midnight Beats, Road Trip..."
              placeholderTextColor="rgba(255,255,255,0.3)"
              autoFocus
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
              onSubmitEditing={handleCreateSubmit}
            />
            <View style={styles.dialogActions}>
              <TouchableScale
                style={styles.dialogCancelBtn}
                onPress={() => {
                  setNewPlaylistName('');
                  setCreateModalVisible(false);
                }}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </TouchableScale>
              <TouchableScale
                style={[
                  styles.dialogConfirmBtn,
                  !newPlaylistName.trim() && { opacity: 0.5 },
                ]}
                disabled={!newPlaylistName.trim()}
                onPress={handleCreateSubmit}
              >
                <Text style={styles.dialogConfirmText}>Create</Text>
              </TouchableScale>
            </View>
          </View>
        </View>
      </Modal>

      {/* Rename Playlist Modal */}
      <Modal
        visible={!!activeRenamePlaylist}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveRenamePlaylist(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Rename Playlist</Text>
            <TextInput
              style={styles.dialogInput}
              autoFocus
              value={renameText}
              onChangeText={setRenameText}
              onSubmitEditing={handleRenameSubmit}
            />
            <View style={styles.dialogActions}>
              <TouchableScale
                style={styles.dialogCancelBtn}
                onPress={() => {
                  setActiveRenamePlaylist(null);
                  setRenameText('');
                }}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </TouchableScale>
              <TouchableScale
                style={[
                  styles.dialogConfirmBtn,
                  !renameText.trim() && { opacity: 0.5 },
                ]}
                disabled={!renameText.trim()}
                onPress={handleRenameSubmit}
              >
                <Text style={styles.dialogConfirmText}>Save</Text>
              </TouchableScale>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: T.bgPrimary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
  },
  headerKicker: {
    fontSize: 11,
    fontWeight: '800',
    color: T.accentNeon,
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFF',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  newPlaylistText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
  },
  topSection: {
    marginTop: 4,
    marginBottom: 8,
  },
  likedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 20,
  },
  likedIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  likedTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: T.textSecondary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  sectionCount: {
    fontSize: 13,
    fontWeight: '700',
    color: T.accentNeon,
  },
  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  cardCoverWrap: {
    width: 52,
    height: 52,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: 14,
    backgroundColor: '#141418',
  },
  cardCover: {
    width: '100%',
    height: '100%',
  },
  emptyCover: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 3,
  },
  cardSubtitle: {
    fontSize: 12,
    color: T.textMuted,
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(15, 150, 156, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(15, 150, 156, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 13,
    color: T.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.accentPrimary,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    ...THEME.shadows.glow,
  },
  emptyActionText: {
    color: T.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyImportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
  },
  emptyImportText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialogCard: {
    width: '100%',
    backgroundColor: '#141418',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 20,
    ...THEME.shadows.glowHeavy,
  },
  dialogTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 4,
  },
  dialogSubtitle: {
    fontSize: 13,
    color: T.textSecondary,
    marginBottom: 16,
  },
  dialogInput: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFF',
    fontSize: 15,
    marginBottom: 18,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  dialogCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  dialogCancelText: {
    color: T.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  dialogConfirmBtn: {
    backgroundColor: T.accentPrimary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  dialogConfirmText: {
    color: T.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
