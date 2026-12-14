import { allBeads, czName, finishLabel } from './catalog.js';
import { TECHNIQUES } from './design.js';

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Index the names once per card. A woven band uses the peyote engine too,
// but belongs to a different technique in the gallery.
export function patternKeywords(pattern, collection, design) {
  const techniques = design.parts.map(({ tech, params }) =>
    params.loom ? 'Tkaný pás Delica' : `${TECHNIQUES[tech].label} ${tech}`);
  return fold([pattern.name, pattern.group, collection.label, pattern.id, ...techniques].join(' '));
}

export function searchMatcher(query) {
  const terms = fold(query).trim().split(/\s+/);
  return (keywords) => terms.every((term) => keywords.includes(term));
}

// Search the whole catalogue, independent of the last selected colour family.
let catalogue;
export function searchBeads(query) {
  catalogue ??= allBeads().map((bead) => ({
    bead,
    keywords: fold([bead.code, czName(bead.code), bead.name, finishLabel(bead.finish)].join(' ')),
  }));
  const match = searchMatcher(query.replace(/db[-\s]+(?=\d)/i, 'DB'));
  return catalogue.filter(({ keywords }) => match(keywords)).map(({ bead }) => bead);
}
