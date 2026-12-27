// Generates app/data/festivals.json, app/manifest.webmanifest and app/f/<id>/ from festivals/*/config.json.
// Usage: node scripts/build.mjs          (write files)
//        node scripts/build.mjs --check  (exit 1 if generated files are out of date)
import { writeFileSync, mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadFestivals, readJson, validate } from './lib.mjs';
import { skyCss, barBg, hasSky, CARD_GLOSS, motionVars, bgImageCss } from '../app/js/colors.js';

const APP = join(ROOT, 'app');
const APP_NAME = 'Festivalsommer';
const schema = readJson(join(ROOT, 'schemas', 'festival.schema.json'));

const festivals = loadFestivals();
const errors = festivals.flatMap((f) => validate(schema, f).map((e) => `${f.id ?? '?'}: ${e}`));
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const json = (o) => JSON.stringify(o, null, 2) + '\n';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const icons = (prefix, id) => [
  { src: `${prefix}icons/${id}-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: `${prefix}icons/${id}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: `${prefix}icons/${id}-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

const files = new Map();

// Site settings (site.json), e.g. when the weekly news comes out (spec 003). No personal data belongs here.
const site = readJson(join(ROOT, 'site.json'));
if (JSON.stringify(site).includes('@')) {
  console.error('site.json: ingen e-mailadresser (constitution IV)');
  process.exit(1);
}
// The festivals' local clock for »Min plan« (spec 013) – an IANA zone the browser knows.
if (!site.timeZone || !Intl.supportedValuesOf('timeZone').includes(site.timeZone)) {
  console.error('site.json: timeZone skal være en IANA-tidszone, fx Europe/Copenhagen (spec 013)');
  process.exit(1);
}
if (site.ai?.endpoint && !/^https:\/\/[^\s/]+\/\S*$/.test(site.ai.endpoint)) {
  console.error('site.json: ai.endpoint skal være en https-adresse (Workeren, spec 006) eller tom');
  process.exit(1);
}
// Rygtebørsen's links (spec 011 v3): https only; search links carry {q}.
for (const l of [...(site.rumours?.search ?? []), ...(site.rumours?.links ?? []), ...(site.rumours?.feeds ?? [])]) {
  if (!/^https:\/\//.test(l.url ?? '') || !l.label) {
    console.error(`site.json: rygtelink »${l.label ?? '?'}« skal have label og en https-adresse`);
    process.exit(1);
  }
}
if ((site.rumours?.search ?? []).some((l) => !l.url.includes('{q}'))) {
  console.error('site.json: rumours.search-links skal indeholde {q}');
  process.exit(1);
}
files.set('data/site.json', json({ generated: 'scripts/build.mjs – rediger site.json', ...site }));

// Years with a lineup in app/data/<id>/<year>/lineup.json (written by the pipeline or the 2026 conversion).
const lineupYears = (id) => {
  const dir = join(APP, 'data', id);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((y) => /^\d{4}$/.test(y) && existsSync(join(dir, y, 'lineup.json'))).map(Number).sort();
};

files.set('data/festivals.json', json({
  generated: 'scripts/build.mjs – rediger festivals/<id>/config.json, ikke denne fil',
  festivals: festivals.map((f) => ({ ...f, path: `f/${f.id}/`, lineupYears: lineupYears(f.id) })),
}));

files.set('manifest.webmanifest', json({
  id: 'festivalsommer',
  name: APP_NAME,
  short_name: APP_NAME,
  description: 'Program, plan og nyheder for de store danske musikfestivaler',
  lang: 'da',
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: '#0b0c36', // app colours from the app icon – same as :root in app/css/app.css
  theme_color: '#0b0c36',
  icons: icons('', 'app'),
  shortcuts: festivals.map((f) => ({
    name: `${f.name} ${f.edition.year}`,
    short_name: f.shortName,
    url: `f/${f.id}/`,
    icons: [{ src: `icons/${f.id}-192.png`, sizes: '192x192', type: 'image/png' }],
  })),
}));

for (const f of festivals) {
  const t = f.theme;
  files.set(`f/${f.id}/manifest.webmanifest`, json({
    id: `festival-${f.id}`,
    name: `${f.name} ${f.edition.year}`,
    short_name: f.shortName,
    description: `${f.name} ${f.edition.year} – program, plan og nyheder`,
    lang: 'da',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: t.bg,
    theme_color: t.brand,
    icons: icons('../../', f.id),
  }));

  const vars = Object.entries({ brand: t.brand, 'on-brand': t.onBrand, bg: t.bg, surface: t.surface, text: t.text, muted: t.muted, accent: t.accent, 'on-accent': t.onAccent, highlight: t.highlight, mark: t.mark, 'on-surface': t.onSurface ?? t.text, 'on-surface-muted': t.mutedOnSurface ?? t.muted, sky: hasSky(t) ? skyCss(t) : null, 'card-gloss': hasSky(t) ? CARD_GLOSS : null, 'bar-bg': hasSky(t) ? barBg(t) : null, ...motionVars(t) })
    .filter(([, v]) => v).map(([k, v]) => `--${k}:${v}`).join(';');
  files.set(`f/${f.id}/index.html`, `<!doctype html>
<!-- Genereret af scripts/build.mjs – rediger festivals/${f.id}/config.json -->
<html lang="da">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(f.name)} ${f.edition.year}</title>
<meta name="description" content="${esc(f.name)} ${f.edition.year} – program, plan og nyheder">
<meta name="theme-color" content="${t.brand}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${esc(f.shortName)}">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="../../icons/${f.id}-180.png">
<link rel="icon" href="../../icons/${f.favicon ?? `${f.id}-192.png`}"${f.favicon?.endsWith('.svg') ? ' type="image/svg+xml"' : ''}>
<link rel="stylesheet" href="../../css/app.css">
<style>:root{${vars}}${bgImageCss(t, '../../icons/')}</style>
</head>
<body data-festival="${f.id}" data-base="../../">
<main id="app" aria-live="polite"></main>
<script type="module" src="../../js/festival.js"></script>
</body>
</html>
`);
}

const check = process.argv.includes('--check');
const stale = [];
for (const [rel, content] of files) {
  const path = join(APP, rel);
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (current === content) continue;
  if (check) stale.push(rel);
  else {
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, content);
    console.log(`skrev app/${rel}`);
  }
}
if (check && stale.length) {
  console.error(`Ikke ajour – kør npm run build:\n${stale.map((s) => `  app/${s}`).join('\n')}`);
  process.exit(1);
}
if (!check) console.log(`${festivals.length} festivaler: ${festivals.map((f) => f.id).join(', ')}`);
