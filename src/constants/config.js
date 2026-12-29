import Constants from 'expo-constants';

const stripTrailingSlash = (value) => String(value || '').replace(/\/+$/, '');

// URL of YOUR protective proxy (see /server), e.g. https://vibeflow-proxy.vercel.app/api/saavn
// Set it with the EXPO_PUBLIC_SAAVN_PROXY env var, or "extra.saavnProxy" in app.json.
// Leave empty to talk to the public mirrors directly (the old behaviour).
export const SAAVN_PROXY = stripTrailingSlash(
  process.env.EXPO_PUBLIC_SAAVN_PROXY || Constants.expoConfig?.extra?.saavnProxy || ''
);

// Base URL for VibeFlow's browser-only backend features, currently Spotify
// playlist import. The local web runner starts this service on port 8787.
// In production, set EXPO_PUBLIC_VIBEFLOW_API to the deployed /server origin.
const configuredApi = stripTrailingSlash(
  process.env.EXPO_PUBLIC_VIBEFLOW_API || Constants.expoConfig?.extra?.vibeflowApi || ''
);
const apiFromSaavnProxy = SAAVN_PROXY.endsWith('/api/saavn')
  ? SAAVN_PROXY.slice(0, -'/api/saavn'.length)
  : '';

let browserDefaultApi = '';
if (typeof window !== 'undefined' && window.location?.origin) {
  const { protocol, hostname, port, origin } = window.location;
  const localHostname = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
  const expoDevServer = port === '8081' || port === '19006';
  browserDefaultApi = localHostname || expoDevServer ? `${protocol}//${hostname}:8787` : origin;
}

export const VIBEFLOW_API = configuredApi || apiFromSaavnProxy || browserDefaultApi;
