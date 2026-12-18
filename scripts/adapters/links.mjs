// Adapter "links": finds artists as links to artist pages on the festival's own program page.
// The festival config says where to look (lineup.url) and what an artist link looks like (lineup.artistPath,
// a regex on the absolute URL whose group 1 is the artist slug). No festival-specific code here (constitution I).

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘',
  aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø', aring: 'å', Aring: 'Å', auml: 'ä', Auml: 'Ä', ouml: 'ö',
  Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', aacute: 'á', eacute: 'é', Eacute: 'É', iacute: 'í', oacute: 'ó', uacute: 'ú',
  egrave: 'è', ntilde: 'ñ', ccedil: 'ç', szlig: 'ß',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m;
  });
}

function attr(attrs, name) {
  const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3]) : null;
}

const clean = (s) => decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Returns [{ slug, name, url }] in page order, one per slug. Links without readable text are skipped:
// a name is never guessed from the slug (constitution II).
export function extractArtists(html, { url, artistPath }) {
  const pattern = new RegExp(artistPath, 'i');
  const bySlug = new Map();
  const body = html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');
  for (const [, attrs, inner] of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(attrs, 'href');
    if (!href) continue;
    let abs;
    try {
      abs = new URL(href, url);
    } catch {
      continue;
    }
    abs.hash = '';
    abs.search = '';
    const m = abs.href.match(pattern);
    if (!m?.[1]) continue;
    const slug = m[1].toLowerCase();
    const name = clean(inner) || clean(attr(attrs, 'aria-label') ?? '') || clean(attr(attrs, 'title') ?? '');
    const known = bySlug.get(slug);
    if (!known) bySlug.set(slug, { slug, name, url: abs.href });
    else if (!known.name && name) known.name = name;
  }
  return [...bySlug.values()].filter((a) => a.name);
}

export async function fetchLineup(source, { fetchImpl = fetch, userAgent } = {}) {
  const res = await fetchImpl(source.url, {
    headers: { 'User-Agent': userAgent ?? 'festival-platform-bot/0.2 (weekly lineup check)', Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fra ${source.url}`);
  return extractArtists(await res.text(), source);
}
