// What to ask for in a shop. Our colours are Delica 11/0. Other sizes of Delica keep the number,
// all other beads have a numbering of their own, and only Delica 11/0 comes in every colour.
import { SEED_NUMBERS, LISTED } from '../data/numbers.js';
import { bead, allBeads, isMatte, isMetal } from './catalog.js';
import { SHAPES } from './shapes.js';
import { lab, difference } from './similar.js';

const SIMILAR = 9; // up to this difference a bead can stand in for another

const words = (text) => text.trim().split(/\s+/);
const seedNumbers = new Map(words(SEED_NUMBERS).map((pair) => pair.split(':')));
const listed = new Map(Object.entries(LISTED).map(([shape, text]) => [shape, new Set(words(text))]));

const numberOf = (code, shape) => (SHAPES[shape].kind === 'delica' ? code.slice(2) : seedNumbers.get(code.slice(2)));
const isMade = (number, shape) => !!number && (listed.get(shape)?.has(number) ?? true);

// Matte, metal and glass never stand in for each other, however close the shade.
function nearest(code, shape) {
  const from = bead(code);
  const color = lab(from.hex);
  let best = { distance: Infinity };
  for (const b of allBeads()) {
    if (b.extra || isMatte(b.finish) !== isMatte(from.finish) || isMetal(b.finish) !== isMetal(from.finish)) continue;
    const number = numberOf(b.code, shape);
    if (!isMade(number, shape)) continue;
    const distance = difference(lab(b.hex), color) + (b.finish === from.finish ? 0 : 2);
    if (distance < best.distance) best = { number, distance };
  }
  return best;
}

function find(code, shape) {
  const prefix = SHAPES[shape].code;
  if (!prefix || bead(code).extra) return { code: '', note: '' };
  const number = numberOf(code, shape);
  if (isMade(number, shape)) return { code: prefix + number, note: '' };
  const other = nearest(code, shape);
  const similar = other.distance <= SIMILAR;
  if (!number) return { code: prefix + other.number, note: similar ? 'nejbližší odstín' : 'jen přibližný odstín' };
  return { code: prefix + number, note: similar ? `když nebude, podobná je ${prefix}${other.number}` : 'možná se nevyrábí' };
}

// The shop's code of a colour in a shape, with a note when it is not simply that colour.
// The code is empty for beads that are sold by looks, like stones and crystals.
const known = new Map();
export function orderCode(code, shape) {
  const key = `${shape} ${code}`;
  if (!known.has(key)) known.set(key, find(code, shape));
  return known.get(key);
}
