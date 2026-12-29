import React, { useEffect, useMemo, useState } from 'react';
import { Image, StatusBar, StyleSheet, Text, View } from 'react-native';
import {
  DefaultTheme,
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/context/AppContext';
import { WEB_THEME } from './src/constants/webTheme';
import useResponsive from './src/hooks/useResponsive';

import PlaylistsScreen from './src/screens/PlaylistsScreen';
import ScrollyScreen from './src/screens/ScrollyScreen';
import SearchScreen from './src/screens/SearchScreen';
import PlaylistScreen from './src/screens/PlaylistScreen';
import PlayerScreen from './src/screens/PlayerScreen';
import MiniPlayer from './src/components/MiniPlayer';
import PlaylistSelectorModal from './src/components/PlaylistSelectorModal';
import Toast from './src/components/Toast';
import TouchableScale from './src/components/TouchableScale';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();
const C = WEB_THEME.colors;
const APP_LOGO = require('./assets/icon.png');
const GITHUB_URL = 'https://github.com/anubhav9369';

function openGithub() {
  if (typeof window !== 'undefined') window.open(GITHUB_URL, '_blank', 'noopener,noreferrer');
}

const NAV_ITEMS = {
  Scrolly: { label: 'Discover', icon: 'sparkles-outline', activeIcon: 'sparkles' },
  Search: { label: 'Search', icon: 'search-outline', activeIcon: 'search' },
  Playlists: { label: 'Library', icon: 'albums-outline', activeIcon: 'albums' },
};

function BrandMark({ compact = false }) {
  return (
    <View style={[styles.brand, compact && styles.brandCompact]}>
      <Image
        source={APP_LOGO}
        style={[styles.brandLogo, compact && styles.brandLogoCompact]}
        resizeMode="cover"
      />
      {!compact && (
        <View>
          <Text style={styles.brandName}>Vibe Flow</Text>
          <Text style={styles.brandTag}>MUSIC, YOUR WAY</Text>
        </View>
      )}
    </View>
  );
}

function WebTabBar({ state, navigation }) {
  const { isDesktop } = useResponsive();

  if (!isDesktop) {
    return (
      <View style={styles.mobileNav}>
        <BrandMark compact />
        <View style={styles.mobileNavItems}>
          {state.routes.map((route, index) => {
            const item = NAV_ITEMS[route.name];
            const focused = state.index === index;
            return (
              <TouchableScale
                key={route.key}
                accessibilityLabel={item.label}
                style={styles.mobileNavButton}
                scaleTo={0.93}
                onPress={() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
                }}
              >
                <View style={[styles.mobileIconWrap, focused && styles.mobileIconWrapActive]}>
                  <Ionicons
                    name={focused ? item.activeIcon : item.icon}
                    size={21}
                    color={focused ? C.paper : C.muted}
                  />
                </View>
                <Text style={[styles.mobileNavLabel, focused && styles.mobileNavLabelActive]}>
                  {item.label}
                </Text>
              </TouchableScale>
            );
          })}
        </View>
        <TouchableScale accessibilityLabel="Request the Android APK on GitHub" style={styles.mobileApkNote} onPress={openGithub}>
          <Text style={styles.mobileApkText}>Not on Play Store yet · APK available via GitHub @anubhav9369</Text>
        </TouchableScale>
      </View>
    );
  }

  return (
    <View style={styles.sidebar}>
      <BrandMark />

      <View style={styles.sidebarSection}>
        <Text style={styles.sidebarLabel}>BROWSE</Text>
        {state.routes.map((route, index) => {
          const item = NAV_ITEMS[route.name];
          const focused = state.index === index;
          return (
            <TouchableScale
              key={route.key}
              accessibilityLabel={item.label}
              style={[styles.sidebarItem, focused && styles.sidebarItemActive]}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
            >
              <View style={[styles.sidebarIcon, focused && styles.sidebarIconActive]}>
                <Ionicons
                  name={focused ? item.activeIcon : item.icon}
                  size={20}
                  color={focused ? C.paper : C.inkSoft}
                />
              </View>
              <Text style={[styles.sidebarItemText, focused && styles.sidebarItemTextActive]}>
                {item.label}
              </Text>
              {focused && <View style={styles.sidebarActiveDot} />}
            </TouchableScale>
          );
        })}
      </View>

      <View style={styles.sidebarSpacer} />

      <View style={styles.sidebarNote}>
        <View style={styles.sidebarNoteIcon}>
          <Ionicons name="radio-outline" size={18} color={C.accentDark} />
        </View>
        <Text style={styles.sidebarNoteTitle}>Made for your mood</Text>
        <Text style={styles.sidebarNoteText}>
          Your likes and listens gently shape every recommendation.
        </Text>
      </View>

      <Text style={styles.sidebarFooter}>VIBE FLOW · WEB PLAYER</Text>
      <TouchableScale accessibilityLabel="Request the Android APK on GitHub" style={styles.apkRequestLink} onPress={openGithub}>
        <Text style={styles.apkRequestText}>
          Not on Play Store yet. APK available on request via GitHub · @anubhav9369
        </Text>
      </TouchableScale>
    </View>
  );
}

function TabNavigator() {
  const { isDesktop } = useResponsive();

  return (
    <Tab.Navigator
      initialRouteName="Scrolly"
      tabBar={(props) => <WebTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: isDesktop ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: C.canvas },
        animation: 'fade',
      }}
    >
      <Tab.Screen name="Scrolly" component={ScrollyScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="Playlists" component={PlaylistsScreen} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: C.canvas },
        animation: 'fade_from_bottom',
      }}
    >
      <Stack.Screen name="Main" component={TabNavigator} />
      <Stack.Screen name="Playlist" component={PlaylistScreen} />
      <Stack.Screen
        name="Player"
        component={PlayerScreen}
        options={{ presentation: 'transparentModal', animation: 'fade' }}
      />
    </Stack.Navigator>
  );
}

function AppShell() {
  const { currentTrack, isMiniPlayerVisible } = useApp();
  const { isDesktop } = useResponsive();
  const [routeName, setRouteName] = useState('Scrolly');
  const tabRoutes = useMemo(() => new Set(['Scrolly', 'Search', 'Playlists']), []);
  const isTabRoute = tabRoutes.has(routeName);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.title = 'Vibe Flow';
    let favicon = document.querySelector('link[rel~="icon"]');
    const createdFavicon = !favicon;
    if (!favicon) {
      favicon = document.createElement('link');
      favicon.rel = 'icon';
      favicon.type = 'image/x-icon';
      document.head.appendChild(favicon);
    }
    favicon.href = '/favicon.ico?v=vibe-flow-original-logo';

    const style = document.createElement('style');
    style.setAttribute('data-vibeflow-styles', 'true');
    style.textContent = `
      html, body, #root { width: 100%; height: 100%; margin: 0; background: ${C.canvas}; }
      body { overflow: hidden; font-family: ${WEB_THEME.fonts.body}; }
      * { box-sizing: border-box; }
      *:focus-visible { outline-color: ${C.accent}; }
      ::selection { background: ${C.accentSoft}; color: ${C.ink}; }
      ::-webkit-scrollbar { width: 9px; height: 9px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${C.lineStrong}; border-radius: 999px; border: 2px solid ${C.canvas}; }
      input::placeholder { opacity: 1; }
    `;
    document.head.appendChild(style);
    return () => {
      style.remove();
      if (createdFavicon) favicon.remove();
    };
  }, []);

  const openPlayer = () => {
    if (navigationRef.isReady()) navigationRef.navigate('Player');
  };

  return (
    <View style={styles.appRoot}>
      <NavigationContainer
        ref={navigationRef}
        documentTitle={{ formatter: () => 'Vibe Flow' }}
        theme={{
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            primary: C.accent,
            background: C.canvas,
            card: C.paperWarm,
            text: C.ink,
            border: C.line,
            notification: C.accent,
          },
        }}
        onReady={() => setRouteName(navigationRef.getCurrentRoute()?.name || 'Scrolly')}
        onStateChange={() => setRouteName(navigationRef.getCurrentRoute()?.name || 'Scrolly')}
      >
        <RootNavigator />
      </NavigationContainer>

      {currentTrack && isMiniPlayerVisible && routeName !== 'Player' && (
        <View
          pointerEvents="box-none"
          style={[
            styles.playerDockLayer,
            {
              left: isDesktop && isTabRoute ? 264 : 14,
              right: 14,
              bottom: !isDesktop && isTabRoute ? 94 : 14,
            },
          ]}
        >
          <MiniPlayer onPress={openPlayer} />
        </View>
      )}

      <PlaylistSelectorModal />
      <Toast />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={C.canvas} />
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appRoot: { flex: 1, backgroundColor: C.canvas },
  playerDockLayer: {
    position: 'absolute',
    zIndex: 80,
    alignItems: 'center',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandCompact: { gap: 0 },
  brandLogo: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.ink,
  },
  brandLogoCompact: { width: 36, height: 36, borderRadius: 12 },
  brandName: {
    color: C.ink,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontFamily: WEB_THEME.fonts.display,
  },
  brandTag: { color: C.muted, fontSize: 8, fontWeight: '800', letterSpacing: 1.5, marginTop: 2 },
  sidebar: {
    width: 250,
    height: '100%',
    backgroundColor: C.paperWarm,
    borderRightWidth: 1,
    borderRightColor: C.line,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 24,
  },
  sidebarSection: { marginTop: 46 },
  sidebarLabel: { color: C.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1.7, marginBottom: 12, marginLeft: 10 },
  sidebarItem: {
    minHeight: 52,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    marginBottom: 6,
  },
  sidebarItemActive: { backgroundColor: C.paper, ...WEB_THEME.shadowSmall },
  sidebarIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarIconActive: { backgroundColor: C.ink },
  sidebarItemText: { color: C.inkSoft, fontSize: 14, fontWeight: '650', marginLeft: 10 },
  sidebarItemTextActive: { color: C.ink, fontWeight: '800' },
  sidebarActiveDot: { marginLeft: 'auto', width: 6, height: 6, borderRadius: 3, backgroundColor: C.accent },
  sidebarSpacer: { flex: 1 },
  sidebarNote: {
    backgroundColor: C.paper,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 18,
    padding: 16,
    marginBottom: 22,
  },
  sidebarNoteIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  sidebarNoteTitle: { color: C.ink, fontSize: 13, fontWeight: '800', marginBottom: 5 },
  sidebarNoteText: { color: C.muted, fontSize: 11, lineHeight: 17 },
  sidebarFooter: { color: C.faint, fontSize: 8, letterSpacing: 1.4, fontWeight: '800' },
  apkRequestLink: { marginTop: 9, paddingVertical: 2 },
  apkRequestText: { color: C.muted, fontSize: 7.5, lineHeight: 11, fontWeight: '650' },
  mobileNav: {
    width: '100%',
    height: 82,
    backgroundColor: 'rgba(255, 253, 248, 0.98)',
    borderTopWidth: 1,
    borderTopColor: C.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingTop: 3,
    paddingBottom: 17,
    ...WEB_THEME.shadowSmall,
  },
  mobileNavItems: { flex: 1, minWidth: 0, flexDirection: 'row', marginLeft: 5 },
  mobileNavButton: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 3 },
  mobileIconWrap: { width: 30, height: 27, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  mobileIconWrapActive: { backgroundColor: C.ink },
  mobileNavLabel: { color: C.muted, fontSize: 9, fontWeight: '700' },
  mobileNavLabelActive: { color: C.ink, fontWeight: '900' },
  mobileApkNote: { position: 'absolute', left: 48, right: 8, bottom: 2, alignItems: 'center', paddingVertical: 1 },
  mobileApkText: { color: C.faint, fontSize: 6.5, lineHeight: 9, fontWeight: '650', textAlign: 'center' },
});
