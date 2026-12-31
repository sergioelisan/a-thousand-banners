// Iroqueses (Haudenosaunee): casas comunais compridas de casca de olmo, com o teto em arco e os respiros da fumaça,
// paliçadas duplas, as três irmãs na horta, os cintos de wampum e a Árvore da Paz com a águia no alto.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { dressed } from "./dressing";
import { brazier, bush, DARK, GOLD, log, sack, SOIL, WOOD, type Ctx, type Style } from "./kit";
import { along, around, corners, ridge, standard } from "./parts";
import { civic } from "./plans";

const BARK: Rgb = [0.36, 0.25, 0.15];
const POLE: Rgb = [0.5, 0.34, 0.18];
const PINE: Rgb = [0.05, 0.2, 0.09];
const SHELL: Rgb = [0.9, 0.87, 0.82];
const WAMPUM: Rgb = [0.26, 0.12, 0.38];

/** Pinheiro-branco: tufos em andares largos. */
function pine(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0.2, () => {
    b.beam([0, 0, 0], [0.01, 0.94, 0], 0.055, [0.3, 0.2, 0.13]);
    for (let i = 0; i < 5; i++) {
      const [y, r] = [0.3 + i * 0.16, 0.26 - i * 0.042];
      around(b, 5, (k) => b.addFacetedCrown(v3(0, y + 0.02 * (k % 2), r * 0.62), r * 0.46, 0.06, k, tint(PINE, 0.9 + i * 0.14)), i * 0.6);
    }
    b.addFacetedCrown(v3(0, 1.04, 0), 0.06, 0.1, 0, tint(PINE, 1.6));
  }, scale);
}

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.cylinder(x, y, z, r * 1.1, h * 0.94, m.column, 7, r * 0.94);
  for (const t of [0.4, 0.7]) b.cylinder(x, y + h * t, z, r * 1.24, h * 0.06, m.paint, 7);
  b.beam([x, y + h * 0.86, z], [x + r * 1.8, y + h, z], r * 0.9, m.column);
  b.beam([x, y + h * 0.86, z], [x - r * 1.8, y + h, z], r * 0.9, m.column);
};

/** Corpo de casca com o teto em abóbada, ao longo do lado maior. */
function barkhouse(c: Ctx, w: number, d: number, h: number, vents: number): void {
  const { b, m, primary } = c;
  along(b, w, d, (long, short) => {
    const wallH = h * 0.52;
    const rise = h * 0.62;
    const arc = 7;
    const at = (i: number): [number, number] => [wallH + Math.sin((i / arc) * Math.PI) * rise, Math.cos((i / arc) * Math.PI) * (short / 2 + 0.02)];
    b.box(0, 0, 0, long, wallH, short, m.wall);
    // Placas de casca em fiadas desencontradas
    const plates = Math.max(3, Math.round(long / 0.17));
    for (let k = 0; k < plates; k++) {
      const [x0, x1] = [(k / plates - 0.5) * long, ((k + 1) / plates - 0.5) * long];
      const tone = tint(m.roof, 0.86 + 0.24 * ((k * 7) % 4) / 3);
      for (let i = 0; i < arc; i++) {
        const [[y0, z0], [y1, z1]] = [at(i), at(i + 1)];
        // Cada placa cobre a borda da vizinha
        const lift = b.fine ? 0.016 : 0;
        b.quad(v3(x0, y0 + lift, z0 * (1 + lift)), v3(x1, y0, z0), v3(x1, y1, z1), v3(x0, y1 + lift, z1 * (1 + lift)), tint(tone, i % 2 ? 0.94 : 1.06));
        if (lift) b.quad(v3(x0, y0, z0), v3(x0, y0 + lift, z0 * (1 + lift)), v3(x0, y1 + lift, z1 * (1 + lift)), v3(x0, y1, z1), tint(tone, 0.55));
      }
      b.box((x0 + x1) / 2, wallH * 0.08, short / 2 + 0.004, (x1 - x0) * 0.94, wallH * 0.84, 0.014, tint(m.wall, k % 2 ? 1.14 : 0.94));
    }
    // Empenas
    for (const s of [-1, 1]) for (let i = 0; i < arc; i++) {
      const [[y0, z0], [y1, z1]] = [at(i), at(i + 1)];
      const [p, q, o] = [v3((s * long) / 2, y0, z0), v3((s * long) / 2, y1, z1), v3((s * long) / 2, wallH, 0)];
      if (s > 0) b.tri(o, q, p, tint(m.wall, 1.05));
      else b.tri(o, p, q, tint(m.wall, 0.85));
    }
    // Esteios por fora e varas que prendem a casca
    b.spread(Math.max(3, Math.round(long / 0.3)), long - 0.03, (x) => {
      b.box(x, 0, short / 2 + 0.02, 0.026, wallH, 0.026, POLE);
      for (let i = 0; i < arc; i++) b.beam([x, at(i)[0] + 0.012, at(i)[1] * 1.02], [x, at(i + 1)[0] + 0.012, at(i + 1)[1] * 1.02], 0.02, POLE);
    });
    for (const i of [1, 2, 3]) b.beam([-long / 2, at(i)[0] + 0.016, at(i)[1] * 1.02], [long / 2, at(i)[0] + 0.016, at(i)[1] * 1.02], 0.018, POLE);
    // Respiros da fumaça
    b.spread(vents, long * 0.6, (x) => {
      b.box(x, wallH + rise * 0.94, 0, 0.13, 0.05, 0.13, DARK);
      b.beam([x - 0.08, wallH + rise * 0.98, -0.08], [x + 0.02, wallH + rise * 1.16, -0.08], 0.03, POLE);
      b.box(x + 0.02, wallH + rise * 1.06, -0.06, 0.15, 0.02, 0.1, tint(m.roof, 1.2));
    });
    // Porta na ponta, com a pele e o animal do clã
    b.at(long / 2, 0, 0, QUARTER, () => {
      b.box(0, 0, 0.01, short * 0.32, wallH * 0.92, 0.03, POLE);
      b.box(0, 0, 0.018, short * 0.24, wallH * 0.86, 0.03, DARK);
      b.box(-short * 0.05, 0.02, 0.036, short * 0.13, wallH * 0.8, 0.01, tint(BARK, 1.7));
      clan(b, 0, wallH * 1.22, 0.016, short * 0.13, primary);
    });
  });
}

/** Tartaruga do clã, sobre uma face +Z. */
function clan(b: Ctx["b"], x: number, y: number, z: number, s: number, color: Rgb): void {
  b.plate(Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos(i * 0.785) * s * 0.7, Math.sin(i * 0.785) * s * 0.56]), x, y, z + 0.006, 0.012, color);
  b.box(x, y + s * 0.5, z, s * 0.28, s * 0.4, 0.014, color);
  for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) b.beam([x + sx * s * 0.4, y + sy * s * 0.3, z + 0.002], [x + sx * s * 0.86, y + sy * s * 0.62, z + 0.002], s * 0.2, color);
}

/** Casa de troncos com telhado de tábuas, da Era da Pólvora em diante. */
function cabin(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  const rows = Math.max(3, Math.round((h * 0.62) / 0.075));
  b.box(0, 0, 0, w - 0.02, h * 0.62, d - 0.02, tint(m.wall, 0.7));
  for (let i = 0; i < rows; i++) {
    const y = ((i + 0.5) * h * 0.62) / rows;
    b.beam([-w / 2 - 0.05, y, d / 2], [w / 2 + 0.05, y, d / 2], 0.066, tint(m.wall, i % 2 ? 1.1 : 0.9));
    b.beam([w / 2, y, -d / 2 - 0.05], [w / 2, y, d / 2 + 0.05], 0.066, tint(m.wall, i % 2 ? 1.04 : 0.86));
  }
  b.at(0, 0, d / 2, 0, () => {
    b.opening(0, 0, 0.03, 0.14, h * 0.44, tint(WOOD, 1.3), SHELL, 0.018);
    if (w > 0.5) for (const s of [-1, 1]) b.opening(s * w * 0.3, h * 0.22, 0.03, 0.08, h * 0.18, DARK, SHELL, 0.014);
  });
  ridge(b, h * 0.62, w + 0.18, d + 0.18, Math.min(w, d) * 0.62, m.roof, { spacing: 0.09, front: m.wall, trim: SHELL, rim: 0.03 });
  b.at(w / 2 + 0.08, 0, 0, QUARTER, () => clan(b, 0, h * 0.8, 0.01, Math.min(w, d) * 0.12, primary));
}

function bareHouse(c: Ctx, w: number, d: number, h: number): void {
  if (c.age >= 3 && Math.max(w, d) < 1.4) cabin(c, w, d, h);
  else barkhouse(c, w, d, h * 0.86, Math.max(1, Math.round(Math.max(w, d) / 0.6)));
}

const house = dressed("iroqueses", bareHouse);

function turret({ b, m, primary }: Ctx, h: number, r: number): void {
  // Plataforma de vigia sobre postes, com parapeito de casca
  corners(r * 1.9, r * 1.9, (x, z) => b.beam([x * 1.12, 0, z * 1.12], [x, h * 0.98, z], 0.045, m.column));
  for (const y of [0.24, 0.48]) b.at(0, h * y, 0, 0, () => b.faces(r * 2.0, r * 2.0, (length) => b.beam([-length / 2, 0, 0], [length / 2, h * 0.2, 0], 0.028, POLE)));
  b.box(0, h * 0.68, 0, r * 2.5, 0.04, r * 2.5, POLE);
  b.at(0, h * 0.71, 0, 0, () => {
    b.box(0, 0, 0, r * 2.3, h * 0.13, r * 2.3, m.wall);
    b.faces(r * 2.3, r * 2.3, (length) => {
      b.spread(6, length - 0.03, (x) => b.box(x, 0, 0.004, 0.024, h * 0.15, 0.02, POLE));
      b.box(0, h * 0.05, 0.012, length, h * 0.035, 0.016, primary);
    });
  });
  ridge(b, h * 0.98, r * 2.9, r * 2.8, r * 1.5, m.roof, { spacing: 0.08, front: m.wall, trim: POLE, rim: 0.03 });
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  // Paliçada dupla: os postes de trás retos, os da frente cruzados
  b.spread(Math.round(length / 0.09), length - 0.08, (x, i) => {
    const top = h * (0.96 + 0.1 * (i % 3));
    b.cylinder(x, 0, -0.03, 0.036, top, tint(m.column, i % 2 ? 1.1 : 0.9), 6);
    b.lathe(x, top, -0.03, [[0.036, 0], [0, 0.07]], tint(POLE, 1.4), 6);
  });
  b.spread(Math.max(2, Math.round(length / 0.24)), length - 0.2, (x) => {
    for (const s of [-1, 1]) b.beam([x - s * 0.09, 0, 0.06], [x + s * 0.06, h * 0.96, 0.02], 0.032, POLE);
  });
  for (const t of [0.36, 0.72]) b.beam([-length / 2, h * t, 0.012], [length / 2, h * t, 0.012], 0.026, tint(BARK, 1.5));
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  for (const s of [-1, 1]) {
    b.cylinder(s * w * 0.27, 0, 0, 0.05, h * 0.96, m.column, 8);
    clan(b, s * w * 0.27, h * 0.6, 0.05, h * 0.07, primary);
    b.at(s * w * 0.4, 0, 0, 0, () => wall(c, w * 0.22, h * 0.78));
  }
  b.beam([-w * 0.36, h * 0.86, 0], [w * 0.36, h * 0.86, 0], 0.07, POLE);
  b.box(0, h * 0.66, 0.02, w * 0.5, h * 0.12, 0.03, WAMPUM);
  belt(b, 0, h * 0.72, 0.038, h * 0.05);
  b.box(0, 0, -0.04, w * 0.46, h * 0.6, 0.03, tint(BARK, 1.3));
}

/** Cinto de Hiawatha: a árvore no meio e as outras quatro nações dos lados, ligadas pela paz. */
function belt(b: Ctx["b"], x: number, y: number, z: number, s: number, color: Rgb = SHELL): void {
  b.box(x, y - s * 0.12, z, s * 6.4, s * 0.24, 0.008, color);
  for (const k of [-2.5, -1.45, 1.45, 2.5]) {
    b.box(x + k * s, y - s * 0.42, z + 0.002, s * 0.84, s * 0.84, 0.01, color);
    b.box(x + k * s, y - s * 0.2, z + 0.006, s * 0.4, s * 0.4, 0.01, WAMPUM);
  }
  b.plate([[-s * 0.5, -s * 0.36], [s * 0.5, -s * 0.36], [0, s * 0.74]], x, y, z + 0.008, 0.01, color);
  b.box(x, y - s * 0.62, z, s * 0.2, s * 0.3, 0.01, color);
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => belt(c.b, 0, 0, -0.002, 0.056, c.accent), { w: 0.42, tall: 0.24 });

/** A Árvore da Paz: o pinheiro de longas raízes, com a águia no alto e as armas enterradas. */
const monument: Style["monument"] = ({ b }, x, z, scale) => b.at(x, 0, z, 0, () => {
  b.lathe(0, 0, 0, [[0.2, 0], [0.12, 0.05]], tint(SOIL, 1.7), 9);
  around(b, 4, () => b.beam([0, 0.07, 0.03], [0, 0.01, 0.27], 0.034, SHELL));
  pine(b, 0, 0, 0.56);
  b.beam([-0.05, 0.66, 0], [0.05, 0.7, 0], 0.045, [0.2, 0.12, 0.08]);
  for (const s of [-1, 1]) b.beam([0, 0.69, 0], [-0.03, 0.75, s * 0.13], 0.03, [0.2, 0.12, 0.08]);
  b.box(0.07, 0.69, 0, 0.04, 0.035, 0.035, SHELL);
}, scale);

/** Horta das três irmãs: o milho sustenta o feijão, e a abóbora cobre o chão. */
function sisters({ b }: Ctx, w: number, d: number): void {
  const leaf: Rgb = [0.14, 0.34, 0.06];
  b.box(0, 0, 0, w, 0.02, d, SOIL);
  const [nx, nz] = [Math.max(2, Math.round(w / 0.2)), Math.max(2, Math.round(d / 0.2))];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const [x, z] = [((i + 0.5) / nx - 0.5) * w, ((k + 0.5) / nz - 0.5) * d];
    b.lathe(x, 0.015, z, [[0.075, 0], [0.04, 0.03]], tint(SOIL, 1.7), 7);
    for (const [dx, dz] of [[-0.02, 0], [0.02, 0.015], [0, -0.02]]) b.addCone(v3(x + dx, 0.04, z + dz), 0.02, 0.24 + 0.03 * ((i + k) % 2), 4, i, leaf);
    b.addFacetedCrown(v3(x + 0.02, 0.18, z + 0.02), 0.018, 0.035, 0, [0.86, 0.62, 0.14]);
    bush(b, x + 0.06, 0.02, z + 0.05, 0.03, tint(leaf, 1.4));
    if ((i + k) % 2) b.addFacetedCrown(v3(x - 0.06, 0.04, z + 0.05), 0.035, 0.026, k, [0.82, 0.42, 0.06]);
  }
}

/** Casa comunal da assembleia, com a porta larga e o alpendre. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  barkhouse(c, w * 0.96, d * 0.68, h, 3);
  // Entrada lateral, voltada para a praça
  b.at(-w * 0.08, 0, d * 0.34, 0, () => {
    for (const s of [-1, 1]) column(c, s * w * 0.13, 0, d * 0.16, h * 0.5, 0.032);
    b.box(0, 0, 0.012, w * 0.17, h * 0.46, 0.03, DARK);
    b.at(0, h * 0.5, d * 0.07, 0, () => b.gable(0, 0, 0, w * 0.34, d * 0.26, h * 0.26, m.roof, { front: m.wall, trim: POLE, spacing: 0.08, rim: 0.03 }));
    clan(b, 0, h * 0.6, d * 0.2, h * 0.07, primary);
  });
  b.at(w * 0.27, h * 0.26, d * 0.36, 0, () => {
    b.box(0, 0, 0, w * 0.27, h * 0.14, 0.02, WAMPUM);
    belt(b, 0, h * 0.07, 0.014, w * 0.036);
  });
}

export const iroqueses: Style = civic({
  stilted: true,
  palettes: [
    { wall: [0.33, 0.23, 0.14], stone: [0.33, 0.28, 0.21], trim: POLE, column: [0.34, 0.22, 0.12], roof: [0.38, 0.28, 0.18], paint: [0.5, 0.12, 0.06] },
    { wall: [0.38, 0.27, 0.17], stone: [0.36, 0.31, 0.24], trim: [0.58, 0.42, 0.24], column: [0.38, 0.25, 0.14], roof: [0.42, 0.32, 0.21], paint: [0.54, 0.12, 0.06] },
    { wall: [0.42, 0.3, 0.19], stone: [0.38, 0.35, 0.3], trim: [0.64, 0.48, 0.29], column: [0.42, 0.28, 0.16], roof: [0.45, 0.35, 0.24], paint: WAMPUM },
    { wall: [0.46, 0.32, 0.2], stone: [0.42, 0.4, 0.37], trim: [0.74, 0.66, 0.54], column: [0.48, 0.33, 0.2], roof: [0.34, 0.27, 0.22], paint: WAMPUM },
  ],
  crop: "maize",
  house, hall, wall, flag, monument, column, turret, gate, open: true,
  keep: (c) => hall(c, 1.42, 1.1, 1.04),
  floor: [0.44, 0.34, 0.21],
  tree: ({ b }, x, z, scale) => pine(b, x, z, scale),
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => b.cylinder(x, 0, z, 0.034, h, m.column, 7));
    b.box(0, h - 0.04, 0, w, 0.03, d, primary);
    ridge(b, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.44, m.roof, { spacing: 0.09, front: m.wall, trim: POLE });
  },
  shrine(c) {
    // Casa comunal cerimonial em volta do fogo do conselho, sob a Árvore da Paz
    const { b, m } = c;
    b.at(0, 0, -0.34, 0, () => barkhouse(c, 1.36, 0.56, 0.78, 3));
    monument(c, 0.42, 0.3, 1.5);
    b.at(-0.2, 0, 0.3, 0, () => {
      b.cylinder(0, 0, 0, 0.12, 0.03, m.stone, 10);
      b.lathe(0, 0.03, 0, [[0.07, 0], [0.05, 0.08], [0, 0.22]], [1, 0.44, 0.07], 5, 0.75);
      around(b, 5, () => b.at(0, 0, 0.28, 0, () => log(b, 0, 0, 0, 0.2, 0.035)));
    });
  },
  study(c) {
    const { b, m, primary } = c;
    // Casa dos guardiões do wampum, com os cintos à mostra
    b.at(0, 0, 0, 0, () => barkhouse(c, 0.6, 0.5, 0.6, 1));
    b.at(0, 0, 0.36, 0, () => {
      for (const s of [-1, 1]) b.box(s * 0.26, 0, 0, 0.03, 0.44, 0.03, m.column);
      b.box(0, 0.42, 0, 0.58, 0.026, 0.026, POLE);
      for (const y of [0.1, 0.27]) {
        b.box(0, y, 0, 0.46, 0.1, 0.014, y > 0.2 ? WAMPUM : primary);
        belt(b, 0, y + 0.05, 0.01, 0.055);
      }
    });
  },
  plaza(c) {
    const { b } = c;
    monument(c, 0.42, 0.58, 1.3);
    b.at(-0.5, 0, 0.62, 0, () => sisters(c, 0.6, 0.56));
    // Varal de milho e canoa de casca
    b.at(0.98, 0, 0.42, 0, () => {
      for (const s of [-1, 1]) b.box(s * 0.16, 0, 0, 0.026, 0.4, 0.026, POLE);
      b.box(0, 0.38, 0, 0.4, 0.024, 0.024, POLE);
      b.spread(7, 0.28, (x, i) => b.box(x, 0.24, 0.006, 0.026, 0.14, 0.026, i % 3 ? [0.86, 0.6, 0.14] : [0.5, 0.1, 0.08]));
    });
    b.at(0.0, 0.05, 0.98, 0.1, () => b.loftX([[-0.32, 0.06, 0.01, 0.01], [-0.18, 0, 0.045, 0.06], [0.18, 0, 0.045, 0.06], [0.32, 0.06, 0.01, 0.01]], (_, k) => tint([0.6, 0.44, 0.27], k % 2 ? 0.9 : 1.1), 8));
    sack(b, 0.76, 0, 0.88, 0.06);
  },
  royal(c) {
    // Casa do Grande Conselho em Onondaga: a maior de todas, com as casas das nações dos lados
    const { b, m } = c;
    b.lathe(0, 0, 0, [[1.5, 0], [1.44, 0.1]], tint(m.stone, 1.1), 14);
    b.at(0, 0.1, 0, 0, () => {
      b.at(0, 0, -0.34, 0, () => hall(c, 2.5, 1.06, 1.36));
      for (const s of [-1, 1]) b.at(s * 0.98, 0, 0.44, 0, () => barkhouse(c, 0.52, 0.72, 0.66, 1));
      b.at(0, 0, 0.42, 0, () => {
        b.cylinder(0, 0, 0, 0.16, 0.04, m.stone, 12);
        b.lathe(0, 0.04, 0, [[0.09, 0], [0.07, 0.1], [0, 0.3]], [1, 0.44, 0.07], 6, 0.75);
        around(b, 6, () => b.at(0, 0, 0.34, 0, () => log(b, 0, 0, 0, 0.22, 0.04)));
      });
    });
  },
  court(c, side) {
    const { b } = c;
    sisters(c, 0.86, 0.72);
    for (const z of [-0.54, 0.56]) pine(b, side * 0.3, z, 0.7);
    brazier(b, side * -0.5, 0, 0.5, 0.22);
    b.box(side * -0.42, 0, -0.52, 0.03, 0.5, 0.03, POLE);
    b.addFacetedCrown(v3(side * -0.42, 0.54, -0.52), 0.05, 0.06, 0, GOLD);
  },
});
