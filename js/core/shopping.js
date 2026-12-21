// What to buy for a design: a code for the shop and a number of packs, with some to spare.
import { materials } from './design.js';
import { orderCode } from './order.js';
import { SHAPES } from './shapes.js';

const SPARE = 1.1; // some beads are misshapen, some break and some roll away
export const PACK_SIZES = [2, 3, 5, 7.2, 10, 20, 50]; // grams

// The smallest Delica comes in smaller packs than the rest.
export const usualPack = (shape) => (shape === 'delica15' ? 2 : 5);

// packs holds the size of a pack in grams for each shape. Beads sold by the piece have none.
export function shoppingList(d, packs = {}) {
  return materials(d).map((line) => {
    const { label, perGram, noCount = false } = SHAPES[line.shape];
    const item = { ...line, label, noCount, order: orderCode(line.code, line.shape) };
    if (!perGram) return item;
    const pack = packs[line.shape] ?? usualPack(line.shape);
    const grams = (line.count * SPARE) / perGram;
    return { ...item, pack, grams, packs: Math.ceil(grams / pack) };
  });
}
