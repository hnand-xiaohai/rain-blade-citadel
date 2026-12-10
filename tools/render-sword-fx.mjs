// Usage: node tools/render-sword-fx.mjs <pixelfx checkout>
// Crescent shading uses the pixelfx melee helpers, adapted from Sprite Fusion's slash.
// MIT License, Copyright (c) 2026 Hugo Duprez. See assets/fx/LICENSE-pixelfx.txt.
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const root = pathToFileURL(resolve(process.argv[2]) + '/');
const { renderFrames, spriteSheet } = await import(new URL('tools/lib/fxlib.mjs', root));
const { swing, slash, onSwing } = await import(new URL('src/fx/melee/_lib.js', root));
const { fit, clamp, smooth, ease, sparkle } = await import(new URL('src/core/index.js', root));
const output = new URL('../雨夜兵城/手感原型-H5/assets/fx/', import.meta.url);
const ramp = fit(['#26323d', '#415b6e', '#628da4', '#a0c6d0', '#c9e1e7', '#f2fbff', '#ffffff'], 7);

function crescent(shape) {
  const blade = swing({ t0: 0, sweep: 0.075, hold: 0.025, trail: 0.15, ramp, W: 15, ...shape });
  const echo = { ...blade, R: blade.R * 0.82, W: 4, t0: 0.024 };
  return (p, t) => {
    slash(p, echo, t);
    slash(p, blade, t);
    const travel = ease.outExpo(clamp(t / blade.sweep));
    const [x, y] = onSwing(blade, blade.R - 1, blade.span * travel);
    const glint = 1 - smooth(blade.sweep * 0.6, blade.sweep + 0.055, t);
    if (glint > 0) sparkle(p, x, y, 4 * glint, ramp[6], ramp[3], 0.28 * glint);
  };
}

// A thrust converges on the point. Iaido leaves a long, shallow cut behind the hand.
function streak(x0, y0, x1, y1, spread, hold) {
  return (p, t) => {
    const head = ease.outExpo(clamp(t / 0.063));
    const tail = smooth(hold, hold + 0.16, t);
    const intensity = 1 - tail;
    if (intensity <= 0) return;
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    for (let i = -2; i <= 2; i++) {
      const off = i * spread;
      const start = Math.min(head, tail + Math.abs(i) * 0.055);
      const end = Math.max(start, head - Math.abs(i) * 0.045);
      p.line(x0 + dx * start - dy / len * off * intensity, y0 + dy * start + dx / len * off * intensity,
        x0 + dx * end, y0 + dy * end, ramp[6 - Math.abs(i)], intensity);
    }
    p.glowLine(x0 + dx * tail, y0 + dy * tail, x0 + dx * head, y0 + dy * head, 6, ramp[3], 0.35 * intensity);
    sparkle(p, x0 + dx * head, y0 + dy * head, 4 * intensity, ramp[6], ramp[3], 0.25 * intensity);
  };
}

const effects = {
  sweep: crescent({ cx: 14, cy: -36, R: 54, sy: 0.31, rot: -0.10, a0: 2.75, dir: -1, span: 3.4, k: 0.12 }),
  thrust: streak(8, -36, 90, -38, 2.4, 0.075),
  spin: crescent({ cx: 3, cy: -34, R: 59, sy: 0.38, rot: -0.14, a0: 0.75, dir: -1, span: 6.22, k: 0.12, W: 18, sweep: 0.12 }),
  rise: crescent({ cx: 8, cy: -37, R: 44, sy: 0.92, rot: -0.20, a0: 1.34, dir: -1, span: 2.78 }),
  iaido: streak(-46, -31, 107, -41, 1.2, 0.105),
  plunge: streak(3, -66, 19, -2, 2.1, 0.085),
  landing: (p, t) => {
    const u = clamp(t / 0.27), fade = 1 - u;
    const radius = 4 + 37 * ease.outCubic(u);
    for (const side of [-1, 1]) {
      p.line(side * radius * u, -1, side * radius, -1, ramp[5], fade);
      for (let j = 1; j <= 3; j++) {
        const x = side * (5 + j * 7) * ease.outCubic(u);
        const y = -Math.sin(Math.PI * u) * (19 - j * 4);
        p.line(x, y, x + side * 3 * fade, y - 3 * fade, ramp[3 + j], fade);
      }
    }
    if (u < 0.35) sparkle(p, 0, -2, 7 * (1 - u / 0.35), ramp[6], ramp[3], 0.3);
  }
};

for (const [name, draw] of Object.entries(effects)) {
  const id = 'sword-' + name + '-b';
  const meta = { name: id, size: [190, 112], origin: [70, 92], fps: 60, duration: 0.30, loop: false, bg: 'none' };
  const fx = { id, meta, mod: { meta, draw: (p, t) => {
    if (t < meta.duration) draw(p, t + 1 / 60);
  } } };
  const sheet = spriteSheet(fx, renderFrames(fx), id);
  writeFileSync(fileURLToPath(new URL(id + '.png', output)), sheet.png);
  writeFileSync(fileURLToPath(new URL(id + '.json', output)), JSON.stringify(sheet.json));
}
