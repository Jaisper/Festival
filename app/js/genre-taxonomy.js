// Genre taxonomy for the band network (spec 022, FR-016/FR-017). DOM-free, shared by the pipeline and the page.
// A tree (family → subgenre → genre) and an explicit dictionary from genre names (MusicBrainz/Wikidata, lower case)
// to nodes – never word overlap: »death metal« and »death rock« share nothing, »hardcore« alone is not guessed.
// A genre may belong to more than one node (death-doom metal: doom and death), with shares that sum to 1.
// Knows no festival (constitution I): the granularity per festival comes from its own artists (chooseClusters). Genre
// names that contain a festival id are left out (the constitution test forbids festival names in app code).

export const LABELS = {
  metal: 'Metal',
  'metal/extreme': 'Death & black metal',
  'metal/extreme/death': 'Death metal',
  'metal/extreme/black': 'Black metal',
  'metal/extreme/grind': 'Grindcore',
  'metal/heavy': 'Heavy & power metal',
  'metal/thrash': 'Thrash & speed metal',
  'metal/doom': 'Doom, sludge & post-metal',
  'metal/groove': 'Groove, nu & industrial metal',
  'metal/core': 'Metalcore & deathcore',
  'metal/prog': 'Progressiv metal',
  'metal/symphonic': 'Symfonisk, folk & gotisk metal',
  punk: 'Punk & hardcore',
  'punk/punk': 'Punk',
  'punk/hardcore': 'Hardcore',
  'punk/post': 'Post-hardcore & emo',
  rock: 'Rock',
  'rock/classic': 'Hård & klassisk rock',
  'rock/alt': 'Alternativ & indierock',
  'rock/postpunk': 'Post-punk & new wave',
  'rock/psych': 'Psych & stonerrock',
  'rock/prog': 'Progressiv & postrock',
  'rock/roots': 'Blues, roots & rock’n’roll',
  pop: 'Pop',
  'pop/pop': 'Mainstream-pop',
  'pop/indie': 'Indie- & art-pop',
  'pop/synth': 'Synth- & elektropop',
  rnb: 'R&B, soul & funk',
  hiphop: 'Hip-hop',
  'hiphop/trap': 'Trap & cloud rap',
  'hiphop/alt': 'Alternativ hip-hop',
  'hiphop/uk': 'Grime & UK-rap',
  electronic: 'Elektronisk',
  'electronic/dance': 'House, techno & dance',
  'electronic/bass': 'Bas-musik',
  'electronic/experimental': 'Eksperimenterende elektronisk',
  folk: 'Folk, country & sangskriver',
  jazz: 'Jazz',
  world: 'Latin, afro & reggae',
  'world/latin': 'Latin',
  'world/afro': 'Afro',
  'world/reggae': 'Reggae & ska',
  experimental: 'Eksperimenterende',
};

// Genre name → node, or [[node, share], …] when it straddles two.
const MAP = {
  metal: 'metal',
  'heavy metal': 'metal/heavy', 'traditional heavy metal': 'metal/heavy', nwobhm: 'metal/heavy', 'new wave of british heavy metal': 'metal/heavy',
  'power metal': 'metal/heavy', 'glam metal': 'metal/heavy', 'speed metal': 'metal/thrash',
  'death metal': 'metal/extreme/death', 'melodic death metal': 'metal/extreme/death', 'technical death metal': 'metal/extreme/death',
  'brutal death metal': 'metal/extreme/death', 'blackened death metal': [['metal/extreme/death', 0.6], ['metal/extreme/black', 0.4]],
  'old school death metal': 'metal/extreme/death', 'progressive death metal': [['metal/extreme/death', 0.6], ['metal/prog', 0.4]],
  'death-doom metal': [['metal/doom', 0.5], ['metal/extreme/death', 0.5]], 'death-doom': [['metal/doom', 0.5], ['metal/extreme/death', 0.5]],
  'black metal': 'metal/extreme/black', 'melodic black metal': 'metal/extreme/black', 'atmospheric black metal': 'metal/extreme/black',
  'post-black metal': 'metal/extreme/black', blackgaze: [['metal/extreme/black', 0.6], ['rock/alt', 0.4]],
  grindcore: 'metal/extreme/grind', deathgrind: 'metal/extreme/grind', goregrind: 'metal/extreme/grind',
  'thrash metal': 'metal/thrash', 'crossover thrash': [['metal/thrash', 0.5], ['punk/hardcore', 0.5]],
  thrashcore: [['punk/hardcore', 0.7], ['metal/thrash', 0.3]],
  'doom metal': 'metal/doom', 'sludge metal': 'metal/doom', 'atmospheric sludge metal': 'metal/doom', 'stoner metal': 'metal/doom',
  'drone metal': 'metal/doom', 'post-metal': 'metal/doom', 'funeral doom metal': 'metal/doom',
  'nu metal': 'metal/groove', 'alternative metal': 'metal/groove', 'industrial metal': 'metal/groove', 'groove metal': 'metal/groove',
  'funk metal': 'metal/groove', 'rap metal': 'metal/groove',
  metalcore: 'metal/core', deathcore: 'metal/core', 'melodic metalcore': 'metal/core',
  easycore: [['metal/core', 0.5], ['punk/punk', 0.5]], mathcore: [['metal/core', 0.5], ['punk/hardcore', 0.5]],
  'progressive metal': 'metal/prog', djent: 'metal/prog', 'avant-garde metal': 'metal/prog',
  'symphonic metal': 'metal/symphonic', 'folk metal': 'metal/symphonic', 'medieval metal': 'metal/symphonic', 'gothic metal': 'metal/symphonic',
  'pagan metal': 'metal/symphonic', 'viking metal': [['metal/symphonic', 0.5], ['metal/extreme', 0.5]],
  punk: 'punk/punk', 'punk rock': 'punk/punk', 'punk-rock': 'punk/punk', 'street punk': 'punk/punk', oi: 'punk/punk',
  'pop-punk': 'punk/punk', 'pop punk': 'punk/punk', 'skate punk': 'punk/punk', 'ska punk': [['punk/punk', 0.7], ['world/reggae', 0.3]],
  'garage punk': 'punk/punk', 'riot grrrl': 'punk/punk', 'anarcho-punk': 'punk/punk', 'proto-punk': [['rock/classic', 0.5], ['punk/punk', 0.5]],
  'hardcore punk': 'punk/hardcore', 'melodic hardcore': 'punk/hardcore', 'beatdown hardcore': 'punk/hardcore',
  'metallic hardcore': [['punk/hardcore', 0.6], ['metal/core', 0.4]], powerviolence: 'punk/hardcore', 'd-beat': 'punk/hardcore',
  'post-hardcore': 'punk/post', emo: 'punk/post', screamo: 'punk/post', emocore: 'punk/post',
  rock: 'rock', 'hard rock': 'rock/classic', 'classic rock': 'rock/classic', 'album-oriented rock': 'rock/classic', aor: 'rock/classic',
  'southern rock': 'rock/classic', 'arena rock': 'rock/classic', 'glam rock': 'rock/classic',
  'shock rock': 'rock/classic', 'comedy rock': 'rock', 'acoustic rock': 'rock', 'pop rock': [['rock', 0.5], ['pop/pop', 0.5]],
  'medieval rock': 'rock', 'folk rock': [['rock/roots', 0.5], ['folk', 0.5]],
  'alternative rock': 'rock/alt', 'indie rock': 'rock/alt', grunge: 'rock/alt', 'post-grunge': 'rock/alt', 'noise rock': 'rock/alt',
  shoegaze: 'rock/alt', britpop: 'rock/alt', 'math rock': 'rock/alt',
  'post-punk': 'rock/postpunk', 'new wave': 'rock/postpunk', 'gothic rock': 'rock/postpunk', 'post-punk revival': 'rock/postpunk',
  'death rock': 'rock/postpunk', darkwave: 'rock/postpunk',
  'psychedelic rock': 'rock/psych', 'neo-psychedelia': 'rock/psych', 'stoner rock': 'rock/psych', 'desert rock': 'rock/psych',
  'space rock': 'rock/psych', krautrock: 'rock/psych', 'heavy psych': 'rock/psych',
  'progressive rock': 'rock/prog', 'symphonic prog': 'rock/prog', 'art rock': 'rock/prog', 'post-rock': 'rock/prog',
  'blues rock': 'rock/roots', blues: 'rock/roots', 'rock and roll': 'rock/roots', 'garage rock': 'rock/roots', rockabilly: 'rock/roots',
  'reggae rock': [['rock', 0.5], ['world/reggae', 0.5]], 'funk rock': [['rock/alt', 0.5], ['rnb', 0.5]],
  pop: 'pop/pop', 'dance-pop': 'pop/pop', 'j-pop': 'pop/pop', 'k-pop': 'pop/pop', 'teen pop': 'pop/pop',
  'indie pop': 'pop/indie', 'dream pop': 'pop/indie', 'art pop': 'pop/indie', 'chamber pop': 'pop/indie', 'noise pop': 'pop/indie',
  'alternative pop': 'pop/indie', 'psychedelic pop': 'pop/indie', 'bedroom pop': 'pop/indie', 'baroque pop': 'pop/indie',
  'synth-pop': 'pop/synth', synthpop: 'pop/synth', electropop: 'pop/synth', hyperpop: [['pop/synth', 0.6], ['electronic', 0.4]],
  'r&b': 'rnb', 'rhythm and blues': 'rnb', 'alternative r&b': 'rnb', 'contemporary r&b': 'rnb', 'neo soul': 'rnb', soul: 'rnb',
  funk: 'rnb', disco: 'rnb', funktronica: [['rnb', 0.5], ['electronic', 0.5]],
  'hip hop': 'hiphop', 'hip-hop': 'hiphop', rap: 'hiphop', 'conscious hip hop': 'hiphop', 'hardcore hip hop': 'hiphop',
  'pop rap': 'hiphop', 'gangsta rap': 'hiphop',
  trap: 'hiphop/trap', 'cloud rap': 'hiphop/trap', 'soundcloud rap': 'hiphop/trap', 'emo rap': 'hiphop/trap', drill: 'hiphop/trap',
  'experimental hip-hop': 'hiphop/alt', 'experimental hip hop': 'hiphop/alt', 'abstract hip hop': 'hiphop/alt',
  'alternative hip hop': 'hiphop/alt', 'glitch hop': [['hiphop/alt', 0.5], ['electronic/experimental', 0.5]],
  grime: 'hiphop/uk', 'uk rap': 'hiphop/uk', 'uk drill': 'hiphop/uk',
  electronic: 'electronic', electronica: 'electronic', dance: 'electronic', 'electronic dance music': 'electronic/dance',
  house: 'electronic/dance', techno: 'electronic/dance', 'deep house': 'electronic/dance', 'tech house': 'electronic/dance',
  edm: 'electronic/dance', electro: 'electronic/dance', trance: 'electronic/dance',
  dubstep: 'electronic/bass', 'drum and bass': 'electronic/bass', 'bass music': 'electronic/bass', footwork: 'electronic/bass',
  breakbeat: 'electronic/bass', jungle: 'electronic/bass', 'uk garage': 'electronic/bass',
  ambient: 'electronic/experimental', idm: 'electronic/experimental', glitch: 'electronic/experimental',
  'experimental electronic': 'electronic/experimental', industrial: 'electronic/experimental',
  sampledelia: 'electronic/experimental', plunderphonics: 'electronic/experimental',
  folk: 'folk', 'indie folk': 'folk', country: 'folk', 'alternative country': 'folk', americana: 'folk', 'singer-songwriter': 'folk',
  bluegrass: 'folk', 'folk pop': 'folk',
  jazz: 'jazz', 'jazz fusion': 'jazz', 'spiritual jazz': 'jazz', 'nu jazz': 'jazz', 'free jazz': 'jazz',
  latin: 'world/latin', cumbia: 'world/latin', 'cumbia sonidera': 'world/latin', 'cumbia colombiana': 'world/latin', vallenato: 'world/latin',
  reggaeton: 'world/latin', salsa: 'world/latin', calypso: 'world/latin',
  afrobeat: 'world/afro', afrobeats: 'world/afro', singeli: 'world/afro', highlife: 'world/afro', amapiano: 'world/afro',
  reggae: 'world/reggae', dub: 'world/reggae', ska: 'world/reggae', dancehall: 'world/reggae',
  experimental: 'experimental', noise: 'experimental', drone: 'experimental', 'avant-garde': 'experimental',
  // v4 (FR-031): genres seen in the sources for the festivals' artists that the dictionary did not know.
  'technical brutal death metal': 'metal/extreme/death', 'slamming brutal death metal': 'metal/extreme/death', 'comedy metal': 'metal',
  'technical deathcore': 'metal/core', rapcore: 'metal/groove', 'trap metal': [['hiphop/trap', 0.5], ['metal/groove', 0.5]],
  'peasant metal': 'metal/symphonic', 'pop screamo': 'punk/post', skacore: [['punk/hardcore', 0.6], ['world/reggae', 0.4]],
  'art punk': 'punk/punk', 'punk revival': 'punk/punk', 'third wave ska': 'world/reggae',
  'roots rock': 'rock/roots', 'country rock': [['rock/roots', 0.5], ['folk', 0.5]], 'boogie rock': 'rock/classic', 'soft rock': 'rock/classic',
  'yacht rock': 'rock/classic', 'symphonic rock': 'rock/prog', 'experimental rock': [['rock/alt', 0.6], ['experimental', 0.4]],
  'acid rock': 'rock/psych', psychedelia: 'rock/psych', 'j-rock': 'rock', 'jazz rock': [['jazz', 0.5], ['rock/prog', 0.5]],
  'alt-pop': 'pop/indie', 'avant-garde pop': 'pop/indie', 'dark pop': 'pop/indie', 'indietronica': [['pop/indie', 0.5], ['electronic', 0.5]],
  'indie electronic': [['electronic', 0.5], ['pop/indie', 0.5]], chillwave: 'pop/synth', 'jazz pop': [['jazz', 0.5], ['pop/pop', 0.5]],
  'pop soul': 'rnb', 'psychedelic soul': 'rnb', 'indie soul': 'rnb', 'progressive r&b': 'rnb',
  'southern hip hop': 'hiphop', 'memphis rap': 'hiphop/trap', turntablism: 'hiphop/alt',
  'alternative dance': [['electronic/dance', 0.5], ['rock/alt', 0.5]], 'nu-disco': 'electronic/dance', 'dub techno': 'electronic/dance',
  'minimal techno': 'electronic/dance', 'future bass': 'electronic/bass', breaks: 'electronic/bass', leftfield: 'electronic/experimental',
  'acid jazz': 'jazz', 'contemporary jazz': 'jazz', 'astral jazz': 'jazz', 'electric jazz': 'jazz', 'avant-jazz': 'jazz',
  ebm: 'electronic/experimental', 'regional mexican': 'world/latin', electrocumbia: [['world/latin', 0.6], ['electronic', 0.4]], 'world fusion': 'world',
};

// Synonyms, spellings and typos → the dictionary's name (FR-031). Applied before the dictionary; never a fuzzy match.
const SYNONYMS = {
  'neo-soul': 'neo soul', protopunk: 'proto-punk', 'ska-punk': 'ska punk', 'neo-psychedelic': 'neo-psychedelia', 'psychedellic rock': 'psychedelic rock',
  'sluedge metal': 'sludge metal', sludge: 'sludge metal', 'doom death': 'death-doom', 'doom death metal': 'death-doom metal',
  'alternative/indie rock': 'alternative rock', 'post punk': 'post-punk', 'synth pop': 'synth-pop', 'electro-pop': 'electropop', 'electro pop': 'electropop',
  'hip-hop': 'hip hop', 'r and b': 'r&b', rnb: 'r&b', 'drum & bass': 'drum and bass', "drum 'n' bass": 'drum and bass', dnb: 'drum and bass',
  'post hardcore': 'post-hardcore', 'pop punk': 'pop-punk', 'nu-metal': 'nu metal', 'black-metal': 'black metal', 'death-metal': 'death metal',
  'third wave ska revival': 'third wave ska', 'left-field pop': 'avant-garde pop', 'neo-disco': 'nu-disco', 'heavy metal music': 'heavy metal',
  'rock music': 'rock', 'pop music': 'pop', 'electronic music': 'electronic', 'dance music': 'dance', 'hip hop music': 'hip hop',
};

// → the dictionary's spelling of a genre name: lower case, typographic hyphens and »… music« removed, synonyms applied.
export function normalizeGenre(name) {
  const n = String(name).toLowerCase().normalize('NFC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();
  return SYNONYMS[n] ?? SYNONYMS[n.replace(/ music$/, '')] ?? n.replace(/ music$/, '');
}

export const UNKNOWN = 'ukendt';
export const label = (path) => (path === UNKNOWN ? 'Ukendt genre' : LABELS[path.replace(/\/\*$/, '')]
  ? `${LABELS[path.replace(/\/\*$/, '')]}${path.endsWith('/*') ? ' (øvrig)' : ''}` : path);
export const depth = (path) => path.split('/').length;
const ancestors = (path) => path.split('/').map((_, i, a) => a.slice(0, i + 1).join('/'));

// → [[node, share]] for one genre name, [] if the dictionary does not know it (it is then not guessed).
export function nodesOf(name) {
  const hit = MAP[normalizeGenre(name)];
  if (!hit) return [];
  return typeof hit === 'string' ? [[hit, 1]] : hit;
}

// genres: ['nu metal', …] (order = weight) or [['nu metal', 0.4], …] → { mass: Map node → share incl. ancestors
// (families sum to 1), unmapped: share of the weight the dictionary did not know }. No known genre → empty mass.
export function membership(genres = []) {
  const pairs = genres.map((g, i) => (Array.isArray(g) ? g : [g, 1 / (i + 1)]));
  const total = pairs.reduce((s, [, w]) => s + w, 0) || 1;
  const mass = new Map();
  let known = 0;
  for (const [name, w] of pairs) {
    for (const [node, share] of nodesOf(name)) {
      known += (w * share) / total;
      for (const a of ancestors(node)) mass.set(a, (mass.get(a) ?? 0) + (w * share) / total);
    }
  }
  if (known > 0) for (const [k, v] of mass) mass.set(k, v / known);
  return { mass, unmapped: 1 - known };
}

// How alike two memberships are, 0–1: depth-weighted overlap in the tree (sharing »death metal« counts more than
// sharing »metal«; different families → 0). Not word overlap.
export function genreSimilarity(a, b) {
  if (!a?.size || !b?.size) return 0;
  let num = 0; let den = 0;
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const d = depth(k); const x = a.get(k) ?? 0; const y = b.get(k) ?? 0;
    num += d * Math.min(x, y); den += d * Math.max(x, y);
  }
  return den ? num / den : 0;
}

// The groups of the cube for one festival (FR-017): start with the families; while one group holds more than
// `maxShare` of the festival's genre mass, split it into its subgenres (each with at least `minMass` artist-equivalents;
// the rest stays as »<group> (øvrig)«, key '<path>/*'). → { clusters: [key…] largest first, of: (mass) → Map key → share }
export function chooseClusters(memberships, { maxShare = 0.4, minMass = 1.5, maxClusters = 10 } = {}) {
  const all = [...(memberships instanceof Map ? memberships.values() : memberships)].filter((m) => m?.size);
  const sum = (path) => all.reduce((s, m) => s + (m.get(path) ?? 0), 0);
  const childrenOf = (path) => [...new Set(all.flatMap((m) => [...m.keys()]))].filter((k) => k.startsWith(`${path}/`) && depth(k) === depth(path) + 1);
  let clusters = [...new Set(all.flatMap((m) => [...m.keys()].filter((k) => depth(k) === 1)))];
  const massOf = (key, m) => {
    if (!key.endsWith('/*')) return m.get(key) ?? 0;
    const parent = key.slice(0, -2);
    return Math.max(0, (m.get(parent) ?? 0) - clusters.filter((c) => c.startsWith(`${parent}/`) && c !== key)
      .reduce((s, c) => s + massOf(c, m), 0));
  };
  const share = (key) => all.reduce((s, m) => s + massOf(key, m), 0);
  for (let guard = 0; guard < 6; guard++) {
    const total = clusters.reduce((s, c) => s + share(c), 0) || 1;
    const big = clusters.filter((c) => !c.endsWith('/*')).sort((x, y) => share(y) - share(x))[0];
    if (!big || share(big) / total <= maxShare) break;
    const kids = childrenOf(big).filter((k) => sum(k) >= minMass);
    const real = clusters.filter((c) => share(c) >= minMass).length; // tiny families do not count against the cap
    if (kids.length < 2 || real - 1 + kids.length + 1 > maxClusters) break;
    clusters = [...clusters.filter((c) => c !== big), ...kids, `${big}/*`];
  }
  clusters = clusters.filter((c) => share(c) >= 0.75) // less than one artist's worth: no group of its own.sort((x, y) => share(y) - share(x) || x.localeCompare(y));
  const of = (m) => {
    const out = new Map();
    if (!m?.size) return out;
    let t = 0;
    for (const c of clusters) { const v = massOf(c, m); if (v > 0) { out.set(c, v); t += v; } }
    for (const [k, v] of out) out.set(k, v / t);
    return out;
  };
  return { clusters, of };
}

// The cluster an artist mostly belongs to (UNKNOWN without any known genre).
export function primary(shares) {
  let best = UNKNOWN; let w = 0;
  for (const [k, v] of shares ?? []) if (v > w) { best = k; w = v; }
  return best;
}
