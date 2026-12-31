// Etiópia: pedra e madeira axumitas, com as pontas das vigas à mostra, estelas de janelas falsas, a igreja em cruz de
// Lalibela talhada na rocha, casas redondas de palha e os castelos de cúpulas de Gondar.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { amphora, brazier, crown, DARK, GOLD, sack, WATER, WOOD, type Ctx, type Style } from "./kit";
import { around, coneRoof, corners, standard, THATCH } from "./parts";
import { civic } from "./plans";

const TUFF: Rgb = [0.56, 0.22, 0.13];
const JUNIPER: Rgb = [0.08, 0.2, 0.09];
const CLOTHS: Rgb[] = [[0.1, 0.4, 0.16], [0.9, 0.7, 0.1], [0.7, 0.1, 0.07]];

function juniper(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.beam([0, 0, 0], [0.02, 0.24, 0], 0.06, WOOD);
    for (const [y, r] of [[0.3, 0.17], [0.46, 0.16], [0.62, 0.13], [0.78, 0.08]]) b.addFacetedCrown(v3(0.02 * (y > 0.5 ? -1 : 1), y, 0.02), r, 0.13, y * 7, tint(JUNIPER, 0.8 + y * 0.8));
  }, scale);
}

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  // Pilar axumita, quadrado e de cantos chanfrados
  b.box(x, y, z, r * 3, h * 0.1, r * 3, m.stone);
  b.cylinder(x, y + h * 0.1, z, r * 1.24, h * 0.74, m.column, 8);
  b.lathe(x, y + h * 0.82, z, [[r * 1.2, 0], [r * 2, h * 0.09], [r * 2, h * 0.18]], m.trim, 8);
};

/** Janela axumita: moldura com os quatro toros de canto, sobre uma face +Z. */
function pane(b: Ctx["b"], x: number, y: number, w: number, h: number, frame: Rgb, inside: Rgb = DARK): void {
  b.box(x, y, 0.004, w, h, 0.02, frame);
  b.box(x, y + h * 0.16, 0.012, w * 0.62, h * 0.68, 0.02, inside);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) b.box(x + sx * w * 0.44, y + sy * h * 0.84, 0.014, w * 0.26, h * 0.17, 0.04, tint(frame, 1.25));
}

/** Parede de pedra em fiadas recuadas, com vigas e as "cabeças de macaco". */
function courses({ b, m, age }: Ctx, w: number, d: number, h: number): void {
  const rows = Math.max(2, Math.round(h / 0.17));
  for (let i = 0; i < rows; i++) {
    const y = (h * i) / rows;
    const k = i % 2 ? 0.03 : 0;
    b.masonry(0, y, 0, w - k, h / rows + 0.002, d - k, m.wall, { course: 0.055, block: 0.11, vary: 0.26 });
    if (i && age < 3) b.at(0, y, 0, 0, () => {
      b.box(0, -0.012, 0, w - 0.01, 0.026, d - 0.01, m.column);
      b.faces(w - 0.01, d - 0.01, (length) => b.spread(Math.max(3, Math.round(length / 0.1)), length - 0.05, (x) => b.box(x, -0.014, 0.012, 0.03, 0.03, 0.05, tint(m.column, 1.35))));
    });
  }
}

/** Tukul: casa redonda com o teto de palha em dois anéis e o remate de cerâmica. */
function tukul(c: Ctx, r: number, h: number): void {
  const { b, m, primary } = c;
  b.cylinder(0, 0, 0, r * 1.1, 0.05, m.stone, 14);
  b.cylinder(0, 0.04, 0, r, h * 0.44, m.wall, 14);
  b.cylinder(0, h * 0.34, 0, r * 1.012, h * 0.06, primary, 14);
  b.at(0, 0.04, r * 0.96, 0, () => pane(b, 0, 0, r * 0.52, h * 0.36, m.trim));
  coneRoof(b, h * 0.46, r * 1.32, h * 0.56, m.roof);
  b.lathe(0, h * 0.96, 0, [[0.03, 0], [0.05, 0.03], [0.012, 0.07], [0.028, 0.1], [0, 0.15]], GOLD, 6);
}

function flat({ b, m, primary }: Ctx, y: number, w: number, d: number, size = 0.07): void {
  b.box(0, y, 0, w + 0.05, 0.04, d + 0.05, m.trim);
  b.box(0, y + 0.012, 0, w + 0.055, 0.015, d + 0.055, primary);
  crown(b, y + 0.04, w + 0.03, d + 0.03, size, m.wall, { round: true });
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  if (age === 0 && long < short * 1.6) return tukul(c, short * 0.46, h * 1.05);
  const tall = h * 0.76;
  courses(c, w, d, tall);
  b.faces(w, d, (length, front) => {
    if (front) {
      pane(b, 0, 0, 0.15, tall * 0.6, m.trim);
      b.box(0, tall * 0.64, 0.02, 0.2, 0.02, 0.06, m.trim);
    }
    b.spread(2, length * 0.62, (x) => { if (!front || length > 0.5) pane(b, x, tall * 0.4, 0.09, tall * 0.3, m.trim); });
  });
  if (age < 1) b.hip(0, tall, 0, w + 0.2, d + 0.2, short * 0.6, THATCH, 0.06);
  else flat(c, tall, w, d);
  if (age >= 3 && short > 0.44) b.dome(w * 0.2, tall + 0.03, -d * 0.1, short * 0.24, short * 0.24, m.trim, 12);
}

const house = dressed("etiopia", bareHouse);

/** Torre redonda de Gondar, com a cúpula em ovo. */
function eggtower(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.lathe(0, 0, 0, [[r * 1.12, 0], [r, h * 0.1], [r * 0.94, h * 0.74]], m.wall, 14, 0.93);
  for (const [a, t] of [[0.3, 0.44], [1.2, 0.44], [0.8, 0.2]]) b.at(Math.cos(a) * r * 0.97, h * t, Math.sin(a) * r * 0.97, Math.PI / 2 - a, () => b.arch(0, 0, 0, r * 0.3, h * 0.14, DARK, TUFF, 0.014));
  b.cylinder(0, h * 0.72, 0, r * 1.06, h * 0.03, primary, 14);
  b.cylinder(0, h * 0.75, 0, r * 1.06, h * 0.03, m.trim, 14);
  b.lathe(0, h * 0.78, 0, [[r * 0.94, 0], [r * 0.9, r * 0.36], [r * 0.6, r * 0.86], [r * 0.2, r * 1.12], [0, r * 1.16]], m.trim, 14, 0.9);
  b.beam([0, h * 0.78 + r * 1.1, 0], [0, h * 0.78 + r * 1.5, 0], 0.02, GOLD);
  b.box(0, h * 0.78 + r * 1.34, 0, 0.08, 0.018, 0.018, GOLD);
}

function turret(c: Ctx, h: number, r: number): void {
  if (c.age >= 2) return eggtower(c, h, r * 1.06);
  const { b, m } = c;
  courses(c, r * 2.2, r * 2.2, h * 0.8);
  b.faces(r * 2.2, r * 2.2, () => pane(b, 0, h * 0.5, r * 0.6, h * 0.17, m.trim));
  flat(c, h * 0.8, r * 2.2, r * 2.2, 0.06);
  if (c.age === 0) b.at(0, h * 0.82, 0, 0, () => coneRoof(b, 0.08, r * 1.2, r * 1.3, THATCH));
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, length, h * 0.84, 0.15, m.stone, { inset: 0.012, course: 0.06, block: 0.12, vary: 0.34 });
  if (age < 3) for (const t of [0.3, 0.6]) b.spread(Math.max(3, Math.round(length / 0.14)), length - 0.08, (x) => b.box(x, h * t, 0.07, 0.03, 0.03, 0.05, m.column));
  b.box(0, h * 0.82, 0, length, 0.03, 0.18, m.trim);
  const r = 0.042;
  b.spread(Math.max(2, Math.round(length / 0.15)), length - 0.1, (x) => b.lathe(x, h * 0.85, 0, [[r, 0], [r * 0.9, h * 0.1], [0, h * 0.2]], m.stone, 7));
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  courses(c, w * 0.6, 0.28, h * 0.72);
  b.at(0, 0, 0.14, 0, () => {
    if (c.age >= 2) b.arch(0, 0, 0.012, w * 0.28, h * 0.5, DARK, TUFF, 0.035);
    else pane(b, 0, 0, w * 0.32, h * 0.5, m.trim);
    b.box(0, h * 0.58, 0.012, w * 0.5, 0.035, 0.03, primary);
  });
  b.at(0, 0, 0, 0, () => flat(c, h * 0.72, w * 0.6, 0.28));
  for (const s of [-1, 1]) b.at(s * w * 0.39, 0, 0, 0, () => turret(c, h * 0.98, w * 0.12));
}

/** Cruz processional etíope, de braços vazados, sobre uma face +Z. */
function cross(b: Ctx["b"], x: number, y: number, z: number, s: number, color: Rgb = GOLD): void {
  for (let i = 0; i < 4; i++) {
    const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i];
    b.beam([x, y, z], [x + dx * s, y + dy * s, z], s * 0.24, color);
    b.beam([x + dx * s * 0.86 - dy * s * 0.36, y + dy * s * 0.86 - dx * s * 0.36, z], [x + dx * s * 0.86 + dy * s * 0.36, y + dy * s * 0.86 + dx * s * 0.36, z], s * 0.2, color);
    const [ex, ey] = [[0, 1], [-1, 0], [0, -1], [1, 0]][i];
    b.beam([x + dx * s * 0.58, y + dy * s * 0.58, z], [x + ex * s * 0.58, y + ey * s * 0.58, z], s * 0.13, color);
  }
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => cross(c.b, 0, 0, 0.004, 0.12, c.accent), { tall: 0.4, tails: true });

/** Estela de Axum: porta falsa, janelas entalhadas e o topo em meia-lua. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.15, () => {
  const rock = tint(m.stone, 1.3);
  b.masonry(0, 0, 0, 0.34, 0.07, 0.28, m.stone);
  b.masonry(0, 0.07, 0, 0.17, 0.62, 0.12, rock, { inset: 0.025, course: 0.62, block: 0.2, vary: 0.05 });
  b.plate(Array.from({ length: 7 }, (_, i): [number, number] => [Math.cos((i / 6) * Math.PI) * 0.06, Math.sin((i / 6) * Math.PI) * 0.06]), 0, 0.69, 0.035, 0.07, rock);
  b.at(0, 0.07, 0.054, 0, () => {
    b.box(0, 0, 0, 0.07, 0.11, 0.016, tint(rock, 0.62));
    for (let i = 0; i < 5; i++) {
      const w = 0.12 - i * 0.008;
      b.box(0, 0.15 + i * 0.09, -0.002 - i * 0.002, w, 0.014, 0.022, tint(rock, 0.78));
      for (const s of [-1, 1]) b.box(s * w * 0.24, 0.175 + i * 0.09, -0.004 - i * 0.002, 0.026, 0.042, 0.02, tint(rock, 0.62));
    }
  });
}, scale);

function hall(c: Ctx, w: number, d: number, h: number): void {
  // Palácio axumita: corpo central alto entre torres de canto, sobre degraus
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w, h * 0.12, d * 0.94, m.stone, { inset: 0.03 });
  b.steps(0, 0, d * 0.44, w * 0.26, h * 0.12, d * 0.1, 3, m.trim);
  b.at(0, h * 0.12, -d * 0.04, 0, () => {
    const [body, deep, tall] = [w * 0.6, d * 0.68, h * 0.84];
    courses(c, body, deep, tall);
    b.faces(body, deep, (length, front) => {
      if (front) pane(b, 0, 0, w * 0.12, h * 0.38, m.trim);
      for (const y of [0.12, 0.56]) b.spread(2, length * 0.62, (x) => pane(b, x, h * y, 0.09, h * 0.22, m.trim));
      if (front) b.box(0, h * 0.44, 0.03, w * 0.2, 0.026, 0.08, primary);
    });
    if (c.age === 0) b.hip(0, tall, 0, body + 0.2, deep + 0.2, d * 0.4, THATCH, 0.06);
    else flat(c, tall, body, deep);
    if (c.age >= 2) {
      b.dome(0, tall + 0.03, 0, d * 0.22, d * 0.24, m.trim, 14);
      b.at(0, tall + d * 0.3, 0, 0, () => cross(b, 0, 0.06, 0, 0.07));
    }
    corners(w * 0.76, d * 0.58, (x, z) => b.at(x, 0, z, 0, () => turret(c, z > 0 ? h * 0.78 : h * 1.06, w * 0.09)));
  });
}

/** Igreja em cruz grega de Lalibela, talhada num bloco só, com as cruzes concêntricas no teto. */
function monolith({ b, m, age }: Ctx, s: number, h: number): void {
  const rock = age ? TUFF : m.wall;
  const [arm, wide] = [s, s * 0.42];
  b.box(0, 0, 0, arm + 0.1, 0.05, wide + 0.1, tint(rock, 0.86));
  b.box(0, 0, 0, wide + 0.1, 0.05, arm + 0.1, tint(rock, 0.86));
  for (const [w, d] of [[arm, wide], [wide, arm]]) {
    b.masonry(0, 0.04, 0, w, h, d, rock, { inset: 0.02, course: h, block: 2, vary: 0.04 });
    for (const t of [0.3, 0.62, 0.95]) b.box(0, h * t + 0.04, 0, w - 0.01, 0.024, d - 0.01, tint(rock, 1.22));
  }
  // Faces dos braços voltadas para a câmera
  const faces: [number, number, number][] = [[0, s / 2, 0], [s / 2, 0, QUARTER], [-s * 0.355, wide / 2, 0], [s * 0.355, wide / 2, 0], [wide / 2, -s * 0.355, QUARTER], [wide / 2, s * 0.355, QUARTER]];
  faces.forEach(([x, z, yaw], i) => b.at(x, 0.04, z, yaw, () => {
    if (i < 2) pane(b, 0, 0, s * 0.15, h * 0.26, tint(rock, 1.35));
    pane(b, 0, h * 0.38, s * 0.1, h * 0.18, tint(rock, 1.35));
    b.arch(0, h * 0.7, -0.004, s * 0.08, h * 0.19, DARK, tint(rock, 1.35), 0.014);
  }));
  for (const [k, y, tone] of [[0.94, 0, 1.3], [0.8, 0.012, 0.9], [0.62, 0.024, 1.36], [0.46, 0.036, 0.9], [0.28, 0.048, 1.4]] as const) {
    b.box(0, h + 0.03 + y, 0, arm * k, 0.02, wide * (k * 0.9), tint(rock, tone));
    b.box(0, h + 0.03 + y, 0, wide * (k * 0.9), 0.0202, arm * k, tint(rock, tone));
  }
}

export const etiopia: Style = civic({
  palettes: [
    { wall: [0.5, 0.37, 0.24], stone: [0.38, 0.33, 0.28], trim: [0.6, 0.45, 0.28], column: [0.26, 0.14, 0.07], roof: THATCH, paint: [0.46, 0.13, 0.06] },
    { wall: [0.56, 0.46, 0.35], stone: [0.42, 0.38, 0.34], trim: [0.74, 0.62, 0.45], column: [0.28, 0.15, 0.07], roof: THATCH, paint: [0.5, 0.14, 0.06] },
    { wall: [0.54, 0.38, 0.27], stone: [0.45, 0.38, 0.33], trim: [0.8, 0.68, 0.5], column: [0.32, 0.16, 0.08], roof: [0.5, 0.36, 0.15], paint: [0.12, 0.36, 0.17] },
    { wall: [0.6, 0.46, 0.33], stone: [0.48, 0.42, 0.37], trim: [0.86, 0.77, 0.6], column: [0.42, 0.2, 0.1], roof: [0.44, 0.46, 0.44], paint: [0.12, 0.4, 0.18] },
  ],
  crop: "wheat",
  house, hall, wall, flag, monument, column, turret, gate,
  keep: (c) => hall(c, 1.44, 1.16, 1.0),
  tree: ({ b }, x, z, scale) => juniper(b, x, z, scale),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.03));
    b.box(0, h - 0.04, 0, w, 0.04, d, primary);
    b.hip(0, h, 0, w + 0.16, d + 0.16, Math.min(w, d) * 0.46, m.roof, 0.06);
  },
  shrine(c) {
    // O fosso em volta da igreja: a rocha recortada com degraus
    const { b, m, age } = c;
    const rock = age ? tint(TUFF, 0.86) : m.stone;
    for (const s of [-1, 1]) {
      b.masonry(0, 0, s * 0.64, 1.42, s < 0 ? 0.34 : 0.1, 0.13, rock, { inset: 0.02, course: 0.2, block: 0.5, vary: 0.12 });
      b.masonry(s * 0.66, 0, 0, 0.13, s < 0 ? 0.34 : 0.1, 1.3, rock, { inset: 0.02, course: 0.2, block: 0.5, vary: 0.12 });
    }
    b.steps(0.36, 0, 0.6, 0.24, 0.1, 0.12, 2, m.trim);
    b.at(0, 0, 0, 0, () => monolith(c, 0.92, 0.92));
    b.at(-0.44, 0, 0.48, 0, () => {
      b.beam([0, 0, 0], [0, 0.44, 0], 0.024, WOOD);
      cross(b, 0, 0.54, 0, 0.1);
    });
  },
  study(c) {
    const { b, m, primary } = c;
    // Igreja redonda do lago Tana, com as pinturas em volta
    b.cylinder(0, 0, 0, 0.38, 0.07, m.stone, 16);
    around(b, 12, () => b.cylinder(0, 0.07, 0.33, 0.018, 0.3, m.column, 6));
    b.cylinder(0, 0.07, 0, 0.26, 0.32, m.wall, 14);
    around(b, 10, (i) => b.at(0, 0.14, 0.25, 0, () => b.box(0, 0, 0, 0.1, 0.16, 0.03, i % 2 ? CLOTHS[(i >> 1) % 3] : primary)));
    coneRoof(b, 0.37, 0.44, 0.38, m.roof);
    b.at(0, 0.76, 0, 0, () => cross(b, 0, 0.06, 0, 0.07));
  },
  plaza(c) {
    const { b, primary } = c;
    monument(c, 0.4, 0.56, 1.35);
    monument(c, 0.66, 0.42, 0.9);
    // Cerimônia do café sob a sombrinha
    b.at(-0.42, 0, 0.62, 0, () => {
      b.cylinder(0, 0, 0, 0.24, 0.014, [0.24, 0.4, 0.1], 12);
      b.beam([0, 0, -0.06], [0, 0.46, -0.06], 0.022, WOOD);
      b.lathe(0, 0.4, -0.06, [[0.26, 0], [0.16, 0.08], [0, 0.13]], primary, 10, 1.3);
      b.lathe(0.06, 0.014, 0.08, [[0.03, 0], [0.045, 0.04], [0.014, 0.08], [0.02, 0.12]], [0.1, 0.07, 0.06], 8);
      brazier(b, -0.09, 0.01, 0.08, 0.1);
    });
    for (const [x, z] of [[0.02, 0.9], [0.14, 0.96], [0.08, 0.82]]) sack(b, x, 0, z, 0.055, [0.44, 0.2, 0.1]);
    amphora(b, 0.94, 0, 0.5, 0.2);
    b.at(-0.86, 0, 0.98, 0, () => tukul(c, 0.17, 0.44));
  },
  royal(c) {
    // Castelo de Fasilides: dois andares, quatro torres de cúpula em ovo e o torreão
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 2.76, 0.12, 1.56, m.stone, { inset: 0.02 });
    b.at(0, 0.12, -0.06, 0, () => {
      courses({ ...c, age: 3 }, 1.5, 1.06, 1.06);
      b.faces(1.5, 1.06, (length, front) => {
        for (const y of [0.08, 0.6]) b.spread(front ? 5 : 3, length * 0.78, (x) => b.arch(x, y, 0.008, 0.11, 0.32, !x && front && y < 0.1 ? DARK : [0.1, 0.09, 0.1], TUFF, 0.024));
        b.box(0, 0.52, 0.004, length + 0.03, 0.035, 0.03, m.trim);
      });
      flat(c, 1.06, 1.5, 1.06, 0.09);
      b.at(-0.22, 1.08, -0.12, 0, () => {
        courses({ ...c, age: 3 }, 0.56, 0.52, 0.5);
        b.faces(0.56, 0.52, () => b.arch(0, 0.12, 0.008, 0.13, 0.28, DARK, TUFF, 0.022));
        flat(c, 0.5, 0.56, 0.52, 0.07);
      });
      corners(1.5, 1.06, (x, z) => b.at(x, 0, z, 0, () => eggtower(c, z > 0 ? 1.34 : 1.5, 0.21)));
      for (const s of [-1, 1]) b.at(s * 1.12, 0, 0.14, 0, () => house(c, 0.44, 0.86, 0.72));
      // Escadaria externa e as três faixas
      b.at(0, 0, 0.53, 0, () => {
        b.steps(0, 0, 0, 0.5, 0.1, 0.2, 3, m.trim);
        for (const [i, color] of CLOTHS.entries()) b.box((i - 1) * 0.07, 0.72, 0.05, 0.06, 0.34, 0.014, color);
        b.box(0, 1.05, 0.05, 0.24, 0.02, 0.02, primary);
      });
    });
  },
  court(c, side) {
    const { b, m } = c;
    // Banho de Fasilides
    b.masonry(0, 0, 0, 0.92, 0.1, 0.76, m.stone);
    b.box(0, 0.08, 0, 0.8, 0.03, 0.64, WATER);
    b.at(0, 0.1, -0.12, 0, () => house(c, 0.36, 0.28, 0.44));
    for (const z of [-0.54, 0.56]) juniper(b, side * 0.36, z, 0.76);
    monument(c, side * -0.42, 0.56, 0.9);
  },
});
