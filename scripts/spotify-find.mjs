// Find candidate line-up playlists on Spotify for every festival (spec 002 FR-007): search "<name> <year>" and show
// title, owner, size and the first acts, so the owner can confirm which playlist is the festival's own.
// Run from GitHub Actions (secrets SPOTIFY_CLIENT_ID/SECRET): workflow »Diagnose en kilde« with "spotify-find".
import { pathToFileURL } from 'node:url';
import { loadFestivals } from './lib.mjs';
import { token, playlistArtists, playlistId } from './adapters/spotify.mjs';
import { readLineup } from './lineup.mjs';
import { normalize } from '../app/js/search.js';

export async function findPlaylists({ env = process.env, fetchImpl = fetch, log = console.log } = {}) {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) throw new Error('SPOTIFY_CLIENT_ID/SECRET mangler');
  const bearer = await token({ id: env.SPOTIFY_CLIENT_ID, secret: env.SPOTIFY_CLIENT_SECRET, fetchImpl });
  for (const f of loadFestivals()) {
    const seen = new Set();
    log(`\n=== ${f.name} ${f.edition.year}`);
    for (const q of [`${f.name} ${f.edition.year}`, `${f.shortName} ${f.edition.year}`]) {
      const url = `https://api.spotify.com/v1/search?${new URLSearchParams({ q, type: 'playlist', limit: '10', market: 'DK' })}`;
      const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${bearer}` } });
      if (!res.ok) { log(`    søgning »${q}«: HTTP ${res.status}`); continue; }
      for (const p of (await res.json()).playlists?.items ?? []) {
        if (!p || seen.has(p.id)) continue;
        seen.add(p.id);
        let first = '';
        try {
          const list = await playlistArtists(p.id, bearer, { fetchImpl });
          first = `${list.artists.length} kunstnere: ${list.artists.slice(0, 10).map((a) => a.name).join(', ')}`;
        } catch (err) { first = `(kunne ikke læses: ${err.message})`; }
        log(`  · »${p.name}« · ejer ${p.owner?.display_name} (${p.owner?.id}) · ${p.tracks?.total ?? p.items?.total ?? '?'} numre`);
        log(`    https://open.spotify.com/playlist/${p.id}`);
        log(`    ${first}`);
      }
    }
  }
}

// Names on the playlist that the lineup lacks, and the other way round (by normalized name).
export function diffNames(lineupNames, playlistNames) {
  const ours = new Map(lineupNames.map((n) => [normalize(n), n]));
  const theirs = new Map(playlistNames.map((n) => [normalize(n), n]));
  return {
    common: [...theirs.keys()].filter((k) => ours.has(k)).length,
    onlyPlaylist: [...theirs].filter(([k]) => !ours.has(k)).map(([, n]) => n),
    onlyLineup: [...ours].filter(([k]) => !theirs.has(k)).map(([, n]) => n),
  };
}

export async function compareWithPlaylist(festivalId, url, { env = process.env, fetchImpl = fetch, log = console.log } = {}) {
  const festival = loadFestivals().find((f) => f.id === festivalId);
  const lineup = festival && readLineup(festival);
  if (!lineup) throw new Error(`ingen lineup for ${festivalId}`);
  const active = new Set(lineup.performances.filter((p) => p.status !== 'cancelled').map((p) => p.artistId));
  const names = lineup.artists.filter((a) => active.has(a.id)).map((a) => a.name);
  const bearer = await token({ id: env.SPOTIFY_CLIENT_ID, secret: env.SPOTIFY_CLIENT_SECRET, fetchImpl });
  const list = await playlistArtists(playlistId(url) ?? url, bearer, { fetchImpl });
  const d = diffNames(names, list.artists.map((a) => a.name));
  log(`»${list.name}« af ${list.owner.display_name} (${list.owner.id}): ${list.artists.length} kunstnere · ${festival.name}: ${names.length} navne · fælles ${d.common}`);
  log(`KUN PÅ PLAYLISTEN (${d.onlyPlaylist.length}): ${d.onlyPlaylist.join(' | ')}`);
  log(`KUN HOS OS (${d.onlyLineup.length}): ${d.onlyLineup.join(' | ')}`);
  return d;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await findPlaylists();
