// Germânicos: enxaimel sobre pedra, empenas em degraus de tijolo, telhados vermelhos íngremes, catedral românica de
// quatro torres, o castelo de torres finas nas alturas, o Rolando e as tílias e abetos.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { barrel, brazier, crown, DARK, figure, GOLD, stall, WOOD, type Ctx, type Style } from "./kit";
import { along, corners, finial, ridge, standard, THATCH } from "./parts";
import { civic } from "./plans";

const OAK: Rgb = [0.13, 0.065, 0.035];
const PLASTER: Rgb = [0.86, 0.78, 0.6];
const GLASS: Rgb = [0.16, 0.24, 0.32];
const FIR: Rgb = [0.03, 0.13, 0.06];

function fir(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0, 0, 0.035, 0.16, WOOD, 6);
    for (let i = 0; i < 4; i++) b.lathe(0, 0.12 + i * 0.2, 0, [[0.25 - i * 0.052, 0], [0.06, 0.24], [0, 0.32]], tint(FIR, 1 + i * 0.18), 8, 1.35);
  }, scale);
}

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  // Coluna românica de capitel cúbico
  b.box(x, y, z, r * 3, h * 0.08, r * 3, m.stone);
  b.cylinder(x, y + h * 0.08, z, r * 1.1, h * 0.76, m.column, 9);
  b.box(x, y + h * 0.84, z, r * 2.8, h * 0.16, r * 2.8, m.trim);
};

/** Águia de duas cabeças sobre uma face +Z. */
function eagle(b: Ctx["b"], s: number, color: Rgb): void {
  b.plate([[-s * 0.17, -s * 0.34], [0, -s * 0.62], [s * 0.17, -s * 0.34], [s * 0.2, s * 0.24], [-s * 0.2, s * 0.24]], 0, 0, 0.008, 0.012, color);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 4; i++) b.beam([k * s * 0.16, s * 0.14 - i * s * 0.09, 0.004], [k * s * (0.72 - i * 0.07), s * 0.38 - i * s * 0.26, 0.004], s * 0.13, color);
    b.beam([k * s * 0.08, s * 0.2, 0.006], [k * s * 0.2, s * 0.54, 0.006], s * 0.15, color);
    b.beam([k * s * 0.19, s * 0.54, 0.006], [k * s * 0.4, s * 0.48, 0.006], s * 0.09, GOLD);
    b.beam([k * s * 0.1, -s * 0.3, 0.004], [k * s * 0.32, -s * 0.54, 0.004], s * 0.09, color);
  }
}

/** Enxaimel em andares, com a cruz de Santo André sob as janelas. */
function timber(b: Ctx["b"], y: number, w: number, d: number, h: number, shutter: Rgb): void {
  b.box(0, y, 0, w, h, d, PLASTER);
  b.faces(w, d, (length) => {
    const count = Math.max(2, Math.round(length / 0.2));
    const bay = (length - 0.03) / count;
    for (const t of [0, 0.42, 0.93]) b.box(0, y + h * t, 0.003, length, 0.026, 0.02, OAK);
    b.spread(count + 1, length - 0.03, (x) => b.box(x, y, 0.003, 0.026, h, 0.02, OAK));
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5 - count / 2) * bay;
      for (const k of [-1, 1]) b.beam([x - k * bay * 0.45, y + 0.02, 0.005], [x + k * bay * 0.45, y + h * 0.42, 0.005], 0.017, OAK);
      if (i % 2 === 0 || count < 4) {
        b.box(x, y + h * 0.5, 0.006, bay * 0.42, h * 0.38, 0.02, GLASS);
        for (const k of [-1, 1]) b.box(x + k * bay * 0.31, y + h * 0.5, 0.01, bay * 0.18, h * 0.38, 0.02, shutter);
      }
    }
  });
}

function steep(c: Ctx, y: number, w: number, d: number, h: number, front: Rgb = PLASTER): void {
  const { b, m, age } = c;
  ridge(b, y, w, d, h, m.roof, { spacing: age ? 0.07 : 0.06, front, trim: age ? OAK : tint(WOOD, 1.4), rim: 0.035 });
}

/** Empena em degraus, de tijolo, voltada para +Z. */
function stepped({ b, m, accent }: Ctx, y: number, w: number, h: number): void {
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const wide = w * (1 - i / steps) + 0.04;
    b.masonry(0, y + (h * i) / steps, 0, wide, h / steps + 0.004, 0.08, m.paint, { course: 0.04, block: 0.08 });
    b.box(0, y + (h * (i + 1)) / steps - 0.012, 0, wide + 0.02, 0.022, 0.1, m.trim);
  }
  b.spread(3, w * 0.46, (x) => b.arch(x, y + h * 0.08, 0.042, 0.06, h * 0.2, DARK, m.trim, 0.014));
  b.box(0, y + h * 1.0, 0, 0.05, 0.08, 0.05, accent);
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary, accent } = c;
  const roofH = Math.min(w, d) * 0.9;
  if (age === 0) {
    // Casa comprida germânica, de barro e palha até perto do chão
    b.masonry(0, 0, 0, w, h * 0.5, d, m.wall, { vary: 0.16 });
    b.faces(w, d, (length) => b.spread(Math.max(3, Math.round(length / 0.17)), length - 0.04, (x) => b.box(x, 0, 0.004, 0.028, h * 0.5, 0.02, OAK)));
    b.at(0, 0, d / 2, 0, () => b.opening(0, 0, 0.006, 0.14, h * 0.4, DARK, tint(WOOD, 1.6)));
    steep(c, h * 0.46, w + 0.24, d + 0.24, roofH, m.wall);
    return;
  }
  b.masonry(0, 0, 0, w - 0.06, h * 0.36, d - 0.06, m.stone, { course: 0.07, block: 0.13 });
  b.at(0, 0, d / 2 - 0.03, 0, () => b.arch(0, 0, 0.002, 0.14, h * 0.31, tint(WOOD, 1.3), m.trim, 0.022));
  b.box(0, h * 0.35, 0, w + 0.03, 0.035, d + 0.03, OAK);
  timber(b, h * 0.38, w, d, h * 0.42, primary);
  steep(c, h * 0.8, w + 0.14, d + 0.14, roofH);
  if (age >= 2 && w >= d) b.at(w / 2 + 0.05, 0, 0, QUARTER, () => stepped(c, h * 0.78, d + 0.1, roofH + 0.06));
  along(b, w, d, (long) => b.masonry(-long * 0.26, h * 0.8 + roofH * 0.45, 0, 0.09, roofH * 0.7, 0.09, m.paint, { course: 0.04, block: 0.05 }));
  // Jardineiras floridas
  b.at(0, 0, d / 2, 0, () => b.box(0, h * 0.54, 0.03, Math.min(0.3, w * 0.5), 0.03, 0.05, accent));
}

const house = dressed("germanicos", bareHouse);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.1, h * 0.72, r * 2.1, m.stone, { inset: 0.012, course: 0.08, block: 0.15 });
  b.faces(r * 2.06, r * 2.06, () => {
    b.box(0, h * 0.32, 0, r * 0.2, h * 0.16, 0.012, DARK);
    b.box(0, h * 0.56, 0.006, r * 2.1, h * 0.03, 0.016, m.trim);
  });
  timber(b, h * 0.72, r * 2.4, r * 2.4, h * 0.2, primary);
  b.hip(0, h * 0.92, 0, r * 2.8, r * 2.8, r * 2.5, m.roof, 0.06);
  finial(b, 0, h * 0.92 + r * 2.45, 0, 0.13);
}

/** Torre fina e clara de castelo de montanha. */
function pinnacle({ b, m }: Ctx, h: number, r: number): void {
  b.cylinder(0, 0, 0, r, h, m.trim, 12, r * 0.94);
  for (const [a, t] of [[0.3, 0.5], [1.3, 0.66]]) b.box(Math.cos(a) * r, h * t, Math.sin(a) * r, r * 0.3, h * 0.12, r * 0.3, GLASS);
  b.lathe(0, h, 0, [[r * 0.95, -0.06], [r * 1.3, 0], [r * 1.3, 0.05]], m.trim, 12);
  b.lathe(0, h + 0.05, 0, [[r * 1.24, 0], [r * 0.5, r * 2], [0, r * 4]], m.roof, 12, 0.86);
  finial(b, 0, h + r * 4, 0, 0.12);
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, length, h * 0.8, 0.15, m.stone, { vary: 0.34, course: 0.08, block: 0.17 });
  // Adarve coberto
  b.spread(Math.max(2, Math.round(length / 0.24)), length - 0.06, (x) => b.box(x, h * 0.8, 0.03, 0.026, h * 0.2 + 0.03, 0.026, OAK));
  b.box(0, h * 0.8, 0, length, 0.02, 0.18, OAK);
  b.at(0, h + 0.03, 0, QUARTER, () => b.gable(0, 0, 0, 0.26, length, 0.1, age ? m.roof : THATCH, { spacing: 0.07, rim: 0.02 }));
}

function gate(c: Ctx, w: number, h: number): void {
  // Porta de cidade hanseática, entre dois torreões em cone
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w * 0.5, h * 0.7, 0.26, m.paint, { course: 0.05, block: 0.1 });
  b.arch(0, 0, 0.132, w * 0.27, h * 0.46, DARK, m.trim, 0.035);
  b.box(0, h * 0.56, 0.134, w * 0.46, 0.04, 0.02, primary);
  b.at(0, 0, 0.06, 0, () => stepped(c, h * 0.7, w * 0.46, h * 0.4));
  for (const s of [-1, 1]) b.at(s * w * 0.36, 0, 0, 0, () => {
    b.cylinder(0, 0, 0, w * 0.14, h * 0.78, m.paint, 12, w * 0.13);
    for (const t of [0.3, 0.56]) b.cylinder(0, h * t, 0, w * 0.144, h * 0.04, m.trim, 12);
    b.lathe(0, h * 0.78, 0, [[w * 0.17, 0], [w * 0.08, h * 0.3], [0, h * 0.56]], m.roof, 12, 0.86);
    finial(b, 0, h * 1.32, 0, 0.09);
  });
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => eagle(c.b, 0.15, c.accent), { w: 0.32, tall: 0.42, tails: true });

/** Rolando, o guardião de pedra das cidades livres. */
const monument: Style["monument"] = ({ b, m, primary }, x, z, scale) => b.at(x, 0, z, 0.2, () => {
  b.masonry(0, 0, 0, 0.26, 0.14, 0.26, m.stone);
  b.box(0, 0.14, -0.06, 0.13, 0.56, 0.05, tint(m.stone, 1.2));
  figure(b, 0, 0.14, 0.02, 0.5, tint(m.trim, 0.95));
  b.beam([0.12, 0.2, 0.1], [0.12, 0.72, 0.1], 0.026, [0.62, 0.64, 0.66]);
  b.box(0.12, 0.3, 0.1, 0.09, 0.02, 0.025, GOLD);
  b.plate([[-0.06, 0.06], [0, 0], [0.06, 0.06], [0.06, 0.16], [-0.06, 0.16]], -0.07, 0.3, 0.12, 0.014, primary);
  b.lathe(0, 0.7, -0.05, [[0.09, 0], [0, 0.12]], tint(m.stone, 1.2), 4);
}, scale);

/** Rathaus: arcada no térreo, empena em degraus na frente e o torreão do relógio. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const [body, roofH] = [w * 0.92, d * 0.72];
  b.masonry(0, 0, -d * 0.06, body, h * 0.44, d * 0.76, m.stone, { vary: 0.22 });
  b.at(0, 0, d * 0.32, 0, () => b.spread(5, body * 0.82, (x) => b.arch(x, 0, 0.002, w * 0.1, h * 0.34, DARK, m.trim, 0.024)));
  b.box(0, h * 0.43, -d * 0.06, body + 0.05, 0.035, d * 0.8, OAK);
  b.at(0, 0, -d * 0.06, 0, () => {
    timber(b, h * 0.46, body, d * 0.76, h * 0.4, primary);
    steep(c, h * 0.86, body + 0.1, d * 0.76 + 0.12, roofH, age ? PLASTER : m.wall);
  });
  b.at(-w * 0.2, 0, d * 0.34, 0, () => {
    b.masonry(0, h * 0.44, -0.04, w * 0.3, h * 0.42, 0.12, m.paint, { course: 0.05, block: 0.1 });
    b.spread(2, w * 0.13, (x) => b.arch(x, h * 0.52, 0.022, w * 0.065, h * 0.24, GLASS, m.trim, 0.016));
    stepped(c, h * 0.86, w * 0.3, roofH * 0.8);
  });
  b.at(w * 0.22, h * 0.86, -d * 0.02, 0, () => {
    b.masonry(0, 0, 0, w * 0.15, roofH + h * 0.16, w * 0.15, m.trim, { vary: 0.12 });
    b.faces(w * 0.15, w * 0.15, () => {
      b.plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(i * 0.628) * w * 0.05, Math.sin(i * 0.628) * w * 0.05]), 0, roofH + h * 0.02, 0.014, 0.012, GOLD);
      b.box(0, roofH + h * 0.02, 0.02, 0.01, w * 0.04, 0.008, DARK);
    });
    b.hip(0, roofH + h * 0.16, 0, w * 0.19, w * 0.19, h * 0.4, m.roof, 0.05);
    finial(b, 0, roofH + h * 0.54, 0, 0.12);
  });
}

export const germanicos: Style = civic({
  palettes: [
    { wall: [0.52, 0.4, 0.24], stone: [0.35, 0.33, 0.29], trim: [0.56, 0.42, 0.24], column: [0.2, 0.11, 0.05], roof: THATCH, paint: [0.4, 0.16, 0.08] },
    { wall: PLASTER, stone: [0.46, 0.4, 0.34], trim: [0.66, 0.56, 0.44], column: [0.58, 0.48, 0.38], roof: [0.36, 0.2, 0.1], paint: [0.44, 0.17, 0.09] },
    { wall: PLASTER, stone: [0.44, 0.41, 0.38], trim: [0.72, 0.66, 0.56], column: [0.62, 0.56, 0.47], roof: [0.46, 0.12, 0.06], paint: [0.42, 0.14, 0.08] },
    { wall: [0.9, 0.86, 0.76], stone: [0.48, 0.46, 0.44], trim: [0.88, 0.86, 0.8], column: [0.8, 0.77, 0.7], roof: [0.2, 0.26, 0.36], paint: [0.46, 0.16, 0.09] },
  ],
  crop: "wheat",
  house, hall, wall, flag, monument, column, turret, gate,
  tree: ({ b }, x, z, scale) => fir(b, x, z, scale),
  shed(c, w, d, h) {
    const { b, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => {
      b.box(x, 0, z, 0.05, h, 0.05, OAK);
      b.beam([x, h * 0.7, z], [x * 0.7, h, z], 0.026, OAK);
    });
    b.box(0, h - 0.04, 0, w, 0.05, d, primary);
    steep(c, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.62);
  },
  shrine(c) {
    // Catedral imperial românica: duas torres em cada ponta e a cúpula octogonal no cruzeiro
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 0.88, 0.34, 1.14, m.paint, { vary: 0.2, course: 0.06, block: 0.12 });
    b.masonry(0, 0.34, 0, 0.5, 0.3, 1.14, m.paint, { vary: 0.2, course: 0.06, block: 0.12 });
    for (const s of [-1, 1]) b.beam([s * 0.44, 0.36, -0.57], [s * 0.44, 0.36, 0.57], 0.05, m.roof);
    b.gable(0, 0.64, 0, 0.6, 1.2, 0.26, m.roof, { front: m.paint, trim: m.trim, spacing: 0.07, rim: 0.03 });
    b.at(0.44, 0, 0, QUARTER, () => {
      b.spread(5, 0.84, (x) => b.arch(x, 0.1, 0.002, 0.08, 0.18, GLASS, m.trim, 0.016));
      b.spread(9, 1.0, (x) => b.arch(x, 0.29, 0.002, 0.05, 0.05, tint(m.paint, 0.7), m.trim, 0.012));
    });
    b.at(0.25, 0.36, 0, QUARTER, () => b.spread(5, 0.84, (x) => b.arch(x, 0.05, 0.002, 0.07, 0.16, GLASS, m.trim, 0.014)));
    b.lathe(0, 0.72, -0.06, [[0.23, 0], [0.23, 0.26], [0.27, 0.28], [0.02, 0.56]], m.paint, 8, 0.92);
    b.lathe(0, 0.99, -0.06, [[0.27, 0], [0, 0.3]], m.roof, 8, 0.86);
    finial(b, 0, 1.28, -0.06, 0.13);
    for (const [x, z, h] of [[-0.36, 0.5, 1.12], [0.36, 0.5, 1.12], [-0.32, -0.54, 1.24], [0.32, -0.54, 1.24]]) b.at(x, 0, z, 0, () => {
      b.masonry(0, 0, 0, 0.23, h, 0.23, m.paint, { vary: 0.2, course: 0.06, block: 0.1 });
      b.faces(0.23, 0.23, () => {
        for (const y of [0.5, 0.76]) {
          b.spread(2, 0.09, (px) => b.arch(px, h * y, 0.002, 0.05, 0.15, DARK, m.trim, 0.012));
          b.box(0, h * (y - 0.05), 0.004, 0.25, 0.02, 0.02, m.trim);
        }
      });
      b.lathe(0, h, 0, [[0.18, 0], [0, 0.36]], m.roof, 4);
      finial(b, 0, h + 0.34, 0, 0.1);
    });
    b.at(0, 0, 0.58, 0, () => {
      b.arch(0, 0, 0.01, 0.2, 0.32, DARK, m.trim, 0.05);
      b.box(0, 0.37, 0.01, 0.42, 0.03, 0.03, primary);
    });
  },
  plaza(c) {
    // Feira com barracas, tonéis e o abeto iluminado
    const { b, primary, accent } = c;
    b.at(-0.46, 0, 0.44, 0, () => stall(b, 0.46, 0.34, primary, [0.9, 0.86, 0.74], [[0.6, 0.3, 0.1], [0.72, 0.1, 0.05]]));
    b.at(0.1, 0, 0.44, 0, () => stall(b, 0.42, 0.34, accent, [0.9, 0.86, 0.74], [[0.8, 0.6, 0.2], [0.5, 0.2, 0.08]]));
    monument(c, 0.66, 0.42, 0.95);
    barrel(b, 1.0, 0, 0.36, 0.2);
    barrel(b, 1.12, 0, 0.5, 0.18);
    fir(b, -0.72, 0.94, 0.74);
    brazier(b, -0.1, 0, 0.9, 0.2);
  },
  royal(c) {
    // Castelo sobre a rocha: paço alto, torres finas de alturas diferentes e a capela
    const { b, m, primary, accent } = c;
    b.lathe(0, 0, -0.1, [[1.44, 0], [1.3, 0.16], [1.24, 0.34]], tint(m.stone, 0.85), 12, 0.88);
    b.masonry(0, 0, 0.02, 2.5, 0.34, 1.4, m.stone, { inset: 0.05, vary: 0.4 });
    b.steps(0, 0, 0.7, 0.62, 0.34, 0.24, 6, m.trim);
    b.at(0, 0.34, 0, 0, () => {
      b.at(-0.26, 0, -0.16, 0, () => {
        b.masonry(0, 0, 0, 1.2, 1.1, 0.72, m.trim, { vary: 0.12 });
        for (const y of [0.16, 0.5, 0.82]) b.at(0, y, 0, 0, () => b.faces(1.2, 0.72, (length) => b.spread(Math.round(length / 0.17), length * 0.86, (x) => b.arch(x, 0, 0.002, 0.07, 0.2, GLASS, m.wall, 0.014))));
        ridge(b, 1.1, 1.3, 0.82, 0.56, m.roof, { spacing: 0.07, front: m.trim, trim: m.wall });
        b.at(0, 1.2, 0.42, 0, () => eagle(b, 0.17, accent));
      });
      b.at(0.76, 0, 0.04, 0, () => {
        b.masonry(0, 0, 0, 0.62, 0.72, 0.8, m.trim, { vary: 0.12 });
        b.at(0, 0, 0.4, 0, () => b.spread(3, 0.4, (x) => b.arch(x, 0.24, 0.002, 0.09, 0.32, GLASS, m.wall, 0.016)));
        crown(b, 0.72, 0.64, 0.82, 0.08, m.trim);
      });
      for (const [x, z, h, r] of [[-0.94, 0.24, 1.34, 0.14], [0.36, -0.4, 1.86, 0.15], [0.42, 0.26, 1.2, 0.12], [1.1, 0.42, 0.9, 0.12], [1.1, -0.4, 1.06, 0.12], [-0.92, -0.5, 1.12, 0.14]]) b.at(x, 0, z, 0, () => pinnacle(c, h, r));
      b.at(0.02, 0, 0.5, 0, () => {
        b.masonry(0, 0, 0, 0.46, 0.5, 0.24, m.paint, { course: 0.05, block: 0.1 });
        b.arch(0, 0, 0.122, 0.2, 0.36, DARK, m.trim, 0.034);
        b.box(0, 0.44, 0.124, 0.42, 0.034, 0.02, primary);
        stepped(c, 0.5, 0.44, 0.26);
      });
    });
  },
  court(c, side) {
    const { b, m } = c;
    house(c, 0.62, 0.6, 0.5);
    for (const z of [-0.5, 0.46]) fir(b, side * 0.28, z, 0.6);
    b.addFacetedCrown(v3(side * -0.4, 0.06, 0.3), 0.1, 0.07, 0, m.stone);
  },
});
