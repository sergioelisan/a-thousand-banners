// Miudezas que dão vida às construções: o que se guarda, se conserta e se usa em volta delas.
// As pequenas só existem no modelo de perto; quem as chama não precisa conferir.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER, type Builder } from "./builder";
import { barrel, bush, crate, GOLD, IRON, LEAF, sack, STRAW, WATER, wheel, WOOD, type Ctx } from "./kit";

const PLANK = tint(WOOD, 1.6);
const ROPE: Rgb = [0.66, 0.52, 0.3];
const STONE: Rgb = [0.42, 0.39, 0.35];

/** Só de perto: `draw` com a origem no chão, em (x, z). */
function small(b: Builder, x: number, y: number, z: number, yaw: number, draw: () => void, scale = 1): void {
  if (b.fine) b.at(x, y, z, yaw, draw, scale);
}

/** Lenha rachada, empilhada entre duas estacas. */
export function firewood(b: Builder, x: number, y: number, z: number, yaw: number, w = 0.34): void {
  small(b, x, y, z, yaw, () => {
    for (const s of [-1, 1]) b.box(s * (w / 2 + 0.01), 0, 0, 0.022, 0.24, 0.022, WOOD);
    const across = Math.round(w / 0.056);
    for (let row = 0; row < 4; row++) b.spread(across - (row % 2), w - 0.06 - (row % 2) * 0.05, (px, i) => {
      b.beam([px, 0.028 + row * 0.048, -0.06], [px, 0.028 + row * 0.048, 0.06 + 0.012 * ((i + row) % 3)], 0.046, (i + row) % 3 ? [0.6, 0.4, 0.2] : tint(WOOD, 1.7));
    });
  });
}

/** Escada de mão, do pé em (0, 0, 0) até encostar em -Z. */
export function ladder(b: Builder, x: number, y: number, z: number, yaw: number, h: number, lean = 0.14): void {
  small(b, x, y, z, yaw, () => {
    for (const s of [-1, 1]) b.beam([s * 0.05, 0, 0], [s * 0.044, h, -lean], 0.018, PLANK);
    const rungs = Math.round(h / 0.08);
    for (let i = 1; i < rungs; i++) b.beam([-0.05, (h * i) / rungs, (-lean * i) / rungs], [0.05, (h * i) / rungs, (-lean * i) / rungs], 0.013, tint(PLANK, 0.85));
  });
}

/** Poço com telhadinho, sarilho e balde. */
export function well(b: Builder, x: number, y: number, z: number, stone: Rgb, roof: Rgb, scale = 1): void {
  b.at(x, y, z, 0, () => {
    b.lathe(0, 0, 0, [[0.13, 0], [0.13, 0.15], [0.1, 0.15]], stone, 10, 0.9);
    b.cylinder(0, 0.14, 0, 0.1, 0.012, tint(WATER, 0.6), 10);
    for (const s of [-1, 1]) b.box(s * 0.12, 0, 0, 0.026, 0.42, 0.026, WOOD);
    b.beam([-0.15, 0.31, 0], [0.17, 0.31, 0], 0.032, PLANK);
    b.beam([0.17, 0.31, 0], [0.17, 0.24, 0.02], 0.014, IRON);
    b.beam([0.01, 0.3, 0], [0.01, 0.21, 0], 0.009, ROPE);
    b.cylinder(0.01, 0.15, 0, 0.026, 0.06, tint(WOOD, 1.3), 7, 0.034);
    b.at(0, 0.41, 0, QUARTER, () => b.gable(0, 0, 0, 0.27, 0.34, 0.11, roof, { spacing: 0.07, rim: 0.016 }));
  }, scale);
}

/** Poste com lampião aceso. */
export function lamp(b: Builder, x: number, y: number, z: number, h = 0.5): void {
  small(b, x, y, z, 0, () => {
    b.box(0, 0, 0, 0.026, h, 0.026, WOOD);
    b.beam([0, h - 0.03, 0], [0.1, h, 0.04], 0.016, IRON);
    b.lathe(0.1, h - 0.12, 0.04, [[0.02, 0], [0.032, 0.015], [0.03, 0.065], [0, 0.1]], IRON, 6);
    b.box(0.1, h - 0.1, 0.04, 0.05, 0.045, 0.05, [1, 0.66, 0.18]);
  });
}

/** Rolo de corda no chão. */
export function rope(b: Builder, x: number, y: number, z: number, r = 0.06): void {
  small(b, x, y, z, 0, () => {
    for (let i = 0; i < 3; i++) b.lathe(0, i * 0.017, 0, [[r * 0.5, 0], [r * (1 - i * 0.06), 0.002], [r * (1 - i * 0.06), 0.015], [r * 0.5, 0.017]], tint(ROPE, i % 2 ? 0.8 : 1), 9);
    b.beam([r * 0.8, 0.008, 0], [r * 1.9, 0.008, r * 0.8], 0.014, ROPE);
  });
}

/** Bancada com ferramentas em cima e pregadas no quadro atrás. */
export function workbench(b: Builder, x: number, y: number, z: number, yaw: number): void {
  small(b, x, y, z, yaw, () => {
    b.box(0, 0.17, 0, 0.38, 0.03, 0.17, PLANK);
    for (const sx of [-0.16, 0.16]) for (const sz of [-0.06, 0.06]) b.box(sx, 0, sz, 0.026, 0.17, 0.026, WOOD);
    b.box(0, 0.05, 0, 0.32, 0.016, 0.12, tint(WOOD, 1.2));
    b.box(-0.12, 0.2, 0.02, 0.06, 0.045, 0.05, IRON);
    b.beam([0.02, 0.21, 0.05], [0.14, 0.21, -0.02], 0.015, tint(WOOD, 2));
    b.box(0.14, 0.2, -0.03, 0.05, 0.03, 0.03, IRON);
    b.box(0, 0.2, -0.08, 0.36, 0.2, 0.014, tint(WOOD, 1.1));
    for (const [dx, h] of [[-0.12, 0.13], [-0.05, 0.1], [0.03, 0.14], [0.1, 0.09]]) {
      b.box(dx, 0.36 - h, -0.066, 0.012, h, 0.01, tint(WOOD, 2));
      b.box(dx, 0.36 - h, -0.064, 0.036, 0.03, 0.014, IRON);
    }
  });
}

/** Carrinho de mão, com a carga que `load` puser. */
export function barrow(b: Builder, x: number, y: number, z: number, yaw: number, load: Rgb): void {
  small(b, x, y, z, yaw, () => {
    b.at(0.17, 0.06, 0, 0, () => wheel(b, 0, 0, 0, 0.055));
    b.plate([[-0.12, 0.09], [0.1, 0.07], [0.15, 0.17], [-0.15, 0.17]], 0, 0, 0.075, 0.15, tint(WOOD, 1.5));
    for (const s of [-1, 1]) {
      b.beam([0.17, 0.06, s * 0.03], [-0.3, 0.12, s * 0.08], 0.018, PLANK);
      b.beam([-0.1, 0.1, s * 0.07], [-0.11, 0, s * 0.07], 0.018, WOOD);
    }
    for (const [dx, dz, r] of [[-0.06, 0.02, 0.055], [0.04, -0.02, 0.06], [-0.01, 0.03, 0.05]]) b.addFacetedCrown(v3(dx, 0.17, dz), r, r * 0.7, dx * 40, load);
  });
}

/** Boneco de treino: poste, travessa, colete de palha e elmo. */
export function dummy(b: Builder, x: number, y: number, z: number, yaw: number, vest: Rgb): void {
  small(b, x, y, z, yaw, () => {
    b.box(0, 0, 0, 0.03, 0.42, 0.03, WOOD);
    b.beam([-0.15, 0.3, 0], [0.15, 0.3, 0], 0.028, PLANK);
    b.lathe(0, 0.14, 0, [[0.06, 0], [0.085, 0.06], [0.075, 0.17], [0.03, 0.2]], tint(STRAW, 0.9), 8, 0.8);
    b.cylinder(0, 0.2, 0, 0.087, 0.05, vest, 8);
    b.lathe(0, 0.36, 0, [[0.05, 0], [0.056, 0.04], [0.035, 0.09], [0, 0.11]], IRON, 8);
    b.lathe(-0.16, 0.24, 0.02, [[0.05, 0], [0.05, 0.02], [0, 0.03]], vest, 8);
  });
}

/** Alvo de palha num cavalete, com as flechas fincadas. */
export function target(b: Builder, x: number, y: number, z: number, yaw: number): void {
  small(b, x, y, z, yaw, () => {
    for (const s of [-1, 1]) b.beam([s * 0.11, 0, 0.02], [s * 0.03, 0.4, -0.02], 0.022, WOOD);
    b.beam([0, 0, -0.14], [0, 0.34, -0.02], 0.022, WOOD);
    const disc = (r: number, z0: number, color: Rgb) => b.plate(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * Math.PI * 2) * r, Math.sin((i / 12) * Math.PI * 2) * r]), 0, 0.24, z0, 0.03, color);
    disc(0.13, 0.04, tint(STRAW, 1.1));
    disc(0.09, 0.046, [0.8, 0.1, 0.05]);
    disc(0.05, 0.052, [0.9, 0.85, 0.7]);
    disc(0.02, 0.058, [0.8, 0.1, 0.05]);
    for (const [dx, dy] of [[0.03, 0.02], [-0.05, 0.05], [0.02, -0.06]]) {
      b.beam([dx, 0.24 + dy, 0.04], [dx + 0.02, 0.26 + dy, 0.17], 0.009, PLANK);
      b.box(dx + 0.02, 0.245 + dy, 0.165, 0.022, 0.022, 0.03, [0.85, 0.82, 0.74]);
    }
  });
}

/** Galinha ciscando. */
export function hen(b: Builder, x: number, y: number, z: number, yaw: number, color: Rgb = [0.72, 0.42, 0.18]): void {
  small(b, x, y, z, yaw, () => {
    b.limb([[0, 0.055, -0.045, 0.012], [0, 0.05, -0.02, 0.03], [0, 0.048, 0.02, 0.03], [0, 0.075, 0.045, 0.014], [0, 0.095, 0.05, 0.014]], color, 6);
    b.beam([0, 0.06, -0.04], [0, 0.1, -0.07], 0.024, tint(color, 0.6));
    b.box(0, 0.1, 0.05, 0.008, 0.02, 0.022, [0.8, 0.06, 0.03]);
    b.box(0, 0.09, 0.07, 0.008, 0.008, 0.016, GOLD);
    for (const s of [-1, 1]) b.box(s * 0.012, 0, 0.005, 0.006, 0.03, 0.006, GOLD);
  });
}

/** Roupas ao vento, num varal ao longo de X. */
export function laundry(b: Builder, x: number, y: number, z: number, yaw: number, length: number, colors: Rgb[]): void {
  small(b, x, y, z, yaw, () => {
    for (const s of [-1, 1]) b.box((s * length) / 2, 0, 0, 0.02, 0.36, 0.02, WOOD);
    b.beam([-length / 2, 0.345, 0], [length / 2, 0.345, 0], 0.008, ROPE);
    b.spread(colors.length, length * 0.74, (px, i) => {
      const [w, h] = [(length * 0.6) / colors.length, 0.12 + 0.05 * (i % 2)];
      b.slab([[-w / 2, -h], [w / 2, -h * 0.92], [w / 2, 0], [-w / 2, 0]], px, 0.342, 0.008, 0.012, colors[i]);
    });
  });
}

/** Vaso com planta florida. */
export function pot(b: Builder, x: number, y: number, z: number, h: number, flower: Rgb): void {
  small(b, x, y, z, 0, () => {
    b.lathe(0, 0, 0, [[h * 0.2, 0], [h * 0.32, h * 0.36], [h * 0.36, h * 0.4], [h * 0.3, h * 0.42]], [0.56, 0.25, 0.12], 8);
    bush(b, 0, h * 0.36, 0, h * 0.34, tint(LEAF, 1.5));
    for (const [dx, dy, dz] of [[0.18, 0.72, 0.14], [-0.12, 0.8, 0.12], [0.04, 0.62, 0.3], [0.2, 0.6, -0.06]]) b.addFacetedCrown(v3(dx * h, dy * h, dz * h), h * 0.09, h * 0.08, dx * 20, flower);
  });
}

/** Tabuleta pendurada num braço de ferro, na parede (fachada em +Z). `draw` desenha a figura, centrada na tábua. */
export function sign(b: Builder, x: number, y: number, z: number, board: Rgb, draw: () => void): void {
  small(b, x, y, z, 0, () => {
    b.beam([0, 0.05, -0.02], [0, 0.05, 0.17], 0.014, IRON);
    b.beam([0, -0.01, 0], [0, 0.05, 0.08], 0.01, IRON);
    b.at(0.01, -0.07, 0.1, QUARTER, () => {
      b.box(0, -0.05, 0, 0.13, 0.12, 0.014, board);
      b.box(0, -0.055, 0, 0.145, 0.012, 0.02, GOLD);
      b.at(0, 0.01, 0.01, 0, draw);
    });
  });
}

/** Pau de carga: mastro, lança, moitão e a carga pendurada, com a lança para +X. */
export function hoist(b: Builder, x: number, y: number, z: number, yaw: number, h: number, load: () => void): void {
  b.at(x, y, z, yaw, () => {
    b.beam([0, 0, 0], [0, h, 0], 0.05, WOOD);
    b.beam([0, h * 0.86, 0], [h * 0.52, h * 1.12, 0], 0.04, PLANK);
    b.beam([0, h * 0.5, 0], [h * 0.3, h, 0], 0.028, tint(WOOD, 1.3));
    b.beam([h * 0.51, h * 1.1, 0], [h * 0.51, h * 0.48, 0], 0.009, ROPE);
    if (b.fine) {
      for (const [dx, dz] of [[-0.12, 0.09], [-0.12, -0.09]]) b.beam([dx, 0, dz], [0, h * 0.4, 0], 0.026, WOOD);
      b.beam([0, h, 0], [h * 0.51, h * 1.13, 0], 0.008, ROPE);
      b.beam([0, h * 0.24, 0.05], [h * 0.45, h * 1.07, 0.01], 0.007, ROPE);
      b.cylinder(h * 0.51, h * 0.86, 0, 0.022, 0.05, IRON, 7);
      b.at(0, h * 0.24, 0.045, 0, () => wheel(b, 0, 0, 0, 0.065, PLANK));
    }
    b.at(h * 0.51, h * 0.48, 0, 0, load);
  });
}

/** Torre de madeira do poço da mina, com a roda do cabo no alto. */
export function headframe(b: Builder, x: number, z: number, h: number): void {
  b.at(x, 0, z, 0, () => {
    const [low, high] = [0.17, 0.08];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam([sx * low, 0, sz * low], [sx * high, h, sz * high], 0.038, WOOD);
    for (const t of [0.3, 0.62]) {
      const r = low + (high - low) * t;
      for (const s of [-1, 1]) {
        b.beam([-r, h * t, s * r], [r, h * t, s * r], 0.024, PLANK);
        b.beam([s * r, h * t, -r], [s * r, h * t, r], 0.024, PLANK);
      }
    }
    b.beam([low, 0.02, low], [-high * 1.4, h * 0.62, high * 1.4], 0.02, tint(WOOD, 1.3));
    b.beam([low, 0.02, low], [high * 1.4, h * 0.62, -high * 1.4], 0.02, tint(WOOD, 1.3));
    b.box(0, h, 0, 0.26, 0.026, 0.26, PLANK);
    b.at(0, h + 0.1, 0, 0, () => wheel(b, 0, 0, 0, 0.1, IRON));
    b.beam([0.09, h + 0.1, 0], [0.09, 0.1, 0], 0.008, ROPE);
    b.at(0, h + 0.19, 0, QUARTER, () => b.gable(0, 0, 0, 0.3, 0.34, 0.1, tint(WOOD, 1.5), { spacing: 0.08, rim: 0.016 }));
    for (const s of [-1, 1]) b.box(s * 0.13, h, 0, 0.022, 0.2, 0.022, WOOD);
  });
}

/** Sacas, caixas e barris encostados: o que sobra em volta de um depósito. */
export function stores(b: Builder, x: number, y: number, z: number, yaw: number): void {
  small(b, x, y, z, yaw, () => {
    crate(b, 0, 0, 0, 0.13, 0.1);
    crate(b, 0.02, 0.11, 0, 0.1, 0.5);
    barrel(b, 0.15, 0, 0.02, 0.17);
    sack(b, 0.08, 0, 0.13, 0.05);
    sack(b, -0.06, 0, 0.13, 0.045, [0.56, 0.4, 0.22]);
  });
}

/** Canteiro de verduras, com `rows` fileiras ao longo de X. */
export function kitchenGarden(b: Builder, x: number, y: number, z: number, w: number, d: number, rows: number): void {
  small(b, x, y, z, 0, () => {
    b.box(0, 0, 0, w, 0.03, d, [0.16, 0.09, 0.04]);
    b.spread(rows, d - 0.08, (dz, r) => b.spread(Math.round(w / 0.075), w - 0.06, (dx, i) => {
      bush(b, dx, 0.025, dz, 0.026 + 0.006 * (i % 2), r % 2 ? tint(LEAF, 2.1) : [0.26, 0.4, 0.1]);
    }));
  });
}

/** Tufos de mato e pedrinhas espalhados na borda de um terreno quadrado. */
export function edging(b: Builder, half: number, y = 0): void {
  if (!b.fine) return;
  for (let i = 0; i < 14; i++) {
    const t = ((i * 0.618) % 1) * 2 - 1;
    const [x, z] = i % 2 ? [t * half, (i % 4 < 2 ? 1 : -1) * half] : [(i % 4 < 2 ? 1 : -1) * half, t * half];
    if (i % 3 === 2) b.addFacetedCrown(v3(x, y + 0.012, z), 0.026, 0.022, i, STONE);
    else for (const [dx, dz, lean] of [[0, 0, 0.012], [0.018, 0.01, 0.03], [-0.016, 0.008, -0.026]]) {
      b.beam([x + dx, y, z + dz], [x + dx + lean, y + 0.06 + 0.02 * (i % 3), z + dz], 0.009, tint(LEAF, 1.6 + 0.3 * (i % 3)));
    }
  }
}

/** Varal de redes de pesca, ao longo de X. */
export function nets(b: Builder, x: number, y: number, z: number, yaw: number, length: number): void {
  small(b, x, y, z, yaw, () => {
    for (const s of [-1, 1]) b.beam([(s * length) / 2, 0, 0], [(s * length) / 2, 0.38, 0], 0.022, WOOD);
    b.beam([-length / 2, 0.37, 0], [length / 2, 0.37, 0], 0.016, PLANK);
    const count = Math.round(length / 0.05);
    const sag = (t: number) => 0.1 + 0.05 * Math.cos(t * 9);
    for (let i = 0; i < count; i++) {
      const [p, q] = [i / count, (i + 1) / count];
      for (const [t0, y0, t1, y1] of [[p, 0.36, q, sag(q)], [q, 0.36, p, sag(p)]]) b.beam([(t0 - 0.5) * length, y0, 0], [(t1 - 0.5) * length, y1, 0.02], 0.007, [0.5, 0.46, 0.34]);
    }
    b.spread(4, length * 0.8, (px) => b.addFacetedCrown(v3(px, 0.13, 0.03), 0.018, 0.018, px, [0.7, 0.2, 0.08]));
  });
}

/** Terra batida e pilha de bolas de canhão. */
export function shot(b: Builder, x: number, y: number, z: number): void {
  small(b, x, y, z, 0.4, () => {
    b.box(0, 0, 0, 0.2, 0.02, 0.2, WOOD);
    for (let level = 0; level < 3; level++) for (let i = 0; i < 3 - level; i++) for (let k = 0; k < 3 - level; k++) {
      const s = (2 - level) / 2;
      b.lathe((i - s) * 0.058, 0.02 + level * 0.042, (k - s) * 0.058, [[0.012, 0], [0.028, 0.014], [0.028, 0.04], [0, 0.056]], tint(IRON, 0.5), 7);
    }
  });
}

/** Alpendre encostado numa parede (que fica em -Z), com lenha, sacas e ferramentas embaixo. */
export function leanTo({ b, m }: Ctx, x: number, z: number, yaw: number, w: number, d: number, h: number): void {
  b.at(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) b.box(s * (w / 2 - 0.02), 0, d - 0.02, 0.03, h * 0.72, 0.03, WOOD);
    b.beam([-w / 2, h * 0.72, d - 0.02], [w / 2, h * 0.72, d - 0.02], 0.028, PLANK);
    b.slope(v3(-w / 2 - 0.03, h * 0.72, d + 0.05), v3(w / 2 + 0.03, h * 0.72, d + 0.05), v3(w / 2 + 0.03, h, 0), v3(-w / 2 - 0.03, h, 0), m.roof, 0.085);
    firewood(b, -w * 0.2, 0, d * 0.4, 0, w * 0.4);
    barrel(b, w * 0.24, 0, d * 0.45, 0.16);
  });
}

