// Adapter "manual": the lineup is a hand-kept text file in festivals/<id>/ – for festivals whose site refuses
// automated requests (fx bot protection with captcha). One artist per line, optionally "Name | https://artist-page".
// Without a link, the artist page comes from lineup.artistUrl ("…/{slug}"), else the program page (lineup.url).
// No festival-specific code here (constitution I); nothing is fetched.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';
import { slugify } from '../convert_cached_lineup.mjs';

export function parseManual(text, source) {
  const bySlug = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/(^|\s)#.*$/, '').trim();
    if (!line) continue;
    const [name, link] = line.split('|').map((s) => s.trim());
    const slug = slugify(name);
    if (!name || !slug || bySlug.has(slug)) continue;
    if (link && !/^https:\/\/\S+$/.test(link)) throw new Error(`ugyldigt link for ${name}: ${link}`);
    const url = link || (source.artistUrl ? source.artistUrl.replace('{slug}', slug) : source.url);
    bySlug.set(slug, { slug, name, url });
  }
  return [...bySlug.values()];
}

export async function fetchLineup(source, { festival } = {}) {
  const path = join(ROOT, 'festivals', festival.id, source.file);
  if (!existsSync(path)) throw new Error(`${source.file} mangler i festivals/${festival.id}/`);
  return parseManual(readFileSync(path, 'utf8'), source);
}
