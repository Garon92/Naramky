// Everything a maker needs on paper: materials, chart and the thread order row by row.
import { TECHNIQUES, bandLengthMm, FINDINGS_MM } from '../core/design.js';
import { shoppingList } from '../core/shopping.js';
import { threadPasses, runLength, beadDims, bandSize, grid } from '../techniques/peyote.js';
import { strandBeads } from '../techniques/strand.js';
import { SHAPES } from '../core/shapes.js';
import { el, icon, beadSwatch, czNumber, flatColor, plural } from './util.js';
import { drawChart } from './chart.js';
import { materialSection } from './shopping.js';

const METAL_LABEL = { steel: 'chirurgická ocel', rose: 'růžové zlato', gold: 'zlatá', dark: 'tmavá', none: 'bez spony' };

// Codes and colours need a word of caution, and small Delica a way out when a colour is missing.
function codeNote(design) {
  const list = shoppingList(design);
  if (!list.some((l) => l.order.code)) return null;
  const small = design.parts.length === 1 && list.find((l) => l.order.note && SHAPES[l.shape].kind === 'delica');
  return el('div', { class: 'note-card' },
    'Kódy patří korálkům Miyuki a každý druh má vlastní číslování. Odstín na obrazovce je přibližný, před nákupem si ho ověř na vzorníku.',
    small ? ` ${small.label} se vyrábí jen v části barev. Ve velikosti 11/0 jsou všechny, přepneš ji v záložce Rozložení.` : null);
}

function peyoteGuide(design, part, draws) {
  const { w, n } = grid(part);
  const { label } = beadDims(part);
  const size = bandSize(part);
  const canvas = el('canvas', { class: 'chart-canvas' });
  const scroller = el('div', { class: 'chart-scroll' }, canvas);
  draws.push(() => {
    const cell = Math.max(7.5, Math.min(20, (scroller.clientWidth - 40) / (n + 0.5)));
    drawChart(canvas, design, part, { cell });
  });
  const passes = threadPasses(part);
  const swatch = (slot) => el('i', { class: 'dot', style: { background: flatColor(design.slots[slot].code) } });
  return [
    el('h3', {}, 'Rozměr'),
    el('p', {}, `${w} korálků na šířku, ${n} na délku, Delica ${label}. To je asi ${czNumber(size.width / 10)} × ${czNumber(size.length / 10)} cm.`),
    el('h3', {}, 'Schéma'),
    scroller,
    el('h3', {}, 'Postup po řadách'),
    el('ol', { class: 'steps' }, TECHNIQUES.peyote.mod.steps(part).map((s) => el('li', {}, s))),
    el('details', {},
      el('summary', { class: 'linkish' }, `Zobrazit všech ${passes.length} řad korálek po korálku`),
      el('div', { class: 'passes' }, passes.map((p) => el('div', { class: 'pass' },
        el('b', {}, `${p.label} ${p.dir}`),
        el('span', { class: 'runs' }, runLength(p.slots).map((run) => el('span', { class: 'run' }, swatch(run.slot), `${run.count}×`))),
      ))),
    ),
  ];
}

function strandGuide(design, part) {
  const items = part.params.strands.map((strand, i) => {
    const { beads } = strandBeads(strand, strand.lengthMm ?? part.params.lengthMm);
    return el('div', { class: 'strand' },
      el('h3', {}, `Pramen ${i + 1}`, el('span', { class: 'hint' }, `${beads.length} ${plural(beads.length, 'korálek', 'korálky', 'korálků')}`)),
      el('div', { class: 'seq' }, 'Opakuj: ', strand.seq.map(([slot, count, shape]) => el('span', { class: 'seq-item' }, beadSwatch(design.slots[slot].code), ` ${count}× ${shape ? SHAPES[shape].label : ''}`))),
    );
  });
  return [el('h3', {}, 'Pořadí navlékání'), items, el('p', { class: 'hint' }, 'Sekvenci opakuj, dokud nemáš požadovanou délku.')];
}

function stepsGuide(part) {
  return [el('h3', {}, 'Postup'), el('ol', { class: 'steps' }, TECHNIQUES[part.tech].mod.steps(part).map((s) => el('li', {}, s)))];
}

// Returns a function that redraws the charts, for when the theme changes.
export function renderGuide(container, design, { onPrint } = {}) {
  const draws = [];
  const parts = design.parts.flatMap((part) => {
    if (part.tech === 'peyote') return peyoteGuide(design, part, draws);
    if (part.tech === 'strand') return strandGuide(design, part);
    return stepsGuide(part);
  });
  container.replaceChildren(
    el('div', { class: 'guide' },
      el('div', { class: 'guide-head' },
        el('h2', {}, design.name),
        el('button', { class: 'btn small no-print', onclick: onPrint }, icon('print'), 'Vytisknout návod'),
      ),
      design.note ? el('p', {}, el('b', {}, 'Poznámka: '), design.note) : null,
      el('p', {}, `Zápěstí ${czNumber(design.wrist)} cm. Korálková část asi ${czNumber(bandLengthMm(design.wrist) / 10)} cm, zbytek (${czNumber(FINDINGS_MM / 10)} cm) tvoří spona a kroužky. Komponenty: ${METAL_LABEL[design.metal] ?? design.metal}.`),
      materialSection(design),
      codeNote(design),
      parts,
    ),
  );
  const redraw = () => draws.forEach((draw) => draw());
  redraw();
  return redraw;
}
