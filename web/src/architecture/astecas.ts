// Astecas: a pirâmide de duas escadarias com os templos gêmeos, casas caiadas de cor viva e ameias, chinampas entre
// canais, o calendário de pedra e os estandartes de plumas.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { amphora, brazier, bush, DARK, GOLD, sack, SOIL, stall, WATER, WOOD, type Ctx, type Style } from "./kit";
import { around, corners, flight, gallery, THATCH } from "./parts";
import { civic } from "./plans";

const RED: Rgb = [0.6, 0.1, 0.05];
const BLUE: Rgb = [0.05, 0.3, 0.46];
const QUETZAL: Rgb = [0.03, 0.42, 0.22];
const LIME: Rgb = [0.9, 0.85, 0.72];
const WILLOW: Rgb = [0.16, 0.34, 0.08];

/** Ahuejote: o salgueiro esguio que segura as margens das chinampas. */
function willow(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.beam([0, 0, 0], [0.02, 0.3, 0], 0.05, WOOD);
    for (const [y, r] of [[0.36, 0.12], [0.56, 0.14], [0.76, 0.12], [0.92, 0.08]]) b.addFacetedCrown(v3(0.01, y, 0), r, 0.15, y * 9, tint(WILLOW, 0.8 + y * 0.6));
  }, scale);
}

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 3, h * 0.08, r * 3, m.stone);
  b.box(x, y + h * 0.08, z, r * 2.2, h * 0.8, r * 2.2, m.column);
  for (const t of [0.24, 0.5, 0.74]) b.box(x, y + h * t, z, r * 2.4, h * 0.05, r * 2.4, m.paint);
  b.box(x, y + h * 0.88, z, r * 3.2, h * 0.12, r * 3.2, m.trim);
};

/** Ameias em caracol, como as que coroavam os templos. */
function shells(b: Ctx["b"], y: number, w: number, d: number, size: number, color: Rgb, rim: Rgb): void {
  b.at(0, y, 0, 0, () => b.faces(w, d, (length) => b.spread(Math.max(2, Math.round(length / (size * 1.6))), length - size, (x) => {
    b.box(x, 0, -0.03, size, size * 0.7, 0.05, color);
    b.box(x + size * 0.18, size * 0.7, -0.03, size * 0.64, size * 0.4, 0.05, color);
    b.box(x + size * 0.02, size * 0.28, -0.002, size * 0.34, size * 0.26, 0.012, rim);
  })));
}

/** Corpo caiado com cornija de pedra e discos na faixa pintada. */
function block(c: Ctx, w: number, d: number, h: number, band: Rgb): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h * 0.66, d, m.wall, { vary: 0.08, inset: 0.012 });
  b.box(0, 0, 0, w + 0.03, h * 0.12, d + 0.03, m.paint);
  b.box(0, h * 0.66, 0, w + 0.05, h * 0.05, d + 0.05, m.trim);
  b.box(0, h * 0.71, 0, w + 0.02, h * 0.2, d + 0.02, band);
  b.box(0, h * 0.91, 0, w + 0.07, h * 0.06, d + 0.07, m.trim);
  b.faces(w + 0.02, d + 0.02, (length) => b.spread(Math.max(3, Math.round(length / 0.12)), length - 0.1, (x) => b.plate(Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos(i * 0.785) * h * 0.06, Math.sin(i * 0.785) * h * 0.06]), x, h * 0.81, 0.014, 0.012, LIME)));
}

function door({ b, m, primary }: Ctx, x: number, w: number, h: number): void {
  b.opening(x, 0, 0, w, h, DARK, m.trim, 0.028);
  b.box(x - w * 0.22, h * 0.1, 0.03, w * 0.5, h * 0.86, 0.008, primary);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, accent } = c;
  if (age === 0) {
    b.masonry(0, 0, 0, w, h * 0.62, d, m.wall, { vary: 0.14 });
    b.box(0, 0, 0, w + 0.02, h * 0.1, d + 0.02, m.stone);
    b.at(0, 0, d / 2, 0, () => door(c, 0, 0.13, h * 0.44));
    b.spread(5, w - 0.1, (x) => b.beam([x, h * 0.58, -d / 2 - 0.05], [x, h * 0.58, d / 2 + 0.07], 0.034, tint(WOOD, 1.5)));
    b.box(0, h * 0.62, 0, w + 0.1, 0.05, d + 0.1, THATCH);
    b.box(0, h * 0.67, 0, w + 0.03, 0.04, d + 0.03, tint(THATCH, 1.2));
    return;
  }
  block(c, w, d, h * 0.82, Math.round(w * 40 + d * 23) % 2 ? RED : BLUE);
  b.faces(w, d, (length, front) => {
    if (front) door(c, 0, 0.13, h * 0.4);
    b.spread(2, length * 0.62, (x) => { if (!front || length > 0.6) b.box(x, h * 0.26, 0.004, 0.06, h * 0.14, 0.012, DARK); });
  });
  shells(b, h * 0.79, w + 0.05, d + 0.05, 0.06, m.trim, m.paint);
  // Terraço com vasos e a horta
  if (w * d > 0.2) b.at(w * 0.2, h * 0.79, -d * 0.16, 0, () => b.masonry(0, 0, 0, w * 0.4, h * 0.26, d * 0.4, m.wall, { vary: 0.08 }));
  for (const [x, z] of [[-0.28, 0.2], [-0.12, 0.26]]) bush(b, x * w, h * 0.79, z * d, 0.05, x < -0.2 ? accent : WILLOW);
}

const house = dressed("astecas", bareHouse);

/** Santuário alto do topo da pirâmide, com o teto íngreme e a cresta. */
function chapel(c: Ctx, w: number, h: number, color: Rgb): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h * 0.42, w * 0.84, m.wall, { vary: 0.08 });
  b.at(0, 0, w * 0.42, 0, () => {
    b.opening(0, 0, 0, w * 0.42, h * 0.3, DARK, color, w * 0.08);
    b.box(0, h * 0.35, 0.006, w * 0.9, h * 0.05, 0.02, GOLD);
  });
  b.lathe(0, h * 0.42, 0, [[w * 0.74, 0], [w * 0.66, h * 0.1], [w * 0.4, h * 0.5]], color, 4);
  b.at(0, h * 0.42, 0, 0, () => b.faces(w * 0.86, w * 0.86, () => {
    for (const [y, n] of [[0.12, 5], [0.26, 4]]) b.spread(n, w * (0.62 - y), (x) => b.box(x, h * y, -w * y * 0.42 + 0.004, w * 0.08, w * 0.08, 0.016, LIME));
  }));
  b.box(0, h * 0.92, 0, w * 0.62, h * 0.05, w * 0.6, m.trim);
  shells(b, h * 0.97, w * 0.6, w * 0.56, w * 0.13, color, LIME);
}

/** Pirâmide de duas escadarias e dois templos, o vermelho e o azul. */
function twin(c: Ctx, size: number, tiers: number, h: number): void {
  const { b, m, age } = c;
  const top = size * 0.6;
  const rise = h / tiers;
  for (let i = 0; i < tiers; i++) {
    const s = size - ((size - top) * i) / Math.max(1, tiers - 1);
    b.masonry(0, rise * i, 0, s, rise * 0.82, s * 0.9, i % 2 ? tint(m.wall, 0.92) : m.wall, { inset: 0.03, vary: 0.24, course: 0.075, block: 0.15 });
    // Crânios e discos do sol encaixados nos patamares
    if (b.fine) b.at(s / 2, rise * i, 0, QUARTER, () => b.spread(Math.max(2, Math.round((s * 0.9) / 0.2)), s * 0.9 - 0.16, (x, k) => {
      b.box(x, rise * 0.24, -0.012, 0.1, rise * 0.4, 0.05, m.trim);
      b.box(x, rise * 0.34, 0.006, 0.045, rise * 0.2, 0.05, k % 2 ? RED : BLUE);
    }));
    b.box(0, rise * (i + 0.82), 0, s - 0.03, rise * 0.18, s * 0.9 - 0.03, m.trim);
  }
  const front = top * 0.45;
  const run = (size - top) * 0.45 + 0.08;
  for (const s of [-1, 1]) {
    b.at(s * size * 0.15, 0, 0, 0, () => flight(b, front - 0.02, 0, h, run, size * 0.2, tint(m.trim, 1.02), s < 0 ? RED : BLUE));
    // Cabeça de serpente ao pé da rampa
    b.box(s * size * 0.29, 0, front + run + 0.03, 0.08, 0.075, 0.1, QUETZAL);
    b.box(s * size * 0.29, 0.03, front + run + 0.082, 0.06, 0.016, 0.01, LIME);
    b.at(s * size * 0.15, h, -size * 0.05, 0, () => (age ? chapel(c, size * 0.25, size * 0.42, s < 0 ? RED : BLUE) : house(c, size * 0.25, size * 0.24, size * 0.3)));
    brazier(b, s * size * 0.28, h, front - 0.08, 0.13);
  }
}

function hall(c: Ctx, w: number, d: number, h: number): void {
  // Tecpan: a casa dos senhores, em dois andares sobre plataforma, com o pórtico pintado
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w, h * 0.16, d * 0.92, m.stone, { inset: 0.02 });
  flight(b, d * 0.44, 0, h * 0.16, d * 0.12, w * 0.3, m.trim, m.paint);
  b.at(0, h * 0.16, -d * 0.08, 0, () => {
    block(c, w * 0.9, d * 0.6, h * 0.62, RED);
    shells(b, h * 0.6, w * 0.94, d * 0.64, 0.07, m.trim, m.paint);
    b.at(0, 0, d * 0.3, 0, () => {
      for (const x of [-0.28, 0, 0.28]) door(c, x * w, w * 0.09, h * 0.36);
      b.at(0, 0, d * 0.13, 0, () => b.spread(6, w * 0.8, (x) => column(c, x, 0, 0, h * 0.42, 0.028)));
      b.box(0, h * 0.42, d * 0.08, w * 0.88, 0.045, d * 0.18, m.trim);
      b.box(0, h * 0.43, d * 0.08, w * 0.885, 0.018, d * 0.186, primary);
    });
    b.at(0, h * 0.6, -d * 0.06, 0, () => {
      block(c, w * 0.42, d * 0.36, h * 0.46, BLUE);
      b.at(0, 0, d * 0.18, 0, () => door(c, 0, w * 0.09, h * 0.26));
      shells(b, h * 0.45, w * 0.46, d * 0.4, 0.07, m.trim, m.paint);
    });
  });
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.4, h * 0.34, r * 2.4, m.stone, { inset: 0.03, vary: 0.2 });
  b.box(0, h * 0.33, 0, r * 2.35, h * 0.035, r * 2.35, m.paint);
  b.masonry(0, h * 0.36, 0, r * 1.9, h * 0.3, r * 1.9, m.wall, { inset: 0.02, vary: 0.1 });
  b.at(0, h * 0.4, 0, 0, () => b.faces(r * 1.86, r * 1.86, () => b.box(0, 0, 0.0, r * 0.4, h * 0.14, 0.014, DARK)));
  b.at(0, h * 0.64, 0, 0, () => {
    block(c, r * 2.1, r * 2.1, h * 0.26, primary);
    shells(b, h * 0.255, r * 2.2, r * 2.2, r * 0.42, m.trim, m.paint);
  });
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  // Coatepantli, o muro das serpentes
  b.masonry(0, 0, 0, length, h * 0.66, 0.16, m.wall, { vary: 0.12, inset: 0.012 });
  b.box(0, h * 0.24, 0, length, h * 0.14, 0.17, m.paint);
  b.box(0, h * 0.64, 0, length, 0.03, 0.19, m.trim);
  const bends = Math.max(3, Math.round(length / 0.12));
  for (let i = 0; i < bends; i++) {
    const at = (k: number) => (k / bends - 0.5) * (length - 0.08);
    b.beam([at(i), h * (i % 2 ? 0.36 : 0.26), 0.092], [at(i + 1), h * (i % 2 ? 0.26 : 0.36), 0.092], 0.022, QUETZAL);
  }
  b.spread(Math.max(2, Math.round(length / 0.15)), length - 0.1, (x) => {
    b.box(x, h * 0.7, 0, 0.09, h * 0.18, 0.08, m.trim);
    b.box(x, h * 0.88, 0, 0.045, h * 0.12, 0.08, m.trim);
  });
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  for (const s of [-1, 1]) b.at(s * w * 0.32, 0, 0, 0, () => {
    b.masonry(0, 0, 0, w * 0.28, h * 0.66, 0.3, m.wall, { inset: 0.03, vary: 0.1 });
    b.box(0, h * 0.2, 0, w * 0.27, h * 0.1, 0.3, s < 0 ? RED : BLUE);
  });
  b.box(0, 0, 0, w * 0.4, h * 0.56, 0.12, DARK);
  b.at(0, h * 0.56, 0, 0, () => {
    block(c, w * 0.94, 0.3, h * 0.3, primary);
    shells(b, h * 0.29, w * 0.96, 0.32, 0.08, m.trim, m.paint);
  });
}

/** Leque de plumas sobre uma face +Z. */
function plumes(b: Ctx["b"], x: number, y: number, z: number, r: number, primary: Rgb, accent: Rgb): void {
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI;
    b.beam([x, y, z], [x + Math.cos(a) * r, y + Math.sin(a) * r * 1.15, z], r * 0.15, i % 3 === 0 ? accent : i % 3 === 1 ? QUETZAL : primary);
  }
}

const flag: Style["flag"] = ({ b, primary, accent }, x, z, h) => {
  b.cylinder(x, 0, z, 0.026, h * 0.86, tint(WOOD, 1.5), 6, 0.02);
  plumes(b, x, h * 0.74, z + 0.02, 0.26, primary, accent);
  // Escudo redondo com o pendão de duas pontas
  b.box(x, h * 0.4, z + 0.026, 0.17, h * 0.3, 0.016, primary);
  for (const s of [-1, 1]) b.plate([[-0.04, 0], [0, -0.09], [0.04, 0]], x + s * 0.042, h * 0.4, z + 0.034, 0.016, primary);
  b.plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(i * 0.628) * 0.1, Math.sin(i * 0.628) * 0.1]), x, h * 0.72, z + 0.06, 0.02, GOLD);
  b.plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(i * 0.628) * 0.066, Math.sin(i * 0.628) * 0.066]), x, h * 0.72, z + 0.068, 0.01, accent);
};

/** A Pedra do Sol, em pé sobre a plataforma. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.2, () => {
  const rock = tint(m.stone, 1.25);
  b.masonry(0, 0, 0, 0.4, 0.1, 0.24, m.trim, { vary: 0.1 });
  const disc = (r: number): [number, number][] => Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.3927) * r, Math.sin(i * 0.3927) * r]);
  b.slab(disc(0.24), 0, 0.34, 0.04, 0.08, rock);
  for (const [r, color, z0] of [[0.2, tint(rock, 0.8), 0.046], [0.15, tint(rock, 1.12), 0.052], [0.08, RED, 0.058], [0.055, GOLD, 0.066]] as const) b.plate(disc(r), 0, 0.34, z0, 0.01, color);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.beam([Math.cos(a) * 0.09, 0.34 + Math.sin(a) * 0.09, 0.058], [Math.cos(a) * 0.2, 0.34 + Math.sin(a) * 0.2, 0.058], 0.026, i % 2 ? QUETZAL : GOLD);
  }
}, scale);

/** Chinampas: canteiros altos entre canais, com a canoa. */
function chinampas({ b }: Ctx, w: number, d: number): void {
  b.box(0, 0, 0, w, 0.03, d, WATER);
  for (const [x, z] of [[-0.27, -0.24], [0.27, -0.24], [-0.27, 0.24], [0.27, 0.24]]) b.at(x * w, 0, z * d, 0, () => {
    b.box(0, 0, 0, w * 0.42, 0.07, d * 0.36, tint(SOIL, 1.5));
    b.spread(5, w * 0.34, (px, i) => b.addCone(v3(px, 0.07, 0), 0.03, 0.12 + 0.02 * (i % 2), 5, i, i % 2 ? WILLOW : tint(WILLOW, 1.5)));
    b.spread(4, w * 0.3, (px, i) => bush(b, px, 0.07, d * 0.1, 0.026, [[0.9, 0.5, 0.05], [0.8, 0.1, 0.1]][i % 2] as Rgb));
  });
  b.at(0, 0.05, d * 0.02, QUARTER, () => b.loftX([[-0.16, 0.02, 0.01, 0.01], [-0.08, 0, 0.022, 0.035], [0.08, 0, 0.022, 0.035], [0.16, 0.02, 0.01, 0.01]], tint(WOOD, 1.7), 6));
}

export const astecas: Style = civic({
  palettes: [
    { wall: [0.6, 0.48, 0.32], stone: [0.4, 0.34, 0.27], trim: [0.68, 0.56, 0.38], column: [0.34, 0.2, 0.09], roof: THATCH, paint: [0.5, 0.15, 0.07] },
    { wall: [0.8, 0.72, 0.56], stone: [0.42, 0.37, 0.33], trim: [0.86, 0.79, 0.64], column: [0.76, 0.66, 0.48], roof: THATCH, paint: RED },
    { wall: LIME, stone: [0.42, 0.38, 0.36], trim: [0.92, 0.88, 0.77], column: [0.82, 0.74, 0.58], roof: THATCH, paint: [0.62, 0.1, 0.05] },
    { wall: [0.93, 0.89, 0.79], stone: [0.46, 0.42, 0.41], trim: [0.86, 0.66, 0.3], column: [0.84, 0.34, 0.16], roof: THATCH, paint: [0.05, 0.32, 0.44] },
  ],
  crop: "maize",
  house, hall, wall, flag, monument, column, turret, gate,
  keep(c) {
    c.b.masonry(0, 0, 0, 1.46, 0.2, 1.16, c.m.stone, { inset: 0.03 });
    c.b.at(0, 0.2, -0.04, 0, () => hall(c, 1.2, 0.86, 0.84));
  },
  floor: [0.76, 0.69, 0.55],
  tree: ({ b }, x, z, scale) => willow(b, x, z, scale),
  shed(c, w, d, h) {
    const { b, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.032));
    b.spread(Math.round(w / 0.13), w - 0.04, (x) => b.box(x, h, 0, 0.035, 0.035, d + 0.14, tint(WOOD, 1.3)));
    b.box(0, h + 0.035, 0, w + 0.06, 0.05, d + 0.06, THATCH);
    b.faces(w + 0.06, d + 0.06, (length) => b.box(0, h + 0.045, 0.004, length, 0.03, 0.01, primary));
  },
  shrine: (c) => twin(c, 1.36, 4, 0.72),
  study(c) {
    const { b, m, primary } = c;
    // Templo redondo do vento, com a boca de serpente
    b.cylinder(0, 0, 0, 0.36, 0.16, m.wall, 16, 0.34);
    b.cylinder(0, 0.16, 0, 0.35, 0.03, m.paint, 16);
    b.cylinder(0, 0.19, 0, 0.24, 0.3, m.wall, 16);
    b.at(0, 0.19, 0.23, 0, () => {
      b.box(0, 0, 0, 0.2, 0.24, 0.04, QUETZAL);
      b.box(0, 0, 0.006, 0.12, 0.17, 0.04, DARK);
      b.spread(4, 0.1, (x) => b.box(x, 0.14, 0.03, 0.018, 0.03, 0.012, LIME));
    });
    b.cylinder(0, 0.48, 0, 0.27, 0.04, primary, 16);
    b.lathe(0, 0.52, 0, [[0.28, 0], [0.16, 0.2], [0, 0.4]], THATCH, 14, 0.86);
  },
  plaza(c) {
    const { b, primary, accent } = c;
    b.at(-0.42, 0, 0.62, 0, () => chinampas(c, 0.76, 0.6));
    monument(c, 0.42, 0.46, 0.95);
    // Tianguis: barracas baixas e esteiras
    b.at(0.96, 0, 0.42, 0, () => stall(b, 0.4, 0.32, primary, accent, [[0.76, 0.12, 0.06], [0.86, 0.6, 0.1]]));
    for (const [x, z] of [[0.66, 0.9], [0.78, 0.96]]) amphora(b, x, 0, z, 0.17, [0.6, 0.24, 0.1]);
    sack(b, 0.5, 0, 0.92, 0.055, [0.36, 0.18, 0.08]);
  },
  royal(c) {
    // Casas de Moctezuma: três alas em volta do pátio, com o templo gêmeo ao fundo
    const { b, m } = c;
    b.masonry(0, 0, 0, 2.86, 0.2, 1.64, m.stone, { inset: 0.03 });
    flight(b, 0.8, 0, 0.2, 0.16, 0.8, m.trim, m.paint);
    b.at(0, 0.2, 0, 0, () => {
      b.at(0, 0, -0.16, 0, () => twin(c, 1.44, 4, 0.86));
      for (const s of [-1, 1]) b.at(s * 1.06, 0, 0, 0, () => {
        block(c, 0.62, 1.34, 0.56, s < 0 ? RED : BLUE);
        b.at(0, 0, 0.67, 0, () => door(c, 0, 0.16, 0.28));
        shells(b, 0.545, 0.68, 1.4, 0.08, m.trim, m.paint);
        b.at(0, 0.54, -0.2, 0, () => {
          block(c, 0.46, 0.7, 0.42, s < 0 ? BLUE : RED);
          shells(b, 0.41, 0.5, 0.74, 0.08, m.trim, m.paint);
        });
        plumes(b, 0, 0.62, 0.62, 0.22, c.primary, c.accent);
      });
    });
  },
  court(c, side) {
    const { b } = c;
    // Jardim e viveiro de aves de Moctezuma
    chinampas(c, 0.92, 0.78);
    for (const z of [-0.5, 0.5]) willow(b, side * 0.4, z, 0.62);
    b.at(side * -0.34, 0, 0.56, 0, () => around(b, 5, (i) => b.beam([0, 0, 0.1], [0, 0.26, 0.02], 0.014, i % 2 ? GOLD : tint(WOOD, 1.6))));
    b.at(0, 0, -0.52, 0, () => gallery(c, astecas, 0.7, 4, 0.34, 0.026));
  },
});
