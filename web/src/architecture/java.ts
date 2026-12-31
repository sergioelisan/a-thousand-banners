// Java: tijolo vermelho de Trowulan, o portão partido, telhados joglo de topo erguido, pendopos abertos, as torres de
// Prambanan, as estupas vazadas de Borobudur, arrozais e o sol de Majapahit.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { amphora, brazier, DARK, figure, GOLD, palm, sack, WATER, WOOD, type Ctx, type Style } from "./kit";
import { around, corners, finial, flight, gallery, pool, spire, standard, THATCH } from "./parts";
import { civic } from "./plans";

const BRICK: Rgb = [0.56, 0.19, 0.09];
const ANDESITE: Rgb = [0.3, 0.3, 0.29];
const TEAK: Rgb = [0.32, 0.15, 0.06];
const BANANA: Rgb = [0.16, 0.38, 0.06];

function banana(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0.2, () => {
    b.beam([0, 0, 0], [0.02, 0.36, 0], 0.08, [0.34, 0.42, 0.16]);
    around(b, 7, (i) => {
      const lift = 0.62 + (i % 2) * 0.12;
      const color = tint(BANANA, 0.9 + 0.3 * (i % 3) / 2);
      b.tri(v3(-0.02, 0.35, 0), v3(-0.07, lift, 0.2), v3(0.07, lift, 0.2), color);
      b.tri(v3(-0.07, lift, 0.2), v3(0, lift - 0.12, 0.4), v3(0.07, lift, 0.2), tint(color, 1.15));
      b.tri(v3(0.07, lift, 0.2), v3(-0.07, lift, 0.2), v3(0.02, 0.35, 0), tint(color, 0.8));
      b.tri(v3(0, lift - 0.12, 0.4), v3(-0.07, lift, 0.2), v3(0.07, lift, 0.2), tint(color, 0.8));
    });
    b.beam([0.04, 0.36, 0.04], [0.1, 0.22, 0.1], 0.05, [0.8, 0.66, 0.12]);
  }, scale);
}

const column: Style["column"] = ({ b, m, age }, x, y, z, h, r) => {
  // Saka de teca sobre a base de pedra em flor
  b.lathe(x, y, z, [[r * 1.7, 0], [r * 1.9, h * 0.05], [r * 1.1, h * 0.12]], m.stone, 8);
  b.box(x, y + h * 0.12, z, r * 1.7, h * 0.76, r * 1.7, m.column);
  for (const t of [0.3, 0.56]) b.box(x, y + h * t, z, r * 1.95, h * 0.05, r * 1.95, age ? GOLD : m.trim);
  b.box(x, y + h * 0.88, z, r * 2.8, h * 0.12, r * 2.8, m.trim);
};

/** Telhado joglo: a água larga e baixa embaixo e o topo íngreme no meio. */
function joglo({ b, m, primary }: Ctx, y: number, w: number, d: number, h: number): void {
  const levels: [number, number][] = [[1, 0], [0.62, 0.28], [0.44, 0.44]];
  for (const [i, [k, t]] of levels.entries()) {
    const [ww, dd] = [w * k, d * k];
    const next = levels[i + 1];
    if (next) {
      const [w1, d1, y0, y1] = [w * next[0], d * next[0], y + h * t, y + h * next[1]];
      const p = (sx: number, sz: number, a: number, b2: number, yy: number) => v3((sx * a) / 2, yy, (sz * b2) / 2);
      for (const [a, q] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const) b.slope(p(a[0], a[1], ww, dd, y0), p(q[0], q[1], ww, dd, y0), p(q[0], q[1], w1, d1, y1), p(a[0], a[1], w1, d1, y1), tint(m.roof, 1 - i * 0.05), 0.07);
      for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1]]) b.beam([(sx * ww) / 2, y0 + 0.012, (sz * dd) / 2], [(sx * w1) / 2, y1 + 0.012, (sz * d1) / 2], 0.03, tint(m.roof, 0.7));
    } else b.hip(0, y + h * t, 0, ww, dd, h * (1 - t), m.roof, 0.06);
  }
  b.box(0, y - 0.02, 0, w - 0.04, 0.03, d - 0.04, m.trim);
  b.at(0, y - 0.012, 0, 0, () => b.faces(w - 0.04, d - 0.04, (length) => b.box(0, 0, 0, length, 0.02, 0.012, primary)));
  const long = Math.max(w, d) * 0.44 - Math.min(w, d) * 0.44;
  b.at(0, y + h, 0, d > w ? QUARTER : 0, () => { for (const s of [-1, 1]) b.lathe((s * long) / 2, 0, 0, [[0.028, 0], [0.04, 0.03], [0, 0.11]], GOLD, 6); });
}

/** Painel entalhado gebyok, sobre uma face +Z. */
function gebyok({ b, m }: Ctx, w: number, h: number): void {
  b.box(0, 0, 0, w, h, 0.03, TEAK);
  b.box(0, 0, 0.006, w * 0.24, h * 0.76, 0.03, DARK);
  for (const s of [-1, 1]) {
    b.box(s * w * 0.32, h * 0.12, 0.006, w * 0.26, h * 0.5, 0.03, tint(TEAK, 1.7));
    for (let i = 0; i < 3; i++) b.plate([[0, -0.022], [0.022, 0], [0, 0.022], [-0.022, 0]], s * w * 0.32, h * (0.24 + i * 0.13), 0.028, 0.01, GOLD);
  }
  b.box(0, h * 0.8, 0.008, w * 0.96, h * 0.12, 0.03, m.paint);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  const base = h * 0.12;
  b.masonry(0, 0, 0, w, base, d, age ? BRICK : m.stone, { course: 0.035, block: 0.08, vary: 0.24 });
  b.at(0, base, 0, 0, () => {
    const tall = h * 0.46;
    b.box(0, 0, 0, w * 0.86, tall, d * 0.84, m.wall);
    b.faces(w * 0.86, d * 0.84, (length, front) => {
      if (front) gebyok(c, Math.min(length * 0.9, 0.52), tall * 0.94);
      else {
        // Trançado de bambu
        b.spread(Math.round(length / 0.07), length - 0.04, (x, i) => b.box(x, tall * 0.06, 0.002, 0.05, tall * 0.84, 0.01, tint(m.wall, i % 2 ? 0.84 : 1.14)));
        b.box(0, tall * 0.4, 0.008, 0.1, tall * 0.34, 0.012, DARK);
      }
    });
    corners(w * 0.92, d * 0.92, (x, z) => column(c, x, 0, z, tall + 0.01, 0.022));
    joglo(age ? c : { ...c, m: { ...m, roof: THATCH } }, tall, w + 0.2, d + 0.2, h * 0.52);
  });
}

const house = dressed("java", bareHouse);

function hall(c: Ctx, w: number, d: number, h: number): void {
  // Pendopo: o salão aberto de muitas colunas, com a casa grande atrás
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w, h * 0.14, d * 0.94, BRICK, { course: 0.04, block: 0.09, vary: 0.24, inset: 0.02 });
  b.box(0, h * 0.13, 0, w - 0.03, 0.02, d * 0.94 - 0.03, m.trim);
  b.steps(0, 0, d * 0.45, w * 0.24, h * 0.14, d * 0.12, 3, m.stone);
  b.at(0, h * 0.15, 0, 0, () => {
    const tall = h * 0.52;
    b.at(0, 0, -d * 0.24, 0, () => {
      b.box(0, 0, 0, w * 0.8, tall, d * 0.34, m.wall);
      b.at(0, 0, d * 0.17, 0, () => gebyok(c, w * 0.56, tall * 0.9));
    });
    for (const z of [-0.4, 0.02, 0.4]) b.spread(5, w * 0.84, (x) => { if (z > 0 || Math.abs(x) > w * 0.38) column(c, x, 0, z * d * 0.96, tall, 0.026); });
    b.box(0, 0.002, d * 0.16, w * 0.3, 0.014, d * 0.3, primary);
    joglo(c, tall, w * 1.0, d * 1.0, h * 0.78);
  });
}

/** Meia torre em degraus do portão partido; `s` diz para que lado ela sobe. */
function split({ b, m, primary }: Ctx, w: number, h: number, s: number): void {
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const wide = w * (1 - i / (rows + 0.6));
    const y = (h * i) / rows;
    b.masonry((s * wide) / 2, y, 0, wide, h / rows, 0.22 - i * 0.016, BRICK, { course: 0.035, block: 0.08, vary: 0.26 });
    b.box((s * wide) / 2, y + h / rows - 0.016, 0, wide + 0.016, 0.022, 0.24 - i * 0.016, i % 3 === 1 ? primary : m.trim);
  }
  b.lathe(s * w * 0.1, h, 0, [[0.03, 0], [0.036, 0.03], [0, 0.12]], GOLD, 6);
}

function gate(c: Ctx, w: number, h: number): void {
  // Candi bentar: as duas metades iguais, com o vão liso no meio
  const { b } = c;
  for (const s of [-1, 1]) {
    b.at(s * w * 0.14, 0, 0, 0, () => split(c, w * 0.34, h * 1.16, s));
    b.at(s * w * 0.24, 0, 0.2, 0, () => {
      b.masonry(0, 0, 0, 0.12, 0.09, 0.12, ANDESITE);
      figure(b, 0, 0.09, 0, 0.22, tint(ANDESITE, 1.5)); // dwarapala
    });
  }
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h * 0.16, 0.18, m.stone, { course: 0.05, block: 0.12 });
  b.masonry(0, h * 0.14, 0, length, h * 0.62, 0.12, BRICK, { course: 0.035, block: 0.085, vary: 0.26 });
  b.spread(Math.max(2, Math.round(length / 0.3)), length - 0.24, (x) => {
    b.box(x, h * 0.3, 0.06, 0.13, h * 0.3, 0.014, tint(BRICK, 0.74));
    b.plate([[0, -0.03], [0.04, 0], [0, 0.03], [-0.04, 0]], x, h * 0.45, 0.074, 0.01, m.trim);
  });
  b.box(0, h * 0.76, 0, length, h * 0.07, 0.17, m.trim);
  b.box(0, h * 0.83, 0, length, h * 0.07, 0.12, BRICK);
  b.spread(Math.max(2, Math.round(length / 0.42)), length - 0.1, (x) => b.lathe(x, h * 0.9, 0, [[0.045, 0], [0.05, 0.02], [0, h * 0.24]], m.trim, 4));
}

/** Torre-candi de pedra ou tijolo, em andares com antefixos. */
function candi(c: Ctx, s: number, h: number, stone: Rgb): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, s * 1.3, h * 0.1, s * 1.3, stone, { inset: 0.012, course: 0.05, block: 0.1 });
  b.steps(0, 0, s * 0.62, s * 0.4, h * 0.1, s * 0.3, 3, tint(stone, 1.3));
  b.at(0, h * 0.1, 0, 0, () => {
    b.masonry(0, 0, 0, s, h * 0.3, s, stone, { course: 0.05, block: 0.09, vary: 0.3 });
    b.faces(s, s, () => {
      b.box(0, 0, 0.012, s * 0.4, h * 0.27, 0.04, tint(stone, 1.35));
      b.box(0, 0, 0.02, s * 0.22, h * 0.21, 0.04, DARK);
      b.box(0, h * 0.22, 0.03, s * 0.3, h * 0.05, 0.04, tint(stone, 1.55)); // Kala
      for (const k of [-1, 1]) b.box(k * s * 0.34, h * 0.05, 0.004, s * 0.14, h * 0.17, 0.014, tint(stone, 0.6));
    });
    b.box(0, h * 0.295, 0, s * 1.1, h * 0.03, s * 1.1, m.trim);
    b.box(0, h * 0.312, 0, s * 1.11, h * 0.012, s * 1.11, primary);
    let y = h * 0.325;
    for (let i = 0; i < 4; i++) {
      const k = s * (0.86 - i * 0.18);
      const step = h * (0.13 - i * 0.012);
      b.masonry(0, y, 0, k, step * 0.72, k, tint(stone, 1 + i * 0.06), { course: 0.05, block: 0.08 });
      b.box(0, y + step * 0.72, 0, k * 1.12, step * 0.28, k * 1.12, tint(stone, 1.3));
      corners(k * 1.0, k * 1.0, (x, z) => b.lathe(x, y + step, z, [[k * 0.07, 0], [k * 0.08, step * 0.2], [0, step * 0.62]], tint(stone, 1.5), 6));
      y += step;
    }
    b.lathe(0, y, 0, [[s * 0.12, 0], [s * 0.17, h * 0.04], [s * 0.1, h * 0.08], [0, h * 0.14]], tint(stone, 1.4), 8);
    finial(b, 0, y + h * 0.12, 0, h * 0.09);
  });
}

/** Estupa em sino, vazada em losangos. */
function stupa(b: Ctx["b"], x: number, y: number, z: number, r: number, stone: Rgb, holes = true): void {
  b.at(x, y, z, 0, () => {
    b.lathe(0, 0, 0, [[r * 1.16, 0], [r * 1.16, r * 0.16], [r * 0.98, r * 0.2], [r, r * 0.34], [r * 0.86, r * 0.96], [r * 0.4, r * 1.3], [r * 0.24, r * 1.34]], stone, 12, 0.9);
    if (holes) for (const [t, k] of [[0.46, 0.985], [0.78, 0.93]]) around(b, 9, () => b.at(0, r * t, r * k, 0, () => b.plate([[0, -r * 0.11], [r * 0.09, 0], [0, r * 0.11], [-r * 0.09, 0]], 0, 0, 0.004, 0.012, DARK)), t);
    b.box(0, r * 1.32, 0, r * 0.4, r * 0.2, r * 0.4, tint(stone, 1.2));
    b.lathe(0, r * 1.5, 0, [[r * 0.15, 0], [0, r * 0.8]], tint(stone, 1.3), 8);
  });
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, r * 2.2, h * 0.58, r * 2.2, BRICK, { inset: 0.02, course: 0.04, block: 0.09, vary: 0.26 });
  b.faces(r * 2.16, r * 2.16, (length) => {
    b.box(0, h * 0.3, 0, r * 0.36, h * 0.16, 0.012, DARK);
    for (const t of [0.12, 0.54]) b.box(0, h * t, 0.002, length + 0.03, h * 0.035, 0.024, m.trim);
  });
  b.at(0, h * 0.59, 0, 0, () => {
    corners(r * 1.7, r * 1.7, (x, z) => column(c, x, 0, z, h * 0.18, 0.02));
    b.box(0, 0, 0, r * 1.9, h * 0.06, r * 1.9, TEAK);
    joglo(c, h * 0.18, r * 2.9, r * 2.9, h * 0.32);
  });
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // O sol de Majapahit sobre as nove listras
  const { b, accent } = c;
  for (let i = 0; i < 4; i++) b.box(0, -0.2 + i * 0.1, -0.008, 0.3, 0.05, 0.016, [0.9, 0.87, 0.8]);
  for (let i = 0; i < 8; i++) b.beam([Math.cos(i * 0.785) * 0.04, Math.sin(i * 0.785) * 0.04, 0.004], [Math.cos(i * 0.785) * 0.115, Math.sin(i * 0.785) * 0.115, 0.004], 0.028, i % 2 ? GOLD : accent);
  b.plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(i * 0.628) * 0.06, Math.sin(i * 0.628) * 0.06]), 0, 0, 0.018, 0.014, GOLD);
}, { tall: 0.42 });

const monument: Style["monument"] = ({ b }, x, z, scale) => b.at(x, 0, z, 0, () => {
  b.masonry(0, 0, 0, 0.42, 0.07, 0.42, ANDESITE, { course: 0.07, block: 0.12 });
  stupa(b, 0, 0.07, 0, 0.17, tint(ANDESITE, 1.3));
}, scale);

export const java: Style = civic({
  palettes: [
    { wall: [0.58, 0.44, 0.24], stone: ANDESITE, trim: [0.52, 0.36, 0.18], column: TEAK, roof: THATCH, paint: [0.46, 0.14, 0.06] },
    { wall: [0.6, 0.42, 0.22], stone: [0.33, 0.32, 0.31], trim: [0.7, 0.55, 0.36], column: TEAK, roof: [0.3, 0.19, 0.11], paint: [0.5, 0.13, 0.06] },
    { wall: [0.5, 0.28, 0.13], stone: [0.35, 0.34, 0.33], trim: [0.78, 0.64, 0.44], column: [0.36, 0.13, 0.06], roof: [0.42, 0.17, 0.09], paint: [0.1, 0.3, 0.24] },
    { wall: [0.88, 0.83, 0.7], stone: [0.38, 0.37, 0.36], trim: [0.9, 0.82, 0.64], column: [0.1, 0.28, 0.2], roof: [0.5, 0.2, 0.1], paint: [0.08, 0.32, 0.24] },
  ],
  crop: "rice",
  house, hall, wall, flag, monument, column, turret, gate,
  keep: (c) => hall(c, 1.44, 1.14, 0.98),
  floor: [0.58, 0.34, 0.21],
  tree: ({ b }, x, z, scale) => (Math.round(x * 10 + z * 6) % 2 ? banana(b, x, z, scale) : palm(b, x, z, scale * 1.1, 0.14)),
  shed(c, w, d, h) {
    const { b, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.026));
    b.box(0, h - 0.04, 0, w, 0.03, d, primary);
    joglo(c.age ? c : { ...c, m: { ...c.m, roof: THATCH } }, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.62);
  },
  shrine(c) {
    // Prambanan: a torre grande de Shiva entre as duas menores, sobre o terraço
    const { b } = c;
    const stone = c.age === 0 ? BRICK : ANDESITE;
    b.masonry(0, 0, 0, 1.44, 0.14, 1.3, stone, { inset: 0.02, course: 0.05, block: 0.1 });
    flight(b, 0.64, 0, 0.14, 0.1, 0.34, tint(stone, 1.4), tint(stone, 1.2));
    b.at(0, 0.14, 0, 0, () => {
      b.at(0, 0, -0.12, 0, () => candi(c, 0.52, 1.36, stone));
      for (const s of [-1, 1]) b.at(s * 0.49, 0, 0.0, 0, () => candi(c, 0.29, 0.86, stone));
      for (const s of [-1, 1]) stupa(b, s * 0.44, 0, 0.5, 0.09, tint(stone, 1.3), false);
    });
  },
  study(c) {
    const { b } = c;
    // Terraços redondos de Borobudur
    const stone = tint(ANDESITE, 1.2);
    b.masonry(0, 0, 0, 0.74, 0.12, 0.74, stone, { inset: 0.02, course: 0.06, block: 0.1 });
    b.cylinder(0, 0.12, 0, 0.33, 0.09, stone, 18);
    around(b, 8, () => stupa(b, 0, 0.21, 0.26, 0.06, tint(stone, 1.2), false));
    b.cylinder(0, 0.21, 0, 0.18, 0.09, stone, 16);
    stupa(b, 0, 0.3, 0, 0.16, tint(stone, 1.25));
  },
  plaza(c) {
    const { b, m, primary, accent } = c;
    monument(c, 0.4, 0.56, 1.1);
    // Gamelão sob o toldo: gongos e metalofones
    b.at(-0.44, 0, 0.5, 0, () => {
      b.box(0, 0, 0, 0.66, 0.05, 0.4, TEAK);
      for (const s of [-1, 1]) b.box(s * 0.2, 0.05, -0.1, 0.02, 0.32, 0.02, m.column);
      b.box(0, 0.36, -0.1, 0.46, 0.03, 0.03, GOLD);
      for (const [x, r] of [[-0.1, 0.08], [0.1, 0.06]]) b.slab(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r]), x, 0.24, -0.09, 0.03, [0.72, 0.46, 0.12]);
      for (const x of [-0.18, 0.04, 0.24]) {
        b.box(x, 0.05, 0.1, 0.16, 0.05, 0.08, primary);
        b.spread(5, 0.12, (px) => b.box(x + px, 0.1, 0.1, 0.02, 0.012, 0.09, GOLD));
      }
    });
    // Tanque com lótus, cestos de cravo e noz-moscada
    b.at(0.92, 0, 0.44, 0, () => {
      pool(b, 0, 0, 0.36, 0.36, BRICK);
      for (const [x, z] of [[-0.07, 0.05], [0.08, -0.05]]) b.lathe(x, 0.07, z, [[0.012, 0], [0.04, 0.035]], accent, 6);
    });
    for (const [x, color] of [[0.02, [0.3, 0.12, 0.05]], [0.14, [0.66, 0.4, 0.14]]] as [number, Rgb][]) sack(b, x, 0, 0.92, 0.06, color);
    amphora(b, 0.62, 0, 0.94, 0.17, [0.24, 0.38, 0.4]);
    brazier(b, -0.9, 0, 0.92, 0.18);
  },
  royal(c) {
    // Kraton de Majapahit: o grande pendopo, a torre-candi e o portão com teto
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 2.84, 0.16, 1.64, BRICK, { inset: 0.02, course: 0.04, block: 0.1, vary: 0.24 });
    b.box(0, 0.15, 0, 2.8, 0.02, 1.6, m.trim);
    b.at(0, 0.17, 0, 0, () => {
      b.at(0, 0, -0.12, 0, () => hall(c, 1.62, 1.2, 1.42));
      for (const s of [-1, 1]) {
        b.at(s * 1.08, 0, -0.42, 0, () => candi(c, 0.42, 1.5, s < 0 ? BRICK : tint(BRICK, 1.08)));
        b.at(s * 1.08, 0, 0.36, 0, () => house(c, 0.52, 0.52, 0.66));
        b.at(s * 0.5, 0, 0.68, 0, () => {
          b.masonry(0, 0, 0, 0.16, 0.1, 0.16, ANDESITE);
          figure(b, 0, 0.1, 0, 0.36, tint(ANDESITE, 1.6));
          b.beam([0.09, 0.1, 0.05], [0.12, 0.34, 0.05], 0.035, GOLD);
        });
      }
      b.at(0, 0, 0.64, 0, () => {
        for (const s of [-1, 1]) b.at(s * 0.1, 0, 0, 0, () => split(c, 0.22, 0.56, s));
        b.box(0, 0.002, 0, 0.2, 0.012, 0.3, primary);
      });
    });
  },
  court(c, side) {
    const { b } = c;
    // Banho real Candi Tikus: o tanque com as torrezinhas
    pool(b, 0, 0, 0.92, 0.74, BRICK);
    b.box(0, 0.05, 0, 0.36, 0.08, 0.3, BRICK);
    spire(b, 0, 0.13, 0, 0.08, 0.42, tint(BRICK, 1.2), { rows: 5, sides: 8 });
    for (const [x, z] of [[-0.12, 0.09], [0.12, 0.09], [0.12, -0.09]]) spire(b, x, 0.13, z, 0.04, 0.2, tint(BRICK, 1.2), { rows: 4, sides: 6 });
    b.box(0, 0.074, 0.27, 0.6, 0.008, 0.1, tint(WATER, 1.4));
    for (const z of [-0.52, 0.54]) banana(b, side * 0.36, z, 0.76);
    b.at(side * -0.4, 0, 0.56, 0, () => gallery(c, java, 0.3, 2, 0.4, 0.024));
    b.box(side * -0.4, 0, 0.6, 0.24, 0.1, 0.1, WOOD);
  },
});
