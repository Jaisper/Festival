// Weekly newsletter about new names (spec 003, quick start).
// Recipients come from NEWSLETTER_RECIPIENTS (one per line: "email festival1,festival2"). Logs never show addresses
// (constitution IV). A recipient whose festivals have nothing new gets no mail (FR-004).
// Usage: node scripts/newsletter.mjs [--dry-run] [--force] [--today YYYY-MM-DD]
//   --dry-run writes the mails to out/newsletter/ and leaves newsletter/state.json untouched.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT, loadFestivals, readJson } from './lib.mjs';
import { readLineup } from './lineup.mjs';
import { sendMail } from './smtp.mjs';

export const STATE_PATH = join(ROOT, 'newsletter', 'state.json');
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function parseRecipients(text, festivalIds) {
  const out = [];
  (text ?? '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const [email, list = ''] = line.split(/\s+/, 2);
    if (!EMAIL.test(email)) throw new Error(`modtagerlinje ${i + 1}: ugyldig e-mail`);
    const festivals = list.split(',').map((s) => s.trim()).filter(Boolean);
    if (!festivals.length) throw new Error(`modtagerlinje ${i + 1}: ingen festivaler`);
    const unknown = festivals.filter((f) => !festivalIds.includes(f));
    if (unknown.length) throw new Error(`modtagerlinje ${i + 1}: ukendt festival ${unknown.join(', ')}`);
    out.push({ email, festivals });
  });
  return out;
}

// Two scheduled runs per Friday (summer/winter time): never send twice on the same day.
export function alreadySent(state, today, { dryRun = false, force = false } = {}) {
  return !dryRun && !force && state.lastSent === today;
}

export function daysBefore(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

// New = announced after both the last newsletter and the first run (the baseline is not news).
export function newNames(lineup, since) {
  if (!lineup) return [];
  const after = lineup.baseline > since ? lineup.baseline : since;
  const names = new Map(lineup.artists.map((a) => [a.id, a.name]));
  return lineup.performances
    .filter((p) => p.status !== 'cancelled' && p.firstSeen > after)
    .map((p) => ({ name: names.get(p.artistId) ?? p.artistId, url: p.url, day: p.day, stageId: p.stageId }))
    .sort((a, b) => a.name.localeCompare(b.name, 'da'));
}

export function buildDigests({ festivals, news, recipients }) {
  const byId = new Map(festivals.map((f) => [f.id, f]));
  return recipients
    .map(({ email, festivals: ids }) => ({
      to: email,
      sections: ids
        .map((id) => ({ festival: byId.get(id), items: news[id] ?? [] }))
        .filter((s) => s.items.length)
        .sort((a, b) => a.festival.edition.start.localeCompare(b.festival.edition.start)),
    }))
    .filter((d) => d.sections.length);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const spotifySearch = (name) => `https://open.spotify.com/search/${encodeURIComponent(name)}`;
const count = (n) => (n === 1 ? '1 nyt navn' : `${n} nye navne`);

export function renderMail(digest, { appUrl, replyTo }) {
  const subject = `Nye navne: ${digest.sections.map((s) => `${s.festival.shortName} (${s.items.length})`).join(', ')}`;
  const sectionHtml = digest.sections.map(({ festival: f, items }) => {
    const t = f.theme;
    const rows = items.map((a) => `
      <tr><td style="padding:10px 16px;border-bottom:1px solid #e6e6e6;font-family:Arial,sans-serif;">
        <a href="${esc(a.url)}" style="color:#111;font-size:16px;font-weight:bold;text-decoration:none;">${esc(a.name)}</a>
        ${a.day || a.stageId ? `<div style="color:#555;font-size:13px;">${esc([a.day, a.stageId].filter(Boolean).join(' · '))}</div>` : ''}
        <div style="margin-top:4px;font-size:13px;">
          <a href="${esc(spotifySearch(a.name))}" style="color:#555;">Søg på Spotify</a>
        </div>
      </td></tr>`).join('');
    return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px;">
      <tr><td bgcolor="${esc(t.brand)}" style="background:${esc(t.brand)};color:${esc(t.onBrand)};padding:14px 16px;font-family:Arial,sans-serif;">
        <!-- Only large bold text on the band: onBrand is checked at 3:1 (large text), constitution VI -->
        <div style="font-size:20px;font-weight:bold;">${esc(f.name)} ${f.edition.year} · ${count(items.length)}</div>
      </td></tr>
      ${rows}
      <tr><td style="padding:10px 16px;font-family:Arial,sans-serif;font-size:13px;">
        <a href="${esc(`${appUrl}f/${f.id}/`)}" style="color:#111;">Åbn ${esc(f.shortName)} i appen</a> ·
        <a href="${esc(f.programUrl)}" style="color:#111;">Officielt program</a>
      </td></tr>
    </table>`;
  }).join('');

  const html = `<!doctype html>
<html lang="da"><head><meta charset="utf-8"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:24px;background:#ffffff;">
<div style="max-width:600px;margin:0 auto;">
${sectionHtml}
<p style="font-family:Arial,sans-serif;font-size:12px;color:#666;">
Navnene er hentet fra festivalernes egne programsider. Klik på et navn for at læse mere hos festivalen.<br>
Skift festivaler eller afmeld: svar på denne mail med de festivaler, du vil følge, eller »afmeld«.
</p>
</div></body></html>
`;

  const text = [
    ...digest.sections.flatMap(({ festival: f, items }) => [
      `${f.name} ${f.edition.year} – ${count(items.length)}`,
      ...items.map((a) => `  • ${a.name}${a.day || a.stageId ? ` (${[a.day, a.stageId].filter(Boolean).join(', ')})` : ''}\n    ${a.url}`),
      `  Appen: ${appUrl}f/${f.id}/`,
      '',
    ]),
    'Navnene er hentet fra festivalernes egne programsider.',
    `Afmeld: svar med »afmeld« til ${replyTo}.`,
    '',
  ].join('\n');

  return { subject, html, text };
}

const encodeHeader = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`);
const b64 = (s) => Buffer.from(s).toString('base64').replace(/.{76}/g, '$&\r\n');

export function envelopeAddress(from) {
  return (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
}

export function composeMime({ from, to, subject, html, text, date = new Date() }) {
  const sender = envelopeAddress(from);
  const domain = sender.split('@')[1] ?? 'localhost';
  const display = from.includes('<') ? `${encodeHeader(from.slice(0, from.indexOf('<')).trim())} <${sender}>` : sender;
  const boundary = `=_${randomUUID()}`;
  const unsubscribe = `mailto:${sender}?subject=${encodeURIComponent('afmeld')}`;
  return [
    `From: ${display}`,
    `To: <${to}>`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    `List-Unsubscribe: <${unsubscribe}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(text),
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

async function main(args) {
  const dryRun = args.includes('--dry-run');
  const i = args.indexOf('--today');
  const today = i >= 0 ? args[i + 1] : new Date().toISOString().slice(0, 10);
  const env = process.env;

  const festivals = loadFestivals();
  const state = existsSync(STATE_PATH) ? readJson(STATE_PATH) : {};
  if (alreadySent(state, today, { dryRun, force: args.includes('--force') })) {
    console.log(`Allerede sendt ${today} – sender ikke igen (brug --force for at gennemtvinge)`);
    return;
  }
  const since = state.lastSent ?? daysBefore(today, 7);
  const news = Object.fromEntries(festivals.map((f) => [f.id, newNames(readLineup(f), since)]));
  for (const f of festivals) console.log(`${f.id}: ${news[f.id].length} nye navne siden ${since}`);

  const recipients = parseRecipients(env.NEWSLETTER_RECIPIENTS, festivals.map((f) => f.id));
  const digests = buildDigests({ festivals, news, recipients });
  console.log(`${recipients.length} modtagere · ${digests.length} mails`);

  const from = env.MAIL_FROM || env.SMTP_USER;
  if (digests.length && !from) throw new Error('MAIL_FROM (eller SMTP_USER) mangler');
  const appUrl = (env.APP_URL || './').replace(/\/?$/, '/');
  const outDir = join(ROOT, 'out', 'newsletter');
  let sent = 0;
  for (const [n, d] of digests.entries()) {
    const mail = renderMail(d, { appUrl, replyTo: envelopeAddress(from) });
    const data = composeMime({ from, to: d.to, ...mail });
    if (dryRun) {
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, `mail-${n + 1}.eml`), data);
      writeFileSync(join(outDir, `mail-${n + 1}.html`), mail.html);
      continue;
    }
    await sendMail(
      { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
      { from: envelopeAddress(from), to: d.to, data },
    );
    sent++;
  }
  if (dryRun) {
    console.log(`dry-run: ${digests.length} mails skrevet til out/newsletter/ – state ikke opdateret`);
    return;
  }
  mkdirSync(join(STATE_PATH, '..'), { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify({ lastSent: today }, null, 2) + '\n');
  console.log(`${sent} mails sendt · lastSent = ${today}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
