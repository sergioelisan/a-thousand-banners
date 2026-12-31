// Árabes: casas de pátio com treliças e torres de vento, arcos em ferradura listrados, a mesquita de cúpula dourada e
// azulejos, muralhas de ameias em degraus, tanques de água, tendas de lã e tamareiras.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { amphora, beast, brazier, crown, DARK, GOLD, palm, sack, stall, WATER, WOOD, type Ctx, type Style } from "./kit";
import { openBook } from "./libraries";
import { around, corners, finial, pool, standard } from "./parts";
import { civic } from "./plans";

const TILE: Rgb = [0.05, 0.28, 0.46];
const TURQUOISE: Rgb = [0.1, 0.44, 0.46];
const WHITE: Rgb = [0.92, 0.88, 0.78];
const BRICK: Rgb = [0.6, 0.2, 0.1];

/** Arco em ferradura com aduelas de duas cores, sobre uma face +Z. */
function horseshoe(b: Ctx["b"], x: number, y: number, w: number, h: number, inside: Rgb, a: Rgb = WHITE, k: Rgb = BRICK): void {
  const r = w * 0.56;
  const cy = h - r;
  const at = (angle: number, radius: number): [number, number] => [Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  b.box(x, y, 0.004, w * 0.98, cy, 0.03, inside);
  b.plate(Array.from({ length: 11 }, (_, i) => at(-0.45 + (i / 10) * (Math.PI + 0.9), r)), x, y, 0.024, 0.016, inside);
  const stones = 9;
  for (let i = 0; i < stones; i++) {
    const [p, q] = [-0.4 + (i / stones) * (Math.PI + 0.8), -0.4 + ((i + 1) / stones) * (Math.PI + 0.8)];
    b.plate([at(p, r), at(p, r * 1.34), at(q, r * 1.34), at(q, r)], x, y, 0.03, 0.016, i % 2 ? k : a);
  }
}

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 2.6, h * 0.06, r * 2.6, m.trim);
  b.cylinder(x, y + h * 0.06, z, r * 0.86, h * 0.76, m.column, 9);
  b.cylinder(x, y + h * 0.78, z, r * 1.05, h * 0.04, GOLD, 9);
  b.lathe(x, y + h * 0.82, z, [[r * 0.9, 0], [r * 1.6, h * 0.1], [r * 1.8, h * 0.18]], m.trim, 4);
};

/** Muxarabi: a sacada fechada em treliça de madeira. */
function mashrabiya(b: Ctx["b"], x: number, y: number, w: number, h: number): void {
  b.box(x, y, 0.05, w, h, 0.1, tint(WOOD, 1.5));
  b.box(x, y - 0.02, 0.05, w * 1.1, 0.025, 0.12, tint(WOOD, 1.9));
  b.box(x, y + h, 0.05, w * 1.14, 0.025, 0.13, tint(WOOD, 1.9));
  const [nx, ny] = [Math.max(2, Math.round(w / 0.035)), Math.max(2, Math.round(h / 0.04))];
  for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) if ((i + k) % 2) b.box(x + ((i + 0.5) / nx - 0.5) * w * 0.9, y + ((k + 0.12) / ny) * h, 0.102, w / nx * 0.62, h / ny * 0.62, 0.006, DARK);
}

/** Torre de vento, com as aberturas altas nos quatro lados. */
function windcatcher({ b, m }: Ctx, x: number, y: number, z: number, s: number, h: number): void {
  b.at(x, y, z, 0, () => {
    b.masonry(0, 0, 0, s, h, s, m.wall, { vary: 0.08 });
    b.faces(s, s, () => b.spread(3, s * 0.56, (px) => b.box(px, h * 0.46, 0.002, s * 0.15, h * 0.42, 0.014, DARK)));
    b.box(0, h, 0, s * 1.14, 0.03, s * 1.14, m.trim);
    for (const t of [0.4, 0.9]) b.box(0, h * t, 0, s * 1.3, 0.02, 0.02, WOOD);
  });
}

/** Tenda preta de pelo de cabra, com listras. */
function tent({ b, primary, accent }: Ctx, w: number, d: number, h: number): void {
  const cloth: Rgb = [0.13, 0.1, 0.09];
  const strips = 7;
  for (let i = 0; i < strips; i++) {
    const [x0, x1] = [(i / strips - 0.5) * w, ((i + 1) / strips - 0.5) * w];
    const peak = (x: number) => h * (0.86 + 0.14 * Math.cos((x / w) * Math.PI * 4));
    const color = i === 3 ? primary : i % 3 === 1 ? accent : tint(cloth, i % 2 ? 1.5 : 1);
    b.at(0, 0, 0, 0, () => {
      b.beam([(x0 + x1) / 2, peak((x0 + x1) / 2), 0], [(x0 + x1) / 2, h * 0.42, d / 2], (x1 - x0) * 1.02, color);
      b.beam([(x0 + x1) / 2, peak((x0 + x1) / 2), 0], [(x0 + x1) / 2, h * 0.1, -d / 2], (x1 - x0) * 1.02, color);
    });
  }
  for (const s of [-1, 0, 1]) b.box(s * w * 0.44, 0, d / 2, 0.02, h * 0.44, 0.02, WOOD);
  b.box(0, 0.004, 0, w * 0.86, 0.012, d * 0.8, primary);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  if (age === 0 && long < 0.7) {
    tent(c, w, d, h * 0.78);
    return;
  }
  const tall = h * 0.84;
  b.masonry(0, 0, 0, w, tall, d, m.wall, { vary: 0.1, inset: 0.012, course: 0.1, block: 0.2 });
  b.paving(0, tall + 0.003, 0, w - 0.06, d - 0.06, tint(m.wall, 0.88), 0.18);
  b.faces(w, d, (length, front) => {
    if (front) {
      horseshoe(b, 0, 0, 0.12, tall * 0.42, tint(WOOD, 1.2), WHITE, age >= 2 ? BRICK : m.trim);
      b.box(0, tall * 0.5, 0.004, length * 0.92, 0.03, 0.016, primary);
    }
    if (length > 0.46) b.spread(2, length * 0.6, (x) => mashrabiya(b, x, tall * 0.56, 0.12, tall * 0.26));
    else b.arch(0, tall * 0.56, 0, 0.08, tall * 0.22, DARK, m.trim, 0.016);
  });
  crown(b, tall, w, d, 0.055, m.trim, { steps: 2, depth: 0.04 });
  if (short > 0.36) windcatcher(c, -w * 0.26, tall, -d * 0.2, short * 0.26, h * 0.42);
  if (age >= 2 && w * d > 0.24) b.dome(w * 0.22, tall, -d * 0.08, short * 0.19, short * 0.19, m.roof, 12);
}

const house = dressed("arabes", bareHouse);

/** Minarete quadrado de três corpos, com treliça de tijolo e a lanterna. */
function minar(c: Ctx, h: number, s: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, s, h * 0.62, s, m.wall, { vary: 0.12, course: 0.06, block: 0.12 });
  b.faces(s, s, () => {
    horseshoe(b, 0, h * 0.14, s * 0.3, h * 0.13, DARK);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) b.plate([[0, -s * 0.09], [s * 0.09, 0], [0, s * 0.09], [-s * 0.09, 0]], (i - 1) * s * 0.26, h * 0.4 + k * s * 0.2, 0.012, 0.012, (i + k) % 2 ? m.paint : m.trim);
    b.box(0, h * 0.58, 0.004, s, h * 0.03, 0.02, age ? m.paint : m.trim);
  });
  crown(b, h * 0.62, s * 1.06, s * 1.06, s * 0.17, m.trim, { steps: 2, depth: 0.04 });
  b.masonry(0, h * 0.62, 0, s * 0.62, h * 0.2, s * 0.62, m.wall, { vary: 0.12 });
  b.at(0, h * 0.62, 0, 0, () => b.faces(s * 0.62, s * 0.62, () => horseshoe(b, 0, h * 0.03, s * 0.22, h * 0.12, DARK)));
  b.box(0, h * 0.82, 0, s * 0.72, h * 0.025, s * 0.72, m.trim);
  b.dome(0, h * 0.845, 0, s * 0.3, s * 0.36, m.roof, 12);
  finial(b, 0, h * 0.845 + s * 0.34, 0, 0.17);
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.3, h * 0.82, r * 2.3, m.wall, { inset: r * 0.12, vary: 0.12, course: 0.1, block: 0.2 });
  b.faces(r * 2.1, r * 2.1, (length) => {
    b.arch(0, h * 0.5, 0, r * 0.4, h * 0.16, DARK, m.trim, 0.016);
    b.box(0, h * 0.72, 0, length, h * 0.05, 0.02, primary);
  });
  b.box(0, h * 0.8, 0, r * 2.3, 0.03, r * 2.3, m.trim);
  crown(b, h * 0.82, r * 2.3, r * 2.3, r * 0.5, m.trim, { steps: 3, depth: 0.05 });
}

function wall({ b, m, primary }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h * 0.8, 0.16, m.wall, { inset: 0.015, vary: 0.12, course: 0.1, block: 0.22 });
  b.box(0, h * 0.68, 0.0, length, 0.03, 0.165, primary);
  b.box(0, h * 0.78, 0, length, 0.026, 0.18, m.trim);
  const count = Math.max(2, Math.round(length / 0.15));
  b.spread(count, length - 0.1, (x) => {
    b.box(x, h * 0.81, 0, 0.1, h * 0.09, 0.07, m.trim);
    b.box(x, h * 0.9, 0, 0.06, h * 0.08, 0.07, m.trim);
    b.box(x, h * 0.98, 0, 0.026, h * 0.07, 0.07, m.trim);
  });
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w * 0.64, h * 0.86, 0.28, m.wall, { vary: 0.1 });
  b.at(0, 0, 0.14, 0, () => {
    b.box(0, 0, 0.0, w * 0.52, h * 0.78, 0.02, m.paint);
    horseshoe(b, 0, 0, w * 0.26, h * 0.56, DARK);
    b.spread(5, w * 0.42, (x, i) => b.box(x, h * 0.67, 0.012, 0.04, 0.04, 0.012, i % 2 ? GOLD : WHITE));
  });
  crown(b, h * 0.86, w * 0.66, 0.3, 0.09, m.trim, { steps: 3, depth: 0.05 });
  for (const s of [-1, 1]) b.at(s * w * 0.4, 0, 0, 0, () => turret(c, h * 0.94, w * 0.1));
}

/** Estrela de oito pontas, sobre uma face +Z. */
function star(b: Ctx["b"], x: number, y: number, z: number, s: number, color: Rgb): void {
  b.plate([[-s * 0.7, -s * 0.7], [s * 0.7, -s * 0.7], [s * 0.7, s * 0.7], [-s * 0.7, s * 0.7]], x, y, z, 0.012, color);
  b.plate([[0, -s], [s, 0], [0, s], [-s, 0]], x, y, z + 0.002, 0.012, color);
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  const { b, accent } = c;
  star(b, 0, 0.03, 0, 0.085, accent);
  star(b, 0, 0.03, 0.006, 0.05, c.primary);
  for (const y of [-0.12, -0.16]) b.box(0, y, 0, 0.2, 0.016, 0.012, accent);
}, { w: 0.32, tall: 0.42, tails: true });

/** Fonte de bacia octogonal. */
const monument: Style["monument"] = ({ b, m, primary }, x, z, scale) => b.at(x, 0, z, 0, () => {
  b.cylinder(0, 0, 0, 0.27, 0.08, m.trim, 8);
  b.cylinder(0, 0.02, 0, 0.275, 0.03, TILE, 8);
  b.cylinder(0, 0.07, 0, 0.22, 0.016, WATER, 8);
  b.cylinder(0, 0.08, 0, 0.034, 0.16, m.trim, 8);
  b.lathe(0, 0.23, 0, [[0.03, 0], [0.13, 0.05], [0.13, 0.07]], WHITE, 12);
  b.cylinder(0, 0.29, 0, 0.11, 0.012, WATER, 12);
  b.lathe(0, 0.3, 0, [[0.022, 0], [0.036, 0.06], [0.01, 0.1]], primary, 8);
  b.lathe(0, 0.39, 0, [[0.012, 0], [0.03, 0.08], [0, 0.16]], [0.62, 0.82, 0.88], 6);
}, scale);

function hall(c: Ctx, w: number, d: number, h: number): void {
  // Casa do governo: iwan alto na frente, galeria dos lados e a cúpula atrás
  const { b, m, age, primary } = c;
  b.masonry(0, 0, -d * 0.06, w * 0.92, h * 0.66, d * 0.76, m.wall, { vary: 0.1, inset: 0.01 });
  crown(b, h * 0.66, w * 0.92, d * 0.76, 0.06, m.trim, { steps: 2, depth: 0.04 });
  b.at(w * 0.46, 0, -d * 0.06, QUARTER, () => b.spread(3, d * 0.5, (x) => horseshoe(b, x, h * 0.12, 0.1, h * 0.36, DARK)));
  b.at(0, 0, d * 0.32, 0, () => {
    for (const s of [-1, 1]) b.spread(2, w * 0.17, (x) => horseshoe(b, s * w * 0.3 + x, 0, w * 0.085, h * 0.42, DARK));
    b.box(0, h * 0.54, 0.004, w * 0.9, 0.035, 0.02, primary);
    b.masonry(0, 0, 0.02, w * 0.3, h * 0.98, d * 0.14, m.trim, { vary: 0.06 });
    b.at(0, 0, 0.02 + d * 0.07, 0, () => {
      b.box(0, 0, 0.0, w * 0.26, h * 0.92, 0.014, m.paint);
      horseshoe(b, 0, 0, w * 0.13, h * 0.68, DARK, WHITE, GOLD);
      b.spread(3, w * 0.16, (x) => star(b, x, h * 0.83, 0.014, 0.026, GOLD));
    });
  });
  if (age) {
    b.cylinder(0, h * 0.66, -d * 0.12, d * 0.22, h * 0.14, m.wall, 8);
    b.cylinder(0, h * 0.78, -d * 0.12, d * 0.235, 0.03, m.paint, 8);
    b.dome(0, h * 0.8, -d * 0.12, d * 0.21, d * 0.23, m.roof, 14);
    finial(b, 0, h * 0.8 + d * 0.22, -d * 0.12, 0.16);
  }
  windcatcher(c, -w * 0.36, h * 0.66, -d * 0.2, d * 0.16, h * 0.4);
}

export const arabes: Style = civic({
  palettes: [
    { wall: [0.64, 0.47, 0.29], stone: [0.5, 0.39, 0.26], trim: [0.74, 0.58, 0.38], column: [0.36, 0.21, 0.1], roof: [0.62, 0.45, 0.28], paint: [0.5, 0.18, 0.08] },
    { wall: [0.76, 0.61, 0.41], stone: [0.55, 0.46, 0.34], trim: [0.86, 0.75, 0.55], column: [0.8, 0.7, 0.54], roof: [0.8, 0.68, 0.48], paint: TILE },
    { wall: [0.84, 0.74, 0.56], stone: [0.58, 0.51, 0.41], trim: [0.92, 0.85, 0.7], column: WHITE, roof: TURQUOISE, paint: TILE },
    { wall: [0.88, 0.76, 0.6], stone: [0.62, 0.55, 0.46], trim: WHITE, column: WHITE, roof: [0.06, 0.36, 0.34], paint: [0.04, 0.24, 0.44] },
  ],
  crop: "olives",
  house, hall, wall, flag, monument, column, turret, gate,
  keep(c) {
    c.b.masonry(0, 0, 0, 1.46, 0.14, 1.16, c.m.stone, { inset: 0.02 });
    c.b.at(0, 0.14, -0.04, 0, () => hall(c, 1.3, 1.0, 0.98));
  },
  floor: [0.8, 0.7, 0.53],
  tree: ({ b }, x, z, scale) => palm(b, x, z, scale, 0.08),
  shed(c, w, d, h) {
    const { b, m, primary, accent } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.03));
    const strips = Math.max(4, Math.round(w / 0.12));
    b.spread(strips, w - w / strips + 0.08, (x, i) => {
      b.box(x, h, 0, (w + 0.1) / strips, 0.02, d + 0.1, i % 2 ? primary : [0.88, 0.8, 0.62]);
      b.box(x, h - 0.05, d / 2 + 0.05, (w + 0.1) / strips, 0.06, 0.014, i % 2 ? primary : [0.88, 0.8, 0.62]);
    });
    b.at((w + 0.1) / 2, h - 0.05, 0, QUARTER, () => b.box(0, 0, 0, d + 0.1, 0.06, 0.014, accent));
    b.box(0, h - 0.02, 0, w, 0.02, d, m.column);
  },
  shrine(c) {
    // Santuário octogonal de azulejo e cúpula dourada, com o minarete ao lado
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 1.36, 0.1, 1.32, m.stone);
    b.at(-0.1, 0.1, -0.04, 0, () => {
      const r = 0.5;
      b.lathe(0, 0, 0, [[r, 0], [r, 0.44]], m.trim, 8);
      for (let i = 0; i < 8; i++) b.at(0, 0, 0, i * (QUARTER / 2), () => b.at(0, 0, r * 0.924, 0, () => {
        b.box(0, 0.2, 0.0, r * 0.74, 0.2, 0.016, m.paint);
        b.spread(3, r * 0.5, (x) => horseshoe(b, x, 0.02, r * 0.14, 0.26, i % 2 ? DARK : TURQUOISE, WHITE, m.paint));
        b.spread(5, r * 0.6, (x, k) => b.box(x, 0.34, 0.01, 0.035, 0.035, 0.012, k % 2 ? GOLD : WHITE));
      }));
      b.lathe(0, 0.44, 0, [[r * 1.03, 0], [r * 1.03, 0.045]], primary, 8);
      b.cylinder(0, 0.46, 0, r * 0.58, 0.18, m.paint, 16);
      around(b, 10, (i) => b.box(0, 0.5, r * 0.58, 0.05, 0.1, 0.02, i % 2 ? GOLD : WHITE));
      b.cylinder(0, 0.63, 0, r * 0.62, 0.03, WHITE, 16);
      b.lathe(0, 0.66, 0, [[r * 0.57, 0], [r * 0.62, 0.08], [r * 0.56, 0.2], [r * 0.34, 0.34], [r * 0.1, 0.42], [0, 0.44]], age ? GOLD : m.roof, 18, 0.88);
      finial(b, 0, 1.08, 0, 0.2);
    });
    b.at(0.52, 0.1, -0.42, 0, () => minar(c, 1.3, 0.24));
  },
  study(c) {
    const { b, m, primary } = c;
    // Observatório, com o astrolábio
    b.cylinder(0, 0, 0, 0.32, 0.46, m.wall, 16);
    for (const a of [0.2, 0.9, 1.6]) b.at(Math.cos(a) * 0.32, 0.08, Math.sin(a) * 0.32, Math.PI / 2 - a, () => horseshoe(b, 0, 0, 0.1, 0.26, DARK));
    b.cylinder(0, 0.44, 0, 0.35, 0.04, primary, 16);
    b.dome(0, 0.48, 0, 0.29, 0.3, m.roof, 16);
    b.box(0.1, 0.56, 0.17, 0.07, 0.2, 0.2, DARK);
    b.at(0, 0, 0.52, 0, () => {
      b.beam([0, 0, 0], [0, 0.2, 0], 0.03, WOOD);
      around(b, 1, () => b.slab(Array.from({ length: 14 }, (_, i): [number, number] => [Math.cos(i * 0.4488) * 0.11, Math.sin(i * 0.4488) * 0.11]), 0, 0.3, 0, 0.02, GOLD));
      star(b, 0, 0.3, 0.012, 0.055, m.paint);
    });
  },
  plaza(c) {
    const { b, primary, accent } = c;
    monument(c, 0.42, 0.56, 1.0);
    b.at(-0.5, 0, 0.44, 0, () => stall(b, 0.5, 0.36, primary, [0.9, 0.82, 0.64], [[0.86, 0.56, 0.08], [0.62, 0.14, 0.05], [0.42, 0.26, 0.1]]));
    // Camelo da caravana e tapetes
    b.at(0.94, 0, 0.46, -0.5, () => {
      beast(b, 0, 0.04, 0, 0.56, [0.7, 0.5, 0.29]);
      b.addFacetedCrown(v3(0, 0.4, -0.03), 0.08, 0.07, 0, [0.66, 0.46, 0.26]);
      b.box(0, 0.33, -0.03, 0.17, 0.06, 0.12, accent);
    });
    for (const [i, x] of [-0.12, 0.06].entries()) {
      b.box(x, 0.004, 0.94, 0.15, 0.012, 0.22, i ? primary : [0.56, 0.12, 0.08]);
      b.box(x, 0.008, 0.94, 0.09, 0.012, 0.15, i ? accent : GOLD);
    }
    amphora(b, -0.86, 0, 0.88, 0.18);
    sack(b, -0.74, 0, 0.94, 0.06, [0.8, 0.5, 0.12]);
  },
  royal(c) {
    // Palácio de pátio: o tanque comprido, as arcadas listradas, as torres e a sala do trono de cúpula
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 2.8, 0.12, 1.62, m.stone);
    b.at(0, 0.12, 0, 0, () => {
      b.at(0, 0, -0.42, 0, () => {
        b.masonry(0, 0, 0, 1.3, 1.02, 0.66, m.wall, { vary: 0.08 });
        b.faces(1.3, 0.66, (length, front) => {
          b.box(0, 0.62, 0, length * 0.94, 0.3, 0.014, m.paint);
          b.spread(front ? 5 : 2, length * 0.72, (x) => horseshoe(b, x, 0.64, 0.1, 0.24, DARK, WHITE, GOLD));
          b.box(0, 0.56, 0.004, length + 0.02, 0.035, 0.02, primary);
        });
        crown(b, 1.02, 1.32, 0.68, 0.09, m.trim, { steps: 3, depth: 0.05 });
        b.cylinder(0, 1.02, 0, 0.34, 0.22, m.wall, 8);
        b.cylinder(0, 1.18, 0, 0.36, 0.05, m.paint, 8);
        b.lathe(0, 1.24, 0, [[0.32, 0], [0.35, 0.09], [0.31, 0.22], [0.18, 0.36], [0, 0.46]], c.age ? GOLD : m.roof, 18, 0.88);
        finial(b, 0, 1.68, 0, 0.24);
      });
      // Arcada dupla da frente
      b.at(0, 0, -0.04, 0, () => {
        b.spread(8, 1.24, (x) => column(c, x, 0, 0, 0.34, 0.026));
        b.box(0, 0.34, 0, 1.4, 0.24, 0.12, m.wall);
        b.at(0, 0.16, 0.06, 0, () => b.spread(7, 1.06, (x) => horseshoe(b, x, 0, 0.11, 0.3, DARK)));
        b.box(0, 0.57, 0, 1.44, 0.04, 0.17, primary);
      });
      for (const s of [-1, 1]) {
        b.at(s * 1.02, 0, -0.1, 0, () => {
          b.masonry(0, 0, 0, 0.62, 0.66, 1.2, m.wall, { vary: 0.08 });
          b.faces(0.62, 1.2, (length) => b.spread(Math.round(length / 0.2), length * 0.76, (x) => horseshoe(b, x, 0, 0.1, 0.36, DARK)));
          b.box(0, 0.5, 0, 0.64, 0.035, 1.22, primary);
          crown(b, 0.66, 0.64, 1.22, 0.075, m.trim, { steps: 2, depth: 0.05 });
          b.dome(0, 0.66, -0.2, 0.2, 0.22, m.roof, 14);
        });
        b.at(s * 0.76, 0, -0.62, 0, () => minar(c, 1.72, 0.26));
      }
      pool(b, 0, 0.42, 0.44, 0.62, m.trim);
      b.lathe(0, 0.06, 0.42, [[0.012, 0], [0.05, 0.1], [0, 0.22]], [0.62, 0.82, 0.88], 7);
    });
  },
  court(c, side) {
    const { b, m, primary } = c;
    pool(b, 0, 0, 0.3, 0.86, m.trim);
    pool(b, 0, 0, 0.86, 0.3, m.trim);
    monument(c, 0, 0, 0.8);
    for (const [x, z] of [[-0.3, -0.34], [0.3, 0.34], [0.3, -0.34]]) palm(b, x, z, 0.8, 0.06 * side);
    b.at(side * -0.42, 0, 0.54, 0, () => openBook(b, 0, 0, m.stone, primary));
    brazier(b, side * 0.5, 0, 0.6, 0.22);
  },
});
