// Variants next to each other, and one link that lets someone else choose between them.
import { decodeDesign } from '../core/design.js';
import { el, icon, colorDots } from './util.js';
import { thumbImage, thumbReady } from './thumbs.js';
import { appUrl, savedByCode, variantsHash } from './store.js';
import { openShare } from './share.js';

const WIDTH = 1440; // of the picture for the message, in pixels
const PICTURE = 486;
const CAPTION = 104;

// All variants in one picture, so the message shows them even without opening the link.
async function composePhoto(cards) {
  const names = cards.map((c) => c.name).join('');
  await Promise.all([...cards.map((c) => thumbReady(c.img)), document.fonts.load('650 42px Figtree', names)]);
  const canvas = el('canvas', { width: WIDTH, height: cards.length * (CAPTION + PICTURE) });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '650 42px Figtree, sans-serif';
  ctx.textBaseline = 'middle';
  cards.forEach(({ number, name, img }, i) => {
    const top = i * (CAPTION + PICTURE);
    const middle = top + CAPTION / 2;
    ctx.beginPath();
    ctx.arc(62, middle, 32, 0, 2 * Math.PI);
    ctx.fillStyle = '#bd275f';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(number, 62, middle + 2);
    ctx.fillStyle = '#2d2430';
    ctx.textAlign = 'left';
    ctx.fillText(name, 116, middle + 2, WIDTH - 156);
    ctx.drawImage(img, 0, top + CAPTION, WIDTH, PICTURE);
  });
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
}

// variants: [{ code, design }], with a null design for one that can't be read. It keeps its
// number, because the message with the link counts it too.
export function renderCompare(root, variants, { openDesign }) {
  const cards = [];
  const nodes = variants.map(({ code, design }, i) => {
    const number = String(i + 1);
    const badge = el('span', { class: 'variant-no' }, number);
    if (!design) return el('p', { class: 'card variant' }, el('span', { class: 'meta' }, badge, 'Tuhle variantu nejde přečíst.'));
    const img = thumbImage(`variant:${code}`, () => design, { large: true });
    cards.push({ number, name: design.name, img });
    const open = () => {
      // One of our own opens as the saved design it is, so saving changes that one.
      const own = savedByCode(code);
      if (own) openDesign(decodeDesign(own.data), { savedId: own.id });
      else openDesign(design);
    };
    return el('button', { class: 'card variant', onclick: open, 'aria-label': `Otevřít variantu ${number}, ${design.name}` },
      img,
      el('span', { class: 'meta' }, badge, el('b', {}, design.name), colorDots(design), icon('right')));
  });
  const share = () => openShare({
    title: 'Poslat na výběr',
    about: 'Kdo dostane odkaz, uvidí všechny varianty vedle sebe a každou si může otevřít i s návodem.',
    name: 'Varianty náramku',
    text: ['Vyber si náramek:', ...cards.map((c) => `Varianta ${c.number}: ${c.name}`), '', 'Která se ti líbí nejvíc? Stačí odepsat číslo.'].join('\n'),
    link: `${appUrl()}${variantsHash(variants.map((v) => v.code))}`,
    makePhoto: () => composePhoto(cards),
  });
  root.replaceChildren(el('div', { class: 'page compare' },
    el('header', { class: 'page-head' },
      el('div', {}, el('h1', {}, 'Porovnání variant'), el('p', {}, 'Klepnutím si variantu otevřeš i s návodem.')),
      el('button', { class: 'btn primary', onclick: share }, icon('share'), 'Poslat na výběr')),
    el('div', { class: 'variants' }, nodes)));
}
