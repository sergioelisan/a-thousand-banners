// Bantu: as muralhas curvas de pedra seca do Grande Zimbábue, com frisos em espinha e a torre cônica, casas redondas de
// barro com pinturas geométricas e tetos de palha em cone, o curral no centro, aves de pedra-sabão e acácias.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { amphora, beast, brazier, DARK, GOLD, sack, WOOD, type Ctx, type Style } from "./kit";
import { along, around, coneRoof, corners, standard, THATCH } from "./parts";
import { civic } from "./plans";

const PATTERN: Rgb[] = [[0.88, 0.84, 0.74], [0.1, 0.08, 0.08], [0.66, 0.2, 0.08], [0.14, 0.32, 0.46], [0.86, 0.58, 0.12]];
const SOAPSTONE: Rgb = [0.3, 0.38, 0.36];
const ACACIA: Rgb = [0.2, 0.3, 0.06];
const CATTLE: Rgb[] = [[0.42, 0.2, 0.09], [0.82, 0.76, 0.66], [0.16, 0.11, 0.09]];

function acacia(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0.3, () => {
    b.beam([0, 0, 0], [0.03, 0.36, 0], 0.06, [0.36, 0.25, 0.15]);
    for (const [px, pz] of [[-0.16, 0.05], [0.2, 0.02], [0.02, -0.16], [0.06, 0.16]]) b.beam([0.03, 0.34, 0], [px, 0.6, pz], 0.03, [0.36, 0.25, 0.15]);
    // Copa chata, em guarda-sol
    for (const [px, py, pz, r] of [[0, 0.66, 0, 0.26], [-0.2, 0.62, 0.06, 0.18], [0.24, 0.63, 0, 0.18], [0.04, 0.63, -0.2, 0.17], [0.05, 0.71, 0.04, 0.17]]) b.addFacetedCrown(v3(px, py, pz), r, 0.05, px * 9 + pz, tint(ACACIA, 0.7 + py * 0.7));
  }, scale);
}

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  // Esteio entalhado em losangos
  b.cylinder(x, y, z, r * 1.2, h, m.column, 7, r);
  for (const [i, t] of [0.24, 0.42, 0.6].entries()) b.lathe(x, y + h * t, z, [[r * 1.1, 0], [r * 1.6, h * 0.06], [r * 1.1, h * 0.12]], i % 2 ? m.paint : tint(m.column, 1.3), 4);
  b.cylinder(x, y + h * 0.92, z, r * 1.6, h * 0.08, m.trim, 7);
};

/** Pinturas geométricas na parede redonda, entre `y` e `y + h`. */
function murals({ b, m, age, primary }: Ctx, r: number, y: number, h: number): void {
  if (age === 0) {
    b.cylinder(0, y + h * 0.5, 0, r * 1.01, h * 0.16, m.paint, 14);
    return;
  }
  const sides = Math.max(8, Math.round(r * 34));
  around(b, sides, (i) => b.at(0, y, r, 0, () => {
    const s = (Math.PI * 2 * r) / sides / 2;
    b.plate([[-s * 0.86, h * 0.1], [s * 0.86, h * 0.1], [0, h * 0.5]], 0, 0, 0.012, 0.014, PATTERN[(i % 2) * 2]);
    b.plate([[-s * 0.86, h * 0.92], [0, h * 0.52], [s * 0.86, h * 0.92]], 0, 0, 0.012, 0.014, age >= 2 ? PATTERN[3 + (i % 2)] : m.paint);
    if (age >= 2) b.plate([[-s * 0.4, h * 0.14], [s * 0.4, h * 0.14], [0, h * 0.34]], 0, 0, 0.018, 0.01, i % 2 ? primary : PATTERN[1]);
  }));
}

/** Casa redonda de barro sob o cone de palha. */
function hut(c: Ctx, r: number, h: number): void {
  const { b, m, primary } = c;
  const tall = h * 0.46;
  b.cylinder(0, 0, 0, r * 1.12, 0.04, m.stone, 14);
  b.cylinder(0, 0.03, 0, r, tall, m.wall, 16, r * 0.98);
  murals(c, r, 0.03, tall);
  b.at(0, 0.03, r * 0.98, 0, () => {
    b.arch(0, 0, 0.012, r * 0.42, tall * 0.84, DARK, m.trim, 0.024);
    b.box(-r * 0.09, 0, 0.044, r * 0.2, tall * 0.7, 0.008, tint(WOOD, 1.6));
  });
  coneRoof(b, tall, r * 1.32, h * 0.7, m.roof);
  b.lathe(0, tall + h * 0.52, 0, [[r * 0.3, 0], [r * 0.22, h * 0.05]], tint(m.roof, 0.7), 10);
  b.lathe(0, tall + h * 0.68, 0, [[0.03, 0], [0.045, 0.03], [0.012, 0.06], [0, 0.12]], primary, 6);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  if (long < short * 1.5) return hut(c, short * 0.45, h);
  // Várias casas do mesmo pátio, ligadas pelo muro pintado
  const count = Math.max(2, Math.round(long / (short * 1.05)));
  along(c.b, w, d, () => {
    const { b, m } = c;
    b.masonry(0, 0, -short * 0.1, long * 0.86, h * 0.3, 0.09, m.wall, { vary: 0.1 });
    b.box(0, h * 0.29, -short * 0.1, long * 0.86, 0.03, 0.12, m.paint);
    b.spread(count, long - short * 0.92, (x, i) => b.at(x, 0, i % 2 ? short * 0.04 : -short * 0.02, 0, () => hut(c, short * (i % 2 ? 0.4 : 0.45), h * (i % 2 ? 0.88 : 1))));
  });
}

const house = dressed("bantu", bareHouse);

/** Trecho curvo de muralha de pedra seca, com o friso em espinha no alto. */
function curved({ b, m }: Ctx, r: number, h: number, from: number, turn: number, thick = 0.13): void {
  const count = Math.max(4, Math.round((turn * r) / 0.16));
  for (let i = 0; i < count; i++) {
    const a = from + (turn * (i + 0.5)) / count;
    const w = (turn * r) / count + 0.02;
    b.at(Math.sin(a) * r, 0, Math.cos(a) * r, a, () => {
      b.masonry(0, 0, 0, w, h * (0.97 + 0.03 * (i % 2)), thick, m.stone, { inset: 0.018, course: 0.045, block: 0.08, vary: 0.36 });
      for (const s of [-1, 1]) b.beam([s * w * 0.25 - w * 0.2, h * 0.8, thick / 2], [s * w * 0.25, h * 0.9, thick / 2], 0.02, tint(m.stone, 1.5));
      for (const s of [-1, 1]) b.beam([s * w * 0.25, h * 0.9, thick / 2], [s * w * 0.25 + w * 0.2, h * 0.8, thick / 2], 0.02, tint(m.stone, 1.5));
    });
  }
}

function conical({ b, m }: Ctx, x: number, z: number, r: number, h: number): void {
  const rows = 9;
  for (let i = 0; i < rows; i++) b.cylinder(x, (h * i) / rows, z, r * (1 - (0.42 * i) / rows), h / rows + 0.002, tint(m.stone, i % 2 ? 1.18 : 0.96), 14, r * (1 - (0.42 * (i + 1)) / rows) + 0.008);
  for (let i = 0; i < 14; i++) {
    const [a, q] = [(i / 14) * Math.PI * 2, ((i + 0.5) / 14) * Math.PI * 2];
    b.beam([x + Math.cos(a) * r * 0.66, h * 0.84, z + Math.sin(a) * r * 0.66], [x + Math.cos(q) * r * 0.64, h * 0.92, z + Math.sin(q) * r * 0.64], 0.022, tint(m.stone, 1.6));
  }
}

function hall(c: Ctx, w: number, d: number, h: number): void {
  // Cercado de pedra com a casa grande e a torre cônica
  const { b, m, primary } = c;
  const r = d * 0.5;
  b.at(-w * 0.1, 0, 0, 0, () => {
    b.lathe(0, 0, 0, [[r * 1.04, 0], [r, 0.05]], tint(m.stone, 1.2), 16);
    curved(c, r, h * 0.5, 0.42, Math.PI * 2 - 0.84);
    b.at(0, 0.05, -r * 0.1, 0, () => hut(c, r * 0.56, h * 1.12));
    for (const s of [-1, 1]) b.at(Math.sin(s * 0.42) * r, 0, Math.cos(0.42) * r, 0, () => {
      b.masonry(0, 0, 0, 0.12, h * 0.56, 0.16, m.stone, { course: 0.045, block: 0.07, inset: 0.012 });
      b.box(0, h * 0.55, 0, 0.13, 0.03, 0.17, primary);
    });
  });
  conical(c, w * 0.34, -d * 0.12, d * 0.17, h * 0.98);
  b.at(w * 0.38, 0, d * 0.22, 0, () => hut(c, d * 0.18, h * 0.6));
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.3, h * 0.1, r * 2.3, m.stone, { inset: 0.02 });
  b.at(0, h * 0.08, 0, 0, () => conical(c, 0, 0, r * 1.14, h * 0.76));
  b.cylinder(0, h * 0.8, 0, r * 0.86, h * 0.035, primary, 14);
  b.at(0, h * 0.83, 0, 0, () => {
    b.cylinder(0, 0, 0, r * 0.66, h * 0.09, m.wall, 12);
    for (const a of [0.2, 0.9, 1.6]) b.box(Math.cos(a) * r * 0.64, 0.01, Math.sin(a) * r * 0.64, r * 0.2, h * 0.06, r * 0.2, DARK);
    coneRoof(b, h * 0.085, r * 1.0, r * 1.1, m.roof, 12);
  });
}

function wall({ b, m, age, primary }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h * 0.94, 0.17, m.stone, { inset: 0.025, course: 0.045, block: 0.085, vary: 0.38 });
  // Friso duplo em espinha
  const teeth = Math.max(4, Math.round(length / 0.08));
  for (let i = 0; i < teeth; i++) {
    const [x0, x1] = [(i / teeth - 0.5) * (length - 0.02), ((i + 1) / teeth - 0.5) * (length - 0.02)];
    for (const y of [0.7, 0.8]) b.beam([x0, h * (y + (i % 2 ? 0.07 : 0)), 0.07], [x1, h * (y + (i % 2 ? 0 : 0.07)), 0.07], 0.018, tint(m.stone, 1.6));
  }
  if (age) b.spread(Math.max(2, Math.round(length / 0.5)), length - 0.2, (x) => {
    b.masonry(x, h * 0.92, 0, 0.06, h * 0.3, 0.06, tint(m.stone, 1.3), { inset: 0.012, course: 0.1, block: 0.06 });
    b.box(x, h * 0.98, 0, 0.066, 0.025, 0.066, primary);
  });
}

function gate(c: Ctx, w: number, h: number): void {
  // Entrada arredondada entre dois torreões, com as aves de pedra
  const { b, m, primary } = c;
  for (const s of [-1, 1]) {
    b.lathe(s * w * 0.34, 0, 0, [[w * 0.17, 0], [w * 0.15, h * 0.72]], m.stone, 14, 0.9);
    b.cylinder(s * w * 0.34, h * 0.6, 0, w * 0.158, h * 0.05, tint(m.stone, 1.5), 14);
    b.at(s * w * 0.34, h * 0.72, 0, 0, () => bird(b, h * 0.42));
  }
  b.masonry(0, 0, -0.03, w * 0.4, h * 0.62, 0.14, m.stone, { course: 0.045, block: 0.08 });
  b.arch(0, 0, 0.04, w * 0.26, h * 0.5, DARK, tint(m.stone, 1.4), 0.03);
  b.box(0, h * 0.54, 0.046, w * 0.36, 0.035, 0.02, primary);
}

/** Ave de pedra-sabão do Grande Zimbábue, com a base na origem. */
function bird(b: Ctx["b"], h: number): void {
  b.at(0, 0, 0, 0, () => {
    b.box(0, 0, 0, 0.13, 0.5, 0.11, SOAPSTONE);
    for (let i = 0; i < 4; i++) b.box(0, 0.08 + i * 0.1, 0.05, 0.1, 0.03, 0.02, tint(SOAPSTONE, i % 2 ? 1.5 : 0.7));
    b.loftY([[0.5, 0.06, 0.07], [0.62, 0.1, 0.1], [0.78, 0.08, 0.09], [0.86, 0.05, 0.05], [0.96, 0.055, 0.055], [1.02, 0.02, 0.02]], tint(SOAPSTONE, 1.25), 9);
    b.beam([0, 0.94, 0.03], [0, 0.9, 0.12], 0.035, tint(SOAPSTONE, 1.4));
    for (const s of [-1, 1]) b.beam([s * 0.085, 0.78, 0], [s * 0.07, 0.54, -0.05], 0.06, SOAPSTONE);
  }, h);
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Escudo alongado sobre duas lanças cruzadas
  const { b, accent } = c;
  for (const s of [-1, 1]) {
    b.beam([s * -0.1, -0.15, -0.002], [s * 0.1, 0.13, -0.002], 0.014, tint(WOOD, 1.8));
    b.plate([[-0.018, 0], [0.018, 0], [0, 0.05]], s * 0.1, 0.12, 0.004, 0.012, [0.7, 0.72, 0.74]);
  }
  const shield: [number, number][] = [[0, -0.15], [0.05, -0.09], [0.066, 0], [0.05, 0.09], [0, 0.15], [-0.05, 0.09], [-0.066, 0], [-0.05, -0.09]];
  b.plate(shield, 0, 0, 0.012, 0.014, accent);
  for (let i = 0; i < 4; i++) b.box(0, -0.09 + i * 0.05, 0.014, 0.05, 0.018, 0.008, i % 2 ? DARK : PATTERN[0]);
}, { tall: 0.4 });

const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.3, () => {
  b.cylinder(0, 0, 0, 0.2, 0.07, m.stone, 12, 0.18);
  b.at(0, 0.06, 0, 0, () => bird(b, 0.6));
}, scale);

/** Curral de paus com o gado do povo. */
function kraal({ b }: Ctx, r: number, herd: number): void {
  around(b, Math.round(r * 44), (i) => {
    if (i < 2) return;
    b.cylinder(0, 0, r, 0.02, 0.17 + 0.03 * (i % 3), tint(WOOD, 1.2 + 0.3 * (i % 2)), 5);
  });
  around(b, 14, (i) => { if (i) b.at(0, 0.1, r, 0, () => b.box(0, 0, 0, r * 0.45, 0.02, 0.016, tint(WOOD, 1.7))); });
  around(b, herd, (i) => b.at(0, 0, r * 0.45, 1.2 + i, () => {
    beast(b, 0, 0, 0, 0.44, CATTLE[i % 3], { head: CATTLE[i % 3] });
    for (const s of [-1, 1]) b.beam([s * 0.02, 0.25, 0.2], [s * 0.09, 0.34, 0.2], 0.018, PATTERN[0]);
  }));
}

export const bantu: Style = civic({
  palettes: [
    { wall: [0.48, 0.28, 0.15], stone: [0.42, 0.36, 0.28], trim: [0.6, 0.42, 0.24], column: [0.3, 0.17, 0.08], roof: THATCH, paint: [0.32, 0.1, 0.05] },
    { wall: [0.6, 0.38, 0.22], stone: [0.45, 0.41, 0.34], trim: [0.72, 0.54, 0.34], column: [0.34, 0.19, 0.09], roof: [0.5, 0.36, 0.15], paint: [0.44, 0.12, 0.05] },
    { wall: [0.74, 0.56, 0.38], stone: [0.48, 0.45, 0.4], trim: [0.84, 0.74, 0.56], column: [0.38, 0.21, 0.1], roof: [0.54, 0.4, 0.18], paint: PATTERN[2] },
    { wall: [0.86, 0.8, 0.68], stone: [0.52, 0.49, 0.44], trim: [0.9, 0.84, 0.7], column: [0.42, 0.24, 0.11], roof: [0.56, 0.42, 0.2], paint: PATTERN[3] },
  ],
  crop: "wheat",
  house, hall, wall, flag, monument, column, turret, gate, open: true,
  keep: (c) => hall(c, 1.5, 1.16, 1.0),
  floor: [0.6, 0.42, 0.26],
  tree: ({ b }, x, z, scale) => acacia(b, x, z, scale),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.032));
    b.box(0, h - 0.04, 0, w, 0.035, d, primary);
    b.hip(0, h, 0, w + 0.18, d + 0.18, Math.min(w, d) * 0.5, m.roof, 0.06);
  },
  shrine(c) {
    // Complexo da colina: o cercado alto, a torre cônica e o altar das aves
    const { b, m } = c;
    b.lathe(0, 0, 0, [[0.7, 0], [0.68, 0.08]], tint(m.stone, 1.15), 18);
    b.at(0, 0.08, -0.04, 0, () => {
      curved(c, 0.62, 0.54, 0.5, Math.PI * 2 - 1.0, 0.12);
      conical(c, -0.22, -0.18, 0.21, 1.18);
      b.at(0.24, 0, -0.1, 0, () => hut(c, 0.22, 0.72));
      b.masonry(0.06, 0, 0.34, 0.5, 0.1, 0.18, m.stone, { course: 0.05, block: 0.1 });
      for (const x of [-0.1, 0.06, 0.22]) b.at(x, 0.1, 0.34, 0, () => bird(b, 0.34));
    });
  },
  study(c) {
    const { b } = c;
    hut(c, 0.3, 0.86);
    // Marimba e tambores dos contadores de história
    b.at(0.02, 0, 0.5, 0, () => {
      b.lathe(-0.16, 0, 0, [[0.04, 0], [0.065, 0.16], [0.06, 0.18]], tint(WOOD, 1.6), 8);
      b.lathe(0.16, 0, 0, [[0.035, 0], [0.055, 0.13], [0.05, 0.15]], tint(WOOD, 1.4), 8);
      b.cylinder(-0.16, 0.175, 0, 0.055, 0.012, PATTERN[0], 8);
      b.cylinder(0.16, 0.145, 0, 0.046, 0.012, PATTERN[0], 8);
    });
  },
  plaza(c) {
    const { b, primary, accent } = c;
    b.at(-0.38, 0, 0.62, 0, () => kraal(c, 0.32, 3));
    monument(c, 0.42, 0.5, 1.1);
    // Lingotes de cobre em cruz, potes e cestos
    b.at(0.82, 0, 0.62, 0, () => {
      for (const [x, z, y] of [[0, 0, 0], [0.1, 0.06, 0], [0.04, 0.03, 0.03]]) for (const s of [-1, 1]) b.beam([x - 0.05, y + 0.02, z - s * 0.05], [x + 0.05, y + 0.02, z + s * 0.05], 0.028, [0.62, 0.3, 0.12]);
    });
    amphora(b, 0.12, 0, 0.92, 0.19, [0.36, 0.14, 0.07]);
    amphora(b, 0.24, 0, 0.98, 0.15, [0.5, 0.22, 0.1]);
    for (const [x, color] of [[0.6, primary], [0.72, accent]] as const) b.lathe(x, 0, 0.92, [[0.05, 0], [0.075, 0.09], [0.02, 0.13], [0, 0.15]], color, 9, 0.8);
  },
  royal(c) {
    // Grande Cercado: a muralha elíptica, o corredor, a torre cônica e as casas da corte
    const { b, m, primary } = c;
    b.at(0, 0, 0, 0, () => {
      b.lathe(0, 0, 0, [[0.84, 0], [0.82, 0.1]], tint(m.stone, 1.15), 22);
      b.at(0, 0.1, 0, 0, () => curved(c, 0.78, 0.72, 0.36, Math.PI * 2 - 0.72, 0.13));
    }, [1.76, 1, 1]);
    b.at(0, 0.1, 0, 0, () => {
      conical(c, -0.78, -0.2, 0.3, 1.56);
      b.at(0.1, 0, -0.16, 0, () => hut(c, 0.5, 1.5));
      b.at(0.86, 0, -0.12, 0, () => hut(c, 0.3, 1.0));
      b.at(-0.42, 0, 0.36, 0, () => hut(c, 0.21, 0.66));
      b.at(0.66, 0, 0.4, 0, () => hut(c, 0.2, 0.62));
      for (const s of [-1, 1]) {
        b.masonry(s * 0.52, 0, 0.74, 0.17, 0.84, 0.2, m.stone, { course: 0.045, block: 0.07, inset: 0.02 });
        b.box(s * 0.52, 0.83, 0.74, 0.17, 0.035, 0.2, primary);
        b.at(s * 0.52, 0.86, 0.74, 0, () => bird(b, 0.42));
      }
      b.cylinder(0.1, 0, 0.5, 0.16, 0.05, m.trim, 12);
      b.box(0.1, 0.05, 0.48, 0.16, 0.14, 0.12, GOLD);
      b.box(0.1, 0.18, 0.43, 0.16, 0.14, 0.03, GOLD);
    });
  },
  court(c, side) {
    const { b } = c;
    kraal(c, 0.42, 4);
    acacia(b, side * 0.42, 0.56, 0.86);
    b.at(side * -0.4, 0, -0.52, 0, () => hut(c, 0.18, 0.5));
    brazier(b, side * -0.52, 0, 0.44, 0.22);
    sack(b, side * -0.4, 0, 0.6, 0.06);
    b.at(side * 0.5, 0, -0.5, QUARTER, () => amphora(b, 0, 0, 0, 0.2, [0.4, 0.16, 0.08]));
  },
});
