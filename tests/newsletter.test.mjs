import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { parseRecipients, newNames, buildDigests, renderMail, composeMime, daysBefore, envelopeAddress } from '../scripts/newsletter.mjs';
import { sendMail, dotStuff } from '../scripts/smtp.mjs';

const theme = (brand, onBrand) => ({ brand, onBrand });
const fest = (id, start, extra = {}) => ({
  id, name: id.toUpperCase(), shortName: id, programUrl: `https://${id}.test/program`,
  edition: { year: 2027, start }, theme: theme('#123456', '#ffffff'), ...extra,
});
const festivals = [fest('alpha', '2027-06-20'), fest('beta', '2027-06-01'), fest('gamma', '2027-08-01')];
const ids = festivals.map((f) => f.id);

const lineup = (perfs, baseline = '2027-01-01') => ({
  baseline,
  artists: perfs.map(([id, name]) => ({ id, name })),
  performances: perfs.map(([id, , firstSeen, status = 'announced']) => ({ id: `x-${id}`, artistId: id, firstSeen, status, url: `https://x.test/artist/${id}/` })),
});

test('modtagere: format, kommentarer og fejl uden at vise adressen', () => {
  assert.deepEqual(parseRecipients('a@b.dk alpha,beta\n# kommentar\n\nc@d.dk gamma  # note', ids), [
    { email: 'a@b.dk', festivals: ['alpha', 'beta'] },
    { email: 'c@d.dk', festivals: ['gamma'] },
  ]);
  assert.deepEqual(parseRecipients(undefined, ids), []);
  assert.throws(() => parseRecipients('x@y.dk delta', ids), (e) => /ukendt festival delta/.test(e.message) && !e.message.includes('x@y.dk'));
  assert.throws(() => parseRecipients('ikke-en-mail alpha', ids), /linje 1: ugyldig e-mail/);
  assert.throws(() => parseRecipients('x@y.dk', ids), /ingen festivaler/);
});

test('nye navne: efter sidste nyhedsbrev, ikke baseline, ikke aflyste', () => {
  const l = lineup([
    ['base', 'Base', '2027-01-01'],
    ['old', 'Old', '2027-01-05'],
    ['new', 'Ny', '2027-01-12'],
    ['gone', 'Gone', '2027-01-12', 'cancelled'],
    ['aa', 'Ærø Band', '2027-01-13'],
  ]);
  assert.deepEqual(newNames(l, '2027-01-08').map((a) => a.name), ['Ny', 'Ærø Band']);
  assert.deepEqual(newNames(l, '2026-12-01').map((a) => a.name), ['Ny', 'Old', 'Ærø Band']);
  assert.deepEqual(newNames(null, '2027-01-01'), []);
  assert.equal(daysBefore('2027-03-01', 7), '2027-02-22');
});

test('digest: kun abonnerede festivaler med nyt, sorteret efter festivaldato; ingen tom mail (FR-004)', () => {
  const news = { alpha: [{ name: 'A' }], beta: [{ name: 'B' }], gamma: [] };
  const digests = buildDigests({
    festivals,
    news,
    recipients: [
      { email: 'one@x.dk', festivals: ['alpha', 'beta'] },
      { email: 'two@x.dk', festivals: ['gamma'] },
    ],
  });
  assert.equal(digests.length, 1);
  assert.deepEqual(digests[0].sections.map((s) => s.festival.id), ['beta', 'alpha']);
});

test('mail: festivalfarve i topbånd, escaping, links tilbage til festivalen', () => {
  const evil = { name: '<script>alert(1)</script> & "Co"', url: 'https://alpha.test/artist/evil/?a=1&b=2' };
  const digest = { to: 'one@x.dk', sections: [{ festival: festivals[0], items: [evil] }] };
  const { subject, html, text } = renderMail(digest, { appUrl: 'https://app.test/', replyTo: 'n@x.dk' });
  assert.equal(subject, 'Nye navne: alpha (1)');
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Co&quot;'));
  assert.ok(html.includes('bgcolor="#123456"') && html.includes('color:#ffffff'));
  assert.ok(html.includes('href="https://alpha.test/artist/evil/?a=1&amp;b=2"'));
  assert.ok(html.includes('https://open.spotify.com/search/%3Cscript%3E'));
  assert.ok(html.includes('href="https://app.test/f/alpha/"'));
  assert.ok(text.includes('1 nyt navn') && text.includes('afmeld'));
});

test('MIME: List-Unsubscribe, UTF-8-emne og base64-dele', () => {
  const mime = composeMime({ from: 'Festivalsommer <nyt@x.dk>', to: 'one@x.dk', subject: 'Nye navne: Smukfest (1) – ø', html: '<p>ø</p>', text: 'ø' });
  assert.match(mime, /^From: Festivalsommer <nyt@x\.dk>\r\n/);
  assert.match(mime, /\r\nList-Unsubscribe: <mailto:nyt@x\.dk\?subject=afmeld>\r\n/);
  assert.match(mime, /\r\nSubject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=\r\n/);
  assert.match(mime, /Content-Transfer-Encoding: base64\r\n\r\nw7g=\r\n/);
  assert.equal(envelopeAddress('Navn <a@b.dk>'), 'a@b.dk');
  assert.equal(envelopeAddress('a@b.dk'), 'a@b.dk');
});

test('SMTP: dot-stuffing', () => {
  assert.equal(dotStuff('a\n.b\n..c'), 'a\r\n..b\r\n...c');
});

function fakeSmtp({ starttls = false } = {}) {
  const log = [];
  const server = net.createServer((sock) => {
    let data = false;
    let buf = '';
    sock.write('220 fake ESMTP\r\n');
    sock.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (data) {
          if (line === '.') {
            data = false;
            sock.write('250 queued\r\n');
          } else log.push(`DATA:${line}`);
          continue;
        }
        log.push(line);
        if (line.startsWith('EHLO')) sock.write(`250-fake\r\n250-AUTH PLAIN\r\n${starttls ? '250-STARTTLS\r\n' : ''}250 OK\r\n`);
        else if (line.startsWith('AUTH')) sock.write('235 ok\r\n');
        else if (line === 'DATA') {
          data = true;
          sock.write('354 go\r\n');
        } else if (line === 'QUIT') sock.end('221 bye\r\n');
        else if (line === 'STARTTLS') sock.write('454 TLS not available\r\n');
        else sock.write('250 ok\r\n');
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, log, port: server.address().port })));
}

test('SMTP: samtale med server (AUTH PLAIN, dot-stuffing, flerlinjesvar)', async () => {
  const { server, log, port } = await fakeSmtp();
  try {
    await sendMail({ host: '127.0.0.1', port, user: 'u', pass: 'p', allowInsecure: true },
      { from: 'a@x.dk', to: 'b@y.dk', data: 'Subject: t\n\n.hej\nslut' });
  } finally {
    server.close();
  }
  assert.deepEqual(log, [
    'EHLO localhost',
    `AUTH PLAIN ${Buffer.from('\0u\0p').toString('base64')}`,
    'MAIL FROM:<a@x.dk>',
    'RCPT TO:<b@y.dk>',
    'DATA',
    'DATA:Subject: t', 'DATA:', 'DATA:..hej', 'DATA:slut',
    'QUIT',
  ]);
});

test('SMTP: afbryder uden STARTTLS, medmindre det er tilladt (test)', async () => {
  const { server, port } = await fakeSmtp();
  try {
    await assert.rejects(sendMail({ host: '127.0.0.1', port, user: 'u', pass: 'p' }, { from: 'a@x.dk', to: 'b@y.dk', data: 'x' }), /STARTTLS/);
  } finally {
    server.close();
  }
});

test('SMTP: fejlsvar giver fejl', async () => {
  const { server, port } = await fakeSmtp({ starttls: true });
  try {
    await assert.rejects(sendMail({ host: '127.0.0.1', port, user: 'u', pass: 'p' }, { from: 'a@x.dk', to: 'b@y.dk', data: 'x' }), /SMTP STARTTLS: 454/);
  } finally {
    server.close();
  }
});
