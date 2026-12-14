// A small Canvas 2D preview for the gallery and devices without a WebGL context.
// The same scene description drives both renderers, including custom-painted beads.
import { sceneSpec, focusSpan } from '../core/design.js';
import { SHAPES } from '../core/shapes.js';
import { flatColor } from './util.js';

const TABLE = { white: '#fffefd', backdrop: '#999590', linen: '#d8cdbb', wood: '#b67c50', stone: '#99877a', velvet: '#211d2b' };

// Paint one stamp per shape and colour. The bead fills the middle 48 of 64 pixels,
// leaving room for a soft contact shadow without blurring thousands of paths.
function beadStamp({ shape, finish }, color) {
  const { size, kind } = SHAPES[shape];
  const across = ['rocaille', 'bugle', 'cordseg'].includes(kind);
  const w = size[across ? 1 : 0];
  const h = size[across ? 0 : 1];
  const round = ['round', 'rocaille', 'drop'].includes(kind);
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext('2d');
  ctx.translate(32, 32);
  if (kind === 'bicone') {
    ctx.moveTo(-24, 0);
    ctx.lineTo(0, -24);
    ctx.lineTo(24, 0);
    ctx.lineTo(0, 24);
    ctx.closePath();
  } else if (round) ctx.arc(0, 0, 24, 0, 2 * Math.PI);
  else if (ctx.roundRect) ctx.roundRect(-24, -24, 48, 48, kind === 'delica' ? 10 : 5);
  else ctx.rect(-24, -24, 48, 48);
  ctx.fillStyle = color;
  ctx.shadowColor = '#29152688';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 5;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  const light = round ? ctx.createRadialGradient(-9, -11, 0, -3, -4, 29) : ctx.createLinearGradient(-24, 0, 24, 0);
  if (!round) light.addColorStop(0, '#1c091f66');
  light.addColorStop(round ? 0 : 0.3, finish === 'luster' ? '#ffffffc0' : '#ffffff27');
  light.addColorStop(0.58, '#ffffff00');
  if (finish === 'metal') light.addColorStop(0.72, '#ffffff75');
  light.addColorStop(1, '#1c091fa6');
  ctx.fillStyle = light;
  ctx.fill();
  if (!round) {
    const edge = ctx.createLinearGradient(0, -24, 0, 24);
    edge.addColorStop(0, '#ffffff88');
    edge.addColorStop(0.1, '#ffffff00');
    edge.addColorStop(0.82, '#24121e00');
    edge.addColorStop(1, '#24121e88');
    ctx.fillStyle = edge;
    ctx.fill();
  }
  if (!['matte', 'metalMatte', 'cord'].includes(finish)) {
    const spot = ctx.createRadialGradient(-9, -12, 0, -9, -12, 10);
    spot.addColorStop(0, '#fff');
    spot.addColorStop(1, '#ffffff00');
    ctx.fillStyle = spot;
    ctx.fill();
  }
  return { sprite, width: w * 4 / 3, height: h * 4 / 3 };
}

// Dimensions and the returned picker's coordinates are in CSS pixels.
export function drawFlatPreview(canvas, design, {
  width = canvas.clientWidth, height = canvas.clientHeight, view = 'motif',
  dpr = Math.min(window.devicePixelRatio || 1, 2), zoom = 1,
} = {}) {
  const spec = sceneSpec(design);
  const focus = view === 'motif' || view === 'macro' ? focusSpan(design) : null;
  const loop = view === 'loop';
  const radius = (spec.length + 8) / (2 * Math.PI);
  const angle = view === 'motif' ? -Math.PI / 30 : view === 'macro' ? -Math.PI / 20 : 0;
  const portrait = height > width * 0.9;
  let span = focus?.span ?? Math.min(spec.length, portrait ? 46 : 72);
  let center = focus?.center ?? 0;
  let frameHeight = spec.frameHeight;
  if (view === 'macro') {
    span = portrait ? 24 : 34;
    if (focus) center -= focus.span * 0.2;
    frameHeight = 1;
  } else if (view === 'whole') span = spec.length;
  else if (loop) {
    span = radius * 2 + spec.width;
    frameHeight = span * 0.86;
  } else if (view === 'thumbnail') {
    span = design.parts[0].tech === 'peyote' ? spec.length : Math.min(spec.length, 62);
    frameHeight = spec.width * 1.1;
  }
  const scale = Math.min(width * 0.92 / span, height / frameHeight) * zoom;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = TABLE[design.surface] ?? TABLE.white;
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // In the loop the band stands on its edge. Project its tangent and height
  // onto the table view and paint the far side first.
  const project = ({ s, t, h = 0 }) => {
    if (!loop) return { x: s - center, y: t, depth: h };
    const a = s / radius;
    const depth = (radius + h) * Math.cos(a);
    return { x: (radius + h) * Math.sin(a), y: depth * 0.6 + t * 0.8, depth };
  };
  const place = (x, y, s) => {
    ctx.translate(x, y);
    if (loop) ctx.transform(Math.cos(s / radius), -0.6 * Math.sin(s / radius), 0, 0.8, 0, 0);
  };
  const beads = spec.instances.map((b) => ({ b, ...project(b) })).sort((a, b) => a.depth - b.depth);
  const stamps = new Map();
  for (const { b, x, y } of beads) {
    const key = `${b.shape}:${b.slot}`;
    if (!stamps.has(key)) stamps.set(key, beadStamp(b, flatColor((design.slots[b.slot] ?? design.slots[0]).code)));
    const stamp = stamps.get(key);
    ctx.save();
    place(x, y, b.s);
    if (b.yaw) ctx.rotate(-b.yaw);
    ctx.drawImage(stamp.sprite, -stamp.width / 2, -stamp.height / 2, stamp.width, stamp.height);
    ctx.restore();
  }
  for (const mark of spec.decals) {
    const { x, y } = project({ s: mark.s, t: mark.t });
    ctx.save();
    place(x, y, mark.s);
    ctx.fillStyle = `#${mark.hex}`;
    ctx.font = `bold ${mark.size}px Figtree, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mark.char, 0, 0);
    ctx.restore();
  }
  return (left, top) => {
    const dx = (left - width / 2) / scale;
    const dy = (top - height / 2) / scale;
    const px = dx * Math.cos(angle) + dy * Math.sin(angle);
    const py = dy * Math.cos(angle) - dx * Math.sin(angle);
    let best = null;
    let distance = (26 / scale) ** 2;
    for (const { b, x, y } of beads) {
      const d = (x - px) ** 2 + (y - py) ** 2;
      if (d <= distance) { best = b; distance = d; }
    }
    return best;
  };
}
