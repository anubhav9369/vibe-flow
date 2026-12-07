import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Modal,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { THEME } from '../constants/theme';
import TouchableScale from './TouchableScale';
import { useApp } from '../context/AppContext';
import {
  fetchSpotifyPlaylist,
  matchTracksToSaavn,
  parseSpotifyPlaylistId,
  isSpotifyShortLink,
  ImportError,
} from '../services/SpotifyImporter';

const T = THEME.colors;
const SPOTIFY_GREEN = '#1DB954';

/**
 * "Import from Spotify" dialog.
 * Steps: input → working (read playlist, match songs) → done | error
 */
export default function ImportPlaylistModal({ visible, onClose, onOpenPlaylist }) {
  const { importPlaylist } = useApp();

  const [link, setLink] = useState('');
  const [step, setStep] = useState('input'); // input | working | done | error
  const [stage, setStage] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0, matched: 0, current: '' });
  const [result, setResult] = useState(null); // { playlist, total, missed, maybeTruncated }
  const [errorMsg, setErrorMsg] = useState('');
  const [showMissed, setShowMissed] = useState(false);
  const cancelSignal = useRef({ cancelled: false });

  const looksValid = !!parseSpotifyPlaylistId(link) || isSpotifyShortLink(link);

  // Reset every time the dialog is opened
  useEffect(() => {
    if (visible) {
      setLink('');
      setStep('input');
      setStage('');
      setResult(null);
      setErrorMsg('');
      setShowMissed(false);
      setProgress({ done: 0, total: 0, matched: 0, current: '' });
    }
  }, [visible]);

  const close = () => {
    cancelSignal.current.cancelled = true;
    onClose();
  };

  const startImport = async () => {
    if (!looksValid) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    cancelSignal.current = { cancelled: false };
    const signal = cancelSignal.current;

    setStep('working');
    setStage('Reading Spotify playlist…');
    try {
      const sp = await fetchSpotifyPlaylist(link);
      if (signal.cancelled) return;

      setProgress({ done: 0, total: sp.tracks.length, matched: 0, current: '' });
      setStage(`Found “${sp.name}” · ${sp.tracks.length} songs`);

      const { matched, missed } = await matchTracksToSaavn(sp.tracks, {
        signal,
        onProgress: (p) => { if (!signal.cancelled) setProgress(p); },
      });
      if (signal.cancelled) return;

      if (matched.length === 0) {
        throw new ImportError(
          'None of these songs could be found in our music catalogue, so no playlist was created.',
          'no_matches'
        );
      }

      const playlist = importPlaylist(sp.name, matched);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setResult({ playlist, total: sp.tracks.length, missed, maybeTruncated: sp.maybeTruncated });
      setStep('done');
    } catch (e) {
      if (signal.cancelled) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMsg(e instanceof ImportError ? e.message : 'Something went wrong while importing. Please try again.');
      setStep('error');
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  const renderInput = () => (
    <>
      <View style={styles.titleRow}>
        <View style={styles.spotifyBadge}>
          <Ionicons name="musical-notes" size={18} color="#000" />
        </View>
        <Text style={styles.title}>Import from Spotify</Text>
      </View>
      <Text style={styles.subtitle}>
        Paste a public playlist link and we’ll rebuild it here — no need to add songs one by one.
      </Text>
      <TextInput
        style={styles.input}
        placeholder="https://open.spotify.com/playlist/…"
        placeholderTextColor="rgba(255,255,255,0.3)"
        value={link}
        onChangeText={setLink}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={startImport}
      />
      <Text style={[styles.hint, link.length > 0 && !looksValid && { color: T.warning }]}>
        {link.length > 0 && !looksValid
          ? 'That doesn’t look like a Spotify playlist link yet.'
          : 'In Spotify: open the playlist → ••• → Share → Copy link. The playlist must be public.'}
      </Text>
      <View style={styles.actions}>
        <TouchableScale style={styles.cancelBtn} onPress={close}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableScale>
        <TouchableScale style={styles.primaryBtn} disabled={!looksValid} onPress={startImport}>
          <Ionicons name="download-outline" size={18} color={T.onAccent} />
          <Text style={styles.primaryText}>Import</Text>
        </TouchableScale>
      </View>
    </>
  );

  const renderWorking = () => (
    <>
      <Text style={styles.title}>Importing…</Text>
      <Text style={styles.subtitle} numberOfLines={2}>{stage}</Text>

      {progress.total > 0 ? (
        <>
          <View style={styles.barBg}>
            <View style={[styles.barFill, { width: `${pct}%` }]} />
          </View>
          <View style={styles.progressRow}>
            <Text style={styles.progressText}>{progress.done} / {progress.total} checked</Text>
            <Text style={styles.progressText}>{progress.matched} matched</Text>
          </View>
          <Text style={styles.currentSong} numberOfLines={1}>{progress.current}</Text>
        </>
      ) : (
        <ActivityIndicator color="#FFF" style={{ marginVertical: 24 }} />
      )}

      <View style={styles.actions}>
        <TouchableScale style={styles.cancelBtn} onPress={close}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableScale>
      </View>
    </>
  );

  const renderDone = () => {
    if (!result) return null;
    const { playlist, total, missed, maybeTruncated } = result;
    return (
      <>
        <View style={styles.doneIcon}>
          <Ionicons name="checkmark" size={30} color="#000" />
        </View>
        <Text style={[styles.title, { textAlign: 'center' }]} numberOfLines={2}>{playlist.name}</Text>
        <Text style={[styles.subtitle, { textAlign: 'center' }]}>
          {playlist.tracks.length} of {total} songs imported
        </Text>

        {maybeTruncated && (
          <Text style={styles.note}>
            Spotify only shares part of very long playlists through a link, so some songs at the end may be missing.
          </Text>
        )}

        {missed.length > 0 && (
          <>
            <TouchableScale style={styles.missedToggle} onPress={() => setShowMissed(v => !v)}>
              <Text style={styles.missedToggleText}>
                {missed.length} song{missed.length === 1 ? '' : 's'} not found in our catalogue
              </Text>
              <Ionicons name={showMissed ? 'chevron-up' : 'chevron-down'} size={16} color={T.textMuted} />
            </TouchableScale>
            {showMissed && (
              <ScrollView style={styles.missedList} nestedScrollEnabled>
                {missed.map((m, i) => (
                  <Text key={`${m.title}-${i}`} style={styles.missedItem} numberOfLines={1}>
                    {m.title}{m.artist ? ` — ${m.artist}` : ''}
                  </Text>
                ))}
              </ScrollView>
            )}
          </>
        )}

        <View style={styles.actions}>
          <TouchableScale style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Done</Text>
          </TouchableScale>
          <TouchableScale
            style={styles.primaryBtn}
            onPress={() => { onClose(); onOpenPlaylist?.(playlist); }}
          >
            <Ionicons name="play" size={16} color={T.onAccent} />
            <Text style={styles.primaryText}>Open playlist</Text>
          </TouchableScale>
        </View>
      </>
    );
  };

  const renderError = () => (
    <>
      <View style={[styles.doneIcon, { backgroundColor: T.error }]}>
        <Ionicons name="alert" size={28} color="#FFF" />
      </View>
      <Text style={[styles.title, { textAlign: 'center' }]}>Couldn’t import</Text>
      <Text style={[styles.subtitle, { textAlign: 'center' }]}>{errorMsg}</Text>
      <View style={styles.actions}>
        <TouchableScale style={styles.cancelBtn} onPress={onClose}>
          <Text style={styles.cancelText}>Close</Text>
        </TouchableScale>
        <TouchableScale style={styles.primaryBtn} onPress={() => setStep('input')}>
          <Text style={styles.primaryText}>Try again</Text>
        </TouchableScale>
      </View>
    </>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.card}>
          {step === 'input' && renderInput()}
          {step === 'working' && renderWorking()}
          {step === 'done' && renderDone()}
          {step === 'error' && renderError()}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: '#141418',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 20,
    ...THEME.shadows.glowHeavy,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  spotifyBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: SPOTIFY_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 19, fontWeight: '800', color: '#FFF', marginBottom: 4 },
  subtitle: { fontSize: 13, color: T.textSecondary, lineHeight: 19, marginBottom: 16 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFF',
    fontSize: 14,
    marginBottom: 10,
  },
  hint: { fontSize: 12, color: T.textMuted, lineHeight: 17, marginBottom: 18 },
  note: {
    fontSize: 12,
    color: T.warning,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 12,
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  cancelText: { color: T.textSecondary, fontSize: 14, fontWeight: '600' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: T.accentPrimary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryText: { color: T.onAccent, fontSize: 14, fontWeight: '700' },

  barBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
    marginBottom: 10,
  },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: SPOTIFY_GREEN },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressText: { fontSize: 12, color: T.textMuted, fontWeight: '600' },
  currentSong: { fontSize: 13, color: T.textSecondary, marginBottom: 14 },

  doneIcon: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: SPOTIFY_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  missedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  missedToggleText: { fontSize: 13, color: T.textSecondary, fontWeight: '600' },
  missedList: { maxHeight: 150, marginBottom: 10 },
  missedItem: { fontSize: 12, color: T.textMuted, paddingVertical: 3 },
});
