// Shared plans (spec 005 rev. 1): link coding, validation against the lineup, friends and readable initials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanInitials, encodePlan, decodePlan, planFromHash, addFriend, inkOn, PALETTE, MAX_IDS } from '../app/js/plans.js';
import { contrast } from '../app/js/colors.js';

const lineup = { artists: [{ id: 'alpha' }, { id: 'beta' }, { id: 'gamma' }] };
const ctx = { festivalId: 'testfest', year: 2027, lineup };

test('initialer: store bogstaver, æøå, højst 3 tegn, intet andet', () => {
  assert.equal(cleanInitials('jl'), 'JL');
  assert.equal(cleanInitials(' Ø.k! '), 'ØK');
  assert.equal(cleanInitials('abcd'), 'ABC');
  assert.equal(cleanInitials('<b>'), 'B');
});

test('plan-link: frem og tilbage; kun samme festival/år og kun lineup-id-er', () => {
  const data = encodePlan({ initials: 'jø', festivalId: 'testfest', year: 2027, artistIds: ['alpha', 'gamma', 'alpha'] });
  assert.match(data, /^[\w-]+$/, 'URL-sikkert');
  assert.deepEqual(decodePlan(data, ctx), { initials: 'JØ', artistIds: ['alpha', 'gamma'] });
  assert.equal(decodePlan(data, { ...ctx, year: 2028 }), null);
  assert.equal(decodePlan(data, { ...ctx, festivalId: 'other' }), null);
  assert.equal(decodePlan('!!!', ctx), null);
  const forged = encodePlan({ initials: 'X', festivalId: 'testfest', year: 2027, artistIds: ['beta', 'not-on-lineup', '<script>'] });
  assert.deepEqual(decodePlan(forged, ctx).artistIds, ['beta']);
  const big = encodePlan({ initials: 'X', festivalId: 'testfest', year: 2027, artistIds: Array.from({ length: 900 }, (_, i) => `a${i}`) });
  assert.ok(JSON.parse(Buffer.from(big, 'base64url').toString()).a.length <= MAX_IDS);
  assert.equal(planFromHash(`#plan=${data}`), data);
  assert.equal(planFromHash('#roskilde-2027-alpha'), null);
});

test('venner: egen farve pr. ven; nyt link fra samme initialer erstatter planen og beholder farven', () => {
  let f = addFriend({}, { initials: 'JL', artistIds: ['alpha'] }, '2026-12-19');
  f = addFriend(f, { initials: 'MK', artistIds: ['beta'] }, '2026-12-19');
  assert.notEqual(f.JL.color, f.MK.color);
  const jl = f.JL.color;
  f = addFriend(f, { initials: 'JL', artistIds: ['gamma'] }, '2026-12-20');
  assert.equal(f.JL.color, jl);
  assert.deepEqual(f.JL.artistIds, ['gamma']);
});

test('initialer kan læses på hver farve (WCAG AA, 4,5:1)', () => {
  for (const c of PALETTE) assert.ok(contrast(inkOn(c), c) >= 4.5, `${c}: ${contrast(inkOn(c), c).toFixed(2)}`);
});
