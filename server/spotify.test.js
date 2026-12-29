import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchSpotifyPlaylistResponse,
  parseSpotifyEmbedHtml,
  parseSpotifyPlaylistId,
} from './spotify.js';

const REPORTED_PLAYLIST_ID = '41YHbH6t9Pi7oEo0Gm0VUZ';

test('parses supported Spotify playlist links and URIs', () => {
  assert.equal(
    parseSpotifyPlaylistId(`https://open.spotify.com/playlist/${REPORTED_PLAYLIST_ID}?si=157448111a9a4fe5`),
    REPORTED_PLAYLIST_ID
  );
  assert.equal(parseSpotifyPlaylistId(`spotify:playlist:${REPORTED_PLAYLIST_ID}`), REPORTED_PLAYLIST_ID);
  assert.equal(parseSpotifyPlaylistId(`https://open.spotify.com/embed/playlist/${REPORTED_PLAYLIST_ID}`), REPORTED_PLAYLIST_ID);
  assert.equal(parseSpotifyPlaylistId('https://example.com/not-spotify'), null);
});

test('parses the current Spotify Next.js embed payload', () => {
  const payload = {
    props: {
      pageProps: {
        state: {
          data: {
            entity: {
              name: 'Evening &amp; calm',
              subtitle: 'Listener',
              trackList: [
                { title: 'First &quot;Song&quot;', subtitle: 'Artist One,\u00a0Artist Two', duration: 201000 },
                { title: 'Second Song', subtitle: 'Artist Three', duration: 180000 },
              ],
            },
          },
        },
      },
    },
  };
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(payload)}</script></html>`;
  assert.deepEqual(parseSpotifyEmbedHtml(html), {
    name: 'Evening & calm',
    owner: 'Listener',
    tracks: [
      { title: 'First "Song"', artists: ['Artist One', 'Artist Two'], durationMs: 201000 },
      { title: 'Second Song', artists: ['Artist Three'], durationMs: 180000 },
    ],
  });
});

test('rejects non-Spotify input without making a network request', async () => {
  const result = await fetchSpotifyPlaylistResponse('https://example.com/playlist/123');
  assert.equal(result.status, 400);
  const body = JSON.parse(result.body);
  assert.equal(body.success, false);
  assert.equal(body.code, 'bad_link');
});

test('reads the exact user-reported public playlist', { skip: process.env.SPOTIFY_LIVE_TEST !== '1' }, async () => {
  const result = await fetchSpotifyPlaylistResponse(
    `https://open.spotify.com/playlist/${REPORTED_PLAYLIST_ID}?si=157448111a9a4fe5`
  );
  assert.equal(result.status, 200);
  const body = JSON.parse(result.body);
  assert.equal(body.success, true);
  assert.equal(body.data.id, REPORTED_PLAYLIST_ID);
  assert.equal(body.data.name, 'Therapy is expensive so i listen this 🧿');
  assert.equal(body.data.tracks.length, 46);
  assert.equal(body.data.tracks[0].title, 'Aankhein Khuli');
  assert.equal(body.data.tracks.at(-1).title, 'Pal Pal Dil Ke Paas - From "Blackmail"');
});
