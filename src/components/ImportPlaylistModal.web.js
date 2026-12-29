import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { WEB_THEME } from '../constants/webTheme';
import TouchableScale from './TouchableScale';
import {
  fetchSpotifyPlaylist,
  matchTracksToSaavn,
  parseSpotifyPlaylistId,
  isSpotifyShortLink,
  ImportError,
} from '../services/SpotifyImporter';

const C = WEB_THEME.colors;

export default function ImportPlaylistModal({
  visible,
  onClose,
  onOpenPlaylist,
  onImportComplete,
  initialLink = '',
  autoStart = false,
}) {
  const { importPlaylist } = useApp();
  const [link, setLink] = useState('');
  const [step, setStep] = useState('input');
  const [stage, setStage] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0, matched: 0, current: '' });
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showMissed, setShowMissed] = useState(false);
  const cancelSignal = useRef({ cancelled: false });
  const autoStartedLink = useRef('');

  const looksValid = !!parseSpotifyPlaylistId(link) || isSpotifyShortLink(link);

  useEffect(() => {
    if (!visible) {
      autoStartedLink.current = '';
      return;
    }
    setLink(String(initialLink || '').trim());
    setStep('input');
    setStage('');
    setResult(null);
    setErrorMsg('');
    setShowMissed(false);
    setProgress({ done: 0, total: 0, matched: 0, current: '' });
  }, [visible, initialLink]);

  const close = () => {
    cancelSignal.current.cancelled = true;
    onClose?.();
  };

  const startImport = async (sourceLink = null) => {
    const candidate = typeof sourceLink === 'string' ? sourceLink.trim() : link.trim();
    const candidateIsValid = !!parseSpotifyPlaylistId(candidate) || isSpotifyShortLink(candidate);
    if (!candidateIsValid) return;
    setLink(candidate);
    cancelSignal.current = { cancelled: false };
    const signal = cancelSignal.current;
    setStep('working');
    setStage('Reading the public Spotify playlist…');

    try {
      const spotifyPlaylist = await fetchSpotifyPlaylist(candidate);
      if (signal.cancelled) return;
      setProgress({ done: 0, total: spotifyPlaylist.tracks.length, matched: 0, current: '' });
      setStage(`Matching “${spotifyPlaylist.name}” · ${spotifyPlaylist.tracks.length} songs`);

      const { matched, missed } = await matchTracksToSaavn(spotifyPlaylist.tracks, {
        signal,
        onProgress: (next) => { if (!signal.cancelled) setProgress(next); },
      });
      if (signal.cancelled) return;
      if (!matched.length) {
        throw new ImportError('None of these songs could be matched in the music catalogue, so no playlist was created.', 'no_matches');
      }

      const playlist = importPlaylist(spotifyPlaylist.name, matched);
      onImportComplete?.(playlist);
      setResult({
        playlist,
        total: spotifyPlaylist.tracks.length,
        missed,
        maybeTruncated: spotifyPlaylist.maybeTruncated,
      });
      setStep('done');
    } catch (error) {
      if (signal.cancelled) return;
      setErrorMsg(error instanceof ImportError ? error.message : 'Something went wrong during the import. Please try again.');
      setStep('error');
    }
  };

  useEffect(() => {
    const seededLink = String(initialLink || '').trim();
    const validSeed = !!parseSpotifyPlaylistId(seededLink) || isSpotifyShortLink(seededLink);
    if (!visible || !autoStart || !validSeed || autoStartedLink.current === seededLink) return undefined;
    autoStartedLink.current = seededLink;
    const timer = setTimeout(() => startImport(seededLink), 80);
    return () => clearTimeout(timer);
    // startImport intentionally uses the seeded link argument, avoiding stale input state.
  }, [visible, initialLink, autoStart]);

  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  const inputStep = (
    <>
      <View style={styles.iconBadge}><Ionicons name="musical-notes" size={22} color={C.ink} /></View>
      <Text style={styles.kicker}>SPOTIFY IMPORT</Text>
      <Text style={styles.title}>Bring a playlist with you.</Text>
      <Text style={styles.subtitle}>Paste a public Spotify playlist link. Vibe Flow will read its tracks and find the closest catalogue matches, with no Spotify login required.</Text>
      <View style={styles.inputLabelRow}>
        <Text style={styles.inputLabel}>PLAYLIST LINK</Text>
        <Text style={styles.inputMeta}>PUBLIC PLAYLISTS ONLY</Text>
      </View>
      <TextInput
        accessibilityLabel="Spotify playlist link"
        style={[styles.input, link.length > 0 && !looksValid && styles.inputInvalid]}
        placeholder="https://open.spotify.com/playlist/…"
        placeholderTextColor={C.faint}
        value={link}
        onChangeText={setLink}
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={() => startImport()}
        returnKeyType="go"
        autoFocus
      />
      <View style={styles.tipRow}>
        <Ionicons name={link.length > 0 && !looksValid ? 'alert-circle-outline' : 'information-circle-outline'} size={16} color={link.length > 0 && !looksValid ? C.rose : C.sage} />
        <Text style={[styles.tipText, link.length > 0 && !looksValid && { color: C.rose }]}>
          {link.length > 0 && !looksValid
            ? 'This does not look like a Spotify playlist link yet.'
            : 'In Spotify, choose Share → Copy link. Very long playlists may only expose their first 50–100 songs.'}
        </Text>
      </View>
      <View style={styles.actions}>
        <TouchableScale style={styles.cancelButton} onPress={close}><Text style={styles.cancelText}>Cancel</Text></TouchableScale>
        <TouchableScale style={styles.primaryButton} disabled={!looksValid} onPress={() => startImport()}>
          <Ionicons name="download-outline" size={17} color={C.paper} />
          <Text style={styles.primaryText}>Start import</Text>
        </TouchableScale>
      </View>
    </>
  );

  const workingStep = (
    <>
      <View style={styles.progressIcon}><ActivityIndicator color={C.accent} size="large" /></View>
      <Text style={styles.kicker}>WORKING QUIETLY</Text>
      <Text style={styles.title}>Rebuilding your playlist.</Text>
      <Text style={styles.subtitle}>{stage}</Text>
      {progress.total > 0 && (
        <>
          <View style={styles.barTrack}><View style={[styles.barFill, { width: `${percent}%` }]} /></View>
          <View style={styles.progressMeta}>
            <Text style={styles.progressText}>{progress.done} of {progress.total} checked</Text>
            <Text style={styles.progressText}>{progress.matched} matched · {percent}%</Text>
          </View>
          <Text style={styles.currentSong} numberOfLines={1}>{progress.current || 'Preparing the next song…'}</Text>
        </>
      )}
      <View style={styles.actions}>
        <TouchableScale style={styles.cancelButton} onPress={close}><Text style={styles.cancelText}>Cancel import</Text></TouchableScale>
      </View>
    </>
  );

  const doneStep = result ? (
    <>
      <View style={styles.successIcon}><Ionicons name="checkmark" size={29} color={C.paper} /></View>
      <Text style={[styles.kicker, { textAlign: 'center' }]}>IMPORT COMPLETE</Text>
      <Text style={[styles.title, { textAlign: 'center' }]} numberOfLines={2}>{result.playlist.name}</Text>
      <Text style={[styles.subtitle, { textAlign: 'center' }]}>{result.playlist.tracks.length} of {result.total} songs found a match.</Text>

      {result.maybeTruncated && (
        <View style={styles.noteBox}>
          <Ionicons name="information-circle-outline" size={17} color={C.accentDark} />
          <Text style={styles.noteText}>Spotify may expose only part of a very long playlist through a public link.</Text>
        </View>
      )}

      {result.missed.length > 0 && (
        <View style={styles.missedWrap}>
          <TouchableScale style={styles.missedToggle} onPress={() => setShowMissed((value) => !value)}>
            <Text style={styles.missedTitle}>{result.missed.length} song{result.missed.length === 1 ? '' : 's'} not found</Text>
            <Ionicons name={showMissed ? 'chevron-up' : 'chevron-down'} size={17} color={C.muted} />
          </TouchableScale>
          {showMissed && (
            <ScrollView style={styles.missedList} nestedScrollEnabled>
              {result.missed.map((song, index) => (
                <Text key={`${song.title}-${index}`} style={styles.missedItem} numberOfLines={1}>
                  {song.title}{song.artist ? ` · ${song.artist}` : ''}
                </Text>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      <View style={styles.actions}>
        <TouchableScale style={styles.cancelButton} onPress={onClose}><Text style={styles.cancelText}>Done</Text></TouchableScale>
        <TouchableScale
          style={styles.primaryButton}
          onPress={() => { onClose?.(); onOpenPlaylist?.(result.playlist); }}
        >
          <Text style={styles.primaryText}>Open playlist</Text>
          <Ionicons name="arrow-forward" size={16} color={C.paper} />
        </TouchableScale>
      </View>
    </>
  ) : null;

  const errorStep = (
    <>
      <View style={styles.errorIcon}><Ionicons name="alert-outline" size={28} color={C.rose} /></View>
      <Text style={[styles.kicker, { textAlign: 'center' }]}>IMPORT PAUSED</Text>
      <Text style={[styles.title, { textAlign: 'center' }]}>We couldn’t finish that.</Text>
      <Text style={[styles.subtitle, { textAlign: 'center' }]}>{errorMsg}</Text>
      <View style={styles.actions}>
        <TouchableScale style={styles.cancelButton} onPress={close}><Text style={styles.cancelText}>Close</Text></TouchableScale>
        <TouchableScale style={styles.primaryButton} onPress={() => setStep('input')}><Text style={styles.primaryText}>Try again</Text></TouchableScale>
      </View>
    </>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <TouchableScale accessibilityLabel="Close import dialog" style={styles.closeIcon} onPress={close}>
              <Ionicons name="close" size={19} color={C.muted} />
            </TouchableScale>
            {step === 'input' && inputStep}
            {step === 'working' && workingStep}
            {step === 'done' && doneStep}
            {step === 'error' && errorStep}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: C.overlay },
  scrollContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 560, borderRadius: 26, backgroundColor: C.paper, borderWidth: 1, borderColor: C.lineStrong, padding: 29, ...WEB_THEME.shadow },
  closeIcon: { position: 'absolute', right: 18, top: 18, zIndex: 2, width: 36, height: 36, borderRadius: 12, backgroundColor: C.canvasSoft, alignItems: 'center', justifyContent: 'center' },
  iconBadge: { width: 50, height: 50, borderRadius: 17, backgroundColor: '#B7E4C5', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  progressIcon: { width: 64, height: 64, borderRadius: 21, backgroundColor: C.canvasSoft, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  successIcon: { alignSelf: 'center', width: 58, height: 58, borderRadius: 20, backgroundColor: C.sage, alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  errorIcon: { alignSelf: 'center', width: 58, height: 58, borderRadius: 20, backgroundColor: '#F4DFDC', alignItems: 'center', justifyContent: 'center', marginBottom: 17 },
  kicker: { color: C.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.8, marginBottom: 8 },
  title: { color: C.ink, fontFamily: WEB_THEME.fonts.display, fontSize: 29, lineHeight: 34, fontWeight: '700', letterSpacing: -0.8 },
  subtitle: { color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 9, marginBottom: 20 },
  inputLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 },
  inputLabel: { color: C.inkSoft, fontSize: 8, fontWeight: '900', letterSpacing: 1.3 },
  inputMeta: { color: C.faint, fontSize: 7, fontWeight: '850', letterSpacing: 0.9 },
  input: { height: 52, borderRadius: 14, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.canvasSoft, color: C.ink, fontSize: 13, paddingHorizontal: 14, outlineStyle: 'none' },
  inputInvalid: { borderColor: C.rose, backgroundColor: '#FFF8F7' },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 10 },
  tipText: { flex: 1, color: C.muted, fontSize: 10, lineHeight: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 23 },
  cancelButton: { height: 43, borderRadius: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: C.muted, fontSize: 12, fontWeight: '750' },
  primaryButton: { height: 43, borderRadius: 13, paddingHorizontal: 17, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 7 },
  primaryText: { color: C.paper, fontSize: 12, fontWeight: '850' },
  barTrack: { height: 7, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden', marginTop: 5 },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: C.accent },
  progressMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressText: { color: C.muted, fontSize: 9, fontWeight: '750' },
  currentSong: { color: C.inkSoft, fontSize: 11, marginTop: 15, padding: 12, borderRadius: 12, backgroundColor: C.canvasSoft },
  noteBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 13, backgroundColor: C.accentSoft, padding: 12, marginBottom: 12 },
  noteText: { flex: 1, color: C.accentDark, fontSize: 10, lineHeight: 16 },
  missedWrap: { borderRadius: 14, borderWidth: 1, borderColor: C.line, overflow: 'hidden', marginTop: 4 },
  missedToggle: { minHeight: 44, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.canvasSoft },
  missedTitle: { color: C.inkSoft, fontSize: 11, fontWeight: '750' },
  missedList: { maxHeight: 130, paddingHorizontal: 13, paddingVertical: 7 },
  missedItem: { color: C.muted, fontSize: 10, paddingVertical: 4 },
});
