// França: pedra clara do Loire, telhados altos de ardósia com lucarnas e chaminés, torres redondas em cone, a catedral
// gótica de duas torres e rosácea, vinhas e a flor-de-lis.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { barrel, beast, bush, DARK, figure, GOLD, roundTree, WATER, WOOD, type Ctx, type Style } from "./kit";
import { around, corners, finial, lancet, pool, ridge, standard, THATCH } from "./parts";
import { civic } from "./plans";

const GLASS: Rgb = [0.13, 0.25, 0.42];
const LIME: Rgb = [0.09, 0.24, 0.05];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 3, h * 0.07, r * 3, m.stone);
  b.cylinder(x, y + h * 0.07, z, r, h * 0.81, m.column, 10, r * 0.88);
  b.lathe(x, y + h * 0.86, z, [[r * 0.9, 0], [r * 1.5, h * 0.06], [r * 1.7, h * 0.14]], m.trim, 8);
};

/** Flor-de-lis sobre uma face +Z. */
function lily(b: Ctx["b"], s: number, color: Rgb): void {
  b.plate([[-s * 0.16, -s * 0.1], [0, -s * 0.35], [s * 0.16, -s * 0.1], [s * 0.2, s * 0.3], [0, s], [-s * 0.2, s * 0.3]], 0, 0, 0.008, 0.012, color);
  for (const k of [-1, 1]) {
    b.beam([k * s * 0.12, -s * 0.1, 0.004], [k * s * 0.46, s * 0.4, 0.004], s * 0.2, color);
    b.beam([k * s * 0.44, s * 0.42, 0.004], [k * s * 0.62, s * 0.16, 0.004], s * 0.16, color);
    b.beam([k * s * 0.1, -s * 0.24, 0.004], [k * s * 0.32, -s * 0.56, 0.004], s * 0.13, color);
  }
  b.box(0, -s * 0.24, 0.008, s * 0.62, s * 0.14, 0.02, color);
}

/** Telhado de quatro águas, alto, com chaminés e lucarnas nas faces à vista. */
function slate({ b, m }: Ctx, y: number, w: number, d: number, h: number, dormers = true): void {
  b.box(0, y - 0.02, 0, w, 0.04, d, m.trim);
  b.hip(0, y + 0.02, 0, w, d, h, m.roof, 0.07);
  if (!dormers) return;
  b.at(0, y + 0.02, 0, 0, () => b.faces(w, d, (length) => {
    const count = Math.max(1, Math.round(length / 0.36));
    b.spread(count, length * (1 - 1 / count) * 0.72, (x) => b.at(x, h * 0.06, -h * 0.17, 0, () => {
      b.box(0, 0, 0, 0.13, h * 0.32, 0.12, m.wall);
      b.box(0, h * 0.05, 0.058, 0.075, h * 0.22, 0.014, GLASS);
      b.gable(0, h * 0.32, 0, 0.17, 0.16, h * 0.2, m.roof, { front: m.trim, trim: m.trim, spacing: 0, rim: 0.018 });
    }));
  }));
  for (const s of [-1, 1]) b.masonry(s * w * 0.3, y + h * 0.4, -d * 0.12, 0.08, h * 0.78, 0.1, m.trim, { course: 0.05, block: 0.06 });
}

function windows({ b, m }: Ctx, w: number, d: number, y: number, h: number, pitch = 0.24, door = false): void {
  b.at(0, y, 0, 0, () => b.faces(w, d, (length, front) => {
    const count = Math.max(1, Math.round(length / pitch));
    b.spread(count, length * (1 - 1 / count), (x) => {
      if (door && front && Math.abs(x) < pitch * 0.3) return;
      b.opening(x, h * 0.28, 0, 0.075, h * 0.46, GLASS, m.trim, 0.018);
      b.box(x, h * 0.28, 0.026, 0.01, h * 0.46, 0.01, m.trim);
    });
  }));
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const roofH = Math.min(w, d) * 0.72;
  b.masonry(0, 0, 0, w, h * 0.84, d, m.wall, { vary: 0.16, course: 0.08, block: 0.16 });
  corners(w, d, (x, z) => b.masonry(x, 0, z, 0.07, h * 0.84, 0.07, m.trim, { course: 0.07, block: 0.07 }));
  windows(c, w, d, h * (h > 0.7 ? 0.42 : 0.12), h * (h > 0.7 ? 0.4 : 0.6), 0.24, h <= 0.7);
  b.at(0, 0, d / 2, 0, () => {
    b.arch(0, 0, 0.002, 0.13, h * 0.42, tint(WOOD, 1.2), m.trim, 0.024);
    b.box(0, h * 0.46, 0.04, 0.24, 0.025, 0.1, primary);
  });
  if (age === 0) ridge(b, h * 0.84, w + 0.18, d + 0.18, roofH, THATCH, { spacing: 0.07, front: m.wall, trim: tint(WOOD, 1.4) });
  else slate(c, h * 0.86, w + 0.1, d + 0.1, roofH, Math.max(w, d) > 0.5);
}

const house = dressed("franca", bareHouse);

function hall(c: Ctx, w: number, d: number, h: number): void {
  // Solar: corpo central com frontão, escada e uma torre em cone
  const { b, m, primary } = c;
  b.at(-w * 0.04, 0, 0, 0, () => house(c, w * 0.84, d * 0.74, h));
  b.at(-w * 0.04, 0, d * 0.34, 0, () => {
    b.masonry(0, 0, 0, w * 0.27, h * 1.06, d * 0.2, m.trim, { vary: 0.14 });
    b.gable(0, h * 1.06, 0, w * 0.32, d * 0.26, h * 0.4, m.roof, { front: m.wall, trim: m.trim, spacing: 0.07, rim: 0.03 });
    b.at(0, 0, d * 0.1, 0, () => {
      b.arch(0, 0, 0.004, w * 0.11, h * 0.46, DARK, m.trim, 0.03);
      b.arch(0, h * 0.6, 0.004, w * 0.09, h * 0.32, GLASS, m.trim, 0.022);
      b.at(0, h * 1.16, 0.034, 0, () => lily(b, h * 0.12, GOLD));
      b.box(0, h * 0.53, 0.01, w * 0.25, 0.026, 0.03, primary);
      b.steps(0, 0, 0.0, w * 0.2, 0.07, 0.12, 2, m.stone);
    });
  });
  b.at(w * 0.44, 0, d * 0.22, 0, () => turret(c, h * 1.24, Math.min(w, d) * 0.15));
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.cylinder(0, 0, 0, r * 1.14, h * 0.1, m.stone, 14, r * 1.04);
  b.cylinder(0, h * 0.1, 0, r, h * 0.72, m.wall, 14);
  for (const t of [0.36, 0.66]) b.cylinder(0, h * t, 0, r * 1.05, h * 0.03, m.trim, 14);
  for (const [a, t] of [[0.4, 0.44], [1.2, 0.44], [0.8, 0.2]]) b.box(Math.cos(a) * r, h * t, Math.sin(a) * r, r * 0.2, h * 0.14, r * 0.2, GLASS);
  b.lathe(0, h * 0.8, 0, [[r, 0], [r * 1.24, h * 0.05], [r * 1.24, h * 0.13]], m.trim, 14);
  b.cylinder(0, h * 0.87, 0, r * 1.26, h * 0.03, primary, 14);
  b.lathe(0, h * 0.93, 0, [[r * 1.3, 0], [r * 0.66, r * 1.35], [0, r * 3]], m.roof, 14, 0.86);
  finial(b, 0, h * 0.93 + r * 2.9, 0, 0.14);
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.88, 0.14, m.wall, { vary: 0.22, course: 0.08, block: 0.17 });
  b.box(0, h * 0.82, 0, length, 0.03, 0.2, m.trim);
  b.spread(Math.max(3, Math.round(length / 0.11)), length - 0.06, (x) => b.box(x, h * 0.72, 0.08, 0.03, h * 0.12, 0.04, m.trim));
  b.spread(Math.max(2, Math.round(length / 0.18)), length - 0.12, (x) => b.box(x, h * 0.86, 0, 0.1, h * 0.14 + 0.02, 0.17, m.wall));
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w * 0.56, h * 0.78, 0.26, m.wall, { vary: 0.16 });
  b.arch(0, 0, 0.132, w * 0.28, h * 0.52, DARK, m.trim, 0.035);
  b.box(0, h * 0.6, 0.134, w * 0.5, 0.035, 0.02, primary);
  b.at(0, h * 0.7, 0.14, 0, () => lily(b, h * 0.07, GOLD));
  b.at(0, 0, 0, 0, () => slate(c, h * 0.79, w * 0.62, 0.34, h * 0.3, false));
  for (const s of [-1, 1]) b.at(s * w * 0.38, 0, 0, 0, () => turret(c, h * 0.92, w * 0.12));
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  for (const [px, py] of [[-0.07, 0.07], [0.07, 0.07], [0, -0.09]]) c.b.at(px, py, 0, 0, () => lily(c.b, 0.062, c.accent));
}, { tall: 0.4 });

/** Joana d'Arc a cavalo, com o estandarte. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.35, () => {
  b.masonry(0, 0, 0, 0.26, 0.16, 0.38, m.trim, { vary: 0.1 });
  beast(b, 0, 0.16, 0, 0.46, GOLD);
  figure(b, 0, 0.36, -0.02, 0.28, tint(GOLD, 1.1));
  b.beam([0.07, 0.4, 0.06], [0.07, 0.8, 0.02], 0.016, GOLD);
  b.box(0.13, 0.66, 0.02, 0.12, 0.1, 0.012, tint(GOLD, 1.2));
}, scale);

/** Catedral de duas torres, três portais, rosácea, contrafortes e a flecha no cruzeiro. */
function cathedral(c: Ctx, k: number): void {
  const { b, m, age, primary } = c;
  b.at(0, 0, 0, 0, () => {
    b.masonry(0, 0, -0.1, 0.9, 0.42, 1.1, m.wall, { vary: 0.18 });
    b.box(0, 0.42, -0.1, 0.94, 0.03, 1.14, m.trim);
    b.masonry(0, 0.42, -0.1, 0.5, 0.34, 1.1, m.wall, { vary: 0.18 });
    b.gable(0, 0.76, -0.1, 0.6, 1.16, 0.34, m.roof, { front: m.wall, trim: m.trim, spacing: 0.07, rim: 0.03 });
    b.at(0.45, 0, -0.1, QUARTER, () => {
      b.spread(5, 0.84, (x) => lancet(b, x, 0.08, 0.002, 0.09, 0.26, GLASS, m.trim, 0.016));
      b.spread(6, 1.04, (x) => {
        b.box(x, 0, 0.06, 0.045, 0.4, 0.14, m.trim);
        b.lathe(x, 0.4, 0.1, [[0.03, 0], [0, 0.13]], m.trim, 5);
        b.beam([x, 0.42, 0.08], [x, 0.7, -0.2], 0.032, m.trim);
      });
    });
    b.at(0.25, 0.44, -0.1, QUARTER, () => b.spread(5, 0.84, (x) => lancet(b, x, 0.03, 0.002, 0.08, 0.24, GLASS, m.trim, 0.014)));
    // Flecha
    b.lathe(0, 1.0, -0.24, [[0.09, 0], [0.07, 0.08], [0, 0.56]], m.roof, 8, 0.86);
    finial(b, 0, 1.54, -0.24, 0.12);
    // Fachada
    b.at(0, 0, 0.5, 0, () => {
      b.masonry(0, 0, 0, 0.34, 0.86, 0.2, m.trim, { vary: 0.12 });
      for (const s of [-1, 1]) b.at(s * 0.32, 0, 0, 0, () => {
        b.masonry(0, 0, 0, 0.32, 1.16, 0.28, m.trim, { vary: 0.12 });
        b.faces(0.32, 0.28, () => {
          lancet(b, 0, 0, 0.004, 0.14, 0.32, DARK, m.wall, 0.028);
          for (const x of [-0.06, 0.06]) lancet(b, x, 0.76, 0.004, 0.07, 0.3, DARK, m.wall, 0.014);
          for (const y of [0.4, 0.7, 1.1]) b.box(0, y, 0.004, 0.34, 0.03, 0.02, y === 0.4 ? primary : m.wall);
        });
        if (age >= 2) corners(0.26, 0.22, (x, z) => b.lathe(x, 1.16, z, [[0.034, 0], [0, 0.17]], m.trim, 5));
        else b.hip(0, 1.16, 0, 0.36, 0.32, 0.3, m.roof, 0.06);
      });
      b.at(0, 0, 0.1, 0, () => {
        lancet(b, 0, 0, 0.004, 0.15, 0.34, DARK, m.wall, 0.036);
        const disc = (r: number): [number, number][] => Array.from({ length: 14 }, (_, i) => [Math.cos(i * 0.4488) * r, Math.sin(i * 0.4488) * r]);
        b.plate(disc(0.14), 0, 0.6, 0.016, 0.02, m.wall);
        b.plate(disc(0.115), 0, 0.6, 0.024, 0.01, [0.2, 0.16, 0.5]);
        for (let i = 0; i < 6; i++) b.beam([-Math.cos(i * 0.5236) * 0.11, 0.6 - Math.sin(i * 0.5236) * 0.11, 0.026], [Math.cos(i * 0.5236) * 0.11, 0.6 + Math.sin(i * 0.5236) * 0.11, 0.026], 0.012, GOLD);
      });
    });
  }, k);
}

/** Canteiro bordado de jardim francês. */
function parterre({ b, m, accent, primary }: Ctx, w: number, d: number): void {
  b.box(0, 0, 0, w, 0.03, d, LIME);
  b.box(0, 0.005, 0, w - 0.1, 0.03, d - 0.1, m.trim);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.at(s * w * 0.22, 0.03, t * d * 0.22, 0, () => {
    b.box(0, 0, 0, w * 0.34, 0.035, d * 0.34, LIME);
    for (let i = 0; i < 4; i++) bush(b, Math.cos(i * 1.571) * w * 0.1, 0.03, Math.sin(i * 1.571) * d * 0.1, 0.03, i % 2 ? primary : accent);
  });
}

export const franca: Style = civic({
  palettes: [
    { wall: [0.62, 0.52, 0.36], stone: [0.42, 0.38, 0.31], trim: [0.7, 0.62, 0.46], column: [0.5, 0.36, 0.2], roof: THATCH, paint: [0.16, 0.2, 0.46] },
    { wall: [0.74, 0.66, 0.5], stone: [0.5, 0.46, 0.39], trim: [0.84, 0.77, 0.62], column: [0.78, 0.7, 0.54], roof: [0.44, 0.17, 0.09], paint: [0.14, 0.2, 0.5] },
    { wall: [0.76, 0.71, 0.59], stone: [0.53, 0.5, 0.45], trim: [0.88, 0.83, 0.72], column: [0.84, 0.78, 0.66], roof: [0.17, 0.22, 0.31], paint: [0.12, 0.18, 0.54] },
    { wall: [0.86, 0.79, 0.63], stone: [0.58, 0.55, 0.49], trim: [0.94, 0.9, 0.8], column: [0.92, 0.87, 0.75], roof: [0.14, 0.2, 0.32], paint: [0.1, 0.17, 0.56] },
  ],
  crop: "vines",
  house, hall, wall, flag, monument, column, turret, gate,
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale * 1.1, LIME),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.032));
    b.box(0, h - 0.04, 0, w, 0.05, d, primary);
    slate({ ...c, m: { ...m, roof: c.age ? m.roof : THATCH } }, h + 0.03, w + 0.12, d + 0.12, Math.min(w, d) * 0.5, false);
  },
  shrine: (c) => cathedral(c, 0.94),
  study(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 0.6, 0.62, 0.6, m.wall, { vary: 0.16 });
    b.faces(0.6, 0.6, () => b.spread(2, 0.28, (x) => lancet(b, x, 0.12, 0.002, 0.12, 0.38, GLASS, m.trim, 0.018)));
    b.box(0, 0.62, 0, 0.66, 0.05, 0.66, m.trim);
    b.dome(0, 0.67, 0, 0.29, 0.34, m.roof, 14);
    b.cylinder(0, 0.98, 0, 0.08, 0.12, m.trim, 8);
    finial(b, 0, 1.1, 0, 0.16);
  },
  plaza(c) {
    const { b } = c;
    b.at(-0.24, 0, 0.62, 0, () => parterre(c, 0.7, 0.5));
    monument(c, 0.56, 0.5, 0.8);
    for (const [x, z] of [[0.92, 0.36], [1.04, 0.46], [0.94, 0.56]]) barrel(b, x, 0, z, 0.17);
  },
  royal(c) {
    // Chambord: o corpo quadrado, quatro torres e a lanterna no meio do telhado
    const { b, m } = c;
    for (const s of [-1, 1]) b.at(s * 1.05, 0, 0.1, 0, () => house(c, 0.94, 0.74, 0.86));
    b.at(0, 0, 0, 0, () => {
      b.masonry(0, 0, 0, 1.36, 1.12, 1.12, m.wall, { vary: 0.14 });
      for (const y of [0.05, 0.56]) windows(c, 1.36, 1.12, y, 0.5, 0.22, y < 0.1);
      b.box(0, 0.54, 0, 1.4, 0.04, 1.16, m.trim);
      b.arch(0, 0, 0.564, 0.24, 0.44, DARK, m.trim, 0.04);
      slate(c, 1.13, 1.42, 1.18, 0.62);
      around(b, 8, () => b.box(0, 1.66, 0.13, 0.03, 0.3, 0.03, m.trim));
      b.cylinder(0, 1.94, 0, 0.18, 0.05, m.trim, 12);
      b.lathe(0, 1.99, 0, [[0.14, 0], [0.09, 0.12], [0, 0.3]], m.roof, 10, 0.88);
      b.at(0, 2.32, 0, 0, () => lily(b, 0.1, GOLD));
      corners(1.44, 1.2, (x, z) => b.at(x, 0, z, 0, () => turret(c, z > 0 ? 1.3 : 1.5, 0.21)));
    });
  },
  court(c, side) {
    const { b, m } = c;
    parterre(c, 0.84, 0.74);
    pool(b, 0, 0, 0.3, 0.3, m.trim);
    b.lathe(0, 0.05, 0, [[0.03, 0], [0.09, 0.12], [0.02, 0.13], [0.02, 0.22], [0, 0.32]], WATER, 8);
    roundTree(b, side * 0.36, -0.42, 0.6, LIME);
  },
});
