// Brasil: casario colonial caiado com molduras coloridas e telha de barro, igreja barroca de duas torres, fortes com
// guaritas, o paço neoclássico de arcadas, chafarizes, palmeiras-imperiais e ipês-amarelos.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { barrel, bush, DARK, GOLD, palm, roundTree, sack, WATER, WOOD, type Ctx, type Style } from "./kit";
import { corners, finial, pool, ridge, standard, THATCH } from "./parts";
import { civic } from "./plans";

const LIMEWASH: Rgb = [0.92, 0.89, 0.8];
const IPE: Rgb = [0.92, 0.62, 0.04];
const FRAMES: Rgb[] = [[0.08, 0.26, 0.5], [0.76, 0.48, 0.08], [0.08, 0.36, 0.24], [0.56, 0.14, 0.1]];
const SOAPSTONE: Rgb = [0.4, 0.44, 0.42];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 3, h * 0.08, r * 3, m.stone);
  b.cylinder(x, y + h * 0.08, z, r * 1.1, h * 0.8, m.column, 10, r * 0.92);
  b.box(x, y + h * 0.88, z, r * 2.6, h * 0.12, r * 2.6, m.trim);
};

/** Janela ou porta de verga curva, com folhas pintadas, sobre uma face +Z. */
function sash(b: Ctx["b"], x: number, y: number, w: number, h: number, frame: Rgb, leaf: Rgb): void {
  b.plate([[-w * 0.72, 0], [w * 0.72, 0], [w * 0.72, h * 0.94], [0, h * 1.12], [-w * 0.72, h * 0.94]], x, y, 0.022, 0.03, frame);
  b.plate([[-w * 0.5, h * 0.04], [w * 0.5, h * 0.04], [w * 0.5, h * 0.86], [0, h * 0.98], [-w * 0.5, h * 0.86]], x, y, 0.03, 0.01, leaf);
  b.box(x, y + h * 0.04, 0.034, 0.008, h * 0.84, 0.008, frame);
}

function tiles({ b, m, age }: Ctx, y: number, w: number, d: number, h: number): void {
  // Beiral de cachorros sob a telha capa e canal
  b.box(0, y - 0.03, 0, w - 0.06, 0.04, d - 0.06, age ? LIMEWASH : m.trim);
  b.hip(0, y, 0, w, d, h, m.roof, 0.06);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const frame = FRAMES[Math.round(w * 31 + d * 17) % 4];
  if (age === 0) {
    // Casa de taipa com teto de sapê e varanda
    b.masonry(0, 0, 0, w, h * 0.6, d, m.wall, { vary: 0.14, course: 0.14, block: 0.3 });
    b.faces(w, d, (length, front) => {
      if (front) b.opening(0, 0, 0, 0.14, h * 0.46, DARK, tint(WOOD, 1.5));
      b.spread(Math.max(3, Math.round(length / 0.18)), length - 0.04, (x) => b.box(x, 0, 0.004, 0.026, h * 0.6, 0.018, tint(WOOD, 1.2)));
    });
    ridge(b, h * 0.58, w + 0.26, d + 0.26, Math.min(w, d) * 0.7, THATCH, { spacing: 0.07, front: tint(THATCH, 0.8), trim: tint(WOOD, 1.5) });
    return;
  }
  b.masonry(0, 0, 0, w + 0.02, h * 0.1, d + 0.02, m.stone);
  b.box(0, h * 0.08, 0, w, h * 0.72, d, m.wall);
  corners(w, d, (x, z) => b.box(x, h * 0.1, z, 0.05, h * 0.7, 0.05, frame));
  const storeys = h > 0.7 ? 2 : 1;
  const step = (h * 0.68) / storeys;
  b.faces(w, d, (length, front) => {
    const count = Math.max(1, Math.round(length / 0.2));
    for (let s = 0; s < storeys; s++) {
      b.spread(count, length * (1 - 1 / count), (x, i) => {
        const door = !s && front && (i === count >> 1);
        sash(b, x, h * 0.1 + s * step + (door ? 0 : step * 0.26), 0.07, step * (door ? 0.8 : 0.52), frame, door ? tint(frame, 0.7) : primary);
      });
      if (s) {
        // Sacada de ferro
        b.box(0, h * 0.1 + step, 0.05, length * 0.9, 0.02, 0.09, m.stone);
        b.spread(Math.round(length / 0.05), length * 0.88, (x) => b.box(x, h * 0.1 + step + 0.02, 0.09, 0.008, step * 0.24, 0.008, DARK));
        b.box(0, h * 0.1 + step * 1.26, 0.09, length * 0.9, 0.012, 0.014, DARK);
      }
    }
  });
  tiles(c, h * 0.82, w + 0.16, d + 0.16, Math.min(w, d) * 0.44);
}

const house = dressed("brasil", bareHouse);

function turret(c: Ctx, h: number, r: number): void {
  // Baluarte com a guarita de cúpula
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.3, h * 0.62, r * 2.3, m.stone, { inset: r * 0.16, vary: 0.26 });
  b.box(0, h * 0.6, 0, r * 2.2, h * 0.04, r * 2.2, m.trim);
  b.lathe(0, h * 0.52, 0, [[r * 0.4, 0], [r * 0.96, h * 0.12], [r * 0.96, h * 0.32]], LIMEWASH, 12);
  for (const a of [0.1, 0.8, 1.5]) b.box(Math.cos(a) * r * 0.94, h * 0.68, Math.sin(a) * r * 0.94, r * 0.22, h * 0.11, r * 0.22, DARK);
  b.cylinder(0, h * 0.83, 0, r * 1.08, h * 0.035, primary, 12);
  b.dome(0, h * 0.86, 0, r * 0.98, h * 0.16, LIMEWASH, 12);
  finial(b, 0, h * 1.0, 0, 0.13);
}

function wall({ b, m, primary }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h * 0.34, 0.17, m.stone, { inset: 0.01, vary: 0.3 });
  b.box(0, h * 0.32, 0, length, h * 0.5, 0.13, m.wall);
  b.box(0, h * 0.8, 0, length, 0.03, 0.17, primary);
  b.at(0, h * 0.8 + 0.03, 0, QUARTER, () => b.gable(0, 0, 0, 0.2, length, 0.06, m.roof, { spacing: 0.055, rim: 0.012 }));
}

/** Frontão de volutas barrocas, voltado para +Z. */
function gablet({ b, m }: Ctx, y: number, w: number, h: number, frame: Rgb): void {
  const line: [number, number][] = [[-0.5, 0], [0.5, 0], [0.44, 0.24], [0.28, 0.34], [0.2, 0.66], [0, 1], [-0.2, 0.66], [-0.28, 0.34], [-0.44, 0.24]];
  b.plate(line.map(([x, t]): [number, number] => [x * w * 1.08, t * h * 1.08]), 0, y, 0.03, 0.08, frame);
  b.plate(line.map(([x, t]): [number, number] => [x * w * 0.9, t * h * 0.88]), 0, y + 0.01, 0.038, 0.02, m.wall);
  b.plate(Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos(i * 0.698) * h * 0.16, Math.sin(i * 0.698) * h * 0.16]), 0, y + h * 0.42, 0.05, 0.02, frame);
  for (const s of [-1, 1]) b.lathe(s * w * 0.46, y + h * 0.24, 0, [[0.026, 0], [0.014, 0.05], [0.03, 0.08], [0, 0.13]], SOAPSTONE, 6);
  b.box(0, y + h * 1.06, 0, 0.018, 0.13, 0.018, GOLD);
  b.box(0, y + h * 1.06 + 0.07, 0, 0.08, 0.018, 0.018, GOLD);
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w * 0.66, h * 0.7, 0.26, m.wall, { vary: 0.04 });
  for (const s of [-1, 1]) b.box(s * w * 0.3, 0, 0.02, w * 0.08, h * 0.72, 0.26, SOAPSTONE);
  b.arch(0, 0, 0.134, w * 0.3, h * 0.52, DARK, SOAPSTONE, 0.04);
  b.box(0, h * 0.7, 0, w * 0.74, 0.045, 0.32, primary);
  b.at(0, 0, 0.06, 0, () => gablet(c, h * 0.74, w * 0.6, h * 0.34, SOAPSTONE));
  for (const s of [-1, 1]) b.at(s * w * 0.42, 0, 0, 0, () => turret(c, h * 0.8, w * 0.11));
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Losango com a esfera e a faixa
  const { b, accent } = c;
  b.plate([[-0.17, 0], [0, -0.11], [0.17, 0], [0, 0.11]], 0, 0, -0.002, 0.012, accent);
  b.plate(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * 0.06, Math.sin(i * 0.5236) * 0.06]), 0, 0, 0.006, 0.01, [0.03, 0.09, 0.36]);
  b.beam([-0.05, 0.016, 0.01], [0.055, -0.012, 0.01], 0.015, LIMEWASH);
}, { w: 0.4, tall: 0.3 });

/** Chafariz de pedra-sabão, com a carranca e o tanque. */
const monument: Style["monument"] = ({ b, primary }, x, z, scale) => b.at(x, 0, z, 0.1, () => {
  b.box(0, 0, 0.06, 0.42, 0.11, 0.26, SOAPSTONE);
  b.box(0, 0.09, 0.08, 0.34, 0.03, 0.16, WATER);
  b.box(0, 0, -0.06, 0.4, 0.4, 0.08, LIMEWASH);
  for (const s of [-1, 1]) {
    b.box(s * 0.18, 0, -0.05, 0.05, 0.44, 0.1, SOAPSTONE);
    b.lathe(s * 0.18, 0.44, -0.05, [[0.03, 0], [0.014, 0.05], [0.028, 0.08], [0, 0.13]], SOAPSTONE, 6);
  }
  b.plate([[-0.2, 0], [0.2, 0], [0.12, 0.1], [0, 0.18], [-0.12, 0.1]], 0, 0.4, -0.01, 0.07, SOAPSTONE);
  b.box(0, 0.24, -0.012, 0.09, 0.09, 0.03, SOAPSTONE);
  b.beam([0, 0.26, 0.01], [0, 0.12, 0.07], 0.018, [0.6, 0.8, 0.86]);
  b.box(0, 0.35, -0.014, 0.24, 0.024, 0.016, primary);
}, scale);

/** Casa de câmara: dois andares, escadaria, sacadas e a torre do sino. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  b.at(0, 0, -d * 0.06, 0, () => house(c, w * 0.9, d * 0.72, h));
  if (age === 0) return;
  b.at(0, 0, d * 0.3, 0, () => {
    b.box(0, 0, 0, w * 0.26, h * 0.86, 0.1, SOAPSTONE);
    b.box(0, 0, 0.012, w * 0.2, h * 0.84, 0.1, m.wall);
    sash(b, 0, 0, w * 0.08, h * 0.4, SOAPSTONE, primary);
    b.at(0, 0, 0.034, 0, () => {
      sash(b, 0, 0.02, w * 0.075, h * 0.34, SOAPSTONE, primary);
      sash(b, 0, h * 0.46, w * 0.07, h * 0.28, SOAPSTONE, primary);
    });
    gablet(c, h * 0.86, w * 0.3, h * 0.28, SOAPSTONE);
    b.steps(0, 0, 0.06, w * 0.24, 0.06, 0.12, 2, m.stone);
  });
  b.at(0, h * 0.94, -d * 0.1, 0, () => {
    b.box(0, 0, 0, w * 0.15, h * 0.56, w * 0.15, m.wall);
    b.faces(w * 0.15, w * 0.15, () => b.arch(0, h * 0.26, 0.002, w * 0.07, h * 0.24, DARK, SOAPSTONE, 0.016));
    b.box(0, h * 0.55, 0, w * 0.18, 0.03, w * 0.18, SOAPSTONE);
    b.lathe(0, h * 0.58, 0, [[w * 0.09, 0], [w * 0.08, h * 0.1], [w * 0.03, h * 0.18], [0, h * 0.24]], m.roof, 8, 0.88);
    finial(b, 0, h * 0.8, 0, 0.1);
  });
}

export const brasil: Style = civic({
  palettes: [
    { wall: [0.6, 0.4, 0.23], stone: [0.42, 0.36, 0.28], trim: [0.64, 0.46, 0.27], column: [0.3, 0.17, 0.08], roof: THATCH, paint: [0.5, 0.18, 0.08] },
    { wall: [0.88, 0.82, 0.68], stone: [0.46, 0.42, 0.36], trim: [0.7, 0.6, 0.44], column: [0.76, 0.68, 0.52], roof: [0.56, 0.24, 0.11], paint: [0.1, 0.26, 0.46] },
    { wall: LIMEWASH, stone: [0.48, 0.45, 0.4], trim: [0.72, 0.66, 0.54], column: [0.8, 0.74, 0.62], roof: [0.6, 0.25, 0.11], paint: [0.09, 0.26, 0.5] },
    { wall: [0.94, 0.84, 0.56], stone: [0.54, 0.52, 0.48], trim: [0.93, 0.91, 0.84], column: [0.93, 0.91, 0.84], roof: [0.58, 0.24, 0.11], paint: [0.08, 0.28, 0.52] },
  ],
  crop: "maize",
  house, hall, wall, flag, monument, column, turret, gate,
  floor: [0.7, 0.62, 0.48],
  tree: ({ b }, x, z, scale) => (Math.round(x * 10 + z * 7) % 2 ? roundTree(b, x, z, scale * 1.1, IPE) : palm(b, x, z, scale * 1.15, 0.03)),
  shed(c, w, d, h) {
    const { b, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.032));
    b.box(0, h - 0.05, 0, w - 0.02, 0.05, d - 0.02, primary);
    tiles(c, h + 0.02, w + 0.14, d + 0.14, Math.min(w, d) * 0.4);
  },
  shrine(c) {
    // São Francisco de Assis: nave clara, portada de pedra-sabão e torres redondas
    const { b, m, age, primary } = c;
    b.at(0, 0, -0.08, 0, () => {
      b.box(0, 0, -0.1, 0.74, 0.66, 1.0, m.wall);
      b.box(0, 0.62, -0.1, 0.8, 0.05, 1.06, SOAPSTONE);
      b.gable(0, 0.67, -0.1, 0.86, 1.1, 0.3, m.roof, { front: m.wall, trim: SOAPSTONE, spacing: 0.06, rim: 0.03 });
      b.at(0.37, 0, -0.1, QUARTER, () => b.spread(4, 0.74, (x) => sash(b, x, 0.26, 0.09, 0.24, SOAPSTONE, [0.14, 0.24, 0.36])));
      b.at(-0.0, 0, -0.68, 0, () => {
        b.box(0, 0, 0, 0.5, 0.46, 0.24, m.wall);
        b.hip(0, 0.46, 0, 0.6, 0.34, 0.16, m.roof, 0.06);
      });
      b.at(0, 0, 0.42, 0, () => {
        b.box(0, 0, 0, 0.66, 0.74, 0.1, m.wall);
        b.at(0, 0, 0.05, 0, () => {
          b.box(0, 0, 0.004, 0.26, 0.46, 0.03, SOAPSTONE);
          sash(b, 0, 0, 0.16, 0.34, tint(SOAPSTONE, 1.2), primary);
          b.plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(i * 0.628) * 0.075, Math.sin(i * 0.628) * 0.075]), 0, 0.56, 0.02, 0.02, SOAPSTONE);
          for (const s of [-1, 1]) sash(b, s * 0.22, 0.4, 0.07, 0.18, SOAPSTONE, [0.14, 0.24, 0.36]);
          gablet(c, 0.72, 0.6, 0.36, SOAPSTONE);
        });
      });
      for (const s of [-1, 1]) b.at(s * 0.44, 0, 0.28, 0, () => {
        b.cylinder(0, 0, 0, 0.17, 0.94, m.wall, 14);
        for (const y of [0.44, 0.7, 0.93]) b.cylinder(0, y, 0, 0.185, 0.035, y > 0.9 ? primary : SOAPSTONE, 14);
        for (const a of [0.2, 0.9, 1.6]) b.box(Math.cos(a) * 0.16, 0.76, Math.sin(a) * 0.16, 0.05, 0.13, 0.05, DARK);
        b.lathe(0, 0.965, 0, [[0.18, 0], [0.17, 0.08], [0.09, 0.18], [0.06, 0.2], [0, 0.3]], age >= 2 ? SOAPSTONE : m.roof, 12, 0.9);
        finial(b, 0, 1.24, 0, 0.12);
      });
    });
  },
  study(c) {
    const { b, m, primary } = c;
    // Observatório de cúpula, como o Imperial
    b.masonry(0, 0, 0, 0.62, 0.14, 0.62, m.stone);
    b.cylinder(0, 0.14, 0, 0.27, 0.46, m.wall, 14);
    for (const a of [0.2, 0.8, 1.4]) b.box(Math.cos(a) * 0.26, 0.24, Math.sin(a) * 0.26, 0.07, 0.22, 0.07, DARK);
    b.cylinder(0, 0.6, 0, 0.3, 0.05, primary, 14);
    b.dome(0, 0.65, 0, 0.27, 0.27, SOAPSTONE, 14);
    b.beam([0.04, 0.78, 0.1], [0.2, 0.98, 0.34], 0.06, GOLD);
  },
  plaza(c) {
    const { b, primary, accent } = c;
    monument(c, 0.42, 0.52, 1.1);
    // Sacas de café, pau-brasil e canteiro
    for (const [x, z, y] of [[-0.5, 0.42, 0], [-0.38, 0.46, 0], [-0.44, 0.54, 0], [-0.44, 0.47, 0.1]]) sack(b, x, y, z, 0.065, [0.62, 0.48, 0.28]);
    b.box(-0.04, 0, 0.92, 0.5, 0.05, 0.2, SOAPSTONE);
    b.spread(6, 0.38, (x, i) => bush(b, x - 0.04, 0.05, 0.92, 0.05, i % 2 ? accent : primary));
    for (const [y, n] of [[0, 3], [0.07, 2]]) for (let i = 0; i < n; i++) b.beam([0.86, y + 0.04, 0.34 + i * 0.08 + y / 2], [1.2, y + 0.04, 0.34 + i * 0.08 + y / 2], 0.065, [0.46, 0.13, 0.07]);
    barrel(b, 0.78, 0, 0.88, 0.17);
    palm(b, -0.82, 0.92, 0.95, 0.03);
  },
  royal(c) {
    // Paço de São Cristóvão: três andares de arcadas, torreões e o corpo central com o frontão
    const { b, m, primary, accent } = c;
    b.masonry(0, 0, 0, 2.7, 0.12, 1.5, m.stone);
    b.steps(0, 0, 0.75, 0.7, 0.12, 0.16, 3, m.trim);
    b.at(0, 0.12, -0.04, 0, () => {
      b.box(0, 0, 0, 2.4, 0.84, 1.1, m.wall);
      for (const [y, h] of [[0.02, 0.32], [0.46, 0.28]]) b.at(0, y, 0, 0, () => b.faces(2.4, 1.1, (length) => {
        const count = Math.round(length / 0.21);
        b.spread(count, length * (1 - 1 / count), (x) => b.arch(x, 0, 0.002, 0.11, h, y < 0.1 ? DARK : [0.16, 0.26, 0.36], m.trim, 0.024));
      }));
      b.box(0, 0.4, 0, 2.46, 0.035, 1.16, m.trim);
      b.box(0, 0.82, 0, 2.46, 0.05, 1.16, m.trim);
      b.at(0, 0.87, 0, 0, () => b.faces(2.42, 1.12, (length) => {
        b.spread(Math.round(length / 0.08), length - 0.04, (x) => b.lathe(x, 0, -0.02, [[0.012, 0], [0.022, 0.03], [0.012, 0.08]], m.trim, 5));
        b.box(0, 0.08, -0.02, length, 0.024, 0.04, m.trim);
        b.spread(Math.max(2, Math.round(length / 0.6)), length - 0.06, (x) => b.lathe(x, 0.1, -0.02, [[0.03, 0], [0.016, 0.05], [0.034, 0.09], [0, 0.15]], m.trim, 6));
      }));
      tiles(c, 0.9, 2.2, 0.94, 0.2);
      for (const s of [-1, 1]) b.at(s * 1.08, 0.84, 0.3, 0, () => {
        b.box(0, 0, 0, 0.46, 0.4, 0.46, m.wall);
        b.faces(0.46, 0.46, () => b.spread(2, 0.2, (x) => b.arch(x, 0.05, 0.002, 0.1, 0.26, [0.16, 0.26, 0.36], m.trim, 0.02)));
        b.box(0, 0.4, 0, 0.52, 0.04, 0.52, m.trim);
        b.hip(0, 0.44, 0, 0.52, 0.52, 0.2, m.roof, 0.06);
        finial(b, 0, 0.62, 0, 0.13);
      });
      // Pórtico com o frontão e a coroa
      b.at(0, 0, 0.56, 0, () => {
        b.box(0, 0, -0.02, 0.74, 0.98, 0.14, m.wall);
        b.arch(0, 0, 0.054, 0.2, 0.38, DARK, m.trim, 0.03);
        b.spread(4, 0.66, (x) => column(c, x, 0, 0.14, 0.86, 0.034));
        b.box(0, 0.86, 0.08, 0.8, 0.09, 0.26, m.trim);
        b.box(0, 0.885, 0.082, 0.806, 0.034, 0.262, primary);
        b.gable(0, 0.95, 0.08, 0.84, 0.3, 0.22, m.roof, { front: accent, trim: m.trim, spacing: 0.06, rim: 0.03 });
        b.lathe(0, 1.18, 0.1, [[0.07, 0], [0.09, 0.06], [0.05, 0.1], [0, 0.13]], GOLD, 8);
      });
    });
  },
  court(c, side) {
    const { b, m } = c;
    pool(b, 0, 0, 0.78, 0.6, m.trim);
    for (const [x, z] of [[-0.2, -0.1], [0.16, 0.12], [0.02, -0.16]]) b.cylinder(x, 0.072, z, 0.07, 0.01, [0.1, 0.36, 0.08], 9); // vitórias-régias
    b.addFacetedCrown(v3(0.16, 0.1, 0.12), 0.03, 0.03, 0, [0.9, 0.6, 0.7]);
    for (const z of [-0.48, 0, 0.48]) palm(b, side * 0.5, z, 1.0, 0.02);
    roundTree(b, side * -0.3, -0.5, 0.7, IPE);
  },
});
