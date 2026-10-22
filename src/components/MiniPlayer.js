import React, { useRef, useEffect } from 'react';
import { View, Text, Image, StyleSheet, PanResponder, Animated } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useApp } from '../context/AppContext';
import { THEME } from '../constants/theme';
import TouchableScale from './TouchableScale';

const T = THEME.colors;

export default function MiniPlayer({ onPress }) {
  const { currentTrack, isPlaying, togglePlay, currentTime, duration, playNext, playPrev } = useApp();

  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isPlaying) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 0, duration: 800, useNativeDriver: true })
        ])
      ).start();
    } else {
      Animated.timing(pulseAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start();
    }
  }, [isPlaying]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dx) > 20,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx > 50) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          playPrev();
        } else if (gestureState.dx < -50) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          playNext();
        }
      },
    })
  ).current;

  if (!currentTrack) return null;

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  
  const pulseOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.1, 0.6] });

  return (
    <View {...panResponder.panHandlers}>
      <TouchableScale onPress={onPress} activeOpacity={0.9} scaleTo={0.96}>
        <View style={styles.container}>
          {/* Animated Glowing Border */}
          <Animated.View style={[styles.glowBorder, { opacity: pulseOpacity }]} />
          
          <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} />
          
          <View style={styles.content}>
            <Image source={{ uri: currentTrack.imageSmall || currentTrack.image }} style={styles.art} />
            <View style={styles.info}>
              <Text style={styles.title} numberOfLines={1}>{currentTrack.name}</Text>
              <Text style={styles.artist} numberOfLines={1}>{currentTrack.artists || currentTrack.artist}</Text>
            </View>
            <View style={styles.rightControls}>
              <TouchableScale onPress={() => { Haptics.selectionAsync(); togglePlay(); }} style={styles.playBtn} scaleTo={0.8}>
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={24} color="#FFF" />
              </TouchableScale>
            </View>
          </View>
          
          {/* Neon Progress Bar */}
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
        </View>
      </TouchableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(18, 18, 22, 0.85)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 18,
    elevation: 12,
  },
  glowBorder: {
    ...StyleSheet.absoluteFillObject,
  },
  content: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  art: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#141418' },
  info: { flex: 1, marginHorizontal: 12, justifyContent: 'center' },
  title: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', marginBottom: 2 },
  artist: { fontSize: 12, color: 'rgba(255, 255, 255, 0.6)' },
  rightControls: { flexDirection: 'row', alignItems: 'center' },
  playBtn: { paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  progressTrack: { position: 'absolute', bottom: 0, left: 16, right: 16, height: 2, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 1 },
  progressFill: { height: '100%', backgroundColor: '#FFFFFF', borderRadius: 1 },
});
