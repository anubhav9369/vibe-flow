import React, { useEffect, useRef, useState } from 'react';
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
import useResponsive from '../hooks/useResponsive';
import TouchableScale from '../components/TouchableScale';
import ImportPlaylistModal from '../components/ImportPlaylistModal';
import { isSpotifyShortLink, parseSpotifyPlaylistId } from '../services/SpotifyImporter';

const C = WEB_THEME.colors;

const isSpotifyPlaylistLink = (value) =>
  !!parseSpotifyPlaylistId(String(value || '').trim()) || isSpotifyShortLink(value);

function stop(event) {
  event?.stopPropagation?.();
}

function EmptyCover({ icon = 'musical-notes' }) {
  return (
    <LinearGradient colors={[C.paperWarm, C.paperDeep]} style={[styles.coverFill, styles.emptyCover]}>
      <View style={styles.emptyCoverDisc}>
        <Ionicons name={icon} size={27} color={C.accentDark} />
      </View>
    </LinearGradient>
  );
}

export default function PlaylistsScreen({ navigation }) {
  const { isDesktop, isTablet, pageGutter, contentMaxWidth } = useResponsive();
  const {
    favorites,
    userPlaylists,
    createPlaylist,
    deletePlaylist,
    renamePlaylist,
  } = useApp();

  const [createVisible, setCreateVisible] = useState(false);
  const [importVisible, setImportVisible] = useState(false);
  const [newName, setNewName] = useState('');
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [importLink, setImportLink] = useState('');
  const [importAutoStart, setImportAutoStart] = useState(false);
  const [recoveringPlaylistId, setRecoveringPlaylistId] = useState(null);
  const recoveryAttempts = useRef(new Set());

  const cardWidth = isDesktop ? '31.8%' : isTablet ? '48.5%' : '100%';
  const newNameIsSpotify = isSpotifyPlaylistLink(newName);

  const openImport = (link = '', autoStart = false) => {
    setImportLink(String(link || '').trim());
    setImportAutoStart(autoStart);
    setImportVisible(true);
  };

  const closeImport = () => {
    setImportVisible(false);
    setImportLink('');
    setImportAutoStart(false);
    setRecoveringPlaylistId(null);
  };

  useEffect(() => {
    if (importVisible || createVisible) return;
    const accidentalPlaylist = userPlaylists.find(
      (playlist) =>
        playlist?.id &&
        (!playlist.tracks || playlist.tracks.length === 0) &&
        isSpotifyPlaylistLink(playlist.name) &&
        !recoveryAttempts.current.has(playlist.id)
    );
    if (!accidentalPlaylist) return;

    recoveryAttempts.current.add(accidentalPlaylist.id);
    setRecoveringPlaylistId(accidentalPlaylist.id);
    openImport(accidentalPlaylist.name, true);
  }, [userPlaylists, importVisible, createVisible]);

  const openLiked = () => {
    navigation.navigate('Playlist', {
      playlist: {
        id: 'liked_songs',
        name: 'Liked Songs',
        desc: 'The tracks you chose to keep close',
        tracks: favorites,
        isLikedCollection: true,
      },
    });
  };

  const openPlaylist = (playlist) => {
    navigation.navigate('Playlist', {
      playlist: {
        ...playlist,
        desc: `${playlist.tracks.length} track${playlist.tracks.length === 1 ? '' : 's'}`,
        isCustom: true,
      },
    });
  };

  const submitCreate = () => {
    const name = newName.trim();
    if (!name) return;

    setNewName('');
    setCreateVisible(false);
    if (isSpotifyPlaylistLink(name)) {
      openImport(name, true);
      return;
    }
    createPlaylist(name);
  };

  const startRename = (playlist) => {
    setOpenMenuId(null);
    setRenameTarget(playlist);
    setRenameText(playlist.name);
  };

  const submitRename = () => {
    if (!renameTarget || !renameText.trim()) return;
    renamePlaylist(renameTarget.id, renameText.trim());
    setRenameTarget(null);
    setRenameText('');
  };

  const requestDelete = (playlist) => {
    setOpenMenuId(null);
    const confirmed = typeof window === 'undefined'
      ? true
      : window.confirm(`Delete “${playlist.name}”? The songs themselves will stay in the catalogue.`);
    if (confirmed) deletePlaylist(playlist.id);
  };

  const renderDialog = ({ visible, title, subtitle, value, setValue, onClose, onSubmit, action }) => (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.dialog}>
          <View style={styles.dialogIcon}><Ionicons name="albums-outline" size={23} color={C.accentDark} /></View>
          <Text style={styles.dialogTitle}>{title}</Text>
          {subtitle ? <Text style={styles.dialogSubtitle}>{subtitle}</Text> : null}
          <TextInput
            accessibilityLabel="Playlist name"
            style={styles.dialogInput}
            placeholder="Give it a memorable name"
            placeholderTextColor={C.faint}
            value={value}
            onChangeText={setValue}
            onSubmitEditing={onSubmit}
            autoFocus
          />
          <View style={styles.dialogActions}>
            <TouchableScale style={styles.dialogCancel} onPress={onClose}>
              <Text style={styles.dialogCancelText}>Cancel</Text>
            </TouchableScale>
            <TouchableScale style={styles.dialogConfirm} onPress={onSubmit} disabled={!value.trim()}>
              <Text style={styles.dialogConfirmText}>{action}</Text>
            </TouchableScale>
          </View>
        </View>
      </View>
    </Modal>
  );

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
        <View style={[styles.header, !isTablet && styles.headerMobile]}>
          <View style={styles.headerCopy}>
            <Text style={styles.kicker}>YOUR COLLECTION</Text>
            <Text style={[styles.heading, !isDesktop && styles.headingMobile]}>Saved for the{isTablet ? '\n' : ' '}right moment.</Text>
            <Text style={styles.subtitle}>Build playlists by hand, collect your likes, or bring over a public Spotify playlist.</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableScale style={styles.secondaryButton} onPress={() => openImport()}>
              <Ionicons name="download-outline" size={18} color={C.ink} />
              <Text style={styles.secondaryButtonText}>Import Spotify</Text>
            </TouchableScale>
            <TouchableScale style={styles.primaryButton} onPress={() => setCreateVisible(true)}>
              <Ionicons name="add" size={19} color={C.paper} />
              <Text style={styles.primaryButtonText}>New playlist</Text>
            </TouchableScale>
          </View>
        </View>

        <TouchableScale style={[styles.likedHero, !isDesktop && styles.likedHeroMobile]} onPress={openLiked} scaleTo={0.995}>
          <View style={[styles.likedArtwork, !isTablet && styles.likedArtworkMobile]}>
            {favorites[0]?.image ? (
              <>
                <Image source={{ uri: favorites[0].image }} style={styles.coverFill} />
                <View style={styles.likedWash} />
              </>
            ) : (
              <LinearGradient colors={[C.accentSoft, '#D7A995']} style={styles.coverFill} />
            )}
            <View style={styles.heartDisc}>
              <Ionicons name="heart" size={39} color={C.paper} />
            </View>
          </View>

          <View style={styles.likedCopy}>
            <Text style={styles.likedKicker}>AUTOMATIC COLLECTION</Text>
            <Text style={styles.likedTitle}>Liked Songs</Text>
            <Text style={styles.likedText}>Every song you heart, gathered in one warm corner.</Text>
            <View style={styles.likedMetaRow}>
              <View style={styles.avatarStack}>
                {favorites.slice(0, 3).map((song, index) => (
                  <Image key={`${song.id}-${index}`} source={{ uri: song.imageSmall || song.image }} style={[styles.tinyArt, { marginLeft: index ? -8 : 0 }]} />
                ))}
                {favorites.length === 0 && <View style={styles.tinyArtEmpty}><Ionicons name="musical-note" size={11} color={C.accentDark} /></View>}
              </View>
              <Text style={styles.likedCount}>{favorites.length} song{favorites.length === 1 ? '' : 's'}</Text>
            </View>
          </View>

          <View style={styles.openCollectionButton}>
            <Ionicons name="arrow-forward" size={20} color={C.paper} />
          </View>
        </TouchableScale>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionKicker}>CURATED BY YOU</Text>
            <Text style={styles.sectionTitle}>Your playlists</Text>
          </View>
          <Text style={styles.sectionCount}>{userPlaylists.length} collection{userPlaylists.length === 1 ? '' : 's'}</Text>
        </View>

        {userPlaylists.length > 0 ? (
          <View style={styles.grid}>
            {userPlaylists.map((playlist) => {
              const cover = playlist.tracks[0]?.image || playlist.tracks[0]?.imageSmall;
              const menuOpen = openMenuId === playlist.id;
              return (
                <View key={playlist.id} style={[styles.cardWrap, { width: cardWidth }, menuOpen && { zIndex: 20 }]}>
                  <TouchableScale style={styles.playlistCard} onPress={() => openPlaylist(playlist)} scaleTo={0.99}>
                    <View style={styles.cardArtwork}>
                      {cover ? <Image source={{ uri: cover }} style={styles.coverFill} /> : <EmptyCover />}
                      {playlist.importedFrom === 'spotify' && (
                        <View style={styles.spotifyTag}>
                          <Ionicons name="musical-notes" size={11} color={C.ink} />
                          <Text style={styles.spotifyTagText}>IMPORTED</Text>
                        </View>
                      )}
                      <View style={styles.cardPlayButton}>
                        <Ionicons name="arrow-forward" size={18} color={C.ink} />
                      </View>
                    </View>
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle} numberOfLines={1}>{playlist.name}</Text>
                      <Text style={styles.cardMeta}>{playlist.tracks.length} song{playlist.tracks.length === 1 ? '' : 's'} · Playlist</Text>
                    </View>
                  </TouchableScale>

                  <TouchableScale
                    accessibilityLabel={`Manage ${playlist.name}`}
                    style={styles.cardMenuButton}
                    onPress={(event) => {
                      stop(event);
                      setOpenMenuId(menuOpen ? null : playlist.id);
                    }}
                  >
                    <Ionicons name="ellipsis-horizontal" size={18} color={C.inkSoft} />
                  </TouchableScale>

                  {menuOpen && (
                    <View style={styles.cardMenu}>
                      <TouchableScale style={styles.menuItem} onPress={() => startRename(playlist)}>
                        <Ionicons name="pencil-outline" size={16} color={C.inkSoft} />
                        <Text style={styles.menuItemText}>Rename</Text>
                      </TouchableScale>
                      <View style={styles.menuDivider} />
                      <TouchableScale style={styles.menuItem} onPress={() => requestDelete(playlist)}>
                        <Ionicons name="trash-outline" size={16} color={C.rose} />
                        <Text style={[styles.menuItemText, { color: C.rose }]}>Delete</Text>
                      </TouchableScale>
                    </View>
                  )}
                </View>
              );
            })}

            <TouchableScale style={[styles.createCard, { width: cardWidth }]} onPress={() => setCreateVisible(true)}>
              <View style={styles.createCardIcon}><Ionicons name="add" size={28} color={C.accentDark} /></View>
              <Text style={styles.createCardTitle}>Create a new playlist</Text>
              <Text style={styles.createCardText}>Start empty and add songs as you explore.</Text>
            </TouchableScale>
          </View>
        ) : (
          <View style={[styles.emptyPanel, !isTablet && styles.emptyPanelMobile]}>
            <View style={styles.emptyArt}>
              <View style={styles.emptyArtCardOne} />
              <View style={styles.emptyArtCardTwo} />
              <View style={styles.emptyArtCardThree}><Ionicons name="musical-notes" size={37} color={C.accentDark} /></View>
            </View>
            <View style={styles.emptyCopy}>
              <Text style={styles.emptyKicker}>A BLANK SHELF</Text>
              <Text style={styles.emptyTitle}>Make room for your first playlist.</Text>
              <Text style={styles.emptyText}>Create one from scratch or import a public Spotify playlist and we’ll match the songs for you.</Text>
              <View style={styles.emptyActions}>
                <TouchableScale style={styles.primaryButton} onPress={() => setCreateVisible(true)}>
                  <Ionicons name="add" size={19} color={C.paper} />
                  <Text style={styles.primaryButtonText}>Create playlist</Text>
                </TouchableScale>
                <TouchableScale style={styles.secondaryButton} onPress={() => openImport()}>
                  <Ionicons name="download-outline" size={18} color={C.ink} />
                  <Text style={styles.secondaryButtonText}>Import instead</Text>
                </TouchableScale>
              </View>
            </View>
          </View>
        )}
      </View>

      <ImportPlaylistModal
        visible={importVisible}
        initialLink={importLink}
        autoStart={importAutoStart}
        onClose={closeImport}
        onImportComplete={() => {
          if (recoveringPlaylistId) deletePlaylist(recoveringPlaylistId);
          setRecoveringPlaylistId(null);
        }}
        onOpenPlaylist={openPlaylist}
      />

      {renderDialog({
        visible: createVisible,
        title: newNameIsSpotify ? 'Spotify link detected' : 'Create a playlist',
        subtitle: newNameIsSpotify
          ? 'This will import the songs instead of creating an empty playlist.'
          : 'Choose a name that fits the feeling.',
        value: newName,
        setValue: setNewName,
        onClose: () => { setCreateVisible(false); setNewName(''); },
        onSubmit: submitCreate,
        action: newNameIsSpotify ? 'Import playlist' : 'Create',
      })}

      {renderDialog({
        visible: !!renameTarget,
        title: 'Rename playlist',
        subtitle: 'Your songs will stay exactly where they are.',
        value: renameText,
        setValue: setRenameText,
        onClose: () => { setRenameTarget(null); setRenameText(''); },
        onSubmit: submitRename,
        action: 'Save name',
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  page: { alignItems: 'center', paddingTop: 40 },
  content: { width: '100%' },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 35, marginBottom: 30 },
  headerMobile: { flexDirection: 'column', alignItems: 'flex-start', gap: 19 },
  headerCopy: { flex: 1, maxWidth: 720 },
  kicker: { color: C.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginBottom: 11 },
  heading: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 47, lineHeight: 51, fontWeight: '700', letterSpacing: -1.7 },
  headingMobile: { fontSize: 34, lineHeight: 39, letterSpacing: -1.1 },
  subtitle: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 12, maxWidth: 620 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  primaryButton: { height: 45, borderRadius: 14, paddingHorizontal: 17, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 7 },
  primaryButtonText: { color: C.paper, fontSize: 12, fontWeight: '850' },
  secondaryButton: { height: 45, borderRadius: 14, paddingHorizontal: 16, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 7 },
  secondaryButtonText: { color: C.ink, fontSize: 12, fontWeight: '800' },
  likedHero: { minHeight: 250, borderRadius: 28, backgroundColor: C.ink, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', padding: 24, ...WEB_THEME.shadow },
  likedHeroMobile: { flexDirection: 'column', alignItems: 'stretch' },
  likedArtwork: { width: 200, height: 200, borderRadius: 21, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginRight: 34 },
  likedArtworkMobile: { width: '100%', aspectRatio: 1.8, height: undefined, marginRight: 0, marginBottom: 22 },
  coverFill: { width: '100%', height: '100%' },
  likedWash: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(86,43,32,0.36)' },
  heartDisc: { position: 'absolute', width: 82, height: 82, borderRadius: 28, backgroundColor: 'rgba(41,37,31,0.82)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  likedCopy: { flex: 1, paddingVertical: 12 },
  likedKicker: { color: C.accentSoft, fontSize: 9, fontWeight: '900', letterSpacing: 1.8, marginBottom: 11 },
  likedTitle: { color: C.paper, fontFamily: WEB_THEME.fonts.display, fontSize: 39, fontWeight: '700', letterSpacing: -1.2 },
  likedText: { color: '#C9C1B7', fontSize: 13, lineHeight: 20, marginTop: 9, maxWidth: 480 },
  likedMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 25 },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  tinyArt: { width: 27, height: 27, borderRadius: 9, borderWidth: 2, borderColor: C.ink },
  tinyArtEmpty: { width: 27, height: 27, borderRadius: 9, borderWidth: 2, borderColor: C.ink, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' },
  likedCount: { color: '#C9C1B7', fontSize: 10, fontWeight: '750', marginLeft: 10 },
  openCollectionButton: { width: 50, height: 50, borderRadius: 17, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginHorizontal: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 39, marginBottom: 17 },
  sectionKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.6, marginBottom: 6 },
  sectionTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 28, fontWeight: '700', letterSpacing: -0.7 },
  sectionCount: { color: C.muted, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'stretch' },
  cardWrap: { position: 'relative', minWidth: 0 },
  playlistCard: { height: '100%', borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, overflow: 'hidden' },
  cardArtwork: { width: '100%', aspectRatio: 1.55, backgroundColor: C.paperWarm, overflow: 'hidden' },
  emptyCover: { alignItems: 'center', justifyContent: 'center' },
  emptyCoverDisc: { width: 68, height: 68, borderRadius: 24, backgroundColor: 'rgba(255,253,248,0.68)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.lineStrong },
  spotifyTag: { position: 'absolute', top: 10, left: 10, height: 25, borderRadius: 9, paddingHorizontal: 8, backgroundColor: 'rgba(255,253,248,0.92)', flexDirection: 'row', alignItems: 'center', gap: 5 },
  spotifyTagText: { color: C.ink, fontSize: 7, fontWeight: '900', letterSpacing: 0.8 },
  cardPlayButton: { position: 'absolute', right: 11, bottom: 11, width: 39, height: 39, borderRadius: 13, backgroundColor: 'rgba(255,253,248,0.94)', alignItems: 'center', justifyContent: 'center', ...WEB_THEME.shadowSmall },
  cardBody: { padding: 15, paddingRight: 48 },
  cardTitle: { color: C.ink, fontSize: 14, fontWeight: '850' },
  cardMeta: { color: C.muted, fontSize: 10, marginTop: 5 },
  cardMenuButton: { position: 'absolute', right: 9, bottom: 16, width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.canvasSoft },
  cardMenu: { position: 'absolute', right: 8, bottom: 52, width: 140, borderRadius: 14, backgroundColor: C.paper, borderWidth: 1, borderColor: C.lineStrong, padding: 6, ...WEB_THEME.shadow },
  menuItem: { minHeight: 37, borderRadius: 10, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
  menuItemText: { color: C.inkSoft, fontSize: 11, fontWeight: '750' },
  menuDivider: { height: 1, backgroundColor: C.line, marginVertical: 3 },
  createCard: { minHeight: 245, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineStrong, backgroundColor: 'rgba(255,253,248,0.48)', alignItems: 'center', justifyContent: 'center', padding: 25 },
  createCardIcon: { width: 57, height: 57, borderRadius: 19, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  createCardTitle: { color: C.ink, fontSize: 13, fontWeight: '850', textAlign: 'center' },
  createCardText: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 6, maxWidth: 210 },
  emptyPanel: { minHeight: 330, borderRadius: 26, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 60, gap: 65 },
  emptyPanelMobile: { flexDirection: 'column', alignItems: 'flex-start', paddingHorizontal: 24, paddingVertical: 38, gap: 33 },
  emptyArt: { width: 190, height: 170, alignItems: 'center', justifyContent: 'center' },
  emptyArtCardOne: { position: 'absolute', width: 112, height: 112, borderRadius: 18, backgroundColor: C.paperDeep, transform: [{ rotate: '-12deg' }, { translateX: -20 }] },
  emptyArtCardTwo: { position: 'absolute', width: 112, height: 112, borderRadius: 18, backgroundColor: C.accentSoft, transform: [{ rotate: '10deg' }, { translateX: 22 }] },
  emptyArtCardThree: { width: 112, height: 112, borderRadius: 18, backgroundColor: C.paperWarm, borderWidth: 1, borderColor: C.lineStrong, alignItems: 'center', justifyContent: 'center' },
  emptyCopy: { flex: 1, maxWidth: 560 },
  emptyKicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.7, marginBottom: 9 },
  emptyTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 29, lineHeight: 34, fontWeight: '700' },
  emptyText: { color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 9 },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 19 },
  modalBackdrop: { flex: 1, backgroundColor: C.overlay, alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 460, borderRadius: 24, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.paper, padding: 25, ...WEB_THEME.shadow },
  dialogIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  dialogTitle: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 25, fontWeight: '700', letterSpacing: -0.6 },
  dialogSubtitle: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  dialogInput: { height: 51, borderRadius: 14, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.canvasSoft, color: C.ink, fontSize: 14, paddingHorizontal: 14, marginTop: 20, outlineStyle: 'none' },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 18 },
  dialogCancel: { height: 42, borderRadius: 13, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  dialogCancelText: { color: C.muted, fontSize: 12, fontWeight: '750' },
  dialogConfirm: { height: 42, borderRadius: 13, paddingHorizontal: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  dialogConfirmText: { color: C.paper, fontSize: 12, fontWeight: '850' },
});
