// Adapter "spotify": the festival's own line-up playlist on Spotify, read through Spotify's official Web API
// (client credentials – no user login, public playlists only). For festivals whose site refuses automated requests
// but that keep an official playlist of the announced acts. Every track's first artist counts as one act (featured
// artists are not counted: they are not necessarily on the bill). Only the playlist's owner given in config is
// accepted (lineup.owner), so a fan's copy can never become the line-up, and its title must name the edition's year
// (constitution II).
// A hand-kept list (lineup.file, same format as "manual") is merged in, so names the playlist lacks can be added.
// Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (GitHub secrets); without them only the hand-kept list is read.
// Knows no festival by name (constitution I).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';
import { slugify } from '../convert_cached_lineup.mjs';
import { parseManual } from './manual.mjs';

const API = 'https://api.spotify.com/v1';
export const emptyIsOk = true;

export const playlistId = (url) => /open\.spotify\.com\/(?:[a-z-]+\/)?playlist\/([A-Za-z0-9]{22})/.exec(url ?? '')?.[1] ?? null;

export async function token({ id, secret, fetchImpl = fetch }) {
  const res = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Spotify afviste nøglerne (HTTP ${res.status}) – tjek SPOTIFY_CLIENT_ID/SECRET`);
  return (await res.json()).access_token;
}

async function getJson(url, bearer, fetchImpl) {
  const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Spotify: HTTP ${res.status} for ${new URL(url).pathname}`);
  return res.json();
}

// The playlist's owner and its acts, in playlist order, each once.
export async function playlistArtists(id, bearer, { fetchImpl = fetch } = {}) {
  const meta = await getJson(`${API}/playlists/${id}?fields=name,owner(id,display_name)`, bearer, fetchImpl);
  if (!meta) throw new Error(`playlisten ${id} findes ikke (eller er privat)`);
  const names = new Map();
  // Spotify renamed …/tracks to …/items; try the new path first.
  let next = `${API}/playlists/${id}/items?limit=50&additional_types=track`;
  let first = true;
  while (next) {
    let page = await getJson(next, bearer, fetchImpl);
    if (!page && first) page = await getJson(`${API}/playlists/${id}/tracks?limit=50`, bearer, fetchImpl);
    first = false;
    if (!page) break;
    for (const entry of page.items ?? []) {
      const artist = (entry.track ?? entry.item)?.artists?.[0];
      const name = artist?.name?.trim();
      if (!name || !slugify(name)) continue;
      if (!names.has(slugify(name))) names.set(slugify(name), { name, spotifyId: artist.id ?? null });
    }
    next = page.next ?? null;
  }
  return { name: meta.name, owner: meta.owner ?? {}, artists: [...names.values()] };
}

// Link per act: the festival's artist page when config knows the pattern, else its program page, else the playlist.
export function toLineup(artists, source, fallback = source.url) {
  return artists.map(({ name }) => {
    const slug = slugify(name);
    return { slug, name, url: source.artistUrl ? source.artistUrl.replace('{slug}', slug) : fallback };
  });
}

// Hand-kept names first win on spelling and link; the playlist adds the rest.
export function mergeFound(manual, fromPlaylist) {
  const bySlug = new Map(manual.map((a) => [a.slug, a]));
  for (const a of fromPlaylist) if (!bySlug.has(a.slug)) bySlug.set(a.slug, a);
  return [...bySlug.values()];
}

export async function fetchLineup(source, { festival, env = process.env, fetchImpl = fetch, log = console.log } = {}) {
  const path = source.file && join(ROOT, 'festivals', festival.id, source.file);
  const manual = path && existsSync(path) ? parseManual(readFileSync(path, 'utf8'), source) : [];
  const id = playlistId(source.url);
  if (!id) throw new Error(`lineup.url er ikke en Spotify-playliste: ${source.url}`);
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) {
    log(`${festival.id}: SPOTIFY_CLIENT_ID/SECRET mangler – kun den manuelle liste (${manual.length} navne) bruges`);
    return manual;
  }
  const bearer = await token({ id: env.SPOTIFY_CLIENT_ID, secret: env.SPOTIFY_CLIENT_SECRET, fetchImpl });
  const list = await playlistArtists(id, bearer, { fetchImpl });
  log(`${festival.id}: Spotify-playlisten »${list.name}« af ${list.owner.display_name ?? '?'} (ejer-id ${list.owner.id ?? '?'}) – ${list.artists.length} kunstnere`);
  if (!source.owner) throw new Error(`sæt lineup.owner til "${list.owner.id}", hvis »${list.owner.display_name}« er festivalens egen Spotify-konto`);
  if (list.owner.id !== source.owner) throw new Error(`playlisten ejes af ${list.owner.id}, ikke festivalens konto ${source.owner} – intet læst`);
  // Festivals reuse playlists: last year's names must never become this year's line-up.
  const year = String(festival.edition?.year ?? '');
  if (year && !list.name.includes(year) && !list.name.includes(`'${year.slice(2)}`) && !list.name.includes(` ${year.slice(2)}`)) {
    throw new Error(`playlistens titel »${list.name}« nævner ikke ${year} – opdatér lineup.url til årets playliste`);
  }
  return mergeFound(manual, toLineup(list.artists, source, festival.programUrl ?? source.url));
}
