import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadFestivals, readJson, validate, contrast } from '../scripts/lib.mjs';

const festivals = loadFestivals();

// CSS color-mix(in srgb, a (1-w), b w) – as used for .band.planned in app.css
const mix = (a, b, w) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - w) + parseInt(b.slice(i, i + 2), 16) * w).toString(16).padStart(2, '0')).join('');
const schema = readJson(join(ROOT, 'schemas', 'festival.schema.json'));

test('scope: de syv festivaler (constitution 1.3.0)', () => {
  assert.deepEqual(festivals.map((f) => f.id).sort(), ['copenhell', 'distortion', 'heartland', 'northside', 'roskilde', 'smukfest', 'tinderbox']);
});

for (const f of festivals) {
  test(`${f.id}: config overholder schema`, () => {
    assert.deepEqual(validate(schema, f), []);
  });

  test(`${f.id}: mappenavn = id`, () => {
    assert.ok(existsSync(join(ROOT, 'festivals', f.id, 'config.json')));
  });

  test(`${f.id}: manuel kilde kræver verify: true`, () => {
    if (f.edition.source.startsWith('manuel:')) assert.equal(f.edition.verify, true);
  });

  test(`${f.id}: edition start ≤ slut`, () => {
    assert.ok(f.edition.start <= f.edition.end);
  });

  test(`${f.id}: kontrast (WCAG AA)`, () => {
    const t = f.theme;
    const on = t.onSurface ?? t.text; // text on the cards
    const dim = t.mutedOnSurface ?? t.muted;
    const checks = [
      ['text på bg', t.text, t.bg, 4.5],
      ['text på surface', on, t.surface, 4.5],
      ['text på brand', t.text, t.brand, 4.5],
      ['muted på bg', t.muted, t.bg, 4.5],
      ['onBrand på brand (stor tekst)', t.onBrand, t.brand, 3],
      ['onAccent på accent (knap)', t.onAccent, t.accent, 4.5],
      // Program cards (spec 008): text and times on cards, also when the card is in the plan
      ['muted på surface (spilletid, scene)', dim, t.surface, 4.5],
      ['text på kort i plan', on, mix(t.surface, t.accent, 0.08), 4.5],
      ['muted på kort i plan', dim, mix(t.surface, t.accent, 0.08), 4.5],
      ['plan-knap (surface på mark/text)', t.surface, t.mark ?? on, 4.5],
      ['plan-ramme (mark/text på surface, UI)', t.mark ?? on, t.surface, 3],
      // The sky (colour play behind the page text): every colour must hold the page text
      ...(t.sky ?? []).flatMap((c, i) => [[`text på sky ${i + 1}`, t.text, c, 4.5], [`muted på sky ${i + 1}`, t.muted, c, 4.5]]),
      ...(t.plasma ?? []).flatMap((c, i) => [[`text på plasma ${i + 1}`, t.text, c, 4.5], [`muted på plasma ${i + 1}`, t.muted, c, 4.5]]),
    ];
    // Constitution VI 1.4.0: the owner may choose the festival's own colours below AA – documented, and never below 2.5:1.
    const floor = t.contrastException ? 2.5 : null;
    for (const [name, fg, bg, min] of checks) {
      const ratio = contrast(fg, bg);
      assert.ok(ratio >= (floor ?? min), `${name}: ${ratio.toFixed(2)} < ${floor ?? min}`);
    }
  });

  test(`${f.id}: ikoner findes`, () => {
    for (const size of ['180', '192', '512', 'maskable-512']) {
      assert.ok(existsSync(join(ROOT, 'app', 'icons', `${f.id}-${size}.png`)), `${f.id}-${size}.png mangler – kør python3 scripts/build_icons.py`);
    }
  });

  test(`${f.id}: egen festivalside med eget manifest (hjemmeskærmsikon)`, () => {
    const html = readFileSync(join(ROOT, 'app', 'f', f.id, 'index.html'), 'utf8');
    const manifest = readJson(join(ROOT, 'app', 'f', f.id, 'manifest.webmanifest'));
    assert.match(html, /<link rel="manifest" href="manifest.webmanifest">/);
    assert.match(html, new RegExp(`apple-touch-icon" href="../../icons/${f.id}-180.png"`));
    assert.equal(manifest.id, `festival-${f.id}`);
    assert.equal(manifest.theme_color, f.theme.brand);
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
  });
}

test('monogrammer er unikke', () => {
  const m = festivals.map((f) => f.monogram);
  assert.equal(new Set(m).size, m.length);
});

test('app-manifest har en genvej pr. festival', () => {
  const manifest = readJson(join(ROOT, 'app', 'manifest.webmanifest'));
  assert.deepEqual(manifest.shortcuts.map((s) => s.url).sort(), festivals.map((f) => `f/${f.id}/`).sort());
});

test('ingen festivalnavne hardcodet i app-koden (constitution I)', () => {
  for (const file of ['js/core.js', 'js/app.js', 'js/festival.js', 'js/install.js', 'js/program.js', 'js/schedule.js', 'js/search.js', 'js/news.js', 'js/news-view.js', 'js/archive.js', 'js/colors.js', 'js/recommend.js', 'js/recommend-view.js', 'js/ai-key.js', 'js/plans.js', 'js/qr.js', 'js/rumours.js', 'js/countdown.js', 'js/stages-now.js', 'js/weather.js', 'js/weather-chip.js', 'js/mejer.js', 'js/mejer-app.js', 'mejer/index.html', 'js/dice-cup.js', 'js/yatzy.js', 'js/yatzy-app.js', 'yatzy/index.html', 'js/snyd.js', 'js/snyd-app.js', 'snyd/index.html', 'js/day-pager.js', 'js/network.js', 'js/related-links.js', 'js/genre-taxonomy.js', 'js/net-model.js', 'js/net-views.js', 'js/band-net-app.js', 'netvaerk/index.html', 'nyheder/index.html', 'sw.js', 'css/app.css']) {
    const src = readFileSync(join(ROOT, 'app', file), 'utf8').toLowerCase();
    for (const f of festivals) assert.ok(!src.includes(f.id), `${file} nævner ${f.id}`);
  }
});

test('genererede filer er ajour', () => {
  execFileSync(process.execPath, [join(ROOT, 'scripts', 'build.mjs'), '--check'], { stdio: 'pipe' });
});

test('app-ikonet er bygget fra ejerens ikon (assets/app-icon.png)', () => {
  assert.ok(existsSync(join(ROOT, 'assets', 'app-icon.png')), 'assets/app-icon.png mangler');
  for (const size of [180, 192, 512, 'maskable-512']) {
    assert.ok(existsSync(join(ROOT, 'app', 'icons', `app-${size}.png`)), `app-${size}.png mangler – kør python3 scripts/build_icons.py`);
  }
});

test('kontrast-undtagelse (constitution VI 1.4.0): kun med begrundelse, og aldrig under 2,5:1', () => {
  for (const f of loadFestivals()) {
    if (!('contrastException' in f.theme)) continue;
    assert.ok(f.theme.contrastException.length >= 10, `${f.id}: begrundelse mangler`);
  }
});

test('appens egne farver (forside, arkiv) fra app-ikonet: WCAG AA og samme farve i manifest og theme-color', () => {
  const css = readFileSync(join(ROOT, 'app', 'css', 'app.css'), 'utf8');
  const root = Object.fromEntries([...css.match(/:root\s*{([^}]*)}/)[1].matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  for (const [fg, bg, min] of [['text', 'bg', 4.5], ['text', 'surface', 4.5], ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['on-accent', 'accent', 4.5], ['highlight', 'surface', 3]]) {
    assert.ok(contrast(root[fg], root[bg]) >= min, `${fg} på ${bg}: ${contrast(root[fg], root[bg]).toFixed(2)}`);
  }
  const manifest = JSON.parse(readFileSync(join(ROOT, 'app', 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.background_color, root.bg);
  assert.equal(manifest.theme_color, root.brand);
  for (const page of ['index.html', 'nyheder/index.html']) {
    assert.match(readFileSync(join(ROOT, 'app', page), 'utf8'), new RegExp(`theme-color" content="${root.brand}"`));
  }
});

test('festivalsider: tider og accenttekst i festivalens egen farve – kun når den kan læses (WCAG AA)', async () => {
  const { inks, contrast } = await import('../app/js/colors.js');
  for (const f of loadFestivals()) {
    const { time, pop } = inks(f.theme);
    const min = f.theme.contrastException ? 2.5 : 4.5; // constitution VI 1.4.0
    assert.ok(contrast(time, f.theme.surface) >= min, `${f.id}: --time ${time} på surface`);
    assert.ok(contrast(pop, f.theme.bg) >= min, `${f.id}: --pop ${pop} på bg`);
  }
  assert.equal(inks({ surface: '#fff4ec', bg: '#e8621e', highlight: '#ffffff', accent: '#1a1a1a', text: '#1a1a1a' }).time, '#1a1a1a');
});

test('emblem: billedet ved titlen findes i app/icons og er cachet til offline', () => {
  const sw = readFileSync(join(ROOT, 'app', 'sw.js'), 'utf8');
  for (const f of festivals.filter((x) => x.emblem)) {
    assert.ok(existsSync(join(ROOT, 'app', 'icons', f.emblem)), `${f.id}: app/icons/${f.emblem} mangler`);
  }
  assert.ok(sw.includes('stale-while-revalidate'), 'ikoner hentes af SW');
});

test('fane-ikoner: festivalens favicon findes i app/icons og bruges på festivalsiden', () => {
  for (const f of festivals.filter((x) => x.favicon)) {
    assert.ok(existsSync(join(ROOT, 'app', 'icons', f.favicon)), `${f.id}: app/icons/${f.favicon} mangler`);
    const page = readFileSync(join(ROOT, 'app', 'f', f.id, 'index.html'), 'utf8');
    assert.ok(page.includes(`<link rel="icon" href="../../icons/${f.favicon}"`), `${f.id}: favicon ikke på siden`);
  }
});

test('Rygtebørsens links (spec 011 v3): kun https, søgelinks med {q}', () => {
  const site = readJson(join(ROOT, 'site.json'));
  const search = site.rumours?.search ?? [];
  assert.ok(search.length > 0);
  for (const l of search) assert.match(l.url, /^https:\/\/.*\{q\}/, l.label);
  for (const l of site.rumours?.links ?? []) assert.match(l.url, /^https:\/\//, l.label);
  for (const f of festivals) for (const l of f.rumourLinks ?? []) assert.match(l.url, /^https:\/\//, `${f.id}: ${l.label}`);
});

test('app-filerne kan læses af JavaScript (ingen syntaksfejl i filer, som kun browseren indlæser)', async () => {
  const { execFileSync } = await import('node:child_process');
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(join(ROOT, 'app', 'js')).filter((n) => n.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', join(ROOT, 'app', 'js', f)]);
  }
});

// theme.bgImage: one picture filling the page (never tiled), slow drift that stops for reduced motion; files exist.
test('bgImageCss: one covering picture, drift only with bgDrift and never with reduced motion; files exist', async () => {
  const { bgImageCss } = await import('../app/js/colors.js');
  assert.equal(bgImageCss({ bg: '#000000' }, 'x/'), '');
  const still = bgImageCss({ bg: '#d95500', bgImage: 'a-bg.jpg' }, '../../icons/');
  assert.match(still, /url\("\.\.\/\.\.\/icons\/a-bg\.jpg"\) center \/ cover no-repeat/);
  assert.match(still, /animation:none/);
  assert.match(still, /rgba\(60, 12, 0, \.38\)/);
  assert.match(bgImageCss({ bg: '#000000', bgImage: 'b.jpg', bgVeil: '#000000' }, ''), /rgba\(0, 0, 0, \.38\)[^]*--net-veil:rgba\(0, 0, 0, \.5\)/);
  const wide = bgImageCss({ bg: '#000000', bgImage: 'n.jpg', bgImageWide: 'n-wide.jpg' }, 'i/');
  assert.match(wide, /@media \(min-aspect-ratio: 1\/1\)\{body\[data-festival\]::after\{background:[^}]*url\("i\/n-wide\.jpg"\)/, 'liggende billede på brede skærme');
  assert.doesNotMatch(still, /min-aspect-ratio/);
  const drift = bgImageCss({ bg: '#d95500', bgImage: 'a-bg.jpg', bgDrift: true }, '../../icons/');
  assert.match(drift, /animation:bg-drift 40s/);
  assert.match(drift, /prefers-reduced-motion: reduce\)\{body\[data-festival\]::after\{animation:none\}/);
  const { readdirSync, readFileSync, existsSync } = await import('node:fs');
  for (const id of readdirSync('festivals')) {
    if (!existsSync(`festivals/${id}/config.json`)) continue;
    const t = JSON.parse(readFileSync(`festivals/${id}/config.json`, 'utf8')).theme;
    if (t.bgImage) assert.ok(existsSync(`app/icons/${t.bgImage}`) && t.bgImageSource, `${id}: app/icons/${t.bgImage} og en kilde kræves`);
    if (t.bgDrift) assert.ok(t.bgImage, `${id}: bgDrift kræver bgImage`);
    if (t.bgImageWide) assert.ok(t.bgImage && existsSync(`app/icons/${t.bgImageWide}`), `${id}: bgImageWide kræver bgImage og filen`);
  }
});
