import Constants from 'expo-constants';

// URL of YOUR protective proxy (see /server), e.g. https://vibeflow-proxy.vercel.app/api/saavn
// Set it with the EXPO_PUBLIC_SAAVN_PROXY env var, or "extra.saavnProxy" in app.json.
// Leave empty to talk to the public mirrors directly (the old behaviour).
export const SAAVN_PROXY = String(
  process.env.EXPO_PUBLIC_SAAVN_PROXY || Constants.expoConfig?.extra?.saavnProxy || ''
).replace(/\/+$/, '');
