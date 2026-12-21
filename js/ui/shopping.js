// The materials of a design with what to buy, and the same as a text for a shop or a message.
import { shoppingList, PACK_SIZES, usualPack } from '../core/shopping.js';
import { SHAPES } from '../core/shapes.js';
import { czName } from '../core/catalog.js';
import { el, fill, icon, beadSwatch, copyText, czNumber, safeStorage, toast } from './util.js';

const PACKS = 'naramky:packs'; // sizes of packs picked in this browser, in grams by shape

function savedPacks() {
  try {
    return JSON.parse(safeStorage.get(PACKS)) ?? {};
  } catch {
    return {};
  }
}

const grams = (n) => `${czNumber(n)} g`;
const toBuy = (l) => (l.packs ? `${l.packs} × ${grams(l.pack)}` : l.noCount ? 'podle délky' : `${czNumber(l.count, 0)} ks`);

export function shoppingText(design, packs = savedPacks()) {
  const list = shoppingList(design, packs);
  const line = (l) => {
    const name = [l.order.code, czName(l.code)].filter(Boolean).join(' · ');
    const count = l.packs ? ` (${czNumber(l.count, 0)} ks)` : '';
    return `${name}: ${toBuy(l)}${count}${l.order.note ? `, ${l.order.note}` : ''}`;
  };
  const kinds = [...new Set(list.map((l) => l.label))]
    .map((label) => [label, ...list.filter((l) => l.label === label).map(line)].join('\n'));
  const spare = list.some((l) => l.packs) ? ['Počítá s rezervou 10 %.'] : [];
  return [`Nákupní seznam: ${design.name}`, ...kinds, ...spare].join('\n\n');
}

export function materialSection(design) {
  const packs = savedPacks();
  const body = el('tbody');
  const cell = (cls, main, small) => el('td', { class: cls }, main, small ? el('small', {}, small) : null);
  const draw = () => {
    const list = shoppingList(design, packs);
    const total = list.reduce((sum, l) => sum + (l.noCount ? 0 : l.count), 0);
    fill(body, list.map((l) => el('tr', {},
      el('td', {}, el('div', { class: 'mat-name' }, beadSwatch(l.code), el('div', {},
        el('span', { class: 'code' }, l.order.code || czName(l.code)),
        el('small', {}, l.order.code ? `${czName(l.code)} · ${l.label.replace(/ \(.*/, '')}` : l.label),
        l.order.note ? el('small', { class: 'mat-note' }, l.order.note) : null))),
      el('td', { class: 'hint' }, l.labels.join(', ')),
      cell('num', l.noCount ? '' : czNumber(l.count, 0)),
      cell('num buy', toBuy(l), l.packs ? grams(Math.max(l.grams, 0.1)) : null))),
    el('tr', {}, el('td', { colspan: 2 }, el('b', {}, 'Celkem')), el('td', { class: 'num' }, el('b', {}, czNumber(total, 0))), el('td')));
  };
  draw();
  const weighed = [...new Set(shoppingList(design).filter((l) => l.packs).map((l) => l.shape))];
  const packSelect = (shape) => el('label', { class: 'pack' }, SHAPES[shape].label, el('select', {
    class: 'input', 'aria-label': `Balení, ${SHAPES[shape].label}`,
    onchange: (e) => {
      packs[shape] = Number(e.target.value);
      safeStorage.set(PACKS, JSON.stringify({ ...savedPacks(), [shape]: packs[shape] }));
      draw();
    },
  }, PACK_SIZES.map((size) => el('option', { value: size, selected: size === (packs[shape] ?? usualPack(shape)) }, grams(size)))));
  return el('section', {},
    el('div', { class: 'mat-head' }, el('h3', {}, 'Materiál'),
      el('button', { class: 'btn small no-print', onclick: async () => {
        toast((await copyText(shoppingText(design, packs))) ? 'Nákupní seznam je zkopírovaný.' : 'Kopírování se nepovedlo.');
      } }, icon('copy'), 'Zkopírovat nákup')),
    el('table', { class: 'mat-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Korálek'), el('th', {}, 'Kde'), el('th', { class: 'num' }, 'Kusů'), el('th', { class: 'num' }, 'Koupit'))),
      body),
    weighed.length ? el('div', { class: 'packs' },
      el('p', { class: 'hint' }, 'Váha počítá s rezervou 10 %.'),
      el('div', { class: 'pack-sizes no-print' }, el('span', { class: 'hint' }, 'Kolik je v balení:'), weighed.map(packSelect))) : null,
  );
}
