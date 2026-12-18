// Adapter "embedded": program pages that are built in the browser from data embedded in the page (a headless CMS
// dumps its content as JSON in a <script>). We read that JSON – the same page a visitor gets, one request, nothing
// else is called. Which objects are artists, and which fields hold name, slug, stage and time, is festival data
// in config (lineup.match / lineup.fields), never code (constitution I). Only what the data says is kept (II).
//
// lineup.match:  { "<path>": "<value>", … }  every path must equal its value, fx { "modelId": "artistPage" }.
//                The first path without a dot is also used to find the objects in the page.
// lineup.fields: { "name": "<path>", "slug": "<path>", "stage"?: "<path>", "start"?: "<path>", "path"?: "<path>" }
//                start is an ISO date-time; path is a field holding the artist page's path prefix ("/artists/").
import { decodeEntities } from './links.mjs';
import { slugify } from '../convert_cached_lineup.mjs';

export const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

// The smallest {…} around position at. Going forward it skips braces inside strings – only for plain JSON;
// inside a JS string every quote is escaped, so there we count braces only.
function objectAt(text, at, aware = true) {
  let depth = 0;
  let start = -1;
  for (let i = at; i >= 0; i--) {
    if (text[i] === '}') depth++;
    else if (text[i] === '{') {
      if (depth === 0) { start = i; break; }
      depth--;
    }
  }
  if (start < 0) return null;
  depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (!aware) {
      if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
    } else if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

// JSON as it stands in the page, or JSON inside a JS string (\"…\") – both are common.
function candidates(html, key, value) {
  const plain = `"${key}":${JSON.stringify(value)}`;
  const escaped = plain.replace(/"/g, '\\"');
  const out = [];
  for (const [needle, unescape] of [[plain, false], [escaped, true]]) {
    for (let at = html.indexOf(needle); at >= 0; at = html.indexOf(needle, at + needle.length)) {
      let raw = objectAt(html, at, !unescape);
      if (!raw) continue;
      try {
        if (unescape) raw = JSON.parse(`"${raw}"`);
        out.push(JSON.parse(raw));
      } catch {
        // not valid JSON on its own – skip it rather than guess
      }
    }
  }
  return out;
}

// Festival nights run past midnight: a show starting before 06:00 belongs to the evening before.
export function dayAndTime(iso) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(String(iso ?? ''));
  if (!m) return {};
  let date = m[1];
  if (Number(m[2]) < 6) {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    date = d.toISOString().slice(0, 10);
  }
  return { day: date, start: `${m[2]}:${m[3]}` };
}

export function extractEmbedded(html, source) {
  const { match = {}, fields = {} } = source;
  const top = Object.keys(match).find((k) => !k.includes('.'));
  if (!top || !fields.name || !fields.slug) throw new Error('lineup.match skal have en nøgle uden punktum, og fields skal have name og slug');
  const bySlug = new Map();
  for (const obj of candidates(html, top, match[top])) {
    if (!Object.entries(match).every(([path, value]) => get(obj, path) === value)) continue;
    const name = decodeEntities(String(get(obj, fields.name) ?? '')).replace(/\s+/g, ' ').trim();
    const slug = slugify(String(get(obj, fields.slug) ?? '') || name);
    if (!name || !slug || bySlug.has(slug)) continue;
    const prefix = fields.path && get(obj, fields.path);
    const url = typeof prefix === 'string' && prefix.startsWith('/')
      ? new URL(`${prefix.replace(/\/?$/, '/')}${get(obj, fields.slug)}`, source.url).href
      : source.artistUrl ? source.artistUrl.replace('{slug}', slug) : source.url;
    const stage = fields.stage && get(obj, fields.stage);
    const when = fields.start ? dayAndTime(get(obj, fields.start)) : {};
    bySlug.set(slug, { slug, name, url, ...(typeof stage === 'string' && stage.trim() ? { stage: stage.trim() } : {}), ...when });
  }
  return [...bySlug.values()];
}

export async function fetchLineup(source, { fetchImpl = fetch, userAgent } = {}) {
  const res = await fetchImpl(source.url, {
    headers: { 'User-Agent': userAgent ?? 'festival-platform-bot/0.2 (weekly lineup check)', Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fra ${source.url}`);
  return extractEmbedded(await res.text(), source);
}
