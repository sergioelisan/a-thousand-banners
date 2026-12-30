// Cavalos, com arreios de cada civilização, o trenó de cães dos inuítes, o camelo e o carro de guerra egípcio.

import { BRONZE, DARK, GOLD, WOOD } from "../architecture/kit";
import { tint, v3, type Rgb } from "../lowpoly";
import { HAIR, LEATHER, LINEN, RED, STEEL } from "./gear";
import type { Figure as Builder, Point, Ring, Skin } from "./figure";
import type { Army } from "./nations";
import { BEAST_BONES, ELEPHANT_BONES, Q, type Beast, type Drive, type Part } from "./rig";

type Player = { primary: Rgb; accent: Rgb };

/** Peça de máquina com um osso só, que devolve: roda, hélice, braço de catapulta. O que `draw` desenha se move em torno de `pivot`. */
export function moving(b: Builder, drive: Drive, pivot: Point, size: number, draw: () => void, phase = 0): number {
  return b.actor(1, (placed): Part => ({ ...placed, type: "part", drive, pivot, size, phase }), draw).base;
}

const mirror = (p: Point): Point => [p[0], p[1], -p[2]];

interface Body {
  coat: Rgb;
  /** Traseira e dianteira do lado direito: quadril, joelho e pata. */
  legs: [[Point, Point, Point], [Point, Point, Point]];
  /** Raios da coxa, do joelho e da canela. */
  thick: [number, number, number];
  hoof: Rgb;
  neck: Point; head: Point; tail: Point;
  stride: number;
  heavy?: boolean;
  harnessed?: boolean;
  trunk?: Point; tip?: Point; ears?: [Point, Point];
}

/** Animal de quatro patas: reserva os ossos, desenha as patas e chama `draw` para o resto. */
function quadruped(b: Builder, body: Body, draw: () => void): void {
  const { coat, legs: [hind, fore], thick: [r0, r1, r2] } = body;
  const all = [hind, hind.map(mirror), fore, fore.map(mirror)];
  const scale = b.scale;
  b.actor(body.trunk ? ELEPHANT_BONES : BEAST_BONES, (placed): Beast => ({
    ...placed, type: "beast", stride: body.stride * scale, heavy: Boolean(body.heavy), harnessed: Boolean(body.harnessed),
    hips: all.map((leg) => leg[0]), knees: all.map((leg) => leg[1]), feet: all.map((leg) => leg[2]),
    neck: body.neck, head: body.head, tail: body.tail, trunk: body.trunk, tip: body.tip, ears: body.ears,
  }), () => {
    all.forEach(([hip, knee, foot], i) => {
      const [upper, lower] = [Q.LEGS + i * 2, Q.LEGS + i * 2 + 1];
      const at = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      b.tube([
        { at: hip, r: [r0 * 1.15, r0 * 0.8], skin: [Q.BODY, upper, 0.6] }, { at: at(hip, knee, 0.45), r: r0 * 0.82, skin: upper },
        { at: at(hip, knee, 0.88), r: r1, skin: [upper, lower, 0.25] }, { at: at(knee, foot, 0.12), r: r1, skin: [upper, lower, 0.75] },
        { at: at(knee, foot, 0.5), r: r2, skin: lower }, { at: at(knee, foot, 0.93), r: r2 * 1.12, skin: lower },
      ], (row, k) => tint(coat, (row > 2 ? 0.8 : 0.94) * (k % 2 ? 0.96 : 1.04)), 7);
      b.tube([{ at: [foot[0], foot[1] + 0.02, foot[2]], r: r2 * 1.15, skin: lower }, { at: [foot[0] + 0.012, foot[1] - 0.028, foot[2]], r: r2 * 1.45, skin: lower }], body.hoof, 7);
    });
    b.on(Q.BODY, draw);
  });
}

/** Corpo, pescoço, cabeça, crina e cauda de cavalo ou mula; `tack` põe os arreios. */
function equine(b: Builder, coat: Rgb, mane: Rgb, harnessed: boolean, tack: () => void, ears = 1): void {
  const chin = tint(coat, 0.72);
  quadruped(b, {
    coat, hoof: DARK, thick: [0.082, 0.042, 0.027], stride: 1.75, harnessed,
    legs: [[[-0.27, 0.52, 0.082], [-0.33, 0.28, 0.085], [-0.29, 0.045, 0.085]], [[0.22, 0.5, 0.08], [0.25, 0.27, 0.082], [0.23, 0.045, 0.082]]],
    neck: [0.24, 0.62, 0], head: [0.43, 0.93, 0], tail: [-0.4, 0.62, 0],
  }, () => {
    b.loftX([[-0.415, 0.585, 0.05, 0.045], [-0.37, 0.58, 0.12, 0.105], [-0.27, 0.565, 0.16, 0.142], [-0.12, 0.55, 0.158, 0.15], [0.04, 0.535, 0.155, 0.148], [0.18, 0.55, 0.165, 0.142], [0.29, 0.58, 0.14, 0.11], [0.35, 0.6, 0.07, 0.06]],
      (_, k) => tint(coat, k > 2 && k < 7 ? 0.86 : 1.05), 11);
    const throat: Ring[] = [
      { at: [0.2, 0.61, 0], r: [0.125, 0.09], skin: Q.BODY }, { at: [0.29, 0.7, 0], r: [0.105, 0.07], skin: [Q.BODY, Q.NECK, 0.5] },
      { at: [0.36, 0.81, 0], r: [0.085, 0.056], skin: Q.NECK }, { at: [0.42, 0.92, 0], r: [0.072, 0.05], skin: [Q.NECK, Q.HEAD, 0.4] }, { at: [0.45, 0.965, 0], r: 0.045, skin: Q.HEAD },
    ];
    b.tube(throat, (_, k) => tint(coat, k % 2 ? 0.96 : 1.05), 8);
    b.on(Q.HEAD, () => {
      b.tube([{ at: [0.42, 0.95, 0], r: [0.058, 0.046] }, { at: [0.5, 0.905, 0], r: [0.066, 0.05] }, { at: [0.585, 0.835, 0], r: [0.044, 0.036] }, { at: [0.645, 0.785, 0], r: [0.04, 0.036] }], (row) => (row === 2 ? chin : coat), 8);
      for (const s of [-1, 1]) {
        b.tube([{ at: [0.415, 0.985, s * 0.03], r: 0.02 }, { at: [0.405, 0.985 + 0.05 * ears, s * 0.042], r: [0.02, 0.012] }, { at: [0.415, 0.985 + 0.085 * ears, s * 0.044], r: 0.005 }], tint(coat, 0.95), 5);
        b.box(0.495, 0.915, s * 0.047, 0.024, 0.02, 0.012, DARK);
        b.box(0.652, 0.79, s * 0.022, 0.012, 0.012, 0.012, DARK);
      }
      b.tube([{ at: [0.44, 1.0, 0], r: [0.03, 0.022] }, { at: [0.49, 0.96, 0], r: [0.022, 0.018] }], mane, 5);
    });
    // Crina em mechas e cauda que balança
    for (let i = 0; i < 7; i++) {
      const [x, y] = [0.17 + i * 0.037, 0.73 + i * 0.041];
      b.on(i < 1 ? Q.BODY : i < 6 ? Q.NECK : Q.HEAD, () => b.tube([{ at: [x, y, 0], r: [0.036, 0.022] }, { at: [x - 0.045, y - 0.012, 0.045], r: [0.024, 0.014] }, { at: [x - 0.05, y - 0.07, 0.066], r: 0.008 }], tint(mane, i % 2 ? 1.5 : 1), 5));
    }
    b.tube([{ at: [-0.4, 0.63, 0], r: 0.025, skin: Q.BODY }, { at: [-0.46, 0.6, 0], r: 0.034, skin: [Q.BODY, Q.TAIL, 0.5] }, { at: [-0.5, 0.45, 0], r: 0.044, skin: Q.TAIL }, { at: [-0.51, 0.27, 0], r: 0.034, skin: Q.TAIL }, { at: [-0.5, 0.17, 0], r: 0.01, skin: Q.TAIL }],
      (_, k) => tint(mane, k % 2 ? 1.5 : 1.1), 6);
    // Os arreios acompanham a parte do corpo em que ficam
    b.on((p): Skin => (p.x > 0.405 && p.y > 0.7 ? Q.HEAD : p.x > 0.25 && p.y > 0.66 ? Q.NECK : Q.BODY), tack);
  });
}

/** Mula de carga do Mercador. */
export function mule(b: Builder, load: () => void): void {
  equine(b, [0.3, 0.22, 0.16], [0.1, 0.07, 0.05], true, load, 1.5);
}

export function horse(b: Builder, army: Army, age: number, { primary, accent }: Player, rider?: () => void): void {
  const coat = army.horse;
  const mane = coat[0] > 0.45 ? tint(coat, 0.5) : HAIR;
  equine(b, coat, mane, !rider, () => {
  // Cabresto e rédeas
  for (const [x, y, r] of [[0.575, 0.843, 0.042], [0.47, 0.935, 0.06]]) b.tube([{ at: [x, y, 0], r: [r * 1.12, r * 0.92] }, { at: [x + 0.018, y - 0.015, 0], r: [r * 1.12, r * 0.92] }], x > 0.5 ? accent : LEATHER, 8);
  for (const s of [-1, 1]) b.tube([{ at: [0.57, 0.8, s * 0.05], r: 0.007, skin: Q.HEAD }, { at: [0.36, 0.77, s * 0.082], r: 0.007, skin: Q.NECK }, { at: [0.14, 0.82, s * 0.075], r: 0.007, skin: Q.BODY }], LEATHER, 3);

  // Manta e sela
  const drape = (x0: number, x1: number, low: number, color: Rgb, trim: Rgb) => {
    const mid = (x0 + x1) / 2;
    b.box(mid, 0.69, 0, x1 - x0, 0.035, 0.24, color);
    for (const s of [-1, 1]) {
      b.box(mid, low, s * 0.158, x1 - x0, 0.72 - low, 0.024, color);
      b.box(mid, low, s * 0.162, x1 - x0 + 0.008, 0.035, 0.026, trim);
    }
  };
  if (army.barding === "pelt" && age < 2) {
    // Pele de leopardo macedônica
    drape(-0.2, 0.13, 0.5, [0.6, 0.36, 0.1], primary);
    for (const s of [-1, 1]) for (const [x, y] of [[-0.14, 0.62], [-0.04, 0.57], [0.06, 0.64], [-0.02, 0.67]]) b.box(x, y, s * 0.166, 0.035, 0.03, 0.022, DARK);
  } else drape(-0.22, 0.13, 0.46, primary, accent);
  b.box(-0.05, 0.72, 0, 0.21, 0.035, 0.2, LEATHER);
  b.box(-0.16, 0.73, 0, 0.035, 0.09, 0.19, LEATHER);
  b.beam([0.14, 0.6, -0.15], [0.33, 0.58, 0], 0.03, accent);
  b.beam([0.14, 0.6, 0.15], [0.33, 0.58, 0], 0.03, accent);

  if (age === 2) {
    // Montaria pesada da Idade Média: escamas para persas e chineses, caparazão para os demais
    const scaled = army.barding === "scale" || army.barding === "tassels";
    for (const s of [-1, 1]) {
      for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
        const x = -0.36 + i * 0.085;
        const color = scaled ? tint(r % 2 && army.barding === "tassels" ? primary : STEEL, (r + i) % 2 ? 0.75 : 1.15) : r === 0 ? accent : tint(primary, i % 2 ? 0.88 : 1.08);
        b.box(x, 0.32 + r * 0.085, s * (0.165 + (3 - r) * 0.008), 0.086, 0.088, 0.02, color);
      }
    }
    b.box(0.375, 0.36, 0, 0.03, 0.26, 0.26, scaled ? STEEL : primary);
    b.box(0.378, 0.35, 0, 0.032, 0.05, 0.27, accent);
    b.beam([0.44, 0.99, 0], [0.6, 0.875, 0], 0.075, STEEL);
    b.beam([0.5, 0.98, 0], [0.56, 1.04, 0], 0.026, GOLD);
  } else if (age === 3) {
    // Coldres e porta-mantas
    for (const s of [-1, 1]) b.beam([0.1, 0.72, s * 0.15], [0.17, 0.52, s * 0.18], 0.06, LEATHER);
    b.beam([-0.22, 0.76, -0.15], [-0.22, 0.76, 0.15], 0.085, accent);
  }
  switch (army.barding) {
    case "plumes":
      for (const [i, z] of [-0.03, 0, 0.03].entries()) b.beam([0.42, 1.0, z], [0.36, 1.25 - Math.abs(i - 1) * 0.04, z * 2.4], 0.036, i % 2 ? LINEN : primary);
      b.box(0.42, 0.98, 0, 0.055, 0.04, 0.1, GOLD);
      break;
    case "tassels":
      for (const x of [-0.3, 0.33]) for (const s of [-1, 1]) b.beam([x, 0.62, s * 0.13], [x, 0.44, s * 0.15], 0.038, RED);
      b.beam([0.42, 1.0, 0], [0.42, 1.15, 0], 0.045, RED);
      break;
    case "scale":
      if (age < 2) for (let i = 0; i < 3; i++) b.box(0.385 - i * 0.006, 0.52 + i * 0.06, 0, 0.025, 0.055, 0.17, i % 2 ? BRONZE : GOLD);
      for (let i = 0; i < 4; i++) b.addFacetedCrown(v3(0.27 + i * 0.05, 0.76 + i * 0.055, 0.085), 0.02, 0.02, 0, GOLD);
      break;
    case "saddle":
      for (const s of [-1, 1]) for (const x of [0.2, 0.27]) b.at(x, 0.585, s * 0.135, s > 0 ? 0 : Math.PI, () => b.box(0, -0.022, 0, 0.045, 0.045, 0.03, GOLD));
      break;
    default:
  }
    if (rider) b.on(Q.BODY, rider);
  });
}

/** Um cão de trenó, voltado para +X, com cerca de 0,4 de altura. */
function husky(b: Builder, fur: Rgb, harness: Rgb): void {
  quadruped(b, {
    coat: fur, hoof: LINEN, thick: [0.045, 0.026, 0.018], stride: 0.95, harnessed: true,
    legs: [[[-0.14, 0.21, 0.045], [-0.175, 0.115, 0.046], [-0.145, 0.03, 0.046]], [[0.11, 0.21, 0.045], [0.125, 0.115, 0.046], [0.11, 0.03, 0.046]]],
    neck: [0.12, 0.27, 0], head: [0.2, 0.36, 0], tail: [-0.19, 0.27, 0],
  }, () => {
    b.loftX([[-0.2, 0.235, 0.05, 0.045], [-0.1, 0.23, 0.072, 0.062], [0.08, 0.235, 0.09, 0.076], [0.17, 0.265, 0.062, 0.055]], (_, k) => (k > 2 && k < 6 ? LINEN : tint(fur, k % 2 ? 0.9 : 1.1)), 9);
    b.tube([{ at: [0.11, 0.27, 0], r: 0.066, skin: Q.BODY }, { at: [0.17, 0.33, 0], r: 0.055, skin: Q.NECK }, { at: [0.21, 0.37, 0], r: 0.045, skin: Q.HEAD }], fur, 7);
    b.on(Q.HEAD, () => {
      b.tube([{ at: [0.18, 0.375, 0], r: 0.045 }, { at: [0.235, 0.37, 0], r: 0.047 }, { at: [0.275, 0.345, 0], r: 0.025 }, { at: [0.325, 0.337, 0], r: 0.018 }], (row) => (row ? LINEN : fur), 7);
      b.box(0.335, 0.335, 0, 0.016, 0.018, 0.024, DARK);
      for (const s of [-1, 1]) {
        b.tube([{ at: [0.2, 0.4, s * 0.026], r: 0.018 }, { at: [0.198, 0.46, s * 0.032], r: 0.004 }], fur, 4);
        b.box(0.262, 0.372, s * 0.026, 0.014, 0.013, 0.012, DARK);
      }
    });
    b.tube([{ at: [-0.19, 0.265, 0], r: 0.026, skin: Q.BODY }, { at: [-0.24, 0.34, 0], r: 0.036, skin: Q.TAIL }, { at: [-0.215, 0.405, 0], r: 0.036, skin: Q.TAIL }, { at: [-0.155, 0.405, 0], r: 0.012, skin: Q.TAIL }], (row) => (row > 1 ? LINEN : fur), 6);
    b.tube([{ at: [0.035, 0.232, 0], r: [0.094, 0.082] }, { at: [0.068, 0.234, 0], r: [0.096, 0.084] }], harness, 9);
  });
}

/** Trenó de cães: quatro cães em leque e o qamutiik de madeira e osso. */
export function dogsled(b: Builder, age: number, { primary, accent }: Player): void {
  const furs: Rgb[] = [[0.2, 0.2, 0.22], [0.44, 0.33, 0.22], [0.3, 0.28, 0.27], [0.56, 0.5, 0.44]];
  for (const [i, [x, z]] of [[0.58, -0.17], [0.58, 0.17], [0.2, -0.26], [0.2, 0.26]].entries()) {
    b.at(x, 0, z, 0, () => husky(b, furs[i], i % 2 ? accent : primary), 1.05);
    b.beam([x - 0.1, 0.24, z], [-0.14, 0.12, z * 0.3], 0.012, LEATHER);
  }
  const bone: Rgb = [0.84, 0.81, 0.73];
  for (const s of [-1, 1]) {
    b.beam([-0.72, 0.04, s * 0.14], [-0.14, 0.04, s * 0.14], 0.045, tint(WOOD, 1.5));
    b.beam([-0.15, 0.04, s * 0.14], [-0.03, 0.15, s * 0.14], 0.042, tint(WOOD, 1.5));
    b.box(-0.43, 0.0, s * 0.14, 0.58, 0.02, 0.05, bone);
    b.beam([-0.7, 0.08, s * 0.12], [-0.8, 0.46, s * 0.1], 0.03, age >= 3 ? tint(WOOD, 1.8) : bone);
  }
  b.beam([-0.8, 0.45, -0.12], [-0.8, 0.45, 0.12], 0.03, primary);
  for (let i = 0; i < 7; i++) b.box(-0.68 + i * 0.09, 0.075, 0, 0.055, 0.024, 0.38, tint(WOOD, i % 2 ? 1.7 : 2));
  // Peles e a carga amarrada
  b.box(-0.42, 0.1, 0, 0.34, 0.035, 0.31, [0.6, 0.5, 0.36]);
  b.box(-0.42, 0.115, 0, 0.12, 0.03, 0.32, primary);
  b.box(-0.17, 0.1, 0, 0.13, 0.11, 0.24, [0.46, 0.33, 0.19]);
  b.box(-0.17, 0.13, 0, 0.14, 0.022, 0.25, accent);
}

/** Dromedário de montaria, com a sela alta e as borlas. A sela fica atrás da corcova, a 0,62. */
export function camel(b: Builder, age: number, { primary, accent }: Player, rider: () => void): void {
  const coat: Rgb = [0.6, 0.41, 0.22];
  quadruped(b, {
    coat, hoof: tint(coat, 0.6), thick: [0.078, 0.046, 0.028], stride: 1.8,
    legs: [[[-0.27, 0.64, 0.085], [-0.33, 0.35, 0.09], [-0.29, 0.045, 0.09]], [[0.22, 0.62, 0.085], [0.25, 0.34, 0.09], [0.23, 0.045, 0.09]]],
    neck: [0.32, 0.68, 0], head: [0.57, 1.02, 0], tail: [-0.41, 0.72, 0],
  }, () => {
  b.loftX([[-0.42, 0.68, 0.05, 0.05], [-0.35, 0.68, 0.135, 0.115], [-0.14, 0.67, 0.17, 0.155], [0.12, 0.66, 0.175, 0.152], [0.28, 0.68, 0.13, 0.105], [0.35, 0.69, 0.06, 0.055]], (_, k) => tint(coat, k > 2 && k < 7 ? 0.85 : 1.06), 11);
  b.loftY([[0.78, 0.17, 0.115, 0.08], [0.88, 0.12, 0.08, 0.08], [0.96, 0.05, 0.035, 0.07], [0.975, 0.01, 0.01, 0.07]], (_, k) => tint(coat, k % 2 ? 0.86 : 0.98), 9);
  // Pescoço em curva e a cabeça erguida
  b.tube([{ at: [0.27, 0.68, 0], r: [0.105, 0.08], skin: Q.BODY }, { at: [0.41, 0.645, 0], r: [0.085, 0.064], skin: [Q.BODY, Q.NECK, 0.6] }, { at: [0.52, 0.72, 0], r: [0.068, 0.054], skin: Q.NECK }, { at: [0.57, 0.86, 0], r: 0.054, skin: Q.NECK }, { at: [0.575, 1.01, 0], r: 0.05, skin: [Q.NECK, Q.HEAD, 0.5] }],
    (_, k) => tint(coat, k % 2 ? 0.94 : 1.05), 8);
  b.on(Q.HEAD, () => {
    b.tube([{ at: [0.54, 1.03, 0], r: 0.05 }, { at: [0.62, 1.02, 0], r: [0.052, 0.045] }, { at: [0.71, 0.975, 0], r: [0.036, 0.034] }, { at: [0.77, 0.945, 0], r: [0.036, 0.034] }], (row) => tint(coat, row === 2 ? 0.8 : 1.08), 8);
    b.beam([0.68, 1.0, -0.042], [0.68, 1.0, 0.042], 0.03, accent);
    for (const s of [-1, 1]) {
      b.tube([{ at: [0.545, 1.06, s * 0.035], r: 0.014 }, { at: [0.52, 1.105, s * 0.05], r: 0.005 }], coat, 4);
      b.box(0.635, 1.025, s * 0.042, 0.022, 0.02, 0.012, DARK);
    }
  });
  b.tube([{ at: [-0.41, 0.72, 0], r: 0.02, skin: Q.BODY }, { at: [-0.46, 0.56, 0], r: 0.017, skin: Q.TAIL }, { at: [-0.47, 0.42, 0], r: 0.026, skin: Q.TAIL }], tint(coat, 0.85), 5);
  for (const s of [-1, 1]) {
    // Manta, alforjes e borlas
    b.box(-0.14, 0.52, s * 0.172, 0.34, 0.27, 0.024, primary);
    for (let i = 0; i < 4; i++) b.box(-0.26 + i * 0.08, 0.6, s * 0.186, 0.045, 0.045, 0.012, i % 2 ? GOLD : accent);
    for (let i = 0; i < 5; i++) b.beam([-0.28 + i * 0.07, 0.53, s * 0.175], [-0.28 + i * 0.07, 0.44, s * 0.18], 0.022, i % 2 ? accent : RED);
  }
  b.box(-0.14, 0.78, 0, 0.36, 0.045, 0.32, primary);
  b.box(-0.16, 0.82, 0, 0.22, 0.05, 0.2, LEATHER);
  for (const x of [-0.29, -0.03]) b.beam([x, 0.8, 0], [x, 0.97, 0], 0.045, tint(WOOD, 1.6));
  for (const s of [-1, 1]) b.tube([{ at: [0.7, 0.98, s * 0.04], r: 0.006, skin: Q.HEAD }, { at: [0.45, 0.86, s * 0.08], r: 0.006, skin: Q.NECK }, { at: [0, 0.92, s * 0.08], r: 0.006, skin: Q.BODY }], LEATHER, 3);
  b.on(Q.NECK, () => b.beam([0.55, 0.78, 0], [0.55, 0.64, 0], 0.05, RED));
  if (age >= 2) b.box(0.42, 0.56, 0, 0.05, 0.16, 0.16, tint(STEEL, 1.1));
  rider();
  });
}

/** Desenha a montaria do povo e chama `rider` com a origem na sela. */
export function mount(b: Builder, army: Army, age: number, player: Player, rider: () => void, scale: number): void {
  if (army.mount === "sled") {
    dogsled(b, age, player);
    b.at(-0.46, -0.08, 0, 0, rider, scale);
  } else {
    horse(b, army, age, player, () => b.at(-0.05, 0.4, 0, 0, rider, scale));
  }
}

/** Carro leve egípcio: raios finos, caixa dourada, estojo de arco e parelha emplumada. */
export function chariot(b: Builder, army: Army, age: number, player: Player, crew: (x: number, z: number, driver: boolean) => void): void {
  const { primary, accent } = player;
  for (const s of [-1, 1]) b.at(0.38, 0, s * 0.17, 0, () => horse(b, army, Math.min(age, 1), player), 0.82);
  b.at(-0.42, 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      const rim = (i: number, r: number): [number, number, number] => [Math.cos((i / 12) * Math.PI * 2) * r, 0.25 + Math.sin((i / 12) * Math.PI * 2) * r, s * 0.29];
      moving(b, "wheel", [0, 0.25, 0], 0.24, () => {
        for (let i = 0; i < 12; i++) b.beam(rim(i, 0.22), rim(i + 1, 0.22), 0.04, i % 3 ? GOLD : primary);
        for (let i = 0; i < 6; i += 1) b.beam([0, 0.25, s * 0.29], rim(i * 2, 0.21), 0.022, tint(WOOD, 1.8));
        b.beam([0, 0.25, s * 0.25], [0, 0.25, s * 0.33], 0.065, GOLD);
      });
      // Lateral com painel pintado e estojo de arco
      b.box(0.02, 0.29, s * 0.19, 0.36, 0.2, 0.022, primary);
      b.box(0.02, 0.47, s * 0.19, 0.38, 0.03, 0.034, GOLD);
      b.box(0.02, 0.29, s * 0.193, 0.37, 0.028, 0.03, accent);
      for (const x of [-0.06, 0.08]) b.box(x, 0.35, s * 0.2, 0.06, 0.085, 0.012, accent);
      b.beam([-0.12, 0.3, s * 0.225], [0.16, 0.6, s * 0.225], 0.055, GOLD);
    }
    b.beam([0, 0.25, -0.3], [0, 0.25, 0.3], 0.036, WOOD);
    b.box(0, 0.255, 0, 0.42, 0.04, 0.38, tint(WOOD, 1.4));
    // Parapeito com disco solar
    b.box(0.2, 0.29, 0, 0.024, 0.27, 0.39, primary);
    b.box(0.2, 0.55, 0, 0.04, 0.03, 0.4, GOLD);
    b.box(0.216, 0.36, 0, 0.012, 0.11, 0.11, GOLD);
    crew(0.05, -0.085, true);
    crew(-0.07, 0.09, false);
  });
  // Timão e jugo
  b.beam([-0.22, 0.3, 0], [0.42, 0.58, 0], 0.036, tint(WOOD, 1.6));
  b.beam([0.42, 0.62, -0.24], [0.42, 0.62, 0.24], 0.036, GOLD);
}

function elephant(b: Builder, cloth: Rgb, trim: Rgb, load: () => void): void {
  const skin: Rgb = [0.27, 0.25, 0.24];
  const ivory: Rgb = [0.82, 0.76, 0.62];
  quadruped(b, {
    coat: skin, hoof: tint(skin, 0.7), thick: [0.115, 0.088, 0.078], stride: 1.25, heavy: true,
    legs: [[[-0.29, 0.52, 0.135], [-0.3, 0.29, 0.14], [-0.28, 0.05, 0.14]], [[0.22, 0.52, 0.135], [0.24, 0.29, 0.14], [0.22, 0.05, 0.14]]],
    neck: [0.32, 0.76, 0], head: [0.36, 0.8, 0], tail: [-0.48, 0.68, 0], trunk: [0.6, 0.74, 0], tip: [0.7, 0.46, 0],
    ears: [[0.4, 0.86, 0.15], [0.4, 0.86, -0.15]],
  }, () => {
    b.loftX([[-0.5, 0.62, 0.08, 0.07], [-0.43, 0.63, 0.21, 0.18], [-0.26, 0.65, 0.275, 0.245], [-0.05, 0.67, 0.285, 0.262], [0.15, 0.665, 0.27, 0.245], [0.32, 0.7, 0.2, 0.175], [0.4, 0.74, 0.12, 0.12]], (_, k) => tint(skin, k % 2 ? 0.95 : 1.05), 12);
    b.on(Q.HEAD, () => {
      b.loftX([[0.3, 0.8, 0.14, 0.12], [0.4, 0.85, 0.19, 0.16], [0.49, 0.84, 0.175, 0.14], [0.57, 0.77, 0.12, 0.1], [0.62, 0.72, 0.07, 0.07]], (_, k) => tint(skin, k % 2 ? 0.98 : 1.08), 11);
      for (const s of [-1, 1]) {
        b.tube([{ at: [0.55, 0.69, s * 0.085], r: 0.024 }, { at: [0.66, 0.6, s * 0.115], r: 0.022 }, { at: [0.77, 0.575, s * 0.12], r: 0.017 }, { at: [0.87, 0.625, s * 0.105], r: 0.006 }], ivory, 6);
        b.box(0.545, 0.83, s * 0.112, 0.026, 0.024, 0.02, DARK);
      }
      // Testeira bordada
      b.box(0.565, 0.875, 0, 0.05, 0.08, 0.13, trim);
      b.box(0.6, 0.8, 0, 0.035, 0.08, 0.07, cloth);
    });
    b.tube([
      { at: [0.57, 0.77, 0], r: 0.075, skin: Q.HEAD }, { at: [0.635, 0.66, 0], r: 0.062, skin: Q.TRUNK }, { at: [0.69, 0.52, 0], r: 0.052, skin: [Q.TRUNK, Q.TIP, 0.3] },
      { at: [0.71, 0.4, 0], r: 0.044, skin: [Q.TRUNK, Q.TIP, 0.8] }, { at: [0.72, 0.28, 0], r: 0.036, skin: Q.TIP }, { at: [0.76, 0.19, 0], r: 0.029, skin: Q.TIP }, { at: [0.82, 0.16, 0], r: 0.024, skin: Q.TIP },
    ], (row, k) => tint(skin, (row % 2 ? 0.92 : 1.02) * (k % 2 ? 0.97 : 1.05)), 8);
    for (const s of [1, -1]) {
      // Orelha em leque, mais larga em cima
      b.on(s > 0 ? Q.EAR_R : Q.EAR_L, () => b.cloth(4, 4, (t, k): Point => [0.4 - 0.13 * t - 0.03 * k, 0.8 + k * -0.15 * (0.75 + 0.5 * t - 0.75 * t * t) + 0.02, s * (0.15 + 0.13 * t - 0.03 * k * k)], (row, k) => tint(skin, 1.12 - row * 0.05 + (k % 2) * 0.05)));
      b.box(-0.06, 0.5, s * 0.268, 0.42, 0.42, 0.024, cloth);
      b.box(-0.06, 0.5, s * 0.272, 0.43, 0.05, 0.026, trim);
      for (let i = 0; i < 7; i++) b.beam([-0.24 + i * 0.06, 0.5, s * 0.274], [-0.24 + i * 0.06, 0.455, s * 0.274], 0.02, GOLD);
    }
    b.box(-0.06, 0.915, 0, 0.42, 0.035, 0.54, cloth);
    b.tube([{ at: [-0.48, 0.68, 0], r: 0.022, skin: Q.BODY }, { at: [-0.54, 0.52, 0], r: 0.015, skin: Q.TAIL }, { at: [-0.55, 0.36, 0], r: 0.012, skin: Q.TAIL }, { at: [-0.55, 0.3, 0], r: 0.024, skin: Q.TAIL }], tint(skin, 0.8), 5);
    load();
  });
}

/** Elefante de guerra com torre no lombo; `crew` põe o condutor no pescoço e dois ocupantes na torre. */
export function warElephant(
  b: Builder, army: Army, age: number, { primary, accent }: Player, crew: (x: number, y: number, z: number, driver: boolean) => void,
): void {
  b.at(0, 0, 0, 0, () => elephant(b, primary, accent, () => {
    if (age >= 2) {
      // Couraça de escamas nos flancos e testeira de aço
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) b.box(-0.32 + i * 0.105, 0.42 + r * 0.09, s * (0.275 + r * 0.004), 0.1, 0.092, 0.02, tint(age === 3 ? GOLD : STEEL, (r + i) % 2 ? 0.7 : 1.1));
      b.on(Q.HEAD, () => {
        b.box(0.6, 0.76, 0, 0.04, 0.17, 0.14, STEEL);
        b.box(0.62, 0.82, 0, 0.03, 0.05, 0.05, GOLD);
      });
    }
    // Torre: caixa com painéis, ameias e o emblema do império
    b.at(-0.08, 0.95, 0, 0, () => {
      b.box(0, 0, 0, 0.42, 0.05, 0.42, tint(WOOD, 1.4));
      for (const s of [-1, 1]) {
        b.box(0, 0.05, s * 0.2, 0.42, 0.17, 0.024, primary);
        b.box(0, 0.2, s * 0.2, 0.44, 0.025, 0.036, GOLD);
        b.box(s * 0.2, 0.05, 0, 0.024, 0.17, 0.42, primary);
        b.box(s * 0.2, 0.2, 0, 0.036, 0.025, 0.44, GOLD);
        for (const x of [-0.12, 0, 0.12]) b.box(x, 0.09, s * 0.213, 0.05, 0.07, 0.012, accent);
      }
      for (const sx of [-1, 1]) b.beam([sx * 0.16, 0.0, -0.27], [sx * 0.16, 0.0, 0.27], 0.03, LEATHER);
    });
    crew(0.32, 0.72, 0, true);
    crew(-0.08, 1.0, 0.1, false);
    crew(-0.08, 1.0, -0.1, false);
  }), 1.12);
}
