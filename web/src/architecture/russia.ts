// Rússia: izbás de troncos com rendilhado nas janelas, cúpulas em bulbo de muitas cores, muralha do Kremlin com ameias
// em cauda de andorinha, torres de telhado em tenda e bétulas.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { barrel, brazier, DARK, GOLD, log, sack, WOOD, type Ctx, type Style } from "./kit";
import { along, around, corners, finial, onion, ridge, standard, THATCH } from "./parts";
import { civic } from "./plans";

const LOG: Rgb = [0.34, 0.2, 0.1];
const LACE: Rgb = [0.88, 0.86, 0.78];
const GLASS: Rgb = [0.16, 0.22, 0.28];
const DOMES: Rgb[] = [[0.06, 0.28, 0.46], [0.1, 0.38, 0.2], [0.66, 0.14, 0.09], [0.76, 0.52, 0.1], [0.36, 0.12, 0.32]];

function birch(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0.3, () => {
    b.beam([0, 0, 0], [0.03, 0.62, 0], 0.05, [0.84, 0.83, 0.78]);
    for (let i = 0; i < 5; i++) b.box(0.004 + i * 0.006, 0.08 + i * 0.11, 0.022, 0.034, 0.014, 0.012, DARK);
    for (const [px, py, pz, r] of [[0.02, 0.72, 0, 0.18], [-0.09, 0.56, 0.05, 0.13], [0.13, 0.6, -0.04, 0.13], [0.03, 0.92, 0.01, 0.12]]) b.addFacetedCrown(v3(px, py, pz), r, r * 0.95, px * 9, [0.24 + py * 0.1, 0.36, 0.06]);
  }, scale);
}

const column: Style["column"] = ({ b, m, age }, x, y, z, h, r) => {
  // Coluna bojuda dos terems, com anéis
  b.box(x, y, z, r * 2.8, h * 0.08, r * 2.8, m.stone);
  b.lathe(x, y + h * 0.08, z, [[r * 0.9, 0], [r * 1.5, h * 0.2], [r * 0.8, h * 0.42], [r * 1.4, h * 0.62], [r * 0.9, h * 0.82]], m.column, 8);
  b.cylinder(x, y + h * 0.46, z, r * 1.3, h * 0.05, age ? m.paint : m.trim, 8);
  b.box(x, y + h * 0.9, z, r * 2.8, h * 0.1, r * 2.8, m.trim);
};

/** Parede de troncos deitados, com as pontas cruzadas nos cantos. */
function logs(b: Ctx["b"], w: number, d: number, h: number, color: Rgb): void {
  const rows = Math.max(3, Math.round(h / 0.07));
  b.box(0, 0, 0, w - 0.02, h, d - 0.02, tint(color, 0.7));
  for (let i = 0; i < rows; i++) {
    const y = ((i + 0.5) * h) / rows;
    const t = tint(color, i % 2 ? 1.15 : 0.92);
    b.beam([-w / 2 - 0.05, y, d / 2], [w / 2 + 0.05, y, d / 2], 0.062, t);
    b.beam([w / 2, y, -d / 2 - 0.05], [w / 2, y, d / 2 + 0.05], 0.062, tint(t, 0.95));
  }
}

/** Janela de moldura rendilhada, sobre uma face +Z. */
function nalichnik({ b, primary }: Ctx, x: number, y: number, w: number, h: number): void {
  b.box(x, y, 0.03, w * 1.7, h, 0.02, LACE);
  b.box(x, y + h * 0.12, 0.036, w, h * 0.7, 0.02, GLASS);
  b.box(x, y + h * 0.44, 0.042, w, 0.01, 0.016, LACE);
  b.plate([[-w, 0], [w, 0], [w * 0.5, h * 0.24], [0, h * 0.4], [-w * 0.5, h * 0.24]], x, y + h, 0.044, 0.02, LACE);
  b.box(x, y + h * 1.06, 0.05, w * 0.4, h * 0.12, 0.01, primary);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  const tall = h * 0.68;
  b.masonry(0, 0, 0, w + 0.02, h * 0.1, d + 0.02, m.stone);
  b.at(0, h * 0.1, 0, 0, () => {
    logs(b, w, d, tall, m.wall);
    b.faces(w, d, (length, front) => {
      const count = Math.max(1, Math.round(length / 0.27));
      b.spread(count, length * (1 - 1 / count), (x) => {
        if (front && Math.abs(x) < 0.1) b.opening(0, 0, 0.026, 0.13, tall * 0.72, tint(WOOD, 1.4), age ? LACE : m.trim, 0.02);
        else if (age) nalichnik(c, x, tall * 0.34, 0.07, tall * 0.34);
        else b.box(x, tall * 0.4, 0.03, 0.08, tall * 0.2, 0.014, DARK);
      });
    });
    const roofH = Math.min(w, d) * 0.72;
    ridge(b, tall, w + 0.2, d + 0.2, roofH, m.roof, { spacing: 0.08, front: m.wall, trim: age ? LACE : tint(LOG, 1.5), rim: 0.04 });
    // Cavalinho de madeira na cumeeira
    along(b, w + 0.2, d + 0.2, (long) => {
      b.beam([long / 2 - 0.02, tall + roofH, 0], [long / 2 + 0.08, tall + roofH + 0.12, 0], 0.045, m.trim);
      b.beam([long / 2 + 0.07, tall + roofH + 0.12, 0], [long / 2 + 0.14, tall + roofH + 0.08, 0], 0.035, m.trim);
      if (age) b.masonry(-long * 0.24, tall + roofH * 0.4, 0, 0.09, roofH * 0.8, 0.09, m.stone, { course: 0.05, block: 0.05 });
    });
  });
}

const house = dressed("russia", bareHouse);

/** Tambor com uma cúpula em bulbo; `k` escolhe a cor e o desenho. */
function dome({ b, m, age }: Ctx, x: number, y: number, z: number, r: number, h: number, k: number): void {
  b.cylinder(x, y, z, r * 0.86, h, m.wall, 12);
  for (const a of [0.2, 0.9, 1.6]) b.box(x + Math.cos(a) * r * 0.86, y + h * 0.2, z + Math.sin(a) * r * 0.86, r * 0.16, h * 0.56, r * 0.16, DARK);
  b.cylinder(x, y + h, z, r, h * 0.1, m.trim, 12);
  const color = age < 2 ? (k % 2 ? tint(GOLD, 0.9) : m.roof) : DOMES[k % DOMES.length];
  const stripe = DOMES[(k + 3) % DOMES.length];
  onion(b, x, y + h * 1.08, z, r * 1.16, r * 2.3, color);
  if (age >= 2) for (let i = 0; i < 8; i++) {
    // Gomos torcidos de outra cor
    const [a, q] = [(i / 8) * Math.PI * 2, (i / 8) * Math.PI * 2 + 0.6];
    b.beam([x + Math.cos(a) * r * 1.2, y + h * 1.08 + r * 0.5, z + Math.sin(a) * r * 1.2], [x + Math.cos(q) * r * 0.76, y + h * 1.08 + r * 1.6, z + Math.sin(q) * r * 0.76], r * 0.16, stripe);
  }
  b.box(x, y + h * 1.08 + r * 2.9, z, 0.014, 0.12, 0.014, GOLD);
  b.box(x, y + h * 1.08 + r * 2.9 + 0.06, z, 0.07, 0.014, 0.014, GOLD);
}

/** Arcos kokoshnik em fileiras, encolhendo para cima. */
function kokoshniki({ b, m, primary }: Ctx, y: number, w: number, rows: number, step: number): number {
  for (let i = 0; i < rows; i++) {
    const s = w * (1 - i * 0.2);
    b.box(0, y + i * step, 0, s, step, s, m.wall);
    b.at(0, y + i * step, 0, 0, () => b.faces(s, s, (length) => b.spread(3, length * 0.66, (x) => b.arch(x, 0, 0.004, length * 0.24, step * 1.2, i % 2 ? primary : m.paint, m.trim, 0.016))));
  }
  return y + rows * step;
}

function turret(c: Ctx, h: number, r: number): void {
  // Torre do Kremlin: corpo quadrado, andar menor e tenda verde com a estrela
  const { b, m, age, primary } = c;
  if (age === 0) {
    logs(b, r * 2, r * 2, h * 0.7, LOG);
    b.at(0, h * 0.7, 0, 0, () => logs(b, r * 2.4, r * 2.4, h * 0.16, LOG));
    b.hip(0, h * 0.88, 0, r * 2.9, r * 2.9, r * 2.4, m.roof, 0.07);
    return;
  }
  b.masonry(0, 0, 0, r * 2.2, h * 0.6, r * 2.2, m.paint, { inset: 0.012, course: 0.06, block: 0.11 });
  b.faces(r * 2.18, r * 2.18, (length) => {
    b.arch(0, h * 0.24, 0, r * 0.42, h * 0.16, DARK, m.trim, 0.014);
    b.box(0, h * 0.5, 0.004, length + 0.03, h * 0.028, 0.026, m.trim);
  });
  corners(r * 2, r * 2, (x, z) => b.lathe(x, h * 0.6, z, [[r * 0.2, 0], [0, r * 0.7]], m.trim, 5));
  b.masonry(0, h * 0.6, 0, r * 1.5, h * 0.18, r * 1.5, m.paint, { course: 0.05, block: 0.1 });
  b.at(0, h * 0.6, 0, 0, () => b.faces(r * 1.5, r * 1.5, () => b.arch(0, h * 0.02, 0, r * 0.6, h * 0.13, DARK, m.trim, 0.014)));
  b.box(0, h * 0.78, 0, r * 1.7, h * 0.03, r * 1.7, primary);
  b.lathe(0, h * 0.81, 0, [[r * 1.12, 0], [r * 0.3, h * 0.24], [r * 0.24, h * 0.3], [0, h * 0.4]], m.roof, 8, 0.84);
  b.at(0, h * 1.24, 0, 0.4, () => around(b, 5, () => b.beam([0, 0, 0], [0, 0.0, 0.055], 0.02, GOLD)));
  b.addFacetedCrown(v3(0, h * 1.23, 0), 0.03, 0.04, 0, GOLD);
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m, age } = c;
  if (age === 0) {
    // Paliçada de troncos
    b.spread(Math.round(length / 0.085), length - 0.08, (x, i) => {
      b.cylinder(x, 0, 0, 0.042, h * 0.9, tint(LOG, i % 2 ? 1.2 : 0.95), 6);
      b.lathe(x, h * 0.9, 0, [[0.042, 0], [0, 0.07]], tint(LOG, 1.6), 6);
    });
    return;
  }
  b.masonry(0, 0, 0, length, h * 0.82, 0.15, m.paint, { course: 0.06, block: 0.12 });
  b.box(0, h * 0.7, 0, length, 0.026, 0.18, m.trim);
  b.spread(Math.max(3, Math.round(length / 0.13)), length - 0.09, (x) => {
    b.box(x, h * 0.82, 0.02, 0.08, h * 0.12, 0.09, m.paint);
    for (const s of [-1, 1]) b.beam([x + s * 0.014, h * 0.93, 0.02], [x + s * 0.034, h * 1.04, 0.02], 0.036, m.trim);
  });
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w * 0.74, h * 0.6, 0.28, c.age ? m.paint : m.stone, { course: 0.06, block: 0.12 });
  b.arch(0, 0, 0.142, w * 0.3, h * 0.46, DARK, m.trim, 0.04);
  for (const s of [-1, 1]) b.box(s * w * 0.28, h * 0.12, 0.142, w * 0.09, h * 0.3, 0.016, primary);
  b.box(0, h * 0.58, 0, w * 0.8, 0.04, 0.34, m.trim);
  b.at(0, h * 0.6, 0, 0, () => turret(c, h * 0.74, w * 0.17));
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // São Jorge e a lança, em ouro
  const { b, accent } = c;
  b.beam([-0.08, -0.06, 0], [0.05, -0.02, 0], 0.06, accent);
  b.beam([0.05, -0.02, 0], [0.1, 0.06, 0], 0.04, accent);
  for (const px of [-0.08, 0.03]) b.beam([px, -0.05, 0], [px + 0.02, -0.13, 0], 0.024, accent);
  b.beam([-0.02, 0, 0.004], [-0.02, 0.09, 0.004], 0.045, accent);
  b.beam([-0.06, 0.12, 0.006], [0.11, -0.15, 0.006], 0.014, GOLD);
}, { tall: 0.42, tails: true });

/** O sino do czar, com o pedaço que caiu dele. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0, () => {
  const bronze: Rgb = [0.3, 0.3, 0.2];
  b.cylinder(0, 0, 0, 0.27, 0.09, m.stone, 8);
  b.lathe(0, 0.09, 0, [[0.23, 0], [0.22, 0.06], [0.16, 0.18], [0.14, 0.32], [0.08, 0.39], [0.03, 0.4]], bronze, 14, 0.88);
  b.cylinder(0, 0.2, 0, 0.18, 0.025, GOLD, 14, 0.176);
  b.beam([0, 0.46, 0], [0, 0.6, 0], 0.03, GOLD);
  b.addFacetedCrown(v3(0, 0.51, 0), 0.05, 0.05, 0, GOLD);
  b.box(0, 0.56, 0, 0.1, 0.02, 0.02, GOLD);
  b.beam([0.2, 0.05, 0.2], [0.26, 0.2, 0.14], 0.07, bronze);
}, scale);

/** Terem: porão de pedra, salão de troncos com escada coberta e um torreão em bulbo. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, -d * 0.08, w * 0.9, h * 0.26, d * 0.74, m.stone, { vary: 0.24 });
  b.at(0, h * 0.24, -d * 0.08, 0, () => house(c, w * 0.88, d * 0.7, h * 0.78));
  b.at(-w * 0.28, h * 0.5, d * 0.06, 0, () => {
    logs(b, w * 0.24, w * 0.24, h * 0.7, m.wall);
    b.box(0, h * 0.7, 0, w * 0.3, 0.04, w * 0.3, m.trim);
    onion(b, 0, h * 0.74, 0, w * 0.13, w * 0.3, c.age >= 2 ? DOMES[1] : m.roof);
  });
  // Escada coberta
  b.at(w * 0.16, 0, d * 0.28, 0, () => {
    b.steps(0, 0, 0, w * 0.2, h * 0.3, d * 0.24, 4, m.trim);
    for (const s of [-1, 1]) for (const z of [0.02, d * 0.22]) column(c, s * w * 0.12, 0, z, h * 0.62, 0.028);
    b.box(0, h * 0.61, d * 0.12, w * 0.3, 0.03, d * 0.28, primary);
    b.gable(0, h * 0.64, d * 0.12, w * 0.32, d * 0.3, h * 0.24, m.roof, { front: LACE, trim: LACE, spacing: 0.07, rim: 0.03 });
  });
}

export const russia: Style = civic({
  palettes: [
    { wall: LOG, stone: [0.34, 0.33, 0.31], trim: [0.5, 0.33, 0.16], column: [0.4, 0.25, 0.12], roof: THATCH, paint: [0.46, 0.13, 0.07] },
    { wall: [0.4, 0.23, 0.11], stone: [0.44, 0.42, 0.39], trim: [0.76, 0.7, 0.58], column: [0.46, 0.27, 0.13], roof: [0.25, 0.17, 0.12], paint: [0.62, 0.56, 0.46] },
    { wall: [0.46, 0.25, 0.12], stone: [0.48, 0.46, 0.44], trim: LACE, column: [0.72, 0.66, 0.54], roof: [0.08, 0.26, 0.19], paint: [0.48, 0.11, 0.06] },
    { wall: [0.5, 0.3, 0.16], stone: [0.52, 0.5, 0.48], trim: [0.93, 0.92, 0.87], column: [0.88, 0.85, 0.78], roof: [0.07, 0.29, 0.22], paint: [0.52, 0.1, 0.06] },
  ],
  crop: "wheat",
  house, hall, wall, flag, monument, column, turret, gate,
  tree: ({ b }, x, z, scale) => birch(b, x, z, scale),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => b.cylinder(x, 0, z, 0.038, h, m.wall, 7));
    b.box(0, h - 0.04, 0, w, 0.05, d, primary);
    ridge(b, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.56, m.roof, { spacing: 0.08, front: m.wall, trim: m.trim });
  },
  shrine(c) {
    // Como São Basílio: a tenda no meio e oito capelas em volta, cada bulbo de um jeito
    const { b, m, primary } = c;
    const brick = { ...c, m: { ...m, wall: c.age >= 2 ? m.paint : m.trim } };
    b.masonry(0, 0, 0, 1.3, 0.24, 1.3, brick.m.wall, { course: 0.05, block: 0.1 });
    b.faces(1.3, 1.3, (length) => b.spread(5, length * 0.76, (x) => b.arch(x, 0, 0.004, 0.14, 0.19, x ? DARK : primary, m.trim, 0.022)));
    b.box(0, 0.24, 0, 1.36, 0.04, 1.36, m.trim);
    b.at(0, 0.28, 0, 0, () => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const far = i % 2 ? 0.6 : 0.46;
        const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
        dome(brick, x, 0, z, i % 2 ? 0.115 : 0.135, i % 2 ? 0.2 : 0.36, i);
      }
      const y = kokoshniki(brick, 0, 0.46, 3, 0.13);
      b.lathe(0, y, 0, [[0.17, 0], [0.17, 0.1], [0.05, 0.5]], brick.m.wall, 8, 0.86);
      dome(brick, 0, y + 0.48, 0, 0.06, 0.06, 3);
    });
  },
  study(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 0.54, 0.5, 0.54, m.trim, { vary: 0.1 });
    b.faces(0.54, 0.54, () => b.spread(2, 0.24, (x) => b.arch(x, 0.1, 0.002, 0.1, 0.28, DARK, m.stone, 0.018)));
    const y = kokoshniki(c, 0.5, 0.46, 2, 0.12);
    dome(c, 0, y, 0, 0.16, 0.2, 0);
  },
  plaza(c) {
    const { b, m } = c;
    monument(c, 0.52, 0.56, 1.05);
    // Poço de roldana, lenha empilhada e o trenó
    b.at(-0.34, 0, 0.6, 0.2, () => {
      logs(b, 0.24, 0.24, 0.17, LOG);
      for (const s of [-1, 1]) b.box(s * 0.13, 0, 0, 0.03, 0.42, 0.03, WOOD);
      b.beam([-0.15, 0.32, 0], [0.18, 0.32, 0], 0.04, tint(WOOD, 1.6));
      b.gable(0, 0.4, 0, 0.36, 0.34, 0.15, m.roof, { front: LACE, trim: LACE, spacing: 0.06, rim: 0.02 });
    });
    for (const [x, y] of [[0.86, 0], [0.98, 0], [0.92, 0.09]]) b.at(x, y, 0.4, QUARTER, () => log(b, 0, 0, 0, 0.3, 0.05));
    b.at(-0.76, 0.03, 0.94, 0.4, () => {
      for (const s of [-1, 1]) {
        b.beam([-0.2, 0.01, s * 0.08], [0.2, 0.01, s * 0.08], 0.024, WOOD);
        b.beam([0.2, 0.01, s * 0.08], [0.28, 0.12, s * 0.08], 0.024, WOOD);
      }
      b.box(0, 0.06, 0, 0.36, 0.03, 0.18, c.primary);
      sack(b, -0.06, 0.09, 0, 0.06);
    });
    barrel(b, 0.12, 0, 0.9, 0.18);
  },
  royal(c) {
    // Catedral branca de cinco cúpulas douradas entre as alas do palácio, sobre galeria de arcos
    const { b, m, primary } = c;
    const white = { ...c, age: 1, m: { ...m, wall: LACE, trim: tint(LACE, 1.06) } };
    for (const s of [-1, 1]) b.at(s * 1.02, 0, -0.04, 0, () => {
      b.masonry(0, 0, 0, 0.94, 0.86, 0.92, m.paint, { course: 0.06, block: 0.12 });
      for (const y of [0.06, 0.46]) b.at(0, y, 0, 0, () => b.faces(0.94, 0.92, (length) => b.spread(4, length * 0.74, (x) => b.arch(x, 0.03, 0.002, 0.1, 0.26, GLASS, m.trim, 0.022))));
      b.box(0, 0.42, 0, 0.98, 0.035, 0.96, m.trim);
      b.box(0, 0.85, 0, 1.0, 0.04, 0.98, primary);
      b.hip(0, 0.89, 0, 1.04, 1.02, 0.52, m.roof, 0.07);
      finial(b, 0, 1.38, 0, 0.18);
    });
    b.masonry(0, 0, 0, 1.14, 0.94, 1.2, LACE, { vary: 0.06 });
    b.faces(1.14, 1.2, (length) => {
      b.spread(3, length * 0.66, (x) => {
        b.box(x, 0.16, 0.004, length * 0.29, 0.6, 0.012, tint(LACE, 0.93));
        b.arch(x, 0.3, 0.008, 0.075, 0.34, GLASS, GOLD, 0.014);
        b.arch(x, 0.72, 0.002, length * 0.28, 0.2, m.paint, tint(LACE, 0.86), 0.02);
      });
      b.arch(0, 0, 0.012, 0.18, 0.28, DARK, GOLD, 0.03);
    });
    b.box(0, 0.94, 0, 1.18, 0.04, 1.24, m.roof);
    corners(0.66, 0.7, (x, z) => dome(white, x, 0.96, z, 0.14, 0.24, 1));
    dome(white, 0, 0.96, 0, 0.23, 0.36, 1);
  },
  court(c, side) {
    const { b } = c;
    house(c, 0.62, 0.62, 0.52);
    birch(b, side * 0.34, 0.5, 0.7);
    birch(b, side * -0.2, -0.54, 0.6);
    brazier(b, side * -0.4, 0, 0.44, 0.24);
  },
});
