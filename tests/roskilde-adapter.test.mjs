import test from 'node:test';
import assert from 'node:assert/strict';
import { _test } from '../scripts/adapters/official.mjs';

test('artist links are collected from Roskilde programme page',()=>{
 const html='<a href="/program/musik/tame-impala">Tame Impala</a><a href="/program/musik/billie-eilish">Billie Eilish</a>';
 const artists=_test.collectArtists(html,'https://www.roskilde-festival.dk/program');
 assert.equal(artists.length,2);
 assert.equal(artists[0].name,'Tame Impala');
});

test('individual artist page yields festival date and stage',()=>{
 const html='<h1>Tame Impala</h1><h2>FREDAG 2. JULI</h2><p>Fredag 2. juli</p><p>Orange Scene</p>';
 assert.deepEqual(_test.parseArtistPage(html,2027),{day:'2027-07-02',stage:'Orange Scene'});
});

test('individual artist page extracts set times only when explicitly published',()=>{
 const html='<h1>Test Artist</h1><p>Fredag 2. juli</p><p>Arena</p><p>Spilletid 21:30 - slutter kl. 22:45</p>';
 assert.deepEqual(_test.parseArtistPage(html,2027),{day:'2027-07-02',stage:'Arena',start:'21:30',end:'22:45'});
});

test('missing schedule information is not guessed',()=>{
 assert.deepEqual(_test.parseArtistPage('<h1>Unknown artist</h1><p>More music soon</p>',2027),{});
});
