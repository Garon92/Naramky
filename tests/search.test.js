import test from 'node:test';
import assert from 'node:assert/strict';
import { patternKeywords, searchMatcher, searchBeads } from '../js/core/search.js';
import { COLLECTIONS, PATTERNS } from '../js/core/presets.js';

const cards = PATTERNS.filter((p) => !p.hidden).map((p) => {
  const collection = COLLECTIONS.find((c) => c.groups.includes(p.group));
  return { id: p.id, keywords: patternKeywords(p, collection, p.make()) };
});

function find(query) {
  const match = searchMatcher(query);
  return cards.filter(({ keywords }) => match(keywords)).map((c) => c.id);
}

test('gallery combines partial Czech names, group and technique in any order', () => {
  assert.deepEqual(find('  KoCiC   TKANE '), ['kocicky']);
  assert.deepEqual(find('obrázky kočičky'), ['kocicky']);
  assert.deepEqual(find('srdicka tkany'), ['tkane-srdce']);
  assert.ok(find('peyote srdicka').includes('srdce-mezi'));
  assert.ok(!find('peyote').includes('tkane-srdce'));
});

test('an empty search restores all cards and unknown text matches none', () => {
  assert.equal(find('  ').length, cards.length);
  assert.deepEqual(find('neznámý vzor'), []);
});

test('catalogue accepts printed Delica codes and Czech colour names without accents', () => {
  for (const q of ['DB-0726', '0726', 'db 0726', 'kobaltova']) {
    assert.ok(searchBeads(q).some((b) => b.code === 'DB0726'), q);
  }
  assert.ok(searchBeads('modra kralovska').some((b) => b.code === 'DB1110'));
  assert.ok(searchBeads('ruzove zlato').some((b) => b.code === 'MT-ROSE'));
  assert.deepEqual(searchBeads('neexistuje'), []);
});
