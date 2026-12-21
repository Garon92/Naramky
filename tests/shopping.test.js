import test from 'node:test';
import assert from 'node:assert/strict';
import { orderCode } from '../js/core/order.js';
import { shoppingList } from '../js/core/shopping.js';
import { lab, difference } from '../js/core/similar.js';
import { SHAPES } from '../js/core/shapes.js';
import { allBeads, bead, isMatte, isMetal } from '../js/core/catalog.js';
import { PATTERNS, patternById } from '../js/core/presets.js';
import { materials, sceneSpec, shapesOfSlots } from '../js/core/design.js';

const { shoppingText } = await import('../js/ui/shopping.js');

test('colour difference agrees with the published CIEDE2000 test data', () => {
  for (const [a, b, expected] of [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
    [[50, 0, 0], [50, -1, 2], 2.3669],
  ]) assert.ok(Math.abs(difference(a, b) - expected) < 0.0002, `${a} and ${b}`);
  assert.equal(difference(lab('1597A5'), lab('1597A5')), 0);
});

test('every kind of bead has the code its own numbering gives the colour', () => {
  const codes = (code) => ['delica11', 'rocaille15', 'rocaille11', 'rocaille8', 'tila', 'bugle6'].map((shape) => orderCode(code, shape).code);
  assert.deepEqual(codes('DB0010'), ['DB-0010', 'RR15-0401', 'RR11-0401', 'RR8-0401', 'TL-0401', 'č. 0401']);
  assert.deepEqual(codes('DB0200'), ['DB-0200', 'RR15-0402', 'RR11-0402', 'RR8-0402', 'TL-0402', 'č. 0402']);
  assert.equal(orderCode('DB1110', 'rocaille11').code, 'RR11-0150');
  assert.equal(orderCode('DB0310', 'rocaille11').code, 'RR11-0401F', 'matte keeps its letter');
  assert.equal(orderCode('DB0200', 'delica15').code, 'DBS-0200');
  assert.deepEqual(orderCode('ST-MOON', 'rocaille11'), { code: '', note: '' }, 'a stone has no number');
  assert.deepEqual(orderCode('DB0200', 'round4'), { code: '', note: '' }, 'a ball is sold by its looks');
});

test('our catalogue is Delica 11/0, so there every colour is exact', () => {
  for (const b of allBeads().filter((x) => !x.extra)) assert.deepEqual(orderCode(b.code, 'delica11'), { code: b.code.replace('DB', 'DB-'), note: '' });
});

test('a colour that is not made in a shape says so, and a stand-in has the same surface', () => {
  assert.equal(orderCode('DB1110', 'delica15').note, 'když nebude, podobná je DBS-1578');
  assert.equal(orderCode('DB2122', 'delica15').note, 'možná se nevyrábí');
  assert.equal(orderCode('DB1859', 'rocaille11').note, 'nejbližší odstín');
  for (const b of allBeads().filter((x) => !x.extra)) {
    const stand = /DBS-(\w+)/.exec(orderCode(b.code, 'delica15').note)?.[1];
    if (!stand) continue;
    const other = bead(`DB${stand}`);
    assert.equal(isMatte(other.finish), isMatte(b.finish), `${b.code} and ${other.code}`);
    assert.equal(isMetal(other.finish), isMetal(b.finish), `${b.code} and ${other.code}`);
  }
});

test('packs cover the beads with a tenth to spare', () => {
  const d = patternById('tkane-srdce').make();
  const [ground] = shoppingList(d);
  assert.equal(ground.count, 646);
  assert.ok(Math.abs(ground.grams - (646 * 1.1) / 200) < 1e-9);
  assert.equal(ground.packs, 1);
  assert.equal(shoppingList(d, { delica11: 2 })[0].packs, 2);
  assert.equal(shoppingList(d, { delica15: 2 })[0].packs, 1, 'a pack size belongs to one kind of bead');
});

test('every pattern can be bought: each line is weighed, counted, or cut to length', () => {
  for (const p of PATTERNS) {
    const d = p.make();
    const list = shoppingList(d);
    assert.equal(list.length, materials(d).length);
    for (const l of list) {
      if (SHAPES[l.shape].perGram) assert.ok(l.packs >= 1 && l.packs < 12, `${p.id}: ${l.packs} packs`);
      else assert.equal(l.packs, undefined);
    }
    const text = shoppingText(d, {});
    for (const l of list.filter((x) => x.order.code)) assert.ok(text.includes(`\n${l.order.code} · `), `${p.id}: ${l.order.code}`);
  }
});

test('every colour of a pattern shows on something, beads or printed letters', () => {
  for (const p of PATTERNS) {
    const d = p.make();
    const letters = sceneSpec(d).decals.length;
    shapesOfSlots(d).forEach((shapes, i) => assert.ok(shapes.length || letters, `${p.id}: ${d.slots[i].label}`));
  }
});

test('a cord made of two shapes is one thing to buy', () => {
  const cords = shoppingList(patternById('makrame').make()).filter((l) => l.noCount);
  assert.equal(cords.length, 1);
});
