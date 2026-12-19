// QR code for shared plans (spec 005 FR-006): drawn locally, checked against matrices from an independent encoder
// (python-qrcode, byte mode, ECC M, the same mask) in tests/fixtures/qr-reference.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { qrMatrix, qrSvg } from '../app/js/qr.js';

const ref = JSON.parse(readFileSync(new URL('./fixtures/qr-reference.json', import.meta.url), 'utf8'));
const bits = (m) => m.map((row) => row.map((c) => (c ? '1' : '0')).join(''));

test('QR: bit for bit som en uafhængig encoder (tekst, plan-link, æøå)', () => {
  for (const [text, mask, rows] of ref) assert.deepEqual(bits(qrMatrix(text, { mask })), rows, text);
});

test('QR: versionen vokser med længden og har plads til et langt plan-link', () => {
  assert.equal(qrMatrix('HELLO').length, 21);
  const long = qrMatrix(`https://example.org/f/x/#plan=${'a'.repeat(1500)}`);
  assert.ok(long.length > 100 && long.length <= 177);
  assert.throws(() => qrMatrix('a'.repeat(3000)));
});

test('QR: masken vælges automatisk, og finder-mønstrene står i tre hjørner', () => {
  const m = qrMatrix('https://example.org/#plan=abc');
  const n = m.length;
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    assert.equal(m[y][x], true);
    assert.equal(m[y + 1][x + 1], false);
    assert.equal(m[y + 3][x + 3], true);
  }
});

test('QR-SVG: hvid baggrund, stille zone og etiket uden HTML', () => {
  const svg = qrSvg('HELLO', { label: 'JL<s plan' });
  assert.match(svg, /viewBox="0 0 29 29"/);
  assert.match(svg, /fill="#fff"/);
  assert.match(svg, /aria-label="JLs plan"/);
  assert.doesNotMatch(svg, /<s /);
});
