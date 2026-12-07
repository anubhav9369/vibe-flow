import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useApp } from '../context/AppContext';
import { THEME } from '../constants/theme';
import TouchableScale from './TouchableScale';

const T = THEME.colors;

export default function PlaylistSelectorModal() {
  const { 
    playlistModalSong, 
    closePlaylistSelector, 
    userPlaylists, 
    createPlaylist, 
    toggleSongInPlaylist,
    favorites,
    toggleLike
  } = useApp();

  const [newPlaylistName, setNewPlaylistName] = useState('');

  if (!playlistModalSong) return null;

  const handleCreate = () => {
    if (!newPlaylistName.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const newId = createPlaylist(newPlaylistName.trim());
    toggleSongInPlaylist(newId, playlistModalSong);
    setNewPlaylistName('');
  };

  const handleToggleLiked = () => {
    Haptics.selectionAsync();
    toggleLike(playlistModalSong);
  };

  const isLiked = favorites.some(t => t.id === playlistModalSong.id);

  const renderPlaylistItem = ({ item }) => {
    const isAdded = item.tracks.some(t => t.id === playlistModalSong.id);
    const coverImage = item.tracks.length > 0 ? item.tracks[0].image : null;

    return (
      <TouchableScale 
        style={styles.playlistRow} 
        onPress={() => {
          Haptics.selectionAsync();
          toggleSongInPlaylist(item.id, playlistModalSong);
        }}
      >
        <View style={styles.coverWrap}>
          {coverImage ? (
            <Image source={{ uri: coverImage }} style={{ width: '100%', height: '100%' }} />
          ) : (
            <LinearGradient colors={['#333', '#111']} style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="musical-notes" size={24} color="#555" />
            </LinearGradient>
          )}
        </View>
        <View style={styles.playlistInfo}>
          <Text style={styles.playlistName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.playlistCount}>{item.tracks.length} songs</Text>
        </View>
        <Ionicons name={isAdded ? "checkmark-circle" : "ellipse-outline"} size={28} color={isAdded ? T.accentNeon : 'rgba(255,255,255,0.2)'} />
      </TouchableScale>
    );
  };

  return (
    <Modal visible={!!playlistModalSong} transparent animationType="slide" onRequestClose={closePlaylistSelector}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.overlay}>
          <TouchableScale style={StyleSheet.absoluteFillObject} onPress={closePlaylistSelector}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} />
          </TouchableScale>
          
          <View style={styles.modalContent}>
            <LinearGradient colors={['rgba(15,150,156,0.1)', 'transparent']} style={StyleSheet.absoluteFillObject} />
            
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.dragHandle} />
              <Text style={styles.title}>Add to Playlist</Text>
              <Text style={styles.subtitle} numberOfLines={1}>{playlistModalSong.name}</Text>
            </View>

            {/* Create New Playlist Input */}
            <View style={styles.createRow}>
              <View style={styles.inputWrap}>
                <Ionicons name="add" size={24} color={T.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="New playlist name..."
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={newPlaylistName}
                  onChangeText={setNewPlaylistName}
                  onSubmitEditing={handleCreate}
                />
              </View>
              {newPlaylistName.length > 0 && (
                <TouchableOpacity onPress={handleCreate} style={styles.createBtn}>
                  <Text style={styles.createBtnText}>Create</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.divider} />

            {/* Liked Songs Row */}
            <TouchableScale style={styles.playlistRow} onPress={handleToggleLiked}>
              <View style={styles.coverWrap}>
                <LinearGradient colors={['#1F1F24', '#0A0A0C']} style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="heart" size={24} color="#EF4444" />
                </LinearGradient>
              </View>
              <View style={styles.playlistInfo}>
                <Text style={styles.playlistName}>Liked Songs</Text>
                <Text style={styles.playlistCount}>{favorites.length} songs</Text>
              </View>
              <Ionicons name={isLiked ? "heart" : "heart-outline"} size={26} color={isLiked ? "#EF4444" : 'rgba(255,255,255,0.2)'} />
            </TouchableScale>

            {/* User Playlists List */}
            <FlatList
              data={userPlaylists}
              keyExtractor={item => item.id}
              renderItem={renderPlaylistItem}
              contentContainerStyle={{ paddingBottom: 40 }}
              showsVerticalScrollIndicator={false}
            />

            {/* Close Button */}
            <TouchableScale style={styles.closeBtn} onPress={closePlaylistSelector}>
              <Text style={styles.closeBtnText}>Done</Text>
            </TouchableScale>

          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    height: '75%',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    backgroundColor: T.bgPrimary,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  header: {
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 24,
    paddingHorizontal: 24,
  },
  dragHandle: {
    width: 40,
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 3,
    marginBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: T.accentNeon,
    fontWeight: '600',
  },
  
  createRow: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    marginBottom: 16,
    alignItems: 'center',
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 50,
  },
  inputIcon: { marginRight: 8 },
  input: {
    flex: 1,
    height: '100%',
    color: '#FFF',
    fontSize: 16,
    fontWeight: '500',
  },
  createBtn: {
    marginLeft: 12,
    backgroundColor: T.accentPrimary,
    paddingHorizontal: 16,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnText: {
    color: T.onAccent,
    fontWeight: '700',
    fontSize: 15,
  },

  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginHorizontal: 24,
    marginBottom: 16,
  },

  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  coverWrap: {
    width: 56,
    height: 56,
    borderRadius: 6,
    overflow: 'hidden',
    marginRight: 16,
  },
  playlistInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  playlistName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 4,
  },
  playlistCount: {
    fontSize: 13,
    color: T.textMuted,
  },

  closeBtn: {
    margin: 24,
    height: 56,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  closeBtnText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFF',
  },
});
