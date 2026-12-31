// Incas: pedra encaixada sem argamassa, portas e nichos em trapézio, telhados altos de palha ichu, terraços de cultivo,
// muralha em zigue-zague, o Coricancha com a sua faixa de ouro e a pedra que marca o sol.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { amphora, beast, brazier, bush, DARK, GOLD, roundTree, sack, WATER, WOOD, type Ctx, type Style } from "./kit";
import { around, corners, flight, ridge, standard } from "./parts";
import { civic } from "./plans";

const ICHU: Rgb = [0.52, 0.4, 0.17];
const TERRACE: Rgb = [0.14, 0.3, 0.06];
const QUENUA: Rgb = [0.13, 0.2, 0.07];
const CLOTH: Rgb[] = [[0.6, 0.08, 0.06], [0.84, 0.56, 0.08], [0.12, 0.26, 0.4], [0.86, 0.82, 0.7]];

/** Vão em trapézio, com o lintel de uma pedra só, sobre uma face +Z. */
function trapeze(b: Ctx["b"], x: number, y: number, w: number, h: number, inside: Rgb, frame: Rgb): void {
  b.plate([[-w * 0.68, 0], [w * 0.68, 0], [w * 0.52, h * 1.16], [-w * 0.52, h * 1.16]], x, y, 0.016, 0.03, frame);
  b.plate([[-w * 0.5, 0], [w * 0.5, 0], [w * 0.36, h], [-w * 0.36, h]], x, y, 0.024, 0.01, inside);
}

const stone = (b: Ctx["b"], w: number, h: number, d: number, color: Rgb, inset = 0.03) =>
  b.masonry(0, 0, 0, w, h, d, color, { inset, course: 0.085, block: 0.13, vary: 0.4 });

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.masonry(x, y, z, r * 3, h, r * 3, m.column, { inset: r * 0.3, course: h * 0.2, block: r * 3 });
  b.box(x, y + h * 0.92, z, r * 3.2, h * 0.08, r * 3.2, m.trim);
};

function thatch({ b, m }: Ctx, y: number, w: number, d: number, h: number): void {
  ridge(b, y, w, d, h, ICHU, { spacing: 0.055, front: m.stone, trim: tint(ICHU, 0.8), rim: 0.05 });
  // Amarras de corda na palha
  const long = Math.max(w, d);
  b.at(0, y, 0, w >= d ? 0 : QUARTER, () => b.spread(Math.max(2, Math.round(long / 0.3)), long - 0.16, (x) => b.beam([x, 0.02, Math.min(w, d) / 2 + 0.01], [x, h + 0.02, 0], 0.018, tint(WOOD, 1.7))));
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const tall = h * 0.66;
  stone(b, w, tall, d, m.wall);
  if (age >= 2) b.box(0, tall * 0.8, 0, w - 0.03, 0.03, d - 0.03, age >= 3 ? GOLD : m.paint);
  b.faces(w - 0.02, d - 0.02, (length, front) => {
    const count = Math.max(front ? 1 : 2, Math.round(length / 0.24));
    b.spread(count, length * (1 - 1 / count), (x, i) => {
      if (front && i === count >> 1) {
        trapeze(b, x, 0, 0.13, tall * 0.68, DARK, m.trim);
        b.box(x, tall * 0.3, 0.03, 0.08, tall * 0.34, 0.01, primary); // manta na porta
      } else trapeze(b, x, tall * 0.34, 0.07, tall * 0.34, DARK, m.trim);
    });
  });
  thatch(c, tall - 0.01, w + 0.18, d + 0.18, Math.min(w, d) * 0.86);
}

const house = dressed("incas", bareHouse);

function turret(c: Ctx, h: number, r: number): void {
  // Torreão de pedra em degraus com a guarita de palha
  const { b, m, primary } = c;
  for (const [i, k] of [2.5, 2.15, 1.8].entries()) b.masonry(0, h * 0.22 * i, 0, r * k, h * 0.225, r * k, tint(m.stone, 1 + i * 0.06), { inset: 0.025, course: 0.08, block: 0.13, vary: 0.4 });
  b.at(0, h * 0.665, 0, 0, () => {
    b.faces(r * 1.74, r * 1.74, () => b.box(0, 0.0, 0.01, r * 1.7, h * 0.03, 0.02, primary));
    stone(b, r * 1.5, h * 0.17, r * 1.4, m.wall, 0.01);
    b.faces(r * 1.48, r * 1.38, () => trapeze(b, 0, 0, r * 0.44, h * 0.12, DARK, m.trim));
    thatch(c, h * 0.165, r * 2.1, r * 2, r * 1.7);
  });
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  // Blocos enormes em dentes de serra, como em Sacsayhuamán
  const teeth = Math.max(2, Math.round(length / 0.36));
  b.spread(teeth, length * (1 - 1 / teeth), (x, i) => {
    const w = length / teeth;
    b.masonry(x, 0, i % 2 ? 0.035 : -0.015, w + 0.01, h * (0.94 + 0.06 * (i % 2)), 0.19, m.stone, { inset: 0.025, course: h * 0.32, block: w * 0.5, vary: 0.42 });
    b.masonry(x - w * 0.2, 0, i % 2 ? 0.08 : 0.03, w * 0.36, h * 0.5, 0.16, tint(m.stone, 1.12), { inset: 0.03, course: h * 0.5, block: w });
  });
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  stone(b, w * 0.94, h * 0.84, 0.3, m.wall, 0.05);
  b.plate([[-w * 0.23, 0], [w * 0.23, 0], [w * 0.17, h * 0.7], [-w * 0.17, h * 0.7]], 0, 0, 0.142, 0.02, m.trim);
  b.plate([[-w * 0.17, 0], [w * 0.17, 0], [w * 0.12, h * 0.6], [-w * 0.12, h * 0.6]], 0, 0, 0.152, 0.02, DARK);
  b.box(0, h * 0.62, 0.02, w * 0.48, h * 0.11, 0.3, tint(m.trim, 1.1));
  b.at(0, h * 0.84, 0, 0, () => {
    sun(b, 0, h * 0.13, 0.04, h * 0.12);
    for (const s of [-1, 1]) b.box(s * w * 0.3, 0, 0, w * 0.14, h * 0.08, 0.2, primary);
  });
}

/** Disco do sol, com raios, voltado para +Z. */
function sun(b: Ctx["b"], x: number, y: number, z: number, r: number): void {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.beam([x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, z], [x + Math.cos(a) * r * (i % 2 ? 1.2 : 1.5), y + Math.sin(a) * r * (i % 2 ? 1.2 : 1.5), z], r * 0.2, GOLD);
  }
  b.plate(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r]), x, y, z + 0.02, 0.03, tint(GOLD, 1.15));
  for (const s of [-1, 1]) b.box(x + s * r * 0.32, y + r * 0.12, z + 0.022, r * 0.2, r * 0.14, 0.008, DARK);
  b.box(x, y - r * 0.4, z + 0.022, r * 0.5, r * 0.12, 0.008, DARK);
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Quadrados de tocapu em volta da chakana
  const { b, accent } = c;
  for (let i = 0; i < 4; i++) for (const y of [-0.17, 0.13]) b.box((i - 1.5) * 0.07, y, -0.004, 0.06, 0.05, 0.012, CLOTH[(i + (y > 0 ? 1 : 0)) % 4]);
  b.box(0, -0.085, 0, 0.06, 0.18, 0.012, accent);
  b.box(0, -0.025, 0, 0.18, 0.06, 0.012, accent);
  b.box(0, -0.055, 0.002, 0.12, 0.12, 0.012, accent);
  b.box(0, -0.02, 0.006, 0.04, 0.045, 0.014, DARK);
}, { tall: 0.42 });

/** Intihuatana, a pedra que marca o sol, entalhada na rocha. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.3, () => {
  const rock = tint(m.stone, 1.2);
  b.lathe(0, 0, 0, [[0.27, 0], [0.23, 0.1], [0.2, 0.12]], tint(rock, 0.85), 7, 0.9);
  b.masonry(0.01, 0.1, 0, 0.28, 0.09, 0.22, rock, { inset: 0.02 });
  b.masonry(-0.04, 0.19, -0.01, 0.17, 0.06, 0.16, tint(rock, 1.08), { inset: 0.01 });
  b.masonry(-0.04, 0.25, -0.01, 0.1, 0.32, 0.1, tint(rock, 1.18), { inset: 0.016 });
}, scale);

/** Terraços de cultivo em degraus, subindo para o fundo. */
function terraces({ b, m }: Ctx, w: number, d: number, rows: number, rise: number): void {
  for (let i = 0; i < rows; i++) {
    const deep = d * (1 - i / rows);
    b.masonry(0, i * rise, -d / 2 + deep / 2, w, rise, deep, m.stone, { course: 0.06, block: 0.1, vary: 0.4 });
    b.box(0, (i + 1) * rise - 0.004, -d / 2 + deep / 2 - 0.01, w - 0.05, 0.012, deep - 0.05, TERRACE);
    b.spread(Math.round(w / 0.08), w - 0.12, (x, k) => b.addCone(v3(x, (i + 1) * rise, d / 2 - (d * (i + 0.5)) / rows), 0.024, 0.07 + 0.02 * (k % 3), 4, k, tint(TERRACE, 1.3 + 0.2 * (k % 2))));
  }
}

/** Kallanka: o salão comprido de muitas portas, sobre um terraço. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  b.at(0, 0, 0, 0, () => {
    b.masonry(0, 0, 0, w, h * 0.16, d * 0.9, m.stone, { inset: 0.03, vary: 0.4 });
    flight(b, d * 0.43, 0, h * 0.16, d * 0.14, w * 0.22, m.trim, m.stone);
  });
  b.at(0, h * 0.16, -d * 0.06, 0, () => {
    const [body, deep, tall] = [w * 0.88, d * 0.64, h * 0.56];
    stone(b, body, tall, deep, m.wall, 0.04);
    if (age) b.box(0, tall * 0.84, 0, body - 0.05, 0.035, deep - 0.05, age >= 2 ? GOLD : m.paint);
    b.faces(body - 0.04, deep - 0.04, (length, front) => {
      const count = front ? 5 : 2;
      b.spread(count, length * 0.78, (x, i) => trapeze(b, x, front ? 0 : tall * 0.3, front ? w * 0.07 : 0.08, tall * (front ? 0.66 : 0.4), front && i % 2 ? primary : DARK, m.trim));
    });
    thatch(c, tall, body + 0.2, deep + 0.22, d * 0.62);
  });
}

export const incas: Style = civic({
  palettes: [
    { wall: [0.46, 0.36, 0.25], stone: [0.36, 0.33, 0.29], trim: [0.5, 0.44, 0.36], column: [0.4, 0.34, 0.27], roof: ICHU, paint: [0.5, 0.16, 0.07] },
    { wall: [0.5, 0.45, 0.38], stone: [0.42, 0.4, 0.36], trim: [0.6, 0.55, 0.47], column: [0.5, 0.45, 0.39], roof: ICHU, paint: [0.56, 0.15, 0.07] },
    { wall: [0.54, 0.51, 0.47], stone: [0.44, 0.43, 0.41], trim: [0.66, 0.63, 0.58], column: [0.56, 0.53, 0.49], roof: ICHU, paint: [0.62, 0.13, 0.07] },
    { wall: [0.6, 0.57, 0.53], stone: [0.47, 0.46, 0.45], trim: [0.74, 0.71, 0.66], column: [0.64, 0.61, 0.57], roof: [0.58, 0.45, 0.19], paint: [0.62, 0.12, 0.07] },
  ],
  crop: "maize",
  house, hall, wall, flag, monument, column, turret, gate,
  keep(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.5, 0.24, 1.2, m.stone, { inset: 0.04, vary: 0.4 });
    b.masonry(0, 0.24, 0, 1.2, 0.2, 0.96, tint(m.stone, 1.08), { inset: 0.04, vary: 0.4 });
    flight(b, 0.46, 0, 0.44, 0.26, 0.26, m.trim, m.stone);
    b.at(0, 0.44, -0.04, 0, () => hall(c, 1.0, 0.76, 0.66));
  },
  floor: ({ stone: s }) => tint(s, 1.25),
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale, QUENUA),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => b.masonry(x, 0, z, 0.1, h, 0.1, m.stone, { inset: 0.01, course: 0.08, block: 0.1 }));
    b.box(0, h - 0.04, 0, w, 0.04, d, primary);
    thatch(c, h, w + 0.14, d + 0.14, Math.min(w, d) * 0.66);
  },
  shrine(c) {
    // Coricancha: a parede curva, a faixa de ouro, os templos em volta do pátio e o sol
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 1.4, 0.2, 1.36, m.stone, { inset: 0.04, vary: 0.4 });
    b.masonry(0, 0.2, -0.06, 1.16, 0.18, 1.14, tint(m.stone, 1.08), { inset: 0.04, vary: 0.4 });
    flight(b, 0.5, 0, 0.38, 0.24, 0.28, m.trim, m.stone);
    b.at(0, 0.38, -0.08, 0, () => {
      b.lathe(-0.26, 0, -0.1, [[0.33, 0], [0.29, 0.5]], m.wall, 16, 0.94);
      b.cylinder(-0.26, 0.36, -0.1, 0.312, 0.07, GOLD, 16, 0.306);
      b.lathe(-0.26, 0.48, -0.1, [[0.36, 0], [0.2, 0.26], [0, 0.44]], ICHU, 14, 0.86);
      b.at(0.27, 0, -0.1, 0, () => house(c, 0.5, 0.74, 0.62));
      b.at(0.02, 0, 0.32, 0, () => {
        stone(b, 0.3, 0.42, 0.12, m.wall, 0.02);
        trapeze(b, 0, 0, 0.12, 0.26, DARK, GOLD);
        sun(b, 0, 0.54, 0, age >= 1 ? 0.12 : 0.09);
      });
    });
  },
  study(c) {
    const { b, m } = c;
    // Torreão curvo que observa o solstício, como em Machu Picchu
    b.lathe(0, 0, 0, [[0.38, 0], [0.34, 0.2], [0.3, 0.22]], tint(m.stone, 0.95), 8, 0.88);
    b.cylinder(0, 0.2, 0, 0.28, 0.4, m.wall, 16, 0.25);
    for (const a of [0.2, 0.9, 1.6]) b.at(Math.cos(a) * 0.255, 0.32, Math.sin(a) * 0.255, Math.PI / 2 - a, () => trapeze(b, 0, 0, 0.08, 0.16, DARK, m.trim));
    b.cylinder(0, 0.58, 0, 0.26, 0.03, GOLD, 16);
    b.masonry(0, 0.6, 0, 0.12, 0.16, 0.12, tint(m.stone, 1.3), { inset: 0.02 });
  },
  plaza(c) {
    const { b, primary, accent } = c;
    b.at(-0.44, 0, 0.62, 0, () => terraces(c, 0.6, 0.6, 3, 0.09));
    monument(c, 0.38, 0.52, 0.9);
    // Lhama com carga e os panos à venda
    b.at(0.88, 0, 0.46, 0, () => {
      beast(b, 0, 0, 0, 0.6, [0.8, 0.72, 0.58], { yaw: 0.7 });
      b.at(0, 0.2, 0, 0.7, () => b.box(0, 0.1, 0, 0.2, 0.08, 0.16, primary));
    });
    for (let i = 0; i < 3; i++) b.box(0.12 + i * 0.12, 0.004, 0.96, 0.1, 0.014, 0.16, i % 2 ? accent : CLOTH[i]);
    for (const x of [0.1, 0.22]) amphora(b, x + 0.42, 0, 0.92, 0.18);
  },
  royal(c) {
    // Morada do Inca: quatro casas em volta do pátio, sobre três terraços, com a fonte de canais
    const { b, m, primary } = c;
    for (const [i, k] of [1, 0.88, 0.76].entries()) b.masonry(0, i * 0.18, 0, 2.86 * k, 0.18, 1.66 * k, tint(m.stone, 1 + i * 0.07), { inset: 0.04, vary: 0.42, block: 0.17 });
    flight(b, 0.6, 0, 0.54, 0.34, 0.46, m.trim, m.stone);
    b.at(0, 0.54, 0, 0, () => {
      b.at(0, 0, -0.28, 0, () => hall(c, 1.5, 0.66, 0.96));
      for (const s of [-1, 1]) {
        b.at(s * 0.86, 0, 0.0, 0, () => house(c, 0.36, 0.9, 0.7));
        sun(b, s * 0.44, 0.24, 0.44, 0.13);
        b.box(s * 0.44, 0, 0.42, 0.12, 0.14, 0.08, m.trim);
        b.box(s * 0.44, 0.02, 0.464, 0.09, 0.08, 0.01, primary);
      }
      b.box(0, 0, 0.22, 0.4, 0.05, 0.24, m.trim);
      b.box(0, 0.035, 0.22, 0.32, 0.02, 0.16, WATER);
    });
    for (const s of [-1, 1]) b.at(s * 1.3, 0.18, 0.62, 0, () => { bush(b, 0, 0, 0, 0.08, tint(TERRACE, 1.4)); bush(b, s * -0.16, 0, 0.02, 0.06, primary); });
  },
  court(c, side) {
    const { b } = c;
    terraces(c, 0.86, 0.78, 4, 0.1);
    b.at(side * 0.1, 0, 0.56, 0, () => beast(b, 0, 0, 0, 0.56, GOLD, { yaw: side * -0.5 }));
    brazier(b, side * -0.5, 0, 0.36, 0.24);
    around(b, 3, (i) => sack(b, side * 0.5, 0, 0.4 + i * 0.02, 0.05, CLOTH[i]));
  },
});
