// Gallery thumbnails. One hidden 3D stage renders them in turn, only when they scroll
// into view. Results are kept as small JPEGs, so 80 cards stay light on a phone.
import { clone, sceneSpec } from '../core/design.js';
import { compactColumns } from '../techniques/peyote.js';
import { el } from './util.js';
import { drawFlatPreview } from './flat-preview.js';

const PHONE = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820;
const picture = (width, frames) => ({ width, height: Math.round((width * 5.4) / 16), frames });
const SMALL = PHONE ? picture(600, 6) : picture(720, 14);
const LARGE = PHONE ? picture(1080, 10) : picture(1440, 20);
const cache = new Map();
const queue = [];
let stagePromise = null;
let running = false;

function getStage() {
  if (!stagePromise) {
    stagePromise = (async () => {
      const { Stage } = await import('../engine/stage.js');
      const canvas = el('canvas');
      const stage = new Stage(canvas, { quality: 'low', interactive: false });
      stage.camera.fov = 13;
      stage.aperture = 0.004;
      stage.setSurface('white');
      return stage;
    })().catch((err) => {
      console.warn('3D náhledy nejsou dostupné, používám 2D.', err);
      return null;
    });
  }
  return stagePromise;
}

// Hearts sit closer together in a card, the way they read on the wrist.
function compact(design) {
  const d = clone(design);
  d.metal = 'none';
  for (const part of d.parts) {
    if (part.tech === 'peyote' && !part.cells) {
      if (['motifs', 'pixels'].includes(part.params.kind)) part.params.n = Math.min(part.params.n, compactColumns(part.params));
      else part.params.n = Math.min(part.params.n, 52);
    }
  }
  return d;
}

function renderInto(stage, d, { width, height, frames }) {
  const spec = sceneSpec(d);
  spec.poseKind = 'flat';
  spec.findings = null;
  if (stage.width !== width) stage.resize(width, height, 1);
  stage.setSurface(d.surface);
  stage.setBracelet(spec);
  const span = d.parts[0].tech === 'peyote' ? spec.length * 1.04 : Math.min(spec.length, 62);
  stage.frameView({ sCenter: 0, span, tilt: 0.3, fill: 0.96, frameHeight: 1 });
  stage.running = false;
  stage.renderStill(frames);
  return new Promise((resolve) => {
    stage.canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ''), 'image/jpeg', 0.86);
  });
}

async function pump() {
  if (running) return;
  running = true;
  const stage = await getStage();
  while (queue.length) {
    const item = queue.shift();
    if (!item.target.isConnected) continue;
    if (!cache.has(item.key)) {
      if (!stage) {
        item.flat.then(item.done);
        continue;
      }
      cache.set(item.key, await renderInto(stage, item.design, item.size));
      // Yield to the page. A timer too, because hidden tabs get no animation frames.
      await new Promise((r) => {
        requestAnimationFrame(() => setTimeout(r, 0));
        setTimeout(r, 120);
      });
    }
    paint(item);
  }
  running = false;
}

function paint(item) {
  const src = cache.get(item.key);
  if (src) item.target.src = src;
  item.done();
}

// Show the actual pattern immediately. If WebGL isn't available the same
// preview remains usable, with no second pass through the gallery.
function show(item) {
  delete item.target._thumb;
  if (cache.has(item.key)) return paint(item);
  item.design = compact(item.makeDesign());
  const preview = el('canvas');
  drawFlatPreview(preview, item.design, { ...item.size, dpr: 1, view: 'thumbnail' });
  item.flat = new Promise((resolve) => {
    preview.toBlob((blob) => {
      resolve();
      // The full render may already be ready by the time the preview encodes.
      if (!blob || item.target.src || !item.target.isConnected) return;
      const url = URL.createObjectURL(blob);
      item.target.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
      item.target.src = url;
    }, 'image/jpeg', 0.88);
  });
  queue.push(item);
  pump();
}

const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    io.unobserve(entry.target);
    if (entry.target.isConnected) show(entry.target._thumb);
  }
}, { rootMargin: '250px' }) : null;

// Large ones are for a page with just a few, so they don't wait to be scrolled to.
export function thumbImage(key, makeDesign, { large = false } = {}) {
  const img = el('img', { class: 'thumb', alt: '' });
  const item = { key, target: img, makeDesign, size: large ? LARGE : SMALL };
  img._ready = new Promise((resolve) => { item.done = resolve; });
  img._thumb = item;
  if (io && !large) io.observe(img);
  else queueMicrotask(() => show(item)); // once the caller has put it on the page
  return img;
}

// Resolves when a picture is final: rendered, or drawn flat where there is no 3D.
export const thumbReady = (img) => img._ready.then(() => img.decode());

export function forgetThumb(key) {
  const url = cache.get(key);
  if (url) URL.revokeObjectURL(url);
  cache.delete(key);
}
