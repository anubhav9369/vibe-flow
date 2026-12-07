import React from 'react';
import { StatusBar, View, StyleSheet } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/context/AppContext';
import { THEME } from './src/constants/theme';

import PlaylistsScreen from './src/screens/PlaylistsScreen';
import ScrollyScreen from './src/screens/ScrollyScreen';
import SearchScreen from './src/screens/SearchScreen';
import PlaylistScreen from './src/screens/PlaylistScreen';
import PlayerScreen from './src/screens/PlayerScreen';
import MiniPlayer from './src/components/MiniPlayer';
import PlaylistSelectorModal from './src/components/PlaylistSelectorModal';
import Toast from './src/components/Toast';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const T = THEME.colors;

function TabNavigator({ navigation }) {
  const { currentTrack, isMiniPlayerVisible } = useApp();

  return (
    <View style={{ flex: 1, backgroundColor: T.bgPrimary }}>
      <Tab.Navigator
        initialRouteName="Scrolly"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarStyle: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            elevation: 30,
            height: 60,
            paddingBottom: 6,
            paddingTop: 6,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255, 255, 255, 0.08)',
            backgroundColor: '#0A0A0C',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.6,
            shadowRadius: 20,
          },
          tabBarShowLabel: true,
          tabBarActiveTintColor: T.accentNeon,
          tabBarInactiveTintColor: T.textMuted,
          tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
          tabBarIcon: ({ focused, color }) => {
            let iconName;
            if (route.name === 'Playlists') {
              iconName = focused ? 'folder' : 'folder-outline';
            } else if (route.name === 'Scrolly') {
              iconName = focused ? 'flame' : 'flame-outline';
            } else if (route.name === 'Search') {
              iconName = focused ? 'search' : 'search-outline';
            }

            return (
              <View style={focused ? styles.activeIconWrap : undefined}>
                <Ionicons name={iconName} size={22} color={color} />
                {focused && <View style={styles.activeIndicator} />}
              </View>
            );
          },
        })}
      >
        <Tab.Screen
          name="Playlists"
          component={PlaylistsScreen}
          options={{ tabBarLabel: 'Playlists' }}
        />
        <Tab.Screen
          name="Scrolly"
          component={ScrollyScreen}
          options={{ tabBarLabel: 'Feed' }}
        />
        <Tab.Screen
          name="Search"
          component={SearchScreen}
          options={{ tabBarLabel: 'Search' }}
        />
      </Tab.Navigator>

      {/* MiniPlayer floats above tab bar ONLY when current track is active and visible */}
      {currentTrack && isMiniPlayerVisible && (
        <View style={styles.miniPlayerWrap}>
          <MiniPlayer onPress={() => navigation.navigate('Player')} />
        </View>
      )}
    </View>
  );
}

function RootNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: T.bgPrimary },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Main" component={TabNavigator} />
      <Stack.Screen name="Playlist" component={PlaylistScreen} />
      <Stack.Screen
        name="Player"
        component={PlayerScreen}
        options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
      />
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <NavigationContainer
          theme={{
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              primary: T.accentPrimary,
              background: T.bgPrimary,
              card: T.bgPrimary,
              text: T.textPrimary,
              border: 'transparent',
              notification: T.accentPrimary,
            },
          }}
        >
          <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
          <RootNavigator />
        </NavigationContainer>
        <PlaylistSelectorModal />
        <Toast />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  activeIconWrap: {
    alignItems: 'center',
  },
  activeIndicator: {
    width: 20,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: T.accentNeon,
    marginTop: 4,
    ...THEME.shadows.glowSubtle,
  },
  miniPlayerWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 66,
    zIndex: 10,
  },
});
