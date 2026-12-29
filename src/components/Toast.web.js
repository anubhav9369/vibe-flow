import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { WEB_THEME } from '../constants/webTheme';

const C = WEB_THEME.colors;

export default function Toast() {
  const { toast } = useApp();
  const [shown, setShown] = useState(null);
  const animation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return undefined;
    setShown(toast);
    animation.setValue(0);
    Animated.spring(animation, { toValue: 1, useNativeDriver: true, friction: 9, tension: 110 }).start();
    const timer = setTimeout(() => {
      Animated.timing(animation, { toValue: 0, duration: 190, useNativeDriver: true }).start();
    }, toast.ms || 2600);
    return () => clearTimeout(timer);
  }, [toast, animation]);

  if (!shown) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrap,
        {
          opacity: animation,
          transform: [
            { translateY: animation.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) },
            { scale: animation.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
          ],
        },
      ]}
    >
      <View style={styles.pill}>
        <View style={styles.icon}><Ionicons name="information" size={14} color={C.ink} /></View>
        <Text style={styles.text} numberOfLines={2}>{shown.message}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 20, left: 18, right: 18, zIndex: 150, alignItems: 'center' },
  pill: { maxWidth: 520, minHeight: 48, borderRadius: 16, backgroundColor: C.ink, borderWidth: 1, borderColor: '#4C463E', paddingHorizontal: 13, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', ...WEB_THEME.shadow },
  icon: { width: 26, height: 26, borderRadius: 9, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 9 },
  text: { flexShrink: 1, color: C.paper, fontSize: 11, lineHeight: 16, fontWeight: '750' },
});
