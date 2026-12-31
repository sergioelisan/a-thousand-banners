// Inuítes: casas de pedra, turfa e costela de baleia, iglus, tendas de pele no verão, a grande casa de reunião, varais
// de peixe, inuksuit e, da Era da Pólvora em diante, as casas de madeira pintada da Groenlândia.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { brazier, DARK, GOLD, sack, WATER, WOOD, type Ctx, type Style } from "./kit";
import { around, corners, IVORY, ridge, standard } from "./parts";
import { civic } from "./plans";

const SNOW: Rgb = [0.84, 0.9, 0.95];
const TURF: Rgb = [0.24, 0.27, 0.12];
const HIDE: Rgb = [0.62, 0.48, 0.3];
const PAINTS: Rgb[] = [[0.58, 0.11, 0.08], [0.1, 0.28, 0.5], [0.12, 0.38, 0.24], [0.82, 0.56, 0.1]];
const bone = tint(IVORY, 1);

/** Costela de baleia fincada no chão, curvada para `dx`. */
function rib(b: Ctx["b"], x: number, z: number, h: number, dx: number, thick = 0.04): void {
  let last: [number, number, number] = [x, 0, z];
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const next: [number, number, number] = [x + dx * t * t, h * Math.sin(t * 1.45), z];
    b.beam(last, next, thick * (1.2 - 0.6 * t), bone);
    last = next;
  }
}

/** Salgueiro-anão e pedras com líquen: a vegetação da tundra. */
function willow(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0.4, () => {
    b.addFacetedCrown(v3(-0.1, 0.07, 0.03), 0.14, 0.1, 0.4, [0.4, 0.41, 0.4]);
    b.addFacetedCrown(v3(-0.12, 0.13, 0.02), 0.07, 0.04, 0.2, [0.6, 0.42, 0.12]);
    for (const [px, pz, r] of [[0.1, 0, 0.12], [0.02, 0.13, 0.09], [0.18, 0.1, 0.08]]) {
      b.beam([px, 0, pz], [px + 0.04, 0.16, pz], 0.022, WOOD);
      b.addFacetedCrown(v3(px + 0.03, 0.17, pz), r, 0.07, px * 9, [0.28, 0.33, 0.12]);
    }
    b.addFacetedCrown(v3(0.05, 0.03, -0.12), 0.09, 0.03, 1, [0.52, 0.16, 0.12]);
  }, scale);
}

const column: Style["column"] = ({ b, m, age }, x, y, z, h, r) => {
  // Osso de baleia ou mourão de madeira trazida pelo mar
  b.lathe(x, y, z, [[r * 1.8, 0], [r * 1.1, h * 0.12], [r, h * 0.8], [r * 1.7, h * 0.94], [r * 1.7, h]], age >= 3 ? m.trim : bone, 7);
};

/** Cúpula de blocos de neve, com o túnel de entrada voltado para +Z. */
function igloo(b: Ctx["b"], r: number, light = false): void {
  const rows = 5;
  const sides = 14;
  for (let i = 0; i < rows; i++) {
    const [a0, a1] = [(i / rows) * QUARTER, ((i + 1) / rows) * QUARTER];
    const [r0, r1, y0, y1] = [Math.cos(a0) * r, Math.max(0.01, Math.cos(a1) * r), Math.sin(a0) * r * 0.86, Math.sin(a1) * r * 0.86];
    for (let k = 0; k < sides; k++) {
      const [p, q] = [((k + (i % 2) / 2) / sides) * Math.PI * 2, ((k + 1 + (i % 2) / 2) / sides) * Math.PI * 2];
      // De perto, os blocos de neve não ficam todos no mesmo prumo
      const out = b.fine ? 1 + 0.022 * (((k * 3 + i * 5) % 4) / 3) : 1;
      const at = (a: number, rr: number, y: number) => v3(Math.cos(a) * rr * out, y * out, Math.sin(a) * rr * out);
      b.quad(at(q, r0, y0), at(p, r0, y0), at(p, r1, y1), at(q, r1, y1), tint(SNOW, 0.84 + 0.16 * ((k * 5 + i * 3) % 4) / 3));
    }
  }
  b.at(0, 0, r * 0.94, 0, () => {
    b.lathe(0, 0, 0, [[r * 0.4, 0], [r * 0.38, r * 0.24], [r * 0.2, r * 0.42], [0, r * 0.46]], tint(SNOW, 0.95), 10, 0.94);
    b.arch(0, 0, r * 0.36, r * 0.34, r * 0.34, light ? [0.9, 0.56, 0.2] : DARK, tint(SNOW, 0.9), 0.02);
  });
}

/** Tenda de pele sobre varas, com a barra de pedras. */
function tent({ b, primary }: Ctx, r: number, h: number): void {
  b.lathe(0, 0, 0, [[r, 0], [r * 0.5, h * 0.56], [r * 0.08, h]], HIDE, 9, 0.86);
  b.lathe(0, h * 0.24, 0, [[r * 0.8, 0], [r * 0.72, h * 0.09]], primary, 9);
  around(b, 5, () => b.beam([0, h * 0.92, 0.01], [0, h * 1.18, 0.06], 0.02, WOOD), 0.3);
  around(b, 9, () => b.addFacetedCrown(v3(0, 0.02, r * 1.04), 0.045, 0.035, 0, [0.42, 0.43, 0.43]));
  b.at(0, 0, r * 0.74, 0, () => b.plate([[-r * 0.2, 0], [r * 0.2, 0], [0, h * 0.5]], 0, 0, 0.06, 0.02, DARK));
}

/** Qarmaq: paredes de pedra, teto de turfa sobre costelas e a entrada baixa. */
function qarmaq(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w, h * 0.42, d, m.stone, { inset: 0.03, vary: 0.44, course: 0.075, block: 0.12 });
  const [rx, rz] = [w * 0.54, d * 0.54];
  b.loftY([[h * 0.4, rx, rz], [h * 0.58, rx * 0.94, rz * 0.94], [h * 0.76, rx * 0.66, rz * 0.66], [h * 0.86, rx * 0.2, rz * 0.2]], (row, k) => tint(row >= 3 ? SNOW : m.roof, k % 2 ? 0.88 : 1.08), 12);
  // Costelas aparentes
  b.faces(w, d, (length) => b.spread(Math.max(2, Math.round(length / 0.26)), length * 0.8, (x) => {
    b.beam([x, 0, 0.03], [x * 0.96, h * 0.5, 0.012], 0.036, bone);
    b.beam([x * 0.96, h * 0.5, 0.012], [x * 0.6, h * 0.84, -Math.min(w, d) * 0.3], 0.028, bone);
  }));
  // Tufos de capim na turfa e pedras que a seguram na borda
  if (b.fine) for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.addFacetedCrown(v3(Math.cos(a) * rx * 0.99, h * 0.45, Math.sin(a) * rz * 0.99), 0.036, 0.026, i, tint(m.stone, 1 + 0.3 * (i % 2)));
    for (const [t, y] of [[0.86, 0.66], [0.72, 0.75]]) b.beam([Math.cos(a + t) * rx * t, h * y, Math.sin(a + t) * rz * t], [Math.cos(a + t) * rx * (t + 0.03), h * y + 0.045, Math.sin(a + t) * rz * t], 0.012, tint(m.roof, 1.7));
  }
  b.at(0, 0, d / 2, 0, () => {
    b.masonry(0, 0, 0.08, Math.min(0.28, w * 0.5), h * 0.36, 0.2, m.stone, { vary: 0.4, course: 0.07, block: 0.1 });
    b.box(0, h * 0.35, 0.08, Math.min(0.32, w * 0.56), 0.05, 0.24, m.roof);
    b.opening(0, 0, 0.18, 0.12, h * 0.27, DARK, bone, 0.02);
    b.box(0, h * 0.31, 0.196, 0.18, 0.024, 0.02, primary);
  });
}

/** Casa de tábuas pintadas, sobre base de pedra. */
function painted(c: Ctx, w: number, d: number, h: number): void {
  const { b, m } = c;
  const color = PAINTS[Math.round(w * 37 + d * 19) % 4];
  b.masonry(0, 0, 0, w + 0.02, h * 0.14, d + 0.02, m.stone, { vary: 0.4 });
  b.box(0, h * 0.14, 0, w, h * 0.56, d, color);
  b.faces(w, d, (length, front) => {
    b.spread(Math.round(length / 0.06), length - 0.04, (x) => b.box(x, h * 0.14, 0.001, 0.01, h * 0.56, 0.006, tint(color, 0.8)));
    if (front) b.opening(-length * 0.2, h * 0.14, 0, 0.11, h * 0.38, tint(color, 0.5), SNOW, 0.018);
    b.spread(front ? 1 : 2, length * 0.44, (x) => b.opening(x + (front ? length * 0.22 : 0), h * 0.32, 0, 0.09, h * 0.2, [0.2, 0.3, 0.4], SNOW, 0.018));
  });
  ridge(b, h * 0.7, w + 0.12, d + 0.12, Math.min(w, d) * 0.62, m.roof, { spacing: 0.08, front: color, trim: SNOW, rim: 0.03 });
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  if (c.age >= 3) painted(c, w, d, h);
  else if (long < 0.56) (Math.round(w * 50) % 2 ? tent(c, short * 0.52, h * 1.1) : igloo(c.b, short * 0.52));
  else qarmaq(c, w, d, h * 0.96);
}

const house = dressed("inuites", bareHouse);

/** Qaggiq: a grande casa de reunião, com o arco de costelas na entrada. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  b.at(-w * 0.12, 0, -d * 0.04, 0, () => {
    const r = Math.min(w * 0.36, d * 0.52);
    b.lathe(0, 0, 0, [[r * 1.16, 0], [r * 1.12, h * 0.2]], m.stone, 14, 0.88);
    b.at(0, h * 0.16, 0, 0, () => igloo(b, r, true));
    b.cylinder(0, h * 0.18, 0, r * 1.02, 0.035, primary, 14);
    for (const s of [-1, 1]) rib(b, s * r * 0.62, r * 1.24, h * 0.86, s * -r * 0.52, 0.05);
  });
  b.at(w * 0.33, 0, -d * 0.08, 0, () => (c.age >= 3 ? painted(c, w * 0.3, d * 0.66, h * 0.76) : qarmaq(c, w * 0.32, d * 0.6, h * 0.62)));
  if (c.age >= 1) b.at(-w * 0.42, 0, d * 0.24, 0, () => igloo(b, d * 0.17));
}

function turret(c: Ctx, h: number, r: number): void {
  // Vigia de caçadores: base de pedras, mastros de costela e a plataforma
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.4, h * 0.46, r * 2.4, m.stone, { inset: r * 0.24, vary: 0.46, course: 0.08, block: 0.13 });
  corners(r * 1.6, r * 1.6, (x, z) => b.beam([x, h * 0.42, z], [x * 0.9, h * 0.98, z * 0.9], 0.044, bone));
  b.box(0, h * 0.66, 0, r * 2.2, 0.04, r * 2.2, tint(WOOD, 1.7));
  b.at(0, h * 0.69, 0, 0, () => b.faces(r * 2.1, r * 2.1, (length) => {
    b.box(0, 0, -0.01, length, h * 0.13, 0.024, HIDE);
    b.box(0, h * 0.07, 0.0, length, h * 0.03, 0.026, primary);
  }));
  b.lathe(0, h * 0.97, 0, [[r * 1.5, 0], [r * 0.9, r * 0.5], [0, r * 1.1]], c.age >= 3 ? m.roof : HIDE, 9, 0.86);
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  // Pedra solta com blocos de neve por cima e costelas de reforço
  b.masonry(0, 0, 0, length, h * 0.56, 0.19, m.stone, { inset: 0.03, vary: 0.46, course: 0.075, block: 0.14 });
  const blocks = Math.max(2, Math.round(length / 0.17));
  b.spread(blocks, length * (1 - 1 / blocks), (x, i) => b.box(x, h * 0.55, 0, length / blocks - 0.012, h * (0.24 + 0.08 * (i % 2)), 0.13, tint(SNOW, i % 2 ? 0.92 : 1)));
  b.spread(Math.max(2, Math.round(length / 0.42)), length - 0.16, (x) => rib(b, x, 0.1, h * 0.96, 0.05, 0.034));
}

function gate(c: Ctx, w: number, h: number): void {
  // Arco de mandíbulas de baleia
  const { b, m, primary } = c;
  for (const s of [-1, 1]) {
    b.masonry(s * w * 0.4, 0, 0, w * 0.24, h * 0.5, 0.26, m.stone, { inset: 0.04, vary: 0.46 });
    rib(b, s * w * 0.32, 0.02, h * 1.2, s * -w * 0.32, 0.08);
    b.beam([s * w * 0.4, h * 0.48, 0], [s * w * 0.4, h * 0.8, 0], 0.03, WOOD);
    b.box(s * w * 0.4 + 0.05, h * 0.62, 0, 0.12, h * 0.17, 0.012, primary);
  }
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // O ulu, a faca de meia-lua das mulheres, sob a estrela do norte
  const { b, accent } = c;
  b.plate(Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos(Math.PI + (i / 7) * Math.PI) * 0.1, Math.sin(Math.PI + (i / 7) * Math.PI) * 0.1]), 0, -0.02, 0.004, 0.014, accent);
  b.box(0, -0.02, 0, 0.026, 0.06, 0.014, accent);
  b.box(0, 0.036, 0, 0.09, 0.024, 0.016, accent);
  b.plate([[0, 0.05], [-0.014, 0.014], [-0.05, 0], [-0.014, -0.014], [0, -0.05], [0.014, -0.014], [0.05, 0], [0.014, 0.014]], 0, 0.125, 0.004, 0.012, GOLD);
}, { tall: 0.38 });

/** Inuksuk: pedras empilhadas em forma de gente, que orientam quem viaja. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.2, () => {
  const rock = tint(m.stone, 1.25);
  for (const s of [-1, 1]) b.masonry(s * 0.1, 0, 0, 0.1, 0.22, 0.12, tint(rock, s > 0 ? 1 : 0.88), { inset: 0.01, course: 0.11, block: 0.1 });
  b.box(0, 0.22, 0, 0.32, 0.075, 0.14, tint(rock, 1.05));
  b.box(0.01, 0.295, 0, 0.18, 0.1, 0.13, tint(rock, 0.92));
  b.box(-0.01, 0.395, 0, 0.5, 0.075, 0.13, rock);
  b.box(0.01, 0.47, 0, 0.12, 0.05, 0.11, tint(rock, 0.9));
  b.addFacetedCrown(v3(0, 0.57, 0), 0.075, 0.065, 0.5, tint(rock, 1.12));
}, scale);

/** Trenó de cães, com a carga. */
function sled(b: Ctx["b"], x: number, z: number, yaw: number, color: Rgb): void {
  b.at(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) {
      b.beam([-0.24, 0.03, s * 0.07], [0.2, 0.03, s * 0.07], 0.03, WOOD);
      b.beam([0.2, 0.03, s * 0.07], [0.28, 0.1, s * 0.07], 0.028, WOOD);
      b.beam([-0.22, 0.04, s * 0.06], [-0.28, 0.24, s * 0.05], 0.02, bone);
    }
    b.spread(7, 0.38, (px) => b.box(px - 0.02, 0.05, 0, 0.034, 0.018, 0.2, tint(WOOD, 1.7)));
    b.box(-0.06, 0.07, 0, 0.24, 0.08, 0.15, HIDE);
    b.box(-0.06, 0.1, 0, 0.05, 0.055, 0.156, color);
  });
}

export const inuites: Style = civic({
  palettes: [
    { wall: [0.46, 0.42, 0.36], stone: [0.36, 0.36, 0.35], trim: [0.7, 0.66, 0.56], column: bone, roof: TURF, paint: [0.46, 0.14, 0.08] },
    { wall: [0.48, 0.45, 0.4], stone: [0.39, 0.4, 0.4], trim: [0.76, 0.73, 0.64], column: bone, roof: [0.28, 0.3, 0.14], paint: [0.5, 0.14, 0.08] },
    { wall: [0.52, 0.5, 0.46], stone: [0.42, 0.43, 0.44], trim: [0.8, 0.78, 0.72], column: bone, roof: [0.3, 0.32, 0.17], paint: [0.14, 0.3, 0.46] },
    { wall: PAINTS[0], stone: [0.44, 0.45, 0.47], trim: SNOW, column: SNOW, roof: [0.2, 0.22, 0.25], paint: PAINTS[1] },
  ],
  crop: "fish",
  house, hall, wall, flag, monument, column, turret, gate, open: true,
  keep(c) {
    c.b.masonry(0, 0, 0, 1.46, 0.18, 1.16, c.m.stone, { inset: 0.05, vary: 0.46 });
    c.b.at(0, 0.18, -0.04, 0, () => hall(c, 1.3, 0.96, 0.92));
  },
  floor: [0.74, 0.79, 0.83],
  tree: ({ b }, x, z, scale) => willow(b, x, z, scale * 1.2),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.03));
    b.box(0, h - 0.04, 0, w, 0.03, d, primary);
    ridge(b, h, w + 0.14, d + 0.14, Math.min(w, d) * 0.4, c.age >= 3 ? m.roof : HIDE, { spacing: c.age >= 3 ? 0.08 : 0, front: HIDE, trim: bone, rim: 0.03 });
  },
  shrine(c) {
    // Círculo de costelas em volta da casa dos tambores
    const { b, m, primary } = c;
    b.lathe(0, 0, 0, [[0.7, 0], [0.66, 0.08]], m.stone, 16, 0.86);
    b.at(0, 0.08, -0.08, 0, () => igloo(b, 0.46, true));
    b.at(0, 0.08, -0.04, 0, () => around(b, 9, (i) => {
      if (i === 0) return;
      b.at(0, 0, 0.58, QUARTER, () => rib(b, 0, 0, 0.8, 0.3, 0.046));
    }));
    // O tambor qilaut
    b.at(0.36, 0.08, 0.5, 0, () => {
      b.beam([0, 0, 0], [0, 0.2, 0], 0.024, WOOD);
      b.slab(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * 0.13, Math.sin(i * 0.5236) * 0.13]), 0, 0.32, 0, 0.03, HIDE);
      b.plate(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * 0.07, Math.sin(i * 0.5236) * 0.07]), 0, 0.32, 0.008, 0.008, primary);
    });
  },
  study(c) {
    const { b } = c;
    igloo(b, 0.32, true);
    b.at(0.02, 0, 0.62, 0, () => {
      b.box(0, 0.12, 0, 0.36, 0.03, 0.14, bone);
      for (const s of [-1, 1]) b.box(s * 0.14, 0, 0, 0.03, 0.12, 0.1, bone);
      b.box(0.02, 0.15, 0, 0.16, 0.02, 0.1, c.primary); // mapa entalhado em madeira
    });
  },
  plaza(c) {
    const { b, primary, accent } = c;
    monument(c, 0.44, 0.56, 1.15);
    sled(b, -0.46, 0.5, 0.2, primary);
    // Umiaq sobre cavaletes e o buraco no gelo
    b.at(-0.24, 0.12, 0.92, 0.05, () => {
      b.loftX([[-0.38, 0.07, 0.02, 0.02], [-0.24, 0, 0.07, 0.1], [0.24, 0, 0.07, 0.1], [0.38, 0.07, 0.02, 0.02]], (_, k) => tint(HIDE, k % 2 ? 0.9 : 1.1), 8);
      for (const x of [-0.2, 0.2]) b.beam([x, -0.12, -0.08], [x, -0.04, 0.08], 0.03, bone);
      b.box(0, 0.05, 0, 0.5, 0.012, 0.03, accent);
    });
    b.cylinder(0.92, 0, 0.44, 0.17, 0.02, SNOW, 12);
    b.cylinder(0.92, 0.012, 0.44, 0.12, 0.014, WATER, 12);
    b.beam([0.84, 0.02, 0.5], [0.96, 0.3, 0.6], 0.016, WOOD);
    sack(b, 0.74, 0, 0.84, 0.06, HIDE);
  },
  royal(c) {
    // Três grandes cúpulas ligadas por túneis, com a coroa de costelas e as casas dos convidados
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 2.8, 0.16, 1.6, m.stone, { inset: 0.06, vary: 0.46 });
    b.steps(0, 0, 0.76, 0.62, 0.16, 0.18, 3, m.trim);
    b.at(0, 0.16, 0, 0, () => {
      b.at(0, 0, -0.2, 0, () => {
        b.cylinder(0, 0, 0, 0.66, 0.24, m.stone, 16, 0.64);
        b.cylinder(0, 0.2, 0, 0.655, 0.05, primary, 16);
        b.at(0, 0.22, 0, 0, () => igloo(b, 0.62, true));
        around(b, 10, (i) => { if (i) b.at(0, 0, 0.74, QUARTER, () => rib(b, 0, 0, 1.12, 0.42, 0.055)); });
        b.addFacetedCrown(v3(0, 0.86, 0), 0.06, 0.08, 0, GOLD);
      });
      for (const s of [-1, 1]) {
        b.at(s * 0.98, 0, -0.26, 0, () => (c.age >= 3 ? painted(c, 0.62, 0.8, 0.8) : igloo(b, 0.4, true)));
        b.at(s * 0.9, 0, 0.46, 0, () => qarmaq(c, 0.5, 0.42, 0.46));
        b.beam([s * 0.5, 0.12, -0.2], [s * 0.7, 0.12, -0.24], 0.22, SNOW);
        rib(b, s * 0.36, 0.56, 0.86, s * -0.32, 0.06);
      }
    });
  },
  court(c, side) {
    const { b, primary, accent } = c;
    // Varal de peixe, trenó e a tenda de verão
    for (const z of [-0.3, -0.08]) {
      for (const x of [-0.36, 0.36]) b.beam([x, 0, z], [x, 0.42, z], 0.026, bone);
      b.beam([-0.38, 0.41, z], [0.38, 0.41, z], 0.022, WOOD);
      b.spread(9, 0.64, (x, i) => b.box(x, 0.27, z, 0.034, 0.13, 0.012, i % 2 ? [0.62, 0.3, 0.2] : [0.56, 0.6, 0.62]));
    }
    sled(b, side * -0.06, 0.3, side > 0 ? 0.3 : 2.8, side > 0 ? primary : accent);
    b.at(side * 0.42, 0, 0.6, 0, () => tent(c, 0.2, 0.42));
    brazier(b, side * -0.48, 0, 0.52, 0.22);
  },
});
