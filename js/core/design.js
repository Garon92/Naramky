// A design is a list of parts (one bracelet, or several in a set) that share colour
// slots. Each part names its technique. New techniques plug in here.
import * as peyote from '../techniques/peyote.js';
import * as tila from '../techniques/tila.js';
import * as strand from '../techniques/strand.js';
import * as weaves from '../techniques/weaves.js';
import { SHAPES, reach } from './shapes.js';
import { bead, codeOf, hasBead, czName } from './catalog.js';

export const TECHNIQUES = {
  peyote: { label: 'Šitý pás Delica', mod: peyote, paint: true },
  tila: { label: 'Šitý zig-zag', mod: tila },
  strand: { label: 'Navlékaný', mod: strand },
  herringbone: { label: 'Rybí kost', mod: weaves.herringbone },
  raw: { label: 'Pravoúhlé tkaní', mod: weaves.raw },
  spiral: { label: 'Spirálový provaz', mod: weaves.spiral },
  rope: { label: 'Háčkovaný provaz', mod: weaves.rope },
  daisy: { label: 'Kytičkový řetěz', mod: weaves.daisy },
  net: { label: 'Síťka', mod: weaves.net },
  petersburg: { label: 'Petrohradský řetěz', mod: weaves.petersburg },
  macrame: { label: 'Makramé s kuličkami', mod: weaves.macrame },
  fringe: { label: 'Střapatý provaz', mod: weaves.fringe },
  tilagrid: { label: 'Mozaika z Tila', mod: weaves.tilagrid },
  ladder: { label: 'Žebříček z tyčinek', mod: weaves.ladder },
  buglezig: { label: 'Cik-cak z tyčinek', mod: weaves.buglezig },
  letters: { label: 'Kostky s písmeny', mod: weaves.letters },
};

const techOf = (part) => TECHNIQUES[part.tech].mod;

export const WRIST_DEFAULT = 16;
// Clasp, rings and tab take this much of the wrist measurement.
export const FINDINGS_MM = 27;

export function bandLengthMm(wristCm) {
  return wristCm * 10 - FINDINGS_MM;
}

// Columns needed for a wrist. Along the band each bead takes its diameter.
export function colsForWrist(wristCm, beadDiameter) {
  return Math.max(16, Math.round(bandLengthMm(wristCm) / beadDiameter));
}

export function makeDesign({ name, slots, parts, metal = 'steel', surface = 'white', wrist = WRIST_DEFAULT, note = '', preset = null, pose }) {
  return {
    v: 2, name, note, wrist, metal, surface, preset, pose, colorway: null,
    slots: slots.map((s) => ({ label: s.label, group: s.group ?? s.label, code: codeOf(s.code) })),
    parts,
  };
}

export const clone = (d) => ({
  ...d,
  slots: d.slots.map((s) => ({ ...s })),
  parts: d.parts.map((p) => ({
    ...p,
    params: JSON.parse(JSON.stringify(p.params)),
    cells: p.cells ? p.cells.slice() : null,
  })),
});

export const paintablePart = (d) => d.parts.find((p) => TECHNIQUES[p.tech].paint);

// Keeps the pattern centred, cutting or adding background at both ends.
function resizeCells(cells, w, oldN, newN) {
  const out = new Uint8Array(w * newN);
  const shift = Math.floor((newN - oldN) / 2);
  for (let r = 0; r < w; r++) {
    for (let c = 0; c < oldN; c++) {
      const nc = c + shift;
      if (nc >= 0 && nc < newN) out[r * newN + nc] = cells[r * oldN + c];
    }
  }
  return out;
}

// Slots that share a group are the same kind of object, like all hearts on a band.
export function groupsOf(d) {
  const map = new Map();
  d.slots.forEach((slot, i) => {
    const name = slot.group ?? slot.label;
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(i);
  });
  return [...map.entries()].map(([name, slots]) => ({ name, slots }));
}

export const groupOfSlot = (d, i) => groupsOf(d).find((g) => g.slots.includes(i));

// One colour on every object of a group.
export function setGroupColor(d, slotIndex, code) {
  for (const i of groupOfSlot(d, slotIndex).slots) d.slots[i].code = code;
}

// A colourway only changes colours. colors maps a group to one code or a list by member.
export function applyColorway(d, colorway) {
  const groups = groupsOf(d);
  // A combination written for a pattern's pictures still fits after they change shape: their
  // group got a new name, so they take the first colours no other group claims.
  const part = d.parts[0];
  const pictures = part.tech === 'peyote' && peyote.hasFigures(part.params) && peyote.figuresOf(part.params).length;
  const unclaimed = Object.keys(colorway.colors).find((key) => !groups.some((g) => g.name === key));
  for (const { name, slots } of groups) {
    const value = colorway.colors[name] ?? (pictures && slots.includes(1) ? colorway.colors[unclaimed] : undefined);
    if (value === undefined) continue;
    slots.forEach((slotIndex, i) => {
      d.slots[slotIndex].code = codeOf(Array.isArray(value) ? value[i % value.length] : value);
    });
  }
  if (colorway.metal) d.metal = colorway.metal;
  d.colorway = colorway.name;
}

// Recolours one bead or tile. Sewn bands keep it in the cells, other techniques in a
// small override list, so any single object can differ from the rest of its group.
export function setBeadSlot(d, inst, slot) {
  const part = d.parts[inst.part];
  if (part.tech === 'peyote') {
    peyote.ensureCells(part)[inst.row * part.params.n + inst.col] = slot;
  } else {
    part.params.over = { ...(part.params.over ?? {}), [inst.index]: slot };
  }
}

// Beads recoloured one by one keep their colours in slots of this group. The group
// only exists while some bead uses it.
export const EXTRA_GROUP = 'Přebarvené kusy';

export function extraSlotFor(d, code) {
  const found = d.slots.findIndex((x) => x.group === EXTRA_GROUP && x.code === code);
  if (found >= 0) return found;
  d.slots.push({ label: czName(code), group: EXTRA_GROUP, code });
  return d.slots.length - 1;
}

function usedSlots(d) {
  const used = new Set();
  for (const part of d.parts) for (const b of techOf(part).build(part).instances) used.add(b.slot);
  return used;
}

// Drops colours no bead uses any more, and renumbers everything after them.
export function pruneExtras(d) {
  const used = usedSlots(d);
  const remap = new Map();
  const next = [];
  d.slots.forEach((slot, i) => {
    if (slot.group === EXTRA_GROUP && !used.has(i)) return;
    remap.set(i, next.length);
    next.push(slot);
  });
  if (next.length === d.slots.length) return remap;
  d.slots = next;
  for (const part of d.parts) {
    if (part.cells) part.cells = part.cells.map((v) => (v === peyote.NONE ? v : remap.get(v) ?? 0));
    if (part.params.over) {
      part.params.over = Object.fromEntries(Object.entries(part.params.over).map(([k, v]) => [k, remap.get(v) ?? 0]));
    }
    for (const strandItem of part.params.strands ?? []) for (const item of strandItem.seq) item[0] = remap.get(item[0]) ?? 0;
  }
  return remap;
}

// Puts one bead back to what the pattern itself says.
export function resetBead(d, inst) {
  const part = d.parts[inst.part];
  if (part.tech === 'peyote') {
    const index = inst.row * part.params.n + inst.col;
    peyote.ensureCells(part)[index] = peyote.generate(part.params).cells[index];
  } else if (part.params.over) {
    const { [inst.index]: _, ...rest } = part.params.over;
    part.params.over = rest;
  }
}

// Removes a colour used for single beads: they all return to the pattern.
export function removeExtraColor(d, slot) {
  for (const part of d.parts) {
    if (part.tech === 'peyote' && part.cells) {
      const original = peyote.generate(part.params).cells;
      part.cells = part.cells.map((v, i) => (v === slot ? original[i] : v));
    } else if (part.params.over) {
      part.params.over = Object.fromEntries(Object.entries(part.params.over).filter(([, v]) => v !== slot));
    }
  }
  pruneExtras(d);
}

export function applyWrist(d, wrist) {
  d.wrist = wrist;
  for (const part of d.parts) {
    if (part.tech === 'peyote') {
      const n = colsForWrist(wrist, peyote.beadDims(part).D);
      if (part.cells) part.cells = resizeCells(part.cells, part.params.w, part.params.n, n);
      part.params.n = n;
    } else {
      part.params.lengthMm = bandLengthMm(wrist) + (part.tech === 'strand' ? 4 : 0);
    }
  }
}

const FIRST_COLORS = { Konce: 'DB0031', Mezičlánky: 'DB0031', Lem: 'DB0031', Středy: 'DB0721' };
const FRESH_COLORS = ['DB1110', 'DB2036', 'DB2122', 'DB1379', 'DB0721', 'DB2121', 'DB2035', 'DB1133', 'DB0239', 'DB0247', 'DB2133', 'DB2039'];

// New slots after the pattern changed. A picture keeps its colour and name through mainFrom,
// which says where it used to be. A name it never got from the user follows its new shape.
// Everything else is matched by group and by position inside the group.
function regenerate(d, part, oldRoles, mainFrom) {
  const old = d.slots;
  const before = groupsOf(d);
  const roles = peyote.generate(part.params).roles;
  const count = peyote.figuresOf(part.params).length;
  const taken = new Set(old.slice(0, count + 1).map((x) => x.code));
  const freshColor = () => {
    const code = FRESH_COLORS.find((c) => !taken.has(c)) ?? FRESH_COLORS[taken.size % FRESH_COLORS.length];
    taken.add(code);
    return code;
  };
  const seen = new Map();
  d.slots = roles.map((role, j) => {
    if (j >= 1 && j <= count) {
      const from = mainFrom(j - 1);
      const prev = from === null ? null : old[from + 1];
      if (!prev) return { ...role, code: freshColor() };
      return { ...prev, group: role.group, label: prev.label === oldRoles[from + 1]?.label ? role.label : prev.label };
    }
    const position = seen.get(role.group) ?? 0;
    seen.set(role.group, position + 1);
    const prevGroup = before.find((g) => g.name === role.group);
    const prev = prevGroup ? old[prevGroup.slots[position]] ?? old[prevGroup.slots[0]] : null;
    if (prev) return { ...prev, label: role.label };
    return { ...role, code: FIRST_COLORS[role.group] ?? freshColor() };
  });
}

// Changing pattern settings regenerates the band. Colours and names stay with their objects.
export function applyMotifSettings(d, part, changes) {
  const p = part.params;
  const { motif, count, ...rest } = changes;
  const pictures = peyote.hasFigures(p);
  const oldRoles = pictures ? peyote.generate(p).roles : [];
  const oldCount = pictures ? peyote.figuresOf(p).length : 0;
  const wasFitted = !('w' in rest) && p.w === peyote.fittedWidth(p);
  Object.assign(p, rest);
  part.cells = null;
  if (rest.size !== undefined) p.n = colsForWrist(d.wrist, peyote.beadDims(part).D);
  if (!pictures) return;
  const key = peyote.figureKey(p);
  if (motif) p[key] = p[key].map(() => motif);
  if (count !== undefined) {
    const base = p[key][0];
    p[key] = Array.from({ length: count }, (_, i) => p[key][i] ?? base);
  }
  // The band follows the picture. A width chosen by hand stays, evened up so that the free
  // rows above and below match.
  const fitted = peyote.fittedWidth(p);
  if (motif || wasFitted) p.w = fitted;
  else if ((p.w - fitted) % 2 !== 0) p.w += 1;
  regenerate(d, part, oldRoles, (i) => (i < oldCount ? i : null));
}

// Puts a new row of pictures on the band: a list of { id, from }, where from is the old
// position of a picture, or null for a new one. Each keeps its colour and name as it moves.
export function setFigures(d, part, list) {
  const p = part.params;
  const oldRoles = peyote.generate(p).roles;
  const wasFitted = p.w === peyote.fittedWidth(p);
  p[peyote.figureKey(p)] = list.map((f) => f.id);
  part.cells = null;
  if (wasFitted) p.w = peyote.fittedWidth(p);
  regenerate(d, part, oldRoles, (i) => list[i].from);
  if (list.some((f) => f.from === null)) d.colorway = null;
}

// Turns a design into what the 3D stage draws. Parts lie side by side.
export function sceneSpec(d) {
  const built = d.parts.map((part) => ({ part, b: techOf(part).build(part) }));
  const spacing = 5;
  const total = built.reduce((sum, x) => sum + x.b.width, 0) + spacing * (built.length - 1);
  let cursor = -total / 2;
  const instances = [];
  const decals = [];
  let length = 0;
  let bed = null;
  let lift = 0.75;
  let noClasp = false;
  built.forEach(({ b }, partIndex) => {
    const offset = cursor + b.width / 2;
    b.instances.forEach((inst, index) => {
      const slot = d.slots[inst.slot] ?? d.slots[0];
      const info = bead(slot.code);
      instances.push({ ...inst, t: inst.t + offset, hex: info.hex, finish: SHAPES[inst.shape].finish ?? info.finish, part: partIndex, index });
      lift = Math.max(lift, Math.abs(inst.h ?? 0) + reach(inst.shape));
    });
    for (const mark of b.decals ?? []) decals.push({ ...mark, t: mark.t + offset, hex: bead(d.slots[mark.slot].code).hex });
    if (b.noClasp) noClasp = true;
    if (b.bed && !bed) bed = { ...b.bed, tMin: b.bed.tMin + offset, tMax: b.bed.tMax + offset };
    cursor += b.width + spacing;
    length = Math.max(length, b.length);
  });
  const frameHeight = Math.max(total * 2.4, ...built.map((x) => x.b.frameHeight ?? 0));
  return {
    instances, decals, length, width: total, bed, frameHeight, lift,
    poseKind: d.pose,
    findings: noClasp ? null : { metal: d.metal, chainLinks: 18 },
  };
}

// Where the interesting part of the design lies, for the default camera.
export function focusSpan(d) {
  const p = d.parts[0];
  if (p.tech === 'peyote' && peyote.hasFigures(p.params)) {
    const m = peyote.grid(p);
    let min = Infinity;
    let max = -Infinity;
    const { D } = peyote.beadDims(p);
    for (let r = 0; r < m.w; r++) {
      for (let c = 0; c < m.n; c++) {
        const slot = m.cells[r * m.n + c];
        if (slot >= 1 && slot <= peyote.figuresOf(p.params).length) {
          min = Math.min(min, c);
          max = Math.max(max, c);
        }
      }
    }
    if (min < Infinity) return { center: ((min + max) / 2 - (m.n - 1) / 2) * D, span: (max - min + 6) * D };
  }
  return null;
}

// How many beads of each kind and colour a design takes, and what they are used for.
export function materials(d) {
  const lines = new Map();
  for (const part of d.parts) {
    for (const { slot, count, shape } of techOf(part).counts(part)) {
      const { code, label } = d.slots[slot] ?? d.slots[0];
      const key = `${SHAPES[shape].label}|${code}`; // a cord takes two shapes, but is one thing to buy
      const line = lines.get(key) ?? { shape, code, count: 0, labels: new Set() };
      line.count += count;
      line.labels.add(label);
      lines.set(key, line);
    }
  }
  return [...lines.values()].map((l) => ({ ...l, labels: [...l.labels] })).sort((a, b) => b.count - a.count);
}

// The kinds of bead each colour slot is used on, the most used one first.
export function shapesOfSlots(d) {
  const counts = d.slots.map(() => new Map());
  for (const part of d.parts) {
    for (const { slot, count, shape } of techOf(part).counts(part)) counts[slot]?.set(shape, (counts[slot].get(shape) ?? 0) + count);
  }
  return counts.map((map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([shape]) => shape));
}

// --- Sharing: everything fits in the URL fragment, which never reaches a server. ---

const RLE_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

function cellsToText(cells) {
  let out = '';
  let i = 0;
  while (i < cells.length) {
    const v = cells[i];
    let run = 1;
    while (i + run < cells.length && cells[i + run] === v) run++;
    out += `${v === peyote.NONE ? 'z' : RLE_ALPHABET[v]}${run.toString(36)}.`;
    i += run;
  }
  return out;
}

function textToCells(text, size) {
  const cells = new Uint8Array(size);
  let at = 0;
  for (const token of text.split('.')) {
    if (!token) continue;
    const v = token[0] === 'z' ? peyote.NONE : RLE_ALPHABET.indexOf(token[0]);
    const run = parseInt(token.slice(1), 36);
    if (v < 0 || !Number.isFinite(run) || at + run > size) throw new Error('Poškozený vzor');
    cells.fill(v, at, at + run);
    at += run;
  }
  return cells;
}

export const b64 = {
  encode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(str) {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  },
};

export function encodeDesign(d) {
  const data = {
    v: 2, n: d.name, o: d.note || undefined, w: d.wrist, m: d.metal, f: d.surface, r: d.preset || undefined, y: d.colorway || undefined, a: d.pose,
    s: d.slots.map((s) => (s.group && s.group !== s.label ? [s.label, s.code, s.group] : [s.label, s.code])),
    p: d.parts.map((p) => ({ t: p.tech, a: p.params, c: p.cells ? cellsToText(p.cells) : undefined })),
  };
  return b64.encode(JSON.stringify(data));
}

export function decodeDesign(text) {
  const data = JSON.parse(b64.decode(text));
  if (data.v !== 2 || !Array.isArray(data.p) || !Array.isArray(data.s)) throw new Error('Neznámý formát návrhu');
  const slots = data.s.map(([label, code, group]) => {
    if (!hasBead(code)) throw new Error(`Neznámá barva ${code}`);
    const name = String(label).slice(0, 40);
    return { label: name, code, group: group ? String(group).slice(0, 40) : name };
  });
  const parts = data.p.map((p) => {
    if (!TECHNIQUES[p.t]) throw new Error('Neznámá technika');
    if ((p.a?.w ?? 0) > 64 || (p.a?.n ?? 0) > 800) throw new Error('Příliš velký vzor');
    const part = { tech: p.t, params: p.a, cells: null };
    if (p.c) part.cells = textToCells(p.c, p.a.w * p.a.n);
    return part;
  });
  // Pictures of an older version may need more colours than it saved.
  if (parts.some((p) => p.tech === 'peyote' && peyote.generate(p.params).roles.length > slots.length)) throw new Error('Návrh ze starší verze');
  return {
    v: 2, name: String(data.n ?? 'Návrh').slice(0, 80), note: String(data.o ?? '').slice(0, 500), colorway: data.y ?? null,
    wrist: Number(data.w) || WRIST_DEFAULT, metal: data.m ?? 'steel', surface: data.f ?? 'white',
    preset: data.r ?? null, pose: data.a, slots, parts,
  };
}
