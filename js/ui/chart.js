// The flat pattern chart. This is where a maker paints bead by bead. Rows sit offset
// by half a bead just like the real peyote weave, so what is drawn is what is sewn.
import { NONE, grid, ensureCells, floodFill, mirrorCell, beadDims } from '../techniques/peyote.js';
import { MOTIFS, parseMotif, placeMotif } from '../core/motifs.js';
import { PIXELS, placePixels, pixelSize } from '../core/pixels.js';
import { store } from './store.js';
import { el, icon, flatColor, toast, beadSwatch, colorTitle } from './util.js';

const PAD_LEFT = 26;
const PAD_TOP = 22;
const ZOOM_STEPS = [100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 800, 1000, 1250, 1500];

export function drawChart(canvas, design, part, { cell, hover = [], ghostSlot = null, labels = true } = {}) {
  const { w, n, cells } = grid(part);
  const { D, L } = beadDims(part);
  const shiftOf = (r) => (r % 2 && !part.params.loom ? cell / 2 : 0);
  const cw = cell;
  const ch = cell * (L / D);
  const pad = labels ? { x: PAD_LEFT, y: PAD_TOP } : { x: 2, y: 2 };
  const width = Math.ceil(pad.x + (n + 0.5) * cw + 4);
  const height = Math.ceil(pad.y + w * ch + 4);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const colors = design.slots.map((s) => flatColor(s.code));
  const line = cell >= 9 ? 'rgb(30 20 30 / .3)' : 'rgb(30 20 30 / .14)';
  for (let r = 0; r < w; r++) {
    const y = pad.y + r * ch;
    const shift = shiftOf(r);
    for (let c = 0; c < n; c++) {
      const slot = cells[r * n + c];
      if (slot === NONE) continue;
      const x = pad.x + c * cw + shift;
      ctx.fillStyle = colors[slot] ?? colors[0];
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = line;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(x + 0.375, y + 0.375, cw - 0.75, ch - 0.75);
    }
  }
  if (labels) {
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
    ctx.font = '600 10.5px Figtree, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const every = cell < 9 ? 20 : 10;
    for (let c = every - 1; c < n; c += every) ctx.fillText(String(c + 1), pad.x + (c + 0.5) * cw, 10);
    ctx.textAlign = 'right';
    const rowEvery = Math.max(1, Math.ceil(9 / ch));
    for (let r = 0; r < w; r += rowEvery) ctx.fillText(String(r + 1), PAD_LEFT - 6, pad.y + (r + 0.5) * ch);
  }
  // Hover and stamp preview.
  for (const { r, c } of hover) {
    const x = pad.x + c * cw + shiftOf(r);
    const y = pad.y + r * ch;
    if (ghostSlot !== null) {
      ctx.fillStyle = colors[ghostSlot] ?? '#000';
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x, y, cw, ch);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, cw - 1.5, ch - 1.5);
  }
  return { cw, ch, pad, w, n };
}

const TOOLS = [
  { id: 'brush', icon: 'brush', label: 'Štětec', key: 'b' },
  { id: 'fill', icon: 'fill', label: 'Výplň', key: 'f' },
  { id: 'erase', icon: 'erase', label: 'Guma, vrátí podklad', key: 'e' },
  { id: 'pick', icon: 'drop', label: 'Kapátko', key: 'i' },
  { id: 'stamp', icon: 'stamp', label: 'Razítko s motivem', key: 's' },
  { id: 'hand', icon: 'hand', label: 'Posun', key: 'h' },
];

export class ChartEditor {
  constructor(container, part, { onChange, getSlot, getColor, chooseColor } = {}) {
    this.part = part;
    this.onChange = onChange;
    this.getSlot = getSlot ?? (() => store.selected);
    this.getColor = getColor;
    this.chooseColor = chooseColor;
    this.mobile = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820;
    this.tool = this.mobile ? 'hand' : 'brush';
    this.zoom = null;
    this.mirrorX = false;
    this.mirrorY = false;
    this.motif = 'heartS';
    this.hover = [];
    this.dom = el('div');
    container.append(this.dom);
    this._build();
  }

  setPart(part) {
    this.part = part;
    this.draw();
  }

  _build() {
    this.toolbar = el('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Nástroje kreslení' });
    const zoomButton = (label, content, step) => el('button', {
      class: step ? 'tool' : 'tool zoom-fit', title: label, 'aria-label': label, onclick: () => this._zoom(step),
    }, content);
    this.zoomOut = zoomButton('Oddálit schéma', icon('minus'), -1);
    this.zoomFit = zoomButton('Přizpůsobit šířce', '100 %', 0);
    this.zoomIn = zoomButton('Přiblížit schéma', icon('plus'), 1);
    this.zoomBar = el('div', { class: 'chart-zoom', role: 'group', 'aria-label': 'Přiblížení schématu' },
      this.zoomOut, this.zoomFit, this.zoomIn);
    this.canvas = el('canvas', { class: 'chart-canvas', 'aria-label': 'Schéma náramku' });
    this.scroll = el('div', { class: 'chart-scroll' }, this.canvas);
    this.dom.append(this.toolbar, this.scroll);
    this._renderToolbar();

    this.canvas.addEventListener('pointerdown', (e) => this._down(e));
    this.canvas.addEventListener('pointermove', (e) => this._move(e));
    this.canvas.addEventListener('pointerup', () => this._up());
    this.canvas.addEventListener('pointercancel', () => this._up());
    this.canvas.addEventListener('pointerleave', () => {
      if (!this.painting) {
        this.hover = [];
        this.draw();
      }
    });
    this.resize = new ResizeObserver(() => this.draw());
    this.resize.observe(this.scroll);
    this._keys = (e) => this._onKey(e);
    document.addEventListener('keydown', this._keys);
  }

  destroy() {
    document.removeEventListener('keydown', this._keys);
    this.resize.disconnect();
  }

  _renderToolbar() {
    const bar = this.toolbar;
    const color = this.getColor?.();
    const title = color && colorTitle(color, beadDims(this.part).shape);
    const items = [
      ...TOOLS.map((t) => el('button', {
        class: `tool${this.tool === t.id ? ' on' : ''}`, title: `${t.label} (${t.key.toUpperCase()})`, 'aria-label': t.label, 'aria-pressed': String(this.tool === t.id),
        onclick: () => this.setTool(t.id),
      }, icon(t.icon))),
      this.tool === 'stamp' ? el('select', {
        class: 'tool', 'aria-label': 'Motiv razítka',
        onchange: (e) => { this.motif = e.target.value; },
      }, Object.entries(this.part.params.loom ? PIXELS : MOTIFS).map(([id, m]) => el('option', { value: id, selected: id === this.motif }, m.label))) : null,
      el('span', { class: 'sep' }),
      el('button', {
        class: `tool${this.mirrorX ? ' on' : ''}`, title: 'Zrcadlit zleva doprava', 'aria-label': 'Zrcadlit zleva doprava', 'aria-pressed': String(this.mirrorX),
        onclick: () => { this.mirrorX = !this.mirrorX; this._renderToolbar(); },
      }, icon('mirror')),
      el('button', {
        class: `tool mirror-y${this.mirrorY ? ' on' : ''}`, title: 'Zrcadlit shora dolů', 'aria-label': 'Zrcadlit shora dolů', 'aria-pressed': String(this.mirrorY),
        onclick: () => { this.mirrorY = !this.mirrorY; this._renderToolbar(); },
      }, icon('mirror')),
      color ? el('button', {
        class: 'chart-color', title, 'aria-label': `Vybrat barvu pro kreslení, ${title}`,
        onclick: this.chooseColor,
      }, beadSwatch(color), 'Barva', icon('down')) : null,
      this.zoomBar,
    ];
    bar.replaceChildren(...items.filter(Boolean));
    this.canvas.style.touchAction = this.tool === 'hand' ? 'auto' : 'none';
    this.canvas.style.cursor = this.tool === 'hand' ? 'grab' : 'crosshair';
  }

  refreshToolbar() {
    this._renderToolbar();
  }

  setTool(id) {
    this.tool = id;
    this._renderToolbar();
  }

  _onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('dialog[open]')) return;
    if (!this.dom.isConnected || this.dom.closest('[hidden]')) return;
    const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
    if (t) this.setTool(t.id);
  }

  _zoom(step) {
    // Keep the bead under the centre of the scroller in the same position.
    const s = this.scroll;
    const x = s.clientWidth / 2 - PAD_LEFT;
    const y = s.clientHeight / 2 - PAD_TOP;
    const col = (s.scrollLeft + x) / this.geom.cw;
    const row = (s.scrollTop + y) / this.geom.ch;
    if (step > 0) this.zoom = Math.min(this.maxZoom, ZOOM_STEPS.find((z) => z > this.percent) ?? this.maxZoom);
    else if (step < 0) this.zoom = ZOOM_STEPS.filter((z) => z < this.percent).at(-1) ?? 100;
    else this.zoom = 100;
    this.draw();
    s.scrollLeft = col * this.geom.cw - x;
    s.scrollTop = row * this.geom.ch - (s.clientHeight / 2 - PAD_TOP);
  }

  draw() {
    const avail = this.scroll.clientWidth - PAD_LEFT - 5;
    if (avail <= 0) return; // Hidden while the guide is open.
    const cols = this.part.params.n + 0.5;
    const fit = avail / cols;
    // Keep touch targets at least 15px on first opening. Limit the backing canvas
    // size when zooming long bands on high-density screens.
    const initial = this.mobile ? Math.max(100, Math.ceil(1500 / fit)) : 100;
    const maxZoom = Math.max(100, Math.floor(100 * Math.min(40, 4000 / cols) / fit));
    const percent = Math.min(maxZoom, this.zoom ?? initial);
    if (percent !== this.percent || maxZoom !== this.maxZoom) {
      this.percent = percent;
      this.maxZoom = maxZoom;
      this.zoomOut.disabled = percent === 100;
      this.zoomIn.disabled = percent === maxZoom;
      this.zoomFit.textContent = `${percent} %`;
      this.zoomFit.setAttribute('aria-label', `${percent} %, přizpůsobit šířce`);
    }
    this.cell = fit * percent / 100;
    const firstDraw = !this.geom;
    const ghost = this.tool === 'stamp' && this.hover.length > 1 ? store.selected : null;
    this.geom = drawChart(this.canvas, store.design, this.part, { cell: this.cell, hover: this.hover, ghostSlot: ghost });
    if (firstDraw && this.mobile) this.scroll.scrollLeft = (this.scroll.scrollWidth - this.scroll.clientWidth) / 2;
  }

  _cellAt(e) {
    const rect = this.canvas.getBoundingClientRect();
    const { cw, ch, pad, w, n } = this.geom;
    const x = e.clientX - rect.left - pad.x;
    const y = e.clientY - rect.top - pad.y;
    const r = Math.floor(y / ch);
    if (r < 0 || r >= w) return null;
    const c = Math.floor((x - (r % 2 && !this.part.params.loom ? cw / 2 : 0)) / cw);
    if (c < 0 || c >= n) return null;
    return { r, c };
  }

  _stampCells(at) {
    if (this.part.params.loom) {
      const id = PIXELS[this.motif] ? this.motif : 'heart';
      const { rows, cols } = pixelSize(id);
      return placePixels(id, at.c - Math.floor(cols / 2), at.r - Math.floor(rows / 2), this.part.params.w, this.part.params.n);
    }
    const m = parseMotif(MOTIFS[this.motif] ? this.motif : 'heartS');
    const X = 2 * at.c + (at.r % 2);
    const top = at.r - Math.floor(m.rows / 2);
    return placeMotif(MOTIFS[this.motif] ? this.motif : 'heartS', X, top, this.part.params.w, this.part.params.n);
  }

  _paint(at) {
    const { w, n } = this.part.params;
    const cells = ensureCells(this.part);
    const value = this.tool === 'erase' ? 0 : this.getSlot();
    let changed = false;
    for (const [r, c] of mirrorCell(at.r, at.c, w, n, this.mirrorX, this.mirrorY, this.part.params.loom)) {
      if (cells[r * n + c] !== NONE && cells[r * n + c] !== value) {
        cells[r * n + c] = value;
        changed = true;
      }
    }
    if (changed) this.onChange?.();
  }

  _line(from, to) {
    const steps = Math.max(Math.abs(to.c - from.c), Math.abs(to.r - from.r));
    for (let i = 1; i <= steps; i++) {
      this._paint({ r: Math.round(from.r + ((to.r - from.r) * i) / steps), c: Math.round(from.c + ((to.c - from.c) * i) / steps) });
    }
  }

  _down(e) {
    if (e.button !== 0 || !e.isPrimary) return;
    if (this.tool === 'hand') {
      if (e.pointerType === 'touch') return; // Native scrolling with momentum.
      this.pan = { x: e.clientX + this.scroll.scrollLeft, y: e.clientY + this.scroll.scrollTop };
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    const at = this._cellAt(e);
    if (!at) return;
    const { w, n } = this.part.params;
    if (this.tool === 'pick') {
      const slot = grid(this.part).cells[at.r * n + at.c];
      if (slot !== NONE) {
        store.selected = slot;
        store.allInGroup = false;
        store.notify('meta');
        this.setTool('brush');
        toast(`Vybráno: ${store.design.slots[slot].label}`);
      }
      return;
    }
    store.snapshot();
    if (this.tool === 'fill') {
      const cells = ensureCells(this.part);
      if (cells[at.r * n + at.c] !== NONE) {
        floodFill(cells, w, n, at.r, at.c, this.getSlot(), this.part.params.loom);
        this.onChange?.();
      }
      return;
    }
    if (this.tool === 'stamp') {
      const cells = ensureCells(this.part);
      const slot = this.getSlot();
      for (const { r, c } of this._stampCells(at)) cells[r * n + c] = slot;
      this.onChange?.();
      return;
    }
    this.painting = true;
    this.last = at;
    this.canvas.setPointerCapture?.(e.pointerId);
    this._paint(at);
  }

  _move(e) {
    if (this.pan) {
      this.scroll.scrollLeft = this.pan.x - e.clientX;
      this.scroll.scrollTop = this.pan.y - e.clientY;
      return;
    }
    if (this.tool === 'hand') return;
    const at = this._cellAt(e);
    if (this.painting && at) {
      this._line(this.last, at);
      this.last = at;
    }
    if (this.tool === 'stamp') this.hover = at ? this._stampCells(at) : [];
    else this.hover = at ? [at] : [];
    this.draw();
  }

  _up() {
    if (this.pan) {
      this.pan = null;
      this.canvas.style.cursor = this.tool === 'hand' ? 'grab' : 'crosshair';
    }
    this.painting = false;
  }
}
