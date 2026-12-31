// Vocabulário comum às civilizações: o contrato de um estilo e os objetos de cena que todos usam.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER, type Builder } from "./builder";

export const WOOD: Rgb = [0.23, 0.12, 0.05];
export const DARK: Rgb = [0.05, 0.035, 0.03];
export const IRON: Rgb = [0.3, 0.32, 0.35];
export const BRONZE: Rgb = [0.62, 0.4, 0.13];
export const GOLD: Rgb = [0.9, 0.62, 0.12];
export const LEAF: Rgb = [0.06, 0.17, 0.035];
export const WATER: Rgb = [0.08, 0.3, 0.42];
export const STRAW: Rgb = [0.62, 0.38, 0.07];
export const SOIL: Rgb = [0.13, 0.07, 0.03];
const CLAY: Rgb = [0.6, 0.27, 0.13];

/** Materiais de uma civilização em uma era. */
export interface Materials {
  wall: Rgb;
  /** Pedra do embasamento, degraus e piso. */
  stone: Rgb;
  trim: Rgb;
  column: Rgb;
  roof: Rgb;
  /** Cor decorativa típica: afresco, azul egeu, azulejo, pintura, laca. */
  paint: Rgb;
}

export interface Ctx {
  b: Builder;
  m: Materials;
  /** 0 Antiguidade, 1 Clássica, 2 Medieval, 3 Pólvora. */
  age: number;
  primary: Rgb;
  accent: Rgb;
}

export type Crop = "wheat" | "vines" | "olives" | "canal" | "rice" | "maize" | "fish";

export interface Style {
  palettes: [Materials, Materials, Materials, Materials];
  crop: Crop;
  /** Povos que cobriam grandes vãos com abóbadas. */
  vaulted?: boolean;
  /** Edifício comum centrado na origem, com a fachada em +Z; `h` é a altura da parede. */
  house(c: Ctx, w: number, d: number, h: number): void;
  /** Cobertura aberta sobre postes. */
  shed(c: Ctx, w: number, d: number, h: number): void;
  column(c: Ctx, x: number, y: number, z: number, h: number, r: number): void;
  /** Muro ao longo de X, centrado na origem. */
  wall(c: Ctx, length: number, h: number): void;
  /** Insígnia da civilização nas cores do jogador. */
  flag(c: Ctx, x: number, z: number, h: number): void;
  tree(c: Ctx, x: number, z: number, scale: number): void;
  /** Estátua ou marco típico, com cerca de 0,6 de altura em escala 1. */
  monument(c: Ctx, x: number, z: number, scale: number): void;
  /** O Centro Urbano de uma cidade média; os outros tamanhos partem dele em `centers.ts`. */
  cityCenter(c: Ctx): void;
  /** Sede do Centro Urbano pequeno, com cerca de 1,7 x 1,3 em volta da origem. */
  villageHall(c: Ctx): void;
  temple(c: Ctx): void;
  library(c: Ctx): void;
  /** Biblioteca de pesquisas, de base 2x2; sem ela, vale a de `libraries.ts`. */
  archive?(c: Ctx): void;
  barracks(c: Ctx): void;
  tower(c: Ctx): void;
  /** Fortaleza de base 3x3 onde vive o General. */
  castle(c: Ctx): void;
  /** Palácio Imperial, de base 4x4: a construção mais rica da cidade. */
  palace(c: Ctx): void;
}

/** Figura humana em pé, para estátuas. */
export function figure(b: Builder, x: number, y: number, z: number, h: number, color: Rgb): void {
  b.at(x, y, z, 0, () => {
    // Túnica com pregas, manto no ombro e a cabeça com cabelo
    b.lathe(0, 0, 0, [[0.17, 0], [0.15, 0.06], [0.115, 0.36], [0.125, 0.5], [0.15, 0.66], [0.155, 0.74], [0.05, 0.81]], color, 8, 0.8);
    b.limb([[0.13, 0.75, 0, 0.042], [0.2, 0.6, 0.04, 0.036], [0.23, 0.48, 0.13, 0.026]], tint(color, 1.05), 5);
    b.limb([[-0.13, 0.75, 0, 0.042], [-0.21, 0.6, 0.02, 0.036], [-0.18, 0.5, 0.12, 0.026]], tint(color, 1.05), 5);
    b.lathe(0, 0.8, 0, [[0.045, 0], [0.05, 0.03], [0.082, 0.08], [0.078, 0.14], [0.045, 0.185], [0, 0.2]], tint(color, 1.1), 7);
    if (!b.fine) return;
    b.limb([[0.12, 0.76, -0.02, 0.035], [0, 0.66, 0.13, 0.04], [-0.12, 0.5, 0.11, 0.045], [-0.13, 0.3, 0.08, 0.03]], tint(color, 0.82), 5);
    b.box(0, 0.88, -0.03, 0.17, 0.1, 0.13, tint(color, 0.72));
  }, h);
}

/** Quadrúpede deitado ou em pé, para leões, esfinges, touros e cavalos. Olha para +Z. */
export function beast(
  b: Builder, x: number, y: number, z: number, scale: number, color: Rgb,
  { lying = false, head = color, yaw = 0 } = {},
): void {
  b.at(x, y, z, yaw, () => {
    const lift = lying ? 0.02 : 0.3;
    const dark = tint(color, lying ? 0.78 : 0.45);
    b.limb([[0, lift + 0.15, -0.37, 0.07], [0, lift + 0.15, -0.28, 0.125], [0, lift + 0.125, -0.06, 0.13], [0, lift + 0.13, 0.16, 0.135], [0, lift + 0.18, 0.29, 0.1]], color, b.fine ? 9 : 6);
    b.limb([[0, lift + 0.16, 0.18, 0.13], [0, lift + 0.29, 0.31, 0.1], [0, lift + 0.4, 0.38, 0.075]], tint(color, 1.05), b.fine ? 7 : 5);
    b.limb([[0, lift + 0.44, 0.36, 0.08], [0, lift + 0.41, 0.48, 0.068], [0, lift + 0.35, 0.61, 0.05]], head, b.fine ? 7 : 5);
    // Crina, orelhas e cauda
    b.beam([0, lift + 0.3, 0.17], [0, lift + 0.5, 0.33], 0.07, dark);
    b.beam([0, lift + 0.2, -0.4], [lying ? 0.14 : 0, lying ? 0.04 : 0.16, -0.47], 0.045, dark);
    for (const s of [-1, 1]) {
      b.beam([s * 0.04, lift + 0.49, 0.36], [s * 0.055, lift + 0.57, 0.37], 0.03, head);
      if (b.fine) b.box(s * 0.052, lift + 0.43, 0.475, 0.018, 0.018, 0.02, DARK);
      if (lying) {
        b.limb([[s * 0.09, 0.08, 0.2, 0.055], [s * 0.1, 0.045, 0.42, 0.042], [s * 0.1, 0.04, 0.56, 0.046]], color, 5);
        b.limb([[s * 0.1, 0.12, -0.26, 0.1], [s * 0.14, 0.05, -0.1, 0.05]], color, 5);
        continue;
      }
      for (const [pz, bend] of [[-0.29, -0.05], [0.22, 0.03]]) {
        b.limb([[s * 0.075, lift + 0.08, pz, 0.066], [s * 0.08, 0.2, pz + bend, 0.036], [s * 0.08, 0.05, pz + bend * 0.4, 0.028]], tint(color, 0.9), 5);
        b.box(s * 0.08, 0, pz + bend * 0.4 + 0.008, 0.066, 0.045, 0.075, tint(dark, 0.6));
      }
    }
  }, scale);
}

export function palm(b: Builder, x: number, z: number, scale: number, lean = 0.12): void {
  b.at(x, 0, z, 0, () => {
    let previous: [number, number, number] = [0, 0, 0];
    const rings = b.fine ? 9 : 5;
    for (let i = 1; i <= rings; i++) {
      const t = i / rings;
      const next: [number, number, number] = [lean * t * t, 0.95 * t, lean * 0.5 * t * t];
      const r = 0.042 - 0.012 * t;
      const color = tint([0.4, 0.26, 0.13], i % 2 ? 1 : 0.8);
      // Cada anel do tronco abre um pouco em cima, onde caiu uma folha
      if (b.fine) b.limb([[...previous, r * 0.86], [...next, r * 1.1]], color, 7);
      else b.beam(previous, next, r * 1.8, color);
      previous = next;
    }
    const [tx, ty, tz] = previous;
    const fronds = b.fine ? 13 : 9;
    for (let i = 0; i < fronds; i++) {
      const angle = (i / fronds) * Math.PI * 2 * (b.fine ? 2.6 : 1);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const at = (reach: number, up: number, side = 0) =>
        v3(tx + cos * reach - sin * side, ty + up, tz + sin * reach + cos * side);
      const color = tint(LEAF, i % 2 ? 1.3 : 0.95);
      const droop = b.fine ? 0.1 * ((i * 5) % 4) / 3 : 0;
      const spine = [at(0, 0.02), at(0.16, 0.13 - droop * 0.4), at(0.32, 0.08 - droop), at(0.47, -0.1 - droop * 1.6)];
      const width = [0.02, 0.07, 0.075, 0];
      const edge = (k: number, side: number) => spine[k].clone().add(v3(-sin * side * width[k], -0.05 * (width[k] ? 1 : 0), cos * side * width[k]));
      for (let k = 0; k < 3; k++) {
        b.quad(edge(k, 1), edge(k + 1, 1), spine[k + 1], spine[k], tint(color, 0.88));
        b.quad(spine[k], spine[k + 1], edge(k + 1, -1), edge(k, -1), tint(color, 1.14));
      }
    }
    b.cylinder(tx, ty - 0.07, tz, 0.055, 0.07, [0.5, 0.24, 0.06], 6);
    if (b.fine) for (const a of [0.4, 1.4, 2.6]) b.addFacetedCrown(v3(tx + Math.cos(a) * 0.05, ty - 0.07, tz + Math.sin(a) * 0.05), 0.03, 0.035, a, [0.5, 0.2, 0.04]);
  }, scale);
}

export function cypress(b: Builder, x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0, 0, 0.035, 0.14, WOOD, 5);
    const leaf: Rgb = [0.07, 0.2, 0.08];
    if (!b.fine) return b.lathe(0, 0.1, 0, [[0.07, 0], [0.13, 0.18], [0.115, 0.5], [0.06, 0.82], [0, 1.02]], leaf, 7, 1.35);
    [[0.24, 0.12, 0.18], [0.42, 0.13, 0.2], [0.6, 0.115, 0.2], [0.78, 0.09, 0.2], [0.94, 0.06, 0.2]].forEach(([y, r, h], i) =>
      b.addFacetedCrown(v3(0.01 * (i % 2), y, 0), r, h, i * 1.1, tint(leaf, 0.85 + i * 0.13)));
  }, scale);
}

/** Árvore de copa redonda: oliveira, tamareira anã, ameixeira. */
export function roundTree(b: Builder, x: number, z: number, scale: number, leaf: Rgb): void {
  b.at(x, 0, z, 0, () => {
    if (!b.fine) {
      b.beam([0, 0, 0], [0.04, 0.34, 0.02], 0.07, WOOD);
      b.beam([0.03, 0.28, 0.01], [-0.1, 0.46, 0], 0.045, WOOD);
    } else {
      b.limb([[0, 0, 0, 0.055], [0.01, 0.12, 0, 0.034], [0.04, 0.36, 0.02, 0.03]], tint(WOOD, 1.25), 6);
      b.limb([[0.02, 0.22, 0.01, 0.024], [-0.1, 0.46, 0, 0.016]], tint(WOOD, 1.25), 5);
      b.limb([[0.02, 0.26, 0.01, 0.022], [0.14, 0.44, 0.06, 0.014]], tint(WOOD, 1.25), 5);
      for (const [cx, cy, cz, r, light] of [[0.17, 0.5, 0.05, 0.125, 0.85], [-0.02, 0.48, 0.14, 0.12, 0.92], [0.12, 0.62, 0.08, 0.12, 1.22]]) {
        b.addFacetedCrown(v3(cx, cy, cz), r, r * 0.86, cx * 20, tint(leaf, light));
      }
    }
    b.addFacetedCrown(v3(0.05, 0.52, -0.02), b.fine ? 0.17 : 0.21, 0.17, 0.3, leaf);
    b.addFacetedCrown(v3(-0.12, 0.54, 0.02), 0.15, 0.14, 1.2, tint(leaf, 1.15));
    b.addFacetedCrown(v3(0.0, 0.67, -0.03), 0.14, 0.13, 2.1, tint(leaf, 1.35));
  }, scale);
}

export function bush(b: Builder, x: number, y: number, z: number, r: number, color: Rgb = LEAF): void {
  b.addFacetedCrown(v3(x, y + r * 0.6, z), r, r * 0.75, x * 7 + z * 3, color);
}

export function crate(b: Builder, x: number, y: number, z: number, s: number, yaw = 0.2): void {
  b.at(x, y, z, yaw, () => {
    b.box(0, 0, 0, s, s * 0.85, s, tint(WOOD, 1.5));
    b.faces(s, s, () => {
      b.beam([-s / 2, 0.01, 0.004], [s / 2, s * 0.84, 0.004], s * 0.12, tint(WOOD, 0.95));
      b.box(0, 0, 0, s, s * 0.12, 0.014, tint(WOOD, 0.95));
      b.box(0, s * 0.73, 0, s, s * 0.12, 0.014, tint(WOOD, 0.95));
    });
  });
}

export function barrel(b: Builder, x: number, y: number, z: number, h: number): void {
  const r = h * 0.36;
  b.lathe(x, y, z, [[r * 0.8, 0], [r, h * 0.35], [r, h * 0.65], [r * 0.8, h]], tint(WOOD, 1.45), b.fine ? 12 : 8, 0.82);
  for (const t of b.fine ? [0.06, 0.24, 0.7, 0.88] : [0.22, 0.72]) b.cylinder(x, y + h * t, z, r * (Math.abs(t - 0.5) > 0.35 ? 0.9 : 1.03), h * 0.06, IRON, 8);
  if (b.fine) b.cylinder(x, y + h, z, r * 0.72, h * 0.01, tint(WOOD, 1.1), 10);
}

export function amphora(b: Builder, x: number, y: number, z: number, h: number, color: Rgb = CLAY): void {
  b.lathe(x, y, z, [[h * 0.1, 0], [h * 0.26, h * 0.45], [h * 0.22, h * 0.65], [h * 0.09, h * 0.8], [h * 0.14, h]], color, 7);
  if (!b.fine) return;
  b.cylinder(x, y + h * 0.48, z, h * 0.262, h * 0.06, tint(color, 0.6), 8);
  b.cylinder(x, y + h, z, h * 0.09, h * 0.012, DARK, 7);
  for (const [dx, dz] of [[0.7, -0.7], [-0.7, 0.7]]) {
    const at = (r: number, t: number): [number, number, number, number] => [x + dx * h * r, y + h * t, z + dz * h * r, h * 0.028];
    b.limb([at(0.1, 0.9), at(0.24, 0.86), at(0.22, 0.64)], color, 4);
  }
}

export function sack(b: Builder, x: number, y: number, z: number, r: number, color: Rgb = [0.66, 0.54, 0.34]): void {
  b.lathe(x, y, z, [[r * 0.92, 0], [r * 1.1, r * 0.3], [r * 1.06, r * 0.75], [r * 0.4, r * 1.35], [r * 0.62, r * 1.65]], color, 7, 0.9);
  if (b.fine) b.cylinder(x, y + r * 1.27, z, r * 0.47, r * 0.16, tint(WOOD, 1.5), 7);
}

/** Tora deitada ao longo de X. */
export function log(b: Builder, x: number, y: number, z: number, length: number, r: number): void {
  const sides = b.fine ? 9 : 6;
  const p = (i: number, end: number) =>
    v3(x + (end * length) / 2, y + r + Math.sin((i * Math.PI * 2) / sides) * r, z + Math.cos((i * Math.PI * 2) / sides) * r);
  if (b.fine) {
    // Tocos dos galhos cortados
    for (const [t, a] of [[-0.24, 1.1], [0.16, 0.5]]) {
      const at = (k: number): [number, number, number] => [x + t * length + (k - 1) * r * 0.5, y + r + Math.sin(a) * r * k, z + Math.cos(a) * r * k];
      b.beam(at(0.8), at(1.3), r * 0.42, tint(WOOD, 1.4));
    }
  }
  for (let i = 0; i < sides; i++) {
    b.quad(p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1), tint(WOOD, [1, 1.3, 0.86][i % 3]));
    b.tri(v3(x + length / 2, y + r, z), p(i + 1, 1), p(i, 1), [0.62, 0.42, 0.2]);
    b.tri(v3(x + length / 2 + 0.003, y + r, z), p(i + 1, 1).lerp(p(0, 1).setY(y + r).setZ(z), 0.55),
      p(i, 1).lerp(p(0, 1).setY(y + r).setZ(z), 0.55), [0.46, 0.27, 0.12]);
  }
}

/** Roda em pé cujo eixo é Z. */
export function wheel(b: Builder, x: number, y: number, z: number, r: number, color: Rgb = WOOD): void {
  const sides = b.fine ? 14 : 10;
  const p = (i: number, radius: number): [number, number, number] => [
    x + Math.cos((i / sides) * Math.PI * 2) * radius, y + Math.sin((i / sides) * Math.PI * 2) * radius, z,
  ];
  for (let i = 0; i < sides; i++) b.beam(p(i, r), p(i + 1, r), r * 0.2, color);
  for (let i = 0; i < 4; i++) b.beam(p((i * sides) / 8, -r), p((i * sides) / 8, r), r * 0.12, tint(color, 1.3));
  b.beam([x, y, z - 0.03], [x, y, z + 0.03], r * 0.32, IRON);
}

export function cart(b: Builder, x: number, z: number, yaw: number, load: () => void): void {
  b.at(x, 0, z, yaw, () => {
    b.box(0, 0.13, 0, 0.42, 0.03, 0.24, tint(WOOD, 1.4));
    for (const s of [-1, 1]) {
      b.box(0, 0.16, s * 0.12, 0.42, 0.07, 0.02, tint(WOOD, 1.2));
      wheel(b, 0, 0.11, s * 0.15, 0.11);
      b.beam([0.2, 0.14, s * 0.07], [0.45, 0.05, s * 0.05], 0.022, WOOD);
    }
    if (b.fine) {
      // Fueiros, tampa de trás e o eixo
      for (const sx of [-0.19, 0, 0.19]) for (const s of [-1, 1]) b.box(sx, 0.13, s * 0.128, 0.022, 0.14, 0.02, WOOD);
      b.box(-0.205, 0.16, 0, 0.02, 0.07, 0.22, tint(WOOD, 1.3));
      b.beam([0, 0.11, -0.17], [0, 0.11, 0.17], 0.03, WOOD);
      b.beam([0.44, 0.052, -0.06], [0.44, 0.052, 0.06], 0.02, tint(WOOD, 1.2));
    }
    b.at(0, 0.16, 0, 0, load);
  });
}

/** Barraca com toldo listrado, balcão e mercadoria. */
export function stall(b: Builder, w: number, d: number, cloth: Rgb, stripe: Rgb, goods: Rgb[]): void {
  for (const sx of [-1, 1]) {
    b.box(sx * (w / 2 - 0.02), 0, d / 2 - 0.02, 0.03, 0.4, 0.03, WOOD);
    b.box(sx * (w / 2 - 0.02), 0, -d / 2 + 0.02, 0.03, 0.56, 0.03, WOOD);
  }
  const strips = Math.max(4, Math.round(w / 0.09));
  const edge = (i: number) => (i / strips - 0.5) * (w + 0.06);
  // O pano cede no meio, entre os postes
  const folds = b.fine ? 4 : 1;
  const at = (x: number, t: number) => v3(x, 0.4 + 0.18 * t - (b.fine ? 0.05 * Math.sin(Math.PI * t) * Math.cos((x / w) * 2.4) : 0), d / 2 + 0.07 - (d + 0.07) * t);
  for (let i = 0; i < strips; i++) {
    const color = i % 2 ? cloth : stripe;
    const [x0, x1] = [edge(i), edge(i + 1)];
    const front = d / 2 + 0.07;
    for (let k = 0; k < folds; k++) {
      const [t0, t1] = [k / folds, (k + 1) / folds];
      b.quad(at(x0, t0), at(x1, t0), at(x1, t1), at(x0, t1), color);
    }
    b.quad(v3(x0, 0.34, front), v3(x1, 0.34, front), v3(x1, 0.4, front), v3(x0, 0.4, front), tint(color, 0.9));
    b.tri(v3(x0, 0.34, front), v3((x0 + x1) / 2, 0.31, front), v3(x1, 0.34, front), tint(color, 0.9));
  }
  if (b.fine) {
    b.beam([-w / 2, 0.385, d / 2 - 0.02], [w / 2, 0.385, d / 2 - 0.02], 0.02, tint(WOOD, 1.3));
    // Mercadoria pendurada, prateleira do fundo e cestos no chão
    b.spread(3, w * 0.6, (x, i) => {
      b.beam([x, 0.38, d / 2 - 0.02], [x, 0.33, d / 2 - 0.02], 0.007, DARK);
      b.addFacetedCrown(v3(x, 0.3, d / 2 - 0.02), 0.026, 0.045, i, goods[i % goods.length]);
    });
    b.box(0, 0.2, -d / 2 + 0.05, w * 0.88, 0.02, 0.1, tint(WOOD, 1.4));
    b.spread(5, w * 0.7, (x, i) => b.lathe(x, 0.22, -d / 2 + 0.05, [[0.022, 0], [0.034, 0.04], [0.016, 0.07], [0.022, 0.085]], i % 2 ? CLAY : goods[i % goods.length], 7));
    b.at(w / 2 + 0.05, 0, d / 2 - 0.04, 0, () => {
      b.cylinder(0, 0, 0, 0.045, 0.07, tint(STRAW, 0.8), 8, 0.06);
      for (const [ox, oz] of [[-0.025, 0.02], [0.025, 0.015], [0, -0.025]]) bush(b, ox, 0.06, oz, 0.028, goods[0]);
    });
  }
  b.box(0, 0, d / 2 - 0.09, w * 0.9, 0.17, 0.15, tint(WOOD, 1.3));
  b.box(0, 0.17, d / 2 - 0.09, w * 0.94, 0.02, 0.18, tint(WOOD, 1.7));
  b.spread(goods.length, w * 0.68, (x, i) => {
    for (const [ox, oz] of [[-0.035, 0.03], [0.035, 0.03], [0, -0.03]]) {
      bush(b, x + ox, 0.19, d / 2 - 0.09 + oz, 0.036, goods[i]);
    }
  });
}

/** Mastro simples com pano pendente e bainha. */
export function banner(
  b: Builder, x: number, y: number, z: number, w: number, h: number, cloth: Rgb, trim: Rgb,
): void {
  if (b.fine) {
    // Pregas do pano, a vara e as franjas
    const folds = Math.max(4, Math.round(w / 0.05));
    const at = (i: number, up: number) => v3(x + (i / folds - 0.5) * w, y + up, z + 0.009 + 0.007 * Math.sin(i * 2.1) * (1 - up / h));
    for (let i = 0; i < folds; i++) {
      const tone = 1 + 0.13 * Math.cos(i * 2.1 + 1);
      for (const [low, high, color] of [[0, h * 0.09, trim], [h * 0.09, h * 0.91, cloth], [h * 0.91, h, trim]] as [number, number, Rgb][]) {
        b.quad(at(i, low), at(i + 1, low), at(i + 1, high), at(i, high), tint(color, tone));
      }
    }
    b.box(x, y, z - 0.004, w * 0.98, h, 0.008, tint(cloth, 0.8));
    b.beam([x - w * 0.56, y + h + 0.006, z + 0.008], [x + w * 0.56, y + h + 0.006, z + 0.008], 0.018, GOLD);
    b.spread(folds, w * 0.9, (dx) => b.box(x + dx, y - 0.022, z + 0.008, 0.012, 0.024, 0.008, GOLD));
  } else {
    b.box(x, y, z, w, h, 0.018, cloth);
    b.box(x, y, z + 0.002, w, h * 0.09, 0.022, trim);
    b.box(x, y + h * 0.91, z + 0.002, w, h * 0.09, 0.022, trim);
  }
  b.plate([[-w * 0.2, h * 0.5], [0, h * 0.34], [w * 0.2, h * 0.5], [0, h * 0.66]], x, y, z + 0.02, 0.01, trim);
}

/** Escudo redondo sobre uma face +Z. */
export function roundShield(b: Builder, x: number, y: number, z: number, r: number, face: Rgb, rim: Rgb): void {
  const disc = (radius: number) => Array.from({ length: 10 }, (_, i): [number, number] => [
    Math.cos((i / 10) * Math.PI * 2) * radius, Math.sin((i / 10) * Math.PI * 2) * radius,
  ]);
  b.plate(disc(r), x, y, z + 0.03, 0.03, rim);
  b.plate(disc(r * 0.78), x, y, z + 0.038, 0.01, face);
  b.plate(disc(r * 0.28), x, y, z + 0.055, 0.02, rim);
  if (b.fine) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88 - r * 0.05, z + 0.03, r * 0.1, r * 0.1, 0.012, GOLD);
  }
}

/** Cavalete com lanças. */
export function spearRack(b: Builder, x: number, z: number, yaw: number): void {
  b.at(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) {
      b.box(s * 0.17, 0, 0, 0.03, 0.3, 0.03, WOOD);
      if (b.fine) b.beam([s * 0.17, 0.02, -0.1], [s * 0.17, 0.2, 0], 0.022, WOOD);
    }
    b.box(0, 0.25, 0, 0.38, 0.03, 0.03, WOOD);
    b.spread(5, 0.26, (sx) => {
      b.beam([sx, 0, 0.09], [sx, 0.52, -0.03], 0.016, tint(WOOD, 1.6));
      if (b.fine) b.plate([[-0.014, 0], [0.014, 0], [0.02, 0.035], [0, 0.11], [-0.02, 0.035]], sx, 0.51, -0.03, 0.012, tint(IRON, 1.7));
      else b.beam([sx, 0.52, -0.03], [sx, 0.6, -0.05], 0.028, IRON);
    });
  });
}

/** Braseiro aceso. */
export function brazier(b: Builder, x: number, y: number, z: number, h: number): void {
  if (b.fine) {
    // Tripé, a taça com brasas e três línguas de fogo
    for (const a of [0.5, 2.6, 4.7]) b.beam([x + Math.cos(a) * h * 0.26, y, z + Math.sin(a) * h * 0.26], [x + Math.cos(a) * h * 0.1, y + h * 0.62, z + Math.sin(a) * h * 0.1], h * 0.07, BRONZE);
    b.lathe(x, y + h * 0.5, z, [[h * 0.07, 0], [h * 0.2, h * 0.1], [h * 0.28, h * 0.28], [h * 0.23, h * 0.3]], BRONZE, 10);
    for (const [dx, dz, up] of [[0, 0, 0.75], [0.1, 0.06, 0.5], [-0.09, 0.08, 0.44], [0.02, -0.1, 0.52]]) {
      b.lathe(x + dx * h, y + h * 0.78, z + dz * h, [[h * 0.1, 0], [h * 0.075, h * up * 0.35], [0, h * up]], up > 0.6 ? [1, 0.62, 0.1] : [1, 0.36, 0.04], 6, 0.8);
    }
    return;
  }
  b.lathe(x, y, z, [[h * 0.22, 0], [h * 0.07, h * 0.2], [h * 0.07, h * 0.6], [h * 0.26, h * 0.8]], BRONZE, 7);
  b.lathe(x, y + h * 0.78, z, [[h * 0.2, 0], [h * 0.12, h * 0.25], [0, h * 0.6]], [1, 0.42, 0.06], 5, 0.75);
}

export function cannon(b: Builder, x: number, y: number, z: number, yaw: number, scale = 1): void {
  b.at(x, y, z, yaw, () => {
    b.box(0, 0.06, -0.04, 0.1, 0.05, 0.26, tint(WOOD, 1.2));
    if (b.fine) {
      b.limb([[0, 0.135, -0.19, 0.016], [0, 0.138, -0.15, 0.022], [0, 0.14, -0.13, 0.055], [0, 0.15, -0.02, 0.05], [0, 0.17, 0.18, 0.038], [0, 0.176, 0.23, 0.052], [0, 0.178, 0.255, 0.05]], tint(IRON, 0.55), 9);
      b.beam([0, 0.178, 0.25], [0, 0.18, 0.285], 0.045, DARK);
      for (const s of [-1, 1]) b.beam([s * 0.045, 0.1, -0.02], [s * 0.03, 0.03, -0.3], 0.036, tint(WOOD, 1.4));
    } else {
      b.beam([0, 0.14, -0.13], [0, 0.18, 0.24], 0.085, IRON);
      b.beam([0, 0.176, 0.2], [0, 0.184, 0.26], 0.105, tint(IRON, 0.8));
    }
    for (const s of [-1, 1]) b.at(s * 0.08, 0, 0, QUARTER, () => wheel(b, 0, 0.09, 0, 0.09));
  }, scale);
}

/** Merlões ao longo de X, centrados. `steps` > 1 gera ameias escalonadas; `round` arredonda o topo. */
export function merlons(
  b: Builder, y: number, z: number, length: number, size: number, color: Rgb,
  { steps = 1, round = false, depth = 0.06 } = {},
): void {
  const count = Math.max(2, Math.round(length / (size * 1.75)));
  b.spread(count, length - size, (x) => {
    if (round) {
      const r = size / 2;
      const arc = Array.from({ length: 5 }, (_, i): [number, number] => [
        Math.cos((Math.PI * i) / 4) * r, size * 0.55 + Math.sin((Math.PI * i) / 4) * r,
      ]);
      b.plate([[-r, 0], [r, 0], ...arc], x, y, z + depth / 2, depth, color);
      return;
    }
    for (let i = 0; i < steps; i++) {
      b.box(x, y + (size * i) / steps, z, size * (1 - i / steps), size / steps, depth, tint(color, 1 + i * 0.04));
    }
    // Pedra de topo, com a pingadeira
    if (b.fine && steps === 1 && size > 0.05) b.box(x, y + size, z, size * 1.16, size * 0.2, depth * 1.2, tint(color, 1.1));
  });
}

/** Coroa os quatro lados de um bloco `w` x `d` com merlões. */
export function crown(
  b: Builder, y: number, w: number, d: number, size: number, color: Rgb,
  options: { steps?: number; round?: boolean; depth?: number } = {},
): void {
  const inset = (options.depth ?? 0.06) / 2;
  for (const s of [-1, 1]) {
    merlons(b, y, s * (d / 2 - inset), w, size, color, options);
    b.at(s * (w / 2 - inset), 0, 0, QUARTER, () => merlons(b, y, 0, d, size, color, options));
  }
}
