// Emblemas e figuras de proa dos povos que não têm um desenho próprio em `machines.ts`.

import { QUARTER, type Builder } from "../architecture/builder";
import { DARK, GOLD, IRON } from "../architecture/kit";
import { elephant } from "../architecture/parts";
import { tint, v3, type Rgb } from "../lowpoly";
import { LINEN, polygon, RED } from "./gear";

export type Crest = "raven" | "tanit" | "wheel" | "mon" | "tamga" | "glyph" | "sun" | "crescent" | "cross" | "naga"
  | "lily" | "eagle" | "rider" | "lozenge" | "chakana" | "sunstone" | "pine" | "ulu" | "shield" | "lattice" | "star" | "surya";
type Player = { primary: Rgb; accent: Rgb };

interface Drawing {
  /** Sobre uma face +Z, com cerca de `s` de meia altura. */
  emblem(b: Builder, s: number, color: Rgb): void;
  /** Figura de proa com a base na origem, voltada para +X. */
  prow(b: Builder, wood: Rgb, player: Player): void;
}

const ring = (b: Builder, r: number, thick: number, color: Rgb, from = 0, turn = Math.PI * 2, sides = 10) => {
  for (let i = 0; i < sides; i++) {
    const [p, q] = [from + (turn * i) / sides, from + (turn * (i + 1)) / sides];
    b.beam([Math.cos(p) * r, Math.sin(p) * r, 0.006], [Math.cos(q) * r, Math.sin(q) * r, 0.006], thick, color);
  }
};

/** Pescoço curvo em segmentos. */
const neck = (b: Builder, points: [number, number][], thick: number, color: Rgb) =>
  points.slice(1).forEach(([x, y], i) => b.beam([points[i][0], points[i][1], 0], [x, y, 0], thick * (1 - i * 0.12), tint(color, i % 2 ? 0.9 : 1.1)));

export const CRESTS: Record<Crest, Drawing> = {
  raven: {
    emblem(b, s, color) {
      b.beam([-s * 0.4, -s * 0.2, 0.004], [s * 0.3, s * 0.05, 0.004], s * 0.26, color);
      for (const [x, y] of [[-0.35, 0.55], [0.1, 0.6]]) b.beam([0, -s * 0.05, 0.008], [s * x, s * y, 0.008], s * 0.2, color);
      b.beam([s * 0.3, s * 0.05, 0.004], [s * 0.6, -s * 0.02, 0.004], s * 0.12, color);
    },
    prow(b, wood, { primary }) {
      // Dragão do drakkar, em espiral
      neck(b, [[-0.12, -0.04], [0.02, 0.16], [0.04, 0.34], [-0.02, 0.48]], 0.075, tint(wood, 1.4));
      b.beam([-0.03, 0.47, 0], [0.13, 0.5, 0], 0.08, tint(wood, 1.6));
      b.beam([0.1, 0.45, 0], [0.17, 0.44, 0], 0.04, RED);
      for (const s of [-1, 1]) b.beam([-0.02, 0.51, s * 0.03], [-0.12, 0.6, s * 0.05], 0.03, GOLD);
      for (let i = 0; i < 4; i++) b.box(-0.05 + i * 0.012, 0.16 + i * 0.09, 0, 0.05, 0.035, 0.03, primary);
    },
  },
  tanit: {
    emblem(b, s, color) {
      b.plate([[-s * 0.4, -s * 0.6], [s * 0.4, -s * 0.6], [0, s * 0.1]], 0, 0, 0.01, 0.02, color);
      b.box(0, s * 0.06, 0, s * 0.9, s * 0.13, 0.024, color);
      b.plate(polygon(s * 0.22, 9), 0, s * 0.44, 0.012, 0.02, color);
    },
    prow(b, wood, { accent }) {
      // Cavalo-marinho dos hippoi fenícios
      neck(b, [[-0.12, -0.02], [0.03, 0.14], [0.02, 0.3]], 0.1, tint(wood, 1.4));
      b.beam([0, 0.31, 0], [0.16, 0.22, 0], 0.075, tint(wood, 1.7));
      for (const s of [-1, 1]) b.beam([0, 0.34, s * 0.03], [0.0, 0.42, s * 0.035], 0.026, tint(wood, 1.7));
      for (let i = 0; i < 4; i++) b.box(-0.05 - i * 0.012, 0.32 - i * 0.07, 0, 0.04, 0.06, 0.03, accent);
    },
  },
  wheel: {
    emblem(b, s, color) {
      ring(b, s * 0.55, s * 0.15, color);
      for (let i = 0; i < 4; i++) b.beam([-Math.cos(i * 0.785) * s * 0.52, -Math.sin(i * 0.785) * s * 0.52, 0.004], [Math.cos(i * 0.785) * s * 0.52, Math.sin(i * 0.785) * s * 0.52, 0.004], s * 0.08, color);
    },
    prow(b, wood, { primary }) {
      // Cabeça de elefante
      b.beam([-0.1, 0, 0], [0.02, 0.14, 0], 0.09, wood);
      b.at(-0.13, -0.16, 0, 0, () => elephant(b, [0.4, 0.37, 0.34], primary, GOLD), 0.4);
    },
  },
  mon: {
    emblem(b, s, color) {
      for (let i = 0; i < 5; i++) b.plate(polygon(s * 0.24, 7), Math.cos(i * 1.257 + 1.571) * s * 0.34, Math.sin(i * 1.257 + 1.571) * s * 0.34, 0.008, 0.02, color);
      b.plate(polygon(s * 0.15, 7), 0, 0, 0.016, 0.02, RED);
    },
    prow(b, wood, { primary }) {
      b.beam([-0.1, 0, 0], [0.08, 0.14, 0], 0.1, wood);
      b.box(0.06, 0.1, 0, 0.05, 0.2, 0.24, primary);
      b.at(0.09, 0.2, 0, QUARTER, () => b.plate(polygon(0.07, 10), 0, 0, 0, 0.02, GOLD));
    },
  },
  tamga: {
    emblem(b, s, color) {
      for (const k of [-1, 1]) {
        b.beam([k * s * 0.45, -s * 0.4, 0.004], [k * s * 0.45, s * 0.4, 0.004], s * 0.15, color);
        b.beam([k * s * 0.45, -s * 0.34, 0.006], [0, s * 0.02, 0.006], s * 0.14, color);
      }
      b.beam([0, 0, 0.004], [0, s * 0.56, 0.004], s * 0.14, color);
    },
    prow(b, wood, { primary }) {
      b.beam([-0.1, 0, 0], [0.05, 0.22, 0], 0.07, wood);
      b.lathe(0.05, 0.2, 0, [[0.05, 0], [0.09, 0.03], [0.03, 0.06]], GOLD, 8);
      for (let i = 0; i < 6; i++) b.beam([0.05 + Math.cos(i * 1.047) * 0.06, 0.22, Math.sin(i * 1.047) * 0.06], [0.05 + Math.cos(i * 1.047) * 0.08, 0.04, Math.sin(i * 1.047) * 0.08], 0.028, i % 2 ? DARK : primary);
    },
  },
  glyph: {
    emblem(b, s, color) {
      b.box(0, -s * 0.5, 0, s, s, 0.016, color);
      for (const k of [-1, 1]) b.box(k * s * 0.24, s * 0.06, 0.004, s * 0.24, s * 0.22, 0.02, DARK);
      b.box(0, -s * 0.32, 0.004, s * 0.6, s * 0.18, 0.02, LINEN);
    },
    prow(b, _wood, { accent }) {
      // Serpente emplumada
      const jade: Rgb = [0.03, 0.4, 0.24];
      neck(b, [[-0.12, 0], [0.02, 0.12], [0, 0.26]], 0.1, jade);
      b.box(0.08, 0.24, 0, 0.2, 0.1, 0.13, tint(jade, 1.3));
      b.box(0.1, 0.2, 0, 0.16, 0.03, 0.1, RED);
      for (let i = 0; i < 7; i++) b.beam([-0.02, 0.29, (i - 3) * 0.02], [-0.12, 0.42 - Math.abs(i - 3) * 0.03, (i - 3) * 0.06], 0.036, i % 2 ? accent : jade);
      for (const s of [-1, 1]) b.box(0.12, 0.33, s * 0.05, 0.035, 0.03, 0.02, LINEN);
    },
  },
  sun: {
    emblem(b, s, color) {
      b.plate(polygon(s * 0.3, 10), 0, 0, 0.012, 0.02, color);
      for (let i = 0; i < 8; i++) b.beam([Math.cos(i * 0.785) * s * 0.36, Math.sin(i * 0.785) * s * 0.36, 0.006], [Math.cos(i * 0.785) * s * 0.64, Math.sin(i * 0.785) * s * 0.64, 0.006], s * 0.12, color);
    },
    prow(b, wood, { accent }) {
      // Pássaro dourado da mansa
      b.beam([-0.12, 0, 0], [0.04, 0.16, 0], 0.08, tint(wood, 1.3));
      b.beam([-0.02, 0.2, 0], [0.12, 0.26, 0], 0.08, GOLD);
      b.beam([0.12, 0.27, 0], [0.2, 0.25, 0], 0.036, accent);
      for (const s of [-1, 1]) b.beam([0.03, 0.24, s * 0.03], [-0.07, 0.36, s * 0.14], 0.05, GOLD);
    },
  },
  crescent: {
    emblem(b, s, color) {
      ring(b, s * 0.46, s * 0.2, color, 0.75, 4.8, 7);
      b.plate(polygon(s * 0.15, 5), s * 0.32, 0, 0.012, 0.02, color);
    },
    prow(b, wood) {
      b.beam([-0.1, 0, 0], [0.05, 0.2, 0], 0.07, tint(wood, 1.3));
      b.at(0.06, 0.32, 0, QUARTER, () => ring(b, 0.09, 0.034, GOLD, 2.0, 5.4, 8));
    },
  },
  cross: {
    emblem(b, s, color) {
      b.box(0, -s * 0.6, 0, s * 0.24, s * 1.2, 0.02, color);
      b.box(0, -s * 0.02, 0, s * 0.96, s * 0.24, 0.02, color);
    },
    prow(b, wood) {
      // Leão rampante dourado
      b.beam([-0.12, 0, 0], [0.02, 0.1, 0], 0.08, wood);
      b.beam([-0.02, 0.08, 0], [0.08, 0.26, 0], 0.1, GOLD);
      b.addFacetedCrown(v3(0.09, 0.32, 0), 0.085, 0.08, 0.3, tint(GOLD, 0.7));
      b.box(0.14, 0.27, 0, 0.09, 0.08, 0.07, GOLD);
      for (const s of [-1, 1]) b.beam([0.07, 0.22, s * 0.05], [0.17, 0.2 + s * 0.02, s * 0.06], 0.036, GOLD);
      b.box(0.09, 0.4, 0, 0.07, 0.04, 0.07, tint(GOLD, 1.2));
    },
  },
  lily: {
    emblem(b, s, color) {
      b.plate([[-s * 0.15, -s * 0.1], [0, -s * 0.34], [s * 0.15, -s * 0.1], [s * 0.18, s * 0.26], [0, s * 0.74], [-s * 0.18, s * 0.26]], 0, 0, 0.01, 0.02, color);
      for (const k of [-1, 1]) {
        b.beam([k * s * 0.1, -s * 0.1, 0.004], [k * s * 0.4, s * 0.34, 0.004], s * 0.18, color);
        b.beam([k * s * 0.38, s * 0.36, 0.004], [k * s * 0.56, s * 0.12, 0.004], s * 0.14, color);
        b.beam([k * s * 0.08, -s * 0.22, 0.004], [k * s * 0.3, -s * 0.52, 0.004], s * 0.13, color);
      }
      b.box(0, -s * 0.22, 0.006, s * 0.58, s * 0.13, 0.024, color);
    },
    prow(b, wood, { primary }) {
      // Cisne dourado
      b.beam([-0.12, -0.02, 0], [0.0, 0.1, 0], 0.09, tint(wood, 1.3));
      neck(b, [[-0.01, 0.08], [0.06, 0.2], [0.02, 0.33], [0.07, 0.42]], 0.07, GOLD);
      b.beam([0.06, 0.42, 0], [0.16, 0.38, 0], 0.05, tint(GOLD, 0.8));
      for (const s of [-1, 1]) b.beam([0.02, 0.12, s * 0.04], [-0.14, 0.26, s * 0.13], 0.06, primary);
    },
  },
  eagle: {
    emblem(b, s, color) {
      b.plate([[-s * 0.16, -s * 0.3], [0, -s * 0.6], [s * 0.16, -s * 0.3], [s * 0.18, s * 0.22], [-s * 0.18, s * 0.22]], 0, 0, 0.01, 0.02, color);
      for (const k of [-1, 1]) {
        for (let i = 0; i < 3; i++) b.beam([k * s * 0.14, s * 0.12 - i * s * 0.1, 0.004], [k * s * (0.62 - i * 0.08), s * 0.36 - i * s * 0.3, 0.004], s * 0.15, color);
        b.beam([k * s * 0.06, s * 0.18, 0.006], [k * s * 0.2, s * 0.5, 0.006], s * 0.15, color);
        b.beam([k * s * 0.19, s * 0.5, 0.006], [k * s * 0.38, s * 0.44, 0.006], s * 0.09, color);
      }
    },
    prow(b, wood, { accent }) {
      b.beam([-0.12, 0, 0], [0.03, 0.14, 0], 0.09, wood);
      neck(b, [[0, 0.12], [0.05, 0.26], [0.04, 0.35]], 0.1, tint(GOLD, 0.9));
      b.beam([0.04, 0.35, 0], [0.16, 0.33, 0], 0.06, accent);
      b.beam([0.15, 0.34, 0], [0.18, 0.27, 0], 0.036, tint(accent, 0.8));
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.beam([0.02, 0.2, s * 0.04], [-0.12 + i * 0.03, 0.4 - i * 0.08, s * (0.1 + i * 0.03)], 0.045, tint(GOLD, i % 2 ? 0.8 : 1.1));
    },
  },
  rider: {
    emblem(b, s, color) {
      // São Jorge a cavalo, com a lança
      b.beam([-s * 0.36, -s * 0.06, 0.004], [s * 0.24, s * 0.02, 0.004], s * 0.26, color);
      b.beam([s * 0.22, 0, 0.004], [s * 0.44, s * 0.34, 0.004], s * 0.17, color);
      b.beam([s * 0.42, s * 0.34, 0.004], [s * 0.6, s * 0.22, 0.004], s * 0.12, color);
      for (const [x, k] of [[-0.34, -0.1], [-0.2, 0.06], [0.14, 0.04], [0.24, 0.2]]) b.beam([s * x, -s * 0.12, 0.004], [s * (x + k), -s * 0.56, 0.004], s * 0.09, color);
      b.beam([-s * 0.06, s * 0.08, 0.008], [-s * 0.02, s * 0.44, 0.008], s * 0.18, color);
      b.plate(polygon(s * 0.11, 7), -s * 0.02, s * 0.56, 0.018, 0.02, color);
      b.beam([-s * 0.4, s * 0.6, 0.014], [s * 0.6, -s * 0.5, 0.014], s * 0.05, GOLD);
    },
    prow(b, wood, { primary }) {
      // Cavalo de madeira, como o das cumeeiras das izbás
      neck(b, [[-0.12, -0.02], [0.02, 0.14], [0.03, 0.32]], 0.11, tint(wood, 1.4));
      b.beam([0.02, 0.33, 0], [0.18, 0.25, 0], 0.08, tint(wood, 1.7));
      for (const s of [-1, 1]) b.beam([0.01, 0.36, s * 0.03], [0.0, 0.44, s * 0.035], 0.028, GOLD);
      for (let i = 0; i < 5; i++) b.box(-0.04 - i * 0.012, 0.34 - i * 0.07, 0, 0.045, 0.06, 0.035, i % 2 ? GOLD : primary);
    },
  },
  lozenge: {
    emblem(b, s, color) {
      b.plate([[-s * 0.86, 0], [0, -s * 0.58], [s * 0.86, 0], [0, s * 0.58]], 0, 0, 0.008, 0.02, color);
      b.plate(polygon(s * 0.32, 12), 0, 0, 0.014, 0.02, [0.03, 0.09, 0.36]);
      b.beam([-s * 0.28, s * 0.08, 0.018], [s * 0.3, -s * 0.06, 0.018], s * 0.09, LINEN);
    },
    prow(b, wood, { primary }) {
      // Arara de asas abertas
      b.beam([-0.12, 0, 0], [0.04, 0.12, 0], 0.08, tint(wood, 1.4));
      b.beam([-0.06, 0.08, 0], [0.06, 0.28, 0], 0.09, [0.06, 0.2, 0.52]);
      b.addFacetedCrown(v3(0.08, 0.32, 0), 0.06, 0.055, 0, [0.06, 0.24, 0.6]);
      b.beam([0.12, 0.33, 0], [0.16, 0.26, 0], 0.045, DARK);
      b.box(0.08, 0.2, 0, 0.05, 0.1, 0.06, [0.92, 0.66, 0.06]);
      for (const s of [-1, 1]) b.beam([0.02, 0.24, s * 0.04], [-0.12, 0.3, s * 0.17], 0.055, s > 0 ? primary : [0.92, 0.66, 0.06]);
      b.beam([-0.05, 0.1, 0], [-0.2, -0.02, 0], 0.04, [0.06, 0.2, 0.52]);
    },
  },
  chakana: {
    emblem(b, s, color) {
      for (const [w, h] of [[1.2, 0.36], [0.36, 1.2], [0.8, 0.8]]) b.box(0, -s * h * 0.5, 0, s * w, s * h, 0.02, color);
      b.plate(polygon(s * 0.17, 9), 0, 0, 0.018, 0.012, DARK);
    },
    prow(b, _wood, { accent }) {
      // Proa de totora em feixes, com a cabeça de puma
      const reed: Rgb = [0.66, 0.5, 0.2];
      neck(b, [[-0.14, -0.04], [0, 0.1], [0.04, 0.24]], 0.11, reed);
      for (const y of [0.04, 0.14, 0.22]) b.box(-0.02 + y * 0.2, y, 0, 0.09, 0.022, 0.12, tint(reed, 0.6));
      b.box(0.08, 0.23, 0, 0.13, 0.11, 0.12, GOLD);
      b.box(0.155, 0.23, 0, 0.05, 0.06, 0.08, tint(GOLD, 1.2));
      for (const s of [-1, 1]) {
        b.addFacetedCrown(v3(0.05, 0.36, s * 0.05), 0.026, 0.03, 0, GOLD);
        b.box(0.147, 0.3, s * 0.035, 0.012, 0.02, 0.02, DARK);
      }
      b.box(0.18, 0.235, 0, 0.012, 0.02, 0.06, accent);
    },
  },
  sunstone: {
    emblem(b, s, color) {
      ring(b, s * 0.62, s * 0.13, color, 0, Math.PI * 2, 12);
      for (let i = 0; i < 8; i++) b.beam([Math.cos(i * 0.785) * s * 0.26, Math.sin(i * 0.785) * s * 0.26, 0.004], [Math.cos(i * 0.785) * s * 0.56, Math.sin(i * 0.785) * s * 0.56, 0.004], s * 0.13, color);
      b.plate(polygon(s * 0.24, 9), 0, 0, 0.014, 0.02, color);
      for (const k of [-1, 1]) b.box(k * s * 0.09, 0, 0.018, s * 0.07, s * 0.07, 0.01, DARK);
    },
    prow(b, wood, { primary, accent }) {
      // Águia de penacho, em ponta de canoa
      const down: Rgb = [0.4, 0.24, 0.11];
      b.beam([-0.12, 0, 0], [0.02, 0.14, 0], 0.09, tint(wood, 1.4));
      b.addFacetedCrown(v3(0.04, 0.24, 0), 0.1, 0.1, 0.3, down);
      b.beam([0.09, 0.26, 0], [0.19, 0.22, 0], 0.055, GOLD);
      b.beam([0.18, 0.225, 0], [0.2, 0.15, 0], 0.034, tint(GOLD, 0.8));
      for (const s of [-1, 1]) b.box(0.1, 0.27, s * 0.07, 0.03, 0.03, 0.02, LINEN);
      for (let i = 0; i < 7; i++) b.beam([0, 0.3, (i - 3) * 0.02], [-0.1, 0.46 - Math.abs(i - 3) * 0.035, (i - 3) * 0.06], 0.034, i % 2 ? primary : i % 3 ? accent : [0.03, 0.42, 0.22]);
    },
  },
  pine: {
    emblem(b, s, color) {
      // A árvore do cinto de Hiawatha entre os quadrados das nações
      b.plate([[-s * 0.32, -s * 0.34], [s * 0.32, -s * 0.34], [0, s * 0.62]], 0, 0, 0.01, 0.02, color);
      b.box(0, -s * 0.58, 0, s * 0.16, s * 0.28, 0.02, color);
      for (const k of [-1, 1]) for (const [x, w] of [[0.5, 0.24], [0.86, 0.2]]) b.box(k * s * x, -s * 0.3, 0, s * w, s * 0.4, 0.02, color);
      b.box(0, -s * 0.14, -0.002, s * 1.9, s * 0.08, 0.02, color);
    },
    prow(b, _wood, { primary }) {
      // Proa alta de canoa de casca, com o desenho pintado
      const bark: Rgb = [0.66, 0.5, 0.31];
      neck(b, [[-0.16, -0.06], [-0.02, 0.08], [0.06, 0.24], [0.03, 0.34]], 0.09, bark);
      for (const [x, y] of [[-0.03, 0.06], [0.03, 0.16], [0.05, 0.25]]) b.box(x, y, 0, 0.05, 0.035, 0.1, primary);
      b.beam([0.03, 0.34, 0], [-0.03, 0.46, 0.03], 0.026, LINEN);
      b.beam([0.03, 0.34, 0], [0.0, 0.47, -0.03], 0.026, LINEN);
    },
  },
  ulu: {
    emblem(b, s, color) {
      b.plate(Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos(Math.PI + (i / 8) * Math.PI) * s * 0.66, Math.sin(Math.PI + (i / 8) * Math.PI) * s * 0.6]), 0, s * 0.06, 0.01, 0.02, color);
      b.box(0, s * 0.04, 0, s * 0.18, s * 0.34, 0.02, color);
      b.box(0, s * 0.36, 0, s * 0.66, s * 0.17, 0.024, color);
    },
    prow(b, _wood, { primary }) {
      // Cabeça de foca em marfim sobre a proa de pele
      const ivory: Rgb = [0.86, 0.83, 0.75];
      neck(b, [[-0.14, -0.04], [0.0, 0.1], [0.04, 0.2]], 0.09, [0.66, 0.54, 0.36]);
      b.addFacetedCrown(v3(0.07, 0.25, 0), 0.075, 0.065, 0.3, ivory);
      b.beam([0.1, 0.25, 0], [0.17, 0.22, 0], 0.055, tint(ivory, 0.9));
      for (const s of [-1, 1]) b.box(0.115, 0.27, s * 0.045, 0.02, 0.022, 0.016, DARK);
      b.box(0.0, 0.11, 0, 0.1, 0.03, 0.11, primary);
    },
  },
  shield: {
    emblem(b, s, color) {
      for (const k of [-1, 1]) {
        b.beam([-k * s * 0.44, -s * 0.6, -0.002], [k * s * 0.4, s * 0.5, -0.002], s * 0.07, tint(color, 0.8));
        b.plate([[-s * 0.09, 0], [s * 0.09, 0], [0, s * 0.24]], k * s * 0.4, s * 0.44, 0.006, 0.014, color);
      }
      b.plate([[0, -s * 0.62], [s * 0.2, -s * 0.36], [s * 0.28, 0], [s * 0.2, s * 0.36], [0, s * 0.62], [-s * 0.2, s * 0.36], [-s * 0.28, 0], [-s * 0.2, -s * 0.36]], 0, 0, 0.014, 0.016, color);
      for (let i = 0; i < 4; i++) b.box(0, s * (-0.34 + i * 0.2), 0.016, s * 0.2, s * 0.06, 0.01, DARK);
    },
    prow(b, wood, { accent }) {
      // Ave do Grande Zimbábue
      const stone: Rgb = [0.34, 0.42, 0.4];
      b.beam([-0.12, 0, 0], [0.03, 0.12, 0], 0.09, tint(wood, 1.3));
      b.box(0.03, 0.1, 0, 0.07, 0.12, 0.07, stone);
      b.addFacetedCrown(v3(0.03, 0.28, 0), 0.07, 0.09, 0, stone);
      b.beam([0.04, 0.34, 0], [0.06, 0.43, 0], 0.05, tint(stone, 1.2));
      b.beam([0.06, 0.43, 0], [0.14, 0.4, 0], 0.034, tint(stone, 1.4));
      b.box(0.03, 0.14, 0, 0.078, 0.03, 0.078, accent);
    },
  },
  lattice: {
    emblem(b, s, color) {
      // Cruz etíope de braços vazados
      for (let i = 0; i < 4; i++) {
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i];
        const [ex, ey] = [[0, 1], [-1, 0], [0, -1], [1, 0]][i];
        b.beam([0, 0, 0.004], [dx * s * 0.7, dy * s * 0.7, 0.004], s * 0.17, color);
        b.beam([dx * s * 0.62 - dy * s * 0.26, dy * s * 0.62 - dx * s * 0.26, 0.004], [dx * s * 0.62 + dy * s * 0.26, dy * s * 0.62 + dx * s * 0.26, 0.004], s * 0.15, color);
        b.beam([dx * s * 0.42, dy * s * 0.42, 0.004], [ex * s * 0.42, ey * s * 0.42, 0.004], s * 0.1, color);
      }
    },
    prow(b, wood, { primary }) {
      // Leão coroado
      b.beam([-0.12, 0, 0], [0.02, 0.12, 0], 0.09, tint(wood, 1.3));
      b.addFacetedCrown(v3(0.03, 0.24, 0), 0.11, 0.11, 0.3, [0.56, 0.3, 0.08]);
      b.box(0.1, 0.19, 0, 0.11, 0.09, 0.09, GOLD);
      b.lathe(0.03, 0.33, 0, [[0.05, 0], [0.06, 0.03], [0.02, 0.07]], GOLD, 8);
      b.box(-0.02, 0.08, 0, 0.08, 0.03, 0.12, primary);
      for (const s of [-1, 1]) b.box(0.155, 0.255, s * 0.026, 0.012, 0.018, 0.018, DARK);
    },
  },
  star: {
    emblem(b, s, color) {
      b.plate([[-s * 0.42, -s * 0.42], [s * 0.42, -s * 0.42], [s * 0.42, s * 0.42], [-s * 0.42, s * 0.42]], 0, 0, 0.008, 0.02, color);
      b.plate([[0, -s * 0.62], [s * 0.62, 0], [0, s * 0.62], [-s * 0.62, 0]], 0, 0, 0.01, 0.02, color);
      b.plate(polygon(s * 0.24, 8), 0, 0, 0.018, 0.012, DARK);
    },
    prow(b, wood, { accent }) {
      // Roda de proa inclinada do dhow, com a estrela
      b.beam([-0.14, -0.06, 0], [0.16, 0.24, 0], 0.075, tint(wood, 1.3));
      b.beam([0.15, 0.23, 0], [0.17, 0.33, 0], 0.06, tint(wood, 1.6));
      for (const t of [0.3, 0.6]) b.box(-0.14 + 0.3 * t, -0.08 + 0.3 * t, 0, 0.05, 0.05, 0.1, GOLD);
      b.at(0.18, 0.36, 0, QUARTER, () => {
        b.slab([[0, -0.07], [0.07, 0], [0, 0.07], [-0.07, 0]], 0, 0, 0.01, 0.02, accent);
        b.slab([[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]], 0, 0, 0.012, 0.024, accent);
      });
    },
  },
  surya: {
    emblem(b, s, color) {
      // O sol de Majapahit: oito raios em ponta e o disco
      for (let i = 0; i < 8; i++) {
        const [cos, sin] = [Math.cos(i * 0.785), Math.sin(i * 0.785)];
        const at = (r: number, side: number): [number, number] => [cos * r - sin * side, sin * r + cos * side];
        b.plate([at(s * 0.28, -s * 0.13), at(s * (i % 2 ? 0.56 : 0.74), 0), at(s * 0.28, s * 0.13)], 0, 0, 0.008, 0.016, color);
      }
      b.plate(polygon(s * 0.32, 12), 0, 0, 0.014, 0.02, color);
      b.plate(polygon(s * 0.17, 9), 0, 0, 0.02, 0.012, DARK);
    },
    prow(b, wood, { primary }) {
      // Garuda de asas douradas
      b.beam([-0.12, 0, 0], [0.02, 0.12, 0], 0.09, tint(wood, 1.4));
      b.addFacetedCrown(v3(0.04, 0.2, 0), 0.08, 0.1, 0.2, primary);
      b.addFacetedCrown(v3(0.07, 0.33, 0), 0.055, 0.055, 0, GOLD);
      b.beam([0.1, 0.33, 0], [0.18, 0.29, 0], 0.036, RED);
      b.lathe(0.06, 0.37, 0, [[0.04, 0], [0.03, 0.04], [0, 0.1]], GOLD, 6);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.beam([0.02, 0.24, s * 0.05], [-0.1 - i * 0.02, 0.38 - i * 0.09, s * (0.15 + i * 0.03)], 0.045, tint(GOLD, i % 2 ? 0.8 : 1.12));
    },
  },
  naga: {
    emblem(b, s, color) {
      b.box(0, -s * 0.55, 0, s * 1.1, s * 0.14, 0.02, color);
      for (const [x, k] of [[-0.36, 0.6], [0.36, 0.6], [0, 0.95]]) b.plate([[-s * 0.16, 0], [s * 0.16, 0], [s * 0.13, s * k * 0.62], [0, s * k], [-s * 0.13, s * k * 0.62]], s * x, -s * 0.42, 0.01, 0.02, color);
    },
    prow(b, wood, { primary }) {
      neck(b, [[-0.12, -0.02], [0.02, 0.12], [0.04, 0.24]], 0.09, tint(wood, 1.4));
      for (let i = 0; i < 5; i++) {
        const a = ((i - 2) / 5) * 1.8;
        b.beam([0.03, 0.22, 0], [0.09, 0.24 + Math.cos(a) * 0.2, Math.sin(a) * 0.17], 0.055, i % 2 ? primary : GOLD);
        b.box(0.12, 0.23 + Math.cos(a) * 0.21, Math.sin(a) * 0.175, 0.05, 0.04, 0.045, i === 2 ? RED : GOLD);
      }
    },
  },
};

/** Balista de um só arco, para o lombo dos elefantes. Atira para +X. */
export function ballista(b: Builder, wood: Rgb): void {
  b.box(0, 0, 0, 0.12, 0.16, 0.12, tint(wood, 1.2));
  b.beam([-0.26, 0.18, 0], [0.32, 0.22, 0], 0.055, tint(wood, 1.6));
  for (const s of [-1, 1]) {
    b.beam([0.22, 0.22, s * 0.02], [0.16, 0.22, s * 0.24], 0.04, tint(wood, 2));
    b.beam([0.16, 0.22, s * 0.24], [0.06, 0.22, s * 0.36], 0.028, tint(wood, 2));
    b.beam([0.06, 0.22, s * 0.36], [-0.18, 0.23, 0], 0.01, LINEN);
  }
  b.beam([-0.18, 0.24, 0], [0.4, 0.26, 0], 0.022, tint(wood, 2.2));
  b.beam([0.4, 0.26, 0], [0.5, 0.268, 0], 0.044, IRON);
}
