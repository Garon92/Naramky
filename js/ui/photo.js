// Hosts the one photo stage on the designer page. Loaded lazily with the 3D engine.
import { sceneSpec, focusSpan } from '../core/design.js';
import { drawFlatPreview } from './flat-preview.js';

export const VIEWS = [
  { id: 'motif', label: 'Vzor' },
  { id: 'macro', label: 'Detail' },
  { id: 'whole', label: 'Celý' },
  { id: 'loop', label: 'Kruh' },
];

export class PhotoHost {
  constructor(wrap, { onTapBead } = {}) {
    this.wrap = wrap;
    this.onTapBead = onTapBead;
    this.view = 'motif';
    this.stage = null;
    this.zoom = 1;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stage-grab';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Fotorealistický náhled náramku. Táhnutím se dá otáčet.');
    wrap.prepend(this.canvas);
    this.ready = this._boot();
  }

  async _boot() {
    try {
      const { Stage } = await import('../engine/stage.js');
      if (this.destroyed) return;
      this.stage = new Stage(this.canvas);
    } catch (err) {
      if (this.destroyed) return;
      console.warn('3D náhled není k dispozici.', err);
      const flat = this.canvas.cloneNode();
      flat.className = 'stage-flat';
      flat.setAttribute('aria-label', 'Plochý náhled náramku. Klepnutím vybereš korálek.');
      this.canvas.replaceWith(flat);
      this.canvas = flat;
    }
    this.observer = new ResizeObserver(() => this._resize());
    this.observer.observe(this.wrap);
    this._resize();
    // Plain wheel keeps scrolling the page, if it has anywhere to go. Otherwise it zooms the
    // photo, as Ctrl or pinch always does.
    this.canvas.addEventListener('wheel', (e) => {
      const pageScrolls = document.documentElement.scrollHeight > window.innerHeight;
      if (pageScrolls && !e.ctrlKey && !e.metaKey) e.stopImmediatePropagation();
    }, { capture: true });
    let down = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const quick = performance.now() - down.t < 450;
      down = null;
      if (moved > 7 || !quick || !this.design) return;
      const rect = this.canvas.getBoundingClientRect();
      if (!this.stage) {
        const bead = this.pickFlat?.(e.clientX - rect.left, e.clientY - rect.top);
        if (bead) this.onTapBead?.(bead);
        return;
      }
      const hit = this.stage.pick(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
      if (hit.index >= 0 && hit.dist < 26) this.onTapBead?.(this.spec.instances[hit.index]);
    });
  }

  destroy() {
    this.destroyed = true;
    this.observer?.disconnect();
    this.stage?.dispose();
    this.stage = null;
  }

  _resize() {
    const { clientWidth: w, clientHeight: h } = this.wrap;
    if (!w || !h) return;
    if (w === this.lastW && h === this.lastH) return;
    this.lastW = w;
    this.lastH = h;
    this.stage?.resize(w, h);
    if (this.design) this.frame();
  }

  show(design, { reframe = false } = {}) {
    if (this.destroyed || !this.observer) return;
    this.design = design;
    if (reframe) this.zoom = 1;
    if (!this.stage) {
      this.pickFlat = drawFlatPreview(this.canvas, design, { view: this.view, zoom: this.zoom });
      return;
    }
    const spec = sceneSpec(design);
    spec.poseKind = this.view === 'loop' ? 'loop' : 'bow';
    this.spec = spec;
    this.stage.setSurface(design.surface);
    this.stage.setBracelet(spec);
    if (reframe) this.frame();
  }

  setView(id) {
    this.view = id;
    if (this.design) this.show(this.design, { reframe: true });
  }

  zoomBy(factor) {
    const s = this.stage;
    if (!s) {
      this.zoom = Math.max(0.4, Math.min(5, this.zoom * factor));
      this.frame();
      return;
    }
    const offset = s.camera.position.sub(s.controls.target);
    offset.multiplyScalar(1 / factor).clampLength(s.controls.minDistance, s.controls.maxDistance);
    s.camera.position.add(s.controls.target);
    s.controls.update();
  }

  frame() {
    const s = this.stage;
    const spec = this.spec;
    if (!s && this.design) this.show(this.design);
    if (!s || !spec) return;
    const f = focusSpan(this.design);
    const portrait = this.lastH > this.lastW * 0.9;
    switch (this.view) {
      case 'loop': {
        const diameter = (spec.length + 8) / Math.PI;
        const need = (diameter + spec.width) * 1.25;
        s.frameView({ sCenter: 0, span: need, tilt: 0.86, azimuth: 0.0, lookAtCenter: true, frameHeight: need * 0.82 });
        break;
      }
      case 'whole':
        s.frameView({ sCenter: 0, span: spec.length + 62, tilt: 0.42 });
        break;
      case 'macro':
        s.frameView({ sCenter: f ? f.center - f.span * 0.2 : 0, span: portrait ? 24 : 34, tilt: 0.55, azimuth: -0.18, frameHeight: 1 });
        break;
      default: {
        const span = f ? f.span : Math.min(spec.length, portrait ? 46 : 72);
        // Leave the corners free for tools even on a very wide preview.
        const azimuth = -Math.min(0.17, Math.max(0, 0.55 * this.lastH / this.lastW - 0.12));
        s.frameView({ sCenter: f ? f.center : 0, span, tilt: 0.46, azimuth });
      }
    }
  }

  async photoBlob(longSide = 2400, frames) {
    await this.ready;
    if (this.destroyed || !this.design) return null;
    const s = this.stage;
    const { lastW: w, lastH: h } = this;
    const scale = longSide / Math.max(w, h);
    if (!s) {
      const flat = document.createElement('canvas');
      drawFlatPreview(flat, this.design, { width: w, height: h, view: this.view, zoom: this.zoom, dpr: scale });
      return new Promise((res) => flat.toBlob(res, 'image/jpeg', 0.93));
    }
    // Keep the angle and zoom chosen by the maker in the downloaded photo.
    try {
      s.resize(w, h, scale);
      s.renderStill(frames ?? Math.max(s.maxFrames, 96));
      return await new Promise((res) => s.canvas.toBlob(res, 'image/jpeg', 0.93));
    } finally {
      if (!this.destroyed) s.resize(this.lastW, this.lastH);
    }
  }

  dataUrl() {
    return this.design ? this.canvas.toDataURL('image/jpeg', 0.9) : null;
  }
}
