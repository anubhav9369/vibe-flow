# 🎵 Vibe Flow

<p align="center">
  <img src="./assets/icon.png" width="100" height="100" alt="Vibe Flow Logo" />
</p>

<p align="center">
  <strong>Sleek, Modern & Lightweight Music Streaming Application</strong><br>
  Built with React Native & Expo • TikTok-Style Scrolly Player • Custom Playlists • Fast Saavn Search
</p>

---

## 🌐 Responsive Web Experience

Vibe Flow includes a dedicated browser interface in `*.web.js` files. It keeps the app's live discovery, search, audio playback, queue, likes, playlists, persistence, and Spotify import while presenting them in a clean beige desktop-and-mobile design.

```bash
npm install
npm run web          # starts the local backend and Expo web together
npm run build:web    # production export to dist/
```

The native iOS and Android screens remain unchanged. For production web builds, deploy the `server/` folder and set `EXPO_PUBLIC_VIBEFLOW_API` to its origin. `EXPO_PUBLIC_SAAVN_PROXY` can point to the same server's `/api/saavn` endpoint.

---

## 🌟 Highlights & Features

- **🔥 TikTok-Style Discovery Feed (`Feed / Scrolly Player`)**:
  - Full-screen vertical swipe music feed.
  - Automatically loads and mixes fresh discoveries and trending tracks with zero repetitive duplicates.
  - Seamless auto-play on swipe with live scrubbable progress bar.
  - One-tap **Save** button to instantly add any track to your playlists.

- **📥 Import from Spotify (`Playlists → Import`)**:
  - Paste any **public** Spotify playlist link (`open.spotify.com/playlist/...`, `spotify:playlist:...`, or a `spotify.link` share link).
  - On web, Spotify links pasted into **New playlist** are detected and routed into the importer instead of becoming empty URL-named playlists. Existing empty URL entries are recovered automatically.
  - No Spotify login, API key or secret needed. The playlist's songs are read from Spotify's public embed data, then each song is matched to the Saavn catalogue by title + artist + duration (remixes / lofi / covers are skipped unless the Spotify title asks for them).
  - Shows live progress, then a summary of imported songs and a list of any songs that couldn't be found.
  - Limits: playlist must be public; Spotify only exposes roughly the first 50-100 songs of a very long playlist through a link.
  - Imported songs also become taste seeds for your recommendations.

- **✨ Smarter Recommendations (ported from WaxWarp)**:
  - Songs you like or listen to (almost) fully become *seeds*; the Feed and Autoplay ask JioSaavn for songs *similar to each seed* (`/songs/{id}/suggestions`) across different albums instead of searching "<artist> best".
  - Skips lower an artist/language's score, finished songs raise it.
  - Duplicate control (ID + normalised title), album de-clumping (round-robin by album) and artist-repeat protection.
  - New users start from verified chart playlists picked by their language; the Feed loads more automatically as you scroll.

- **🔍 Spotify-Like Search (`Search`)**:
  - Lightning-fast song and artist search powered by Saavn API.
  - Infinite scroll pagination for uninterrupted music exploration.
  - Tap any track to play instantly with zero delay.
  - Quick bookmark button on every search result to curate your library.

- **📁 Personal Library & Playlists (`Playlists`)**:
  - Full local playlist persistence using `AsyncStorage`.
  - Create new playlists on the fly with custom titles.
  - **Liked Songs** collection automatically saved.
  - Long-press to **Rename** or **Delete** playlists.
  - Delete individual songs from custom playlists with one tap.

- **🎧 Immersive Full-Screen Music Player (`Player`)**:
  - Modern Apple Music & Spotify-inspired minimalist frosted glass aesthetic.
  - Dynamic blurred album art background with deep contrast.
  - Scrubbable seek bar with live time markers.
  - **Loop / Repeat Controls**: Native single-track loop (`Repeat 1`), full playlist repeat (`Repeat All`), or off.
  - Shuffle playback, queue inspection, and quick share functionality.

- **📱 Floating Mini-Player**:
  - Minimal frosted glass pill that appears across navigation screens.
  - Shows current song title, artist, live playback progress, and play/pause controls.
  - Tap to expand into the full player screen.

- **🖤 Onyx & Silver Monochromatic Theme**:
  - High-contrast, clean dark theme optimized for OLED screens.
  - Butter-smooth animations with haptic feedback (`expo-haptics`).

- **📻 Background & Lock Screen Playback**:
  - Configured for background audio playback and native lock screen notification controls.

---

## 🛡️ Reliability: your own backend proxy

The `server/` folder is a tiny **zero-dependency backend**. It protects Saavn traffic and gives the web app a restricted, CORS-safe way to read public Spotify playlist metadata:

- **Spotify import bridge** – reads only public Spotify playlist embeds, validates playlist IDs/hosts, caches normalized metadata for 10 minutes, and never acts as an open proxy.
- **Mirror rotation** – tries the Saavn mirrors in turn; a mirror that fails is skipped for 30 s.
- **Caching** – 2–30 min depending on the endpoint, and identical simultaneous requests are merged, so the mirrors see far less traffic.
- **Stale-if-error** – if *every* mirror is down, the last good answer (≤ 24 h) is served instead of an error.
- **Identity hiding** – no Referer/Origin forwarded. **Rate limit** – 120 req/min per IP (Node server).

**Run it locally**
```bash
npm run web              # starts both the backend and Expo web
npm run proxy            # backend only: http://localhost:8787
```
**Or deploy on Vercel** – create a project with *Root Directory* = `server/`. The deployment exposes both `https://<project>.vercel.app/api/saavn` and `https://<project>.vercel.app/api/spotify/playlist`.

**Point the app at it** – copy `.env.example` to `.env` and set:
```
EXPO_PUBLIC_VIBEFLOW_API=https://<your-host>
EXPO_PUBLIC_SAAVN_PROXY=https://<your-host>/api/saavn
```
The first variable enables browser Spotify imports. The second makes the app try your cached Saavn proxy before the public mirrors. Use **https** for release builds. For a phone on Wi-Fi during development, use your computer's LAN IP instead of `localhost`.

> It makes the app more stable. It does not make unlicensed streaming legal.

## 🎛️ Playback behaviour

- **Dead links are skipped** – if a song doesn't load within 10 s the app first tries a fresh link for it (links expire), then shows *"Couldn't play, skipping…"* and moves on. After 3 dead songs in a row it stops and says so instead of looping.
- **Resume where you stopped** – last song, queue (±100 songs), position, shuffle and repeat are saved and restored (paused) on launch.
- **Shuffle** – shuffles the queue once; *Next* walks that order, so nothing repeats. Turning it off restores the original order.
- **Feed** – double-tap to like (heart animation) + a heart button next to *Save*. Network failure shows *"Couldn't load songs, tap to retry"* (also in Search).

## 🛠️ Tech Stack & Architecture

- **Framework**: [React Native](https://reactnative.dev/) (v0.85) with [Expo](https://expo.dev/) (SDK 56)
- **Navigation**: [React Navigation](https://reactnavigation.org/) (Bottom Tabs + Native Stack)
- **Audio Engine**: [`expo-audio`](https://docs.expo.dev/versions/latest/sdk/audio/) + [`expo-media-control`](https://github.com/mrousavy/expo-media-control)
- **Storage**: [`@react-native-async-storage/async-storage`](https://react-native-async-storage.github.io/async-storage/)
- **UI & Effects**: [`expo-blur`](https://docs.expo.dev/versions/latest/sdk/blur/), [`expo-linear-gradient`](https://docs.expo.dev/versions/latest/sdk/linear-gradient/), [`expo-haptics`](https://docs.expo.dev/versions/latest/sdk/haptics/), [`@expo/vector-icons`](https://icons.expo.fyi/)
- **API Provider**: Custom `SaavnAPI` client with redundant multi-host failover and query normalization.

---

## 📂 Project Structure

```
VibeFlow/
├── assets/                       # App icons, splash screens, and images
├── src/
│   ├── components/               # Reusable UI components
│   │   ├── MiniPlayer.js         # Floating bottom mini-player
│   │   ├── PlaylistSelectorModal.js # Bottom sheet to save tracks to playlists
│   │   └── TouchableScale.js     # Spring-scale touch feedback component
│   ├── constants/
│   │   └── theme.js              # Monochromatic theme palette & styles
│   ├── context/
│   │   └── AppContext.js         # Global player state, playlists, and audio queue
│   ├── screens/
│   │   ├── PlaylistsScreen.js    # Playlist library & management screen
│   │   ├── PlaylistScreen.js     # Individual playlist track listing screen
│   │   ├── ScrollyScreen.js      # Full-screen vertical swipe discovery feed
│   │   ├── SearchScreen.js       # Search songs with pagination & instant play
│   │   └── PlayerScreen.js       # Expanded full-screen music player
│   └── services/
│       ├── RecommendationEngine.js # Smart track scoring & deduplication logic
│       └── SaavnAPI.js           # Multi-host streaming & metadata API client
├── App.js                        # App entry point, navigation containers & tabs
├── app.json                      # Expo app configuration & native plugins
├── package.json                  # Dependencies & scripts
└── README.md                     # Documentation
```

---

## 🚀 Getting Started

### 1. Prerequisites
Ensure you have the following installed on your machine:
- [Node.js](https://nodejs.org/) (version 18 or newer recommended)
- [Git](https://git-scm.com/)
- [Expo Go](https://expo.dev/go) app installed on your physical mobile device (Android / iOS), or an Android/iOS emulator configured.

### 2. Clone the Repository
```bash
git clone https://github.com/Divyeshkubavat/vibeflow.git
cd vibeflow
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Start the Development Server
```bash
npx expo start
```
- **On Physical Device**: Open the **Expo Go** app and scan the QR code displayed in your terminal.
- **On Android Emulator**: Press `a` in the terminal.
- **On iOS Simulator**: Press `i` in the terminal.

---

## 📦 Building Standalone APK / Development Client

Because Vibe Flow integrates native audio playback services and lock screen media controls (`expo-media-control`), creating a custom Development Build provides the complete native lock screen experience:

### Run Locally on Android
```bash
# Generate native Android project
npx expo prebuild --clean

# Run on connected Android device or emulator
npx expo run:android
```

### Build with EAS (Expo Application Services)
```bash
# Install EAS CLI
npm install -g eas-cli

# Log in to Expo
eas login

# Build standalone APK for testing
eas build --platform android --profile preview
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!
Feel free to open an issue or submit a pull request.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
