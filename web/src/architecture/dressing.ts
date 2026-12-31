// O que cada povo encosta, pendura e guarda em volta de casa. Só aparece no modelo de perto.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { amphora, barrel, bush, DARK, GOLD, IRON, LEAF, spearRack, STRAW, WOOD, type Ctx, type Style } from "./kit";
import { edging, firewood, hen, ladder, laundry, pot, shot, stores } from "./props";

const PLANK = tint(WOOD, 1.7);
const CREAM: Rgb = [0.86, 0.8, 0.66];
const CLAY: Rgb = [0.56, 0.25, 0.12];
const MAIZE: Rgb = [0.86, 0.6, 0.1];

/** Desenhado ao pé de uma parede que olha para +Z, com a origem no chão; `h` é a altura da parede. */
type Item = (c: Ctx, h: number) => void;

const ITEMS: Record<string, Item> = {
  bench({ b }) {
    b.box(0, 0.085, 0.05, 0.2, 0.018, 0.07, PLANK);
    for (const x of [-0.08, 0.08]) b.box(x, 0, 0.05, 0.02, 0.085, 0.06, WOOD);
  },
  jars({ b }) {
    amphora(b, -0.05, 0, 0.045, 0.16);
    amphora(b, 0.04, 0, 0.05, 0.13, tint(CLAY, 0.8));
  },
  vat({ b, primary }) {
    b.lathe(0, 0, 0.06, [[0.035, 0], [0.065, 0.05], [0.06, 0.11], [0.045, 0.125], [0.052, 0.135]], tint(CLAY, 0.7), 10);
    b.cylinder(0, 0.06, 0.06, 0.066, 0.02, primary, 10);
  },
  barrel: ({ b }) => barrel(b, 0, 0, 0.06, 0.16),
  wood: ({ b }) => firewood(b, 0, 0, 0.05, 0, 0.26),
  pots({ b, primary, accent }) {
    pot(b, -0.05, 0, 0.045, 0.15, primary);
    pot(b, 0.055, 0, 0.05, 0.12, accent);
  },
  baskets({ b }) {
    for (const [x, r, color] of [[-0.05, 0.042, MAIZE], [0.045, 0.036, [0.6, 0.12, 0.06]]] as [number, number, Rgb][]) {
      b.lathe(x, 0, 0.05, [[r * 0.75, 0], [r, r * 1.1], [r * 0.9, r * 1.1]], tint(STRAW, 0.72), 9, 0.84);
      for (const [dx, dz] of [[-0.4, 0.3], [0.4, 0.2], [0, -0.4]]) b.addFacetedCrown(v3(x + dx * r, r * 1.15, 0.05 + dz * r), r * 0.42, r * 0.36, dx * 9, color);
    }
  },
  /** Trepadeira que sobe pela parede. */
  vine({ b }, h) {
    b.beam([0, 0, 0.012], [0.03, h * 0.5, 0.012], 0.014, WOOD);
    b.beam([0.03, h * 0.5, 0.012], [-0.05, h * 0.74, 0.012], 0.01, WOOD);
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      b.addFacetedCrown(v3(0.09 * Math.sin(i * 2.4) * (0.4 + t), h * (0.1 + 0.66 * t), 0.018), 0.034, 0.03, i, tint(LEAF, 1.2 + 0.5 * ((i * 3) % 4) / 3));
    }
  },
  /** Toldo de pano sobre a porta. */
  awning({ b, primary }, h) {
    const y = h * 0.62;
    for (let i = 0; i < 6; i++) {
      const [x0, x1] = [-0.15 + i * 0.05, -0.1 + i * 0.05];
      const color = i % 2 ? CREAM : primary;
      b.quad(v3(x0, y, 0.12), v3(x1, y, 0.12), v3(x1, y + 0.07, 0.01), v3(x0, y + 0.07, 0.01), color);
      b.quad(v3(x0, y - 0.025, 0.12), v3(x1, y - 0.025, 0.12), v3(x1, y, 0.12), v3(x0, y, 0.12), tint(color, 0.85));
    }
    for (const x of [-0.14, 0.14]) b.beam([x, y, 0.115], [x, y - 0.07, 0.01], 0.01, WOOD);
  },
  /** Tapete ou manta estendida na parede. */
  rug({ b, primary, accent }, h) {
    const [y, tall] = [h * 0.34, h * 0.36];
    b.beam([-0.075, y + tall, 0.02], [0.075, y + tall, 0.02], 0.014, WOOD);
    b.plain(0, y, 0.014, 0.12, tall, 0.012, primary);
    for (let i = 0; i < 4; i++) b.plain(0, y + tall * (0.1 + i * 0.22), 0.017, 0.12, tall * 0.07, 0.012, i % 2 ? CREAM : accent);
    b.spread(7, 0.11, (x) => b.plain(x, y - 0.02, 0.014, 0.006, 0.022, 0.006, CREAM));
  },
  /** Espigas em réstias, secando sob o beiral. */
  maize({ b }, h) {
    b.beam([-0.09, h * 0.62, 0.03], [0.09, h * 0.62, 0.03], 0.012, WOOD);
    b.spread(5, 0.15, (x, i) => {
      for (let k = 0; k < 3; k++) b.addFacetedCrown(v3(x, h * 0.58 - k * 0.034, 0.03), 0.017, 0.024, i + k, i % 2 ? MAIZE : tint(MAIZE, 0.7));
    });
  },
  /** Flores na janela. */
  flowerbox({ b, primary, accent }, h) {
    b.box(0, h * 0.38, 0.035, 0.18, 0.035, 0.05, WOOD);
    b.spread(5, 0.14, (x, i) => {
      bush(b, x, h * 0.38 + 0.028, 0.035, 0.026, tint(LEAF, 1.6));
      b.addFacetedCrown(v3(x, h * 0.38 + 0.066, 0.048), 0.014, 0.013, i, i % 2 ? primary : accent);
    });
  },
  /** Couro esticado numa moldura. */
  hide({ b }) {
    for (const x of [-0.09, 0.09]) b.beam([x, 0, 0.07], [x, 0.24, 0.015], 0.015, PLANK);
    for (const [y, z] of [[0.03, 0.063], [0.22, 0.02]]) b.beam([-0.1, y, z], [0.1, y, z], 0.013, PLANK);
    b.quad(v3(-0.065, 0.06, 0.06), v3(0.065, 0.06, 0.06), v3(0.05, 0.2, 0.028), v3(-0.05, 0.2, 0.028), [0.6, 0.42, 0.24]);
  },
  /** Peixes no varal. */
  fish({ b }) {
    for (const x of [-0.11, 0.11]) b.box(x, 0, 0.05, 0.015, 0.23, 0.015, WOOD);
    b.beam([-0.12, 0.225, 0.05], [0.12, 0.225, 0.05], 0.012, PLANK);
    b.spread(6, 0.17, (x, i) => b.plate([[0, 0], [0.014, 0.03], [0.01, 0.075], [-0.01, 0.075], [-0.014, 0.03]], x, 0.145, 0.055, 0.008, i % 2 ? [0.6, 0.3, 0.2] : [0.52, 0.56, 0.58]));
  },
  /** Trenó encostado. */
  sled({ b }) {
    for (const s of [-1, 1]) {
      b.beam([-0.13, 0.012, 0.05 + s * 0.03], [0.1, 0.012, 0.05 + s * 0.03], 0.016, PLANK);
      b.beam([0.1, 0.012, 0.05 + s * 0.03], [0.15, 0.06, 0.05 + s * 0.03], 0.016, PLANK);
      for (const x of [-0.08, 0.05]) b.box(x, 0, 0.05 + s * 0.03, 0.012, 0.055, 0.012, WOOD);
    }
    b.box(-0.02, 0.055, 0.05, 0.2, 0.014, 0.08, PLANK);
    b.addFacetedCrown(v3(-0.02, 0.085, 0.05), 0.05, 0.03, 1, [0.5, 0.36, 0.22]);
  },
  /** Pilão com a mão de pilão. */
  mortar({ b }) {
    b.lathe(0, 0, 0.055, [[0.034, 0], [0.024, 0.04], [0.04, 0.1], [0.03, 0.1]], PLANK, 9);
    b.beam([0.005, 0.07, 0.055], [0.05, 0.25, 0.03], 0.018, tint(WOOD, 2));
  },
  drums({ b, primary }) {
    for (const [x, s] of [[-0.045, 1], [0.045, 0.76]]) {
      b.lathe(x, 0, 0.055, [[0.022 * s, 0], [0.028 * s, 0.05 * s], [0.042 * s, 0.13 * s]], tint(WOOD, 1.3), 9);
      b.cylinder(x, 0.128 * s, 0.055, 0.044 * s, 0.012, CREAM, 10);
      b.cylinder(x, 0.1 * s, 0.055, 0.041 * s, 0.014, primary, 10);
    }
  },
  /** Lanterna de pedra. */
  toro({ b, m }) {
    const stone = tint(m.stone, 1.15);
    b.lathe(0, 0, 0.055, [[0.04, 0], [0.018, 0.03], [0.018, 0.1], [0.036, 0.12]], stone, 6);
    b.box(0, 0.12, 0.055, 0.045, 0.045, 0.045, [1, 0.68, 0.26]);
    for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) b.box(x * 0.022, 0.12, 0.055 + z * 0.022, 0.012, 0.045, 0.012, stone);
    b.lathe(0, 0.165, 0.055, [[0.058, 0], [0.03, 0.022], [0.012, 0.03], [0.016, 0.045], [0, 0.06]], stone, 6);
  },
  bamboo({ b }) {
    for (const [x, z, h, lean] of [[-0.045, 0.04, 0.42, -0.03], [0, 0.06, 0.5, 0.01], [0.04, 0.035, 0.38, 0.03], [0.015, 0.03, 0.46, 0.02]]) {
      b.limb([[x, 0, z, 0.009], [x + lean, h, z, 0.007]], [0.3, 0.42, 0.12], 5);
      for (let i = 0; i < 4; i++) {
        const y = h * (0.5 + i * 0.15);
        const side = i % 2 ? 1 : -1;
        const at = x + (lean * y) / h;
        b.slab(side > 0 ? [[0, 0], [0.05, -0.02], [0.075, -0.035], [0.03, 0.008]] : [[0, 0], [-0.03, 0.008], [-0.075, -0.035], [-0.05, -0.02]], at, y, z + 0.01, 0.004, tint(LEAF, 1.8 + 0.2 * i));
      }
    }
  },
  /** Cortina curta sobre a porta. */
  noren({ b, primary }, h) {
    b.beam([-0.1, h * 0.5, 0.05], [0.1, h * 0.5, 0.05], 0.012, WOOD);
    for (const x of [-0.066, 0, 0.066]) b.plain(x, h * 0.5 - 0.075, 0.05, 0.06, 0.075, 0.006, primary);
    b.plain(0, h * 0.5 - 0.05, 0.054, 0.03, 0.03, 0.004, CREAM);
  },
  saddle({ b, primary }) {
    for (const x of [-0.06, 0.06]) for (const s of [-1, 1]) b.beam([x, 0, 0.055 + s * 0.035], [x, 0.12, 0.055], 0.014, WOOD);
    b.beam([-0.08, 0.125, 0.055], [0.08, 0.125, 0.055], 0.02, PLANK);
    b.limb([[-0.05, 0.16, 0.055, 0.022], [0, 0.142, 0.055, 0.03], [0.05, 0.17, 0.055, 0.02]], [0.34, 0.15, 0.06], 7);
    b.box(0, 0.08, 0.092, 0.07, 0.06, 0.008, primary);
  },
  /** Grinalda de cravos sobre a porta. */
  garland({ b }, h) {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10 - 0.5;
      b.addFacetedCrown(v3(t * 0.26, h * 0.62 + 0.14 * t * t, 0.045), 0.016, 0.015, i, i % 2 ? [0.95, 0.48, 0.05] : [0.92, 0.72, 0.1]);
    }
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.addFacetedCrown(v3(s * 0.13, h * 0.62 + 0.02 - k * 0.026, 0.045), 0.014, 0.013, k, k % 2 ? [0.95, 0.48, 0.05] : [0.92, 0.72, 0.1]);
  },
  cage({ b }, h) {
    b.beam([0, h * 0.6, 0], [0, h * 0.6, 0.075], 0.01, WOOD);
    b.beam([0, h * 0.6, 0.07], [0, h * 0.6 - 0.03, 0.07], 0.006, IRON);
    b.cylinder(0, h * 0.6 - 0.12, 0.07, 0.032, 0.01, PLANK, 9);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.beam([Math.cos(a) * 0.03, h * 0.6 - 0.11, 0.07 + Math.sin(a) * 0.03], [0, h * 0.6 - 0.03, 0.07], 0.005, tint(WOOD, 2));
    }
    b.addFacetedCrown(v3(0, h * 0.6 - 0.09, 0.07), 0.013, 0.014, 0, [0.9, 0.6, 0.1]);
  },
  cactus({ b }) {
    const green: Rgb = [0.14, 0.32, 0.1];
    b.limb([[0, 0, 0.05, 0.022], [0, 0.17, 0.05, 0.026], [0, 0.2, 0.05, 0.016]], green, 8);
    b.limb([[0.015, 0.08, 0.05, 0.012], [0.06, 0.09, 0.05, 0.015], [0.065, 0.15, 0.05, 0.013]], tint(green, 1.2), 7);
    b.limb([[-0.015, 0.06, 0.05, 0.012], [-0.05, 0.07, 0.05, 0.014], [-0.055, 0.12, 0.05, 0.012]], tint(green, 1.1), 7);
    b.addFacetedCrown(v3(0, 0.215, 0.05), 0.014, 0.012, 0, [0.85, 0.15, 0.3]);
  },
  shields({ b, primary, accent }, h) {
    for (const [x, color] of [[-0.05, primary], [0.05, accent]] as [number, Rgb][]) {
      const oval = Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * Math.PI * 2) * 0.038, Math.sin((i / 12) * Math.PI * 2) * 0.09]);
      b.plate(oval, x, h * 0.4, 0.03, 0.014, CREAM);
      b.plate(oval.map(([px, py]) => [px * 0.72, py * 0.8] as [number, number]), x, h * 0.4, 0.034, 0.01, color);
      b.plain(x, h * 0.4 - 0.1, 0.036, 0.008, 0.2, 0.006, DARK);
    }
  },
  /** Bandeja de grãos secando ao sol. */
  tray({ b }) {
    b.lathe(0, 0, 0.065, [[0.05, 0], [0.066, 0.016], [0.058, 0.016]], tint(STRAW, 0.7), 12);
    b.cylinder(0, 0.004, 0.065, 0.056, 0.008, [0.36, 0.12, 0.05], 12);
  },
};

/** Uma coisa no terraço, em torno do centro dele. */
type Terrace = (c: Ctx, w: number, d: number) => void;
const TERRACES: Record<string, Terrace> = {
  jars({ b }, w, d) {
    amphora(b, w * 0.36, 0, d * 0.3, 0.14);
    amphora(b, w * 0.28, 0, d * 0.36, 0.12, tint(CLAY, 0.8));
    b.at(-w * 0.1, 0.004, d * 0.28, 0.2, () => b.plain(0, 0, 0, 0.2, 0.012, 0.12, [0.62, 0.2, 0.1]));
  },
  laundry({ b, primary, accent }, w, d) {
    laundry(b, w * 0.04, 0, d * 0.28, 0.06, Math.min(0.46, w * 0.5), [primary, CREAM, accent, [0.3, 0.44, 0.52]]);
    amphora(b, w * 0.38, 0, d * 0.34, 0.12);
  },
  drying({ b }, w, d) {
    for (const [x, z, color] of [[0.02, 0.3, MAIZE], [0.26, 0.28, [0.66, 0.1, 0.05]], [-0.22, 0.32, [0.36, 0.2, 0.08]]] as [number, number, Rgb][]) b.at(x * w, 0.004, z * d, x, () => {
      b.plain(0, 0, 0, 0.16, 0.01, 0.11, tint(STRAW, 0.8));
      for (let i = 0; i < 6; i++) b.addFacetedCrown(v3(-0.05 + (i % 3) * 0.05, 0.016, i < 3 ? -0.025 : 0.025), 0.018, 0.012, i, color);
    });
    amphora(b, w * 0.4, 0, d * 0.12, 0.12);
  },
  rugs({ b, primary, accent }, w, d) {
    b.at(w * 0.06, 0.004, d * 0.28, 0.08, () => {
      b.plain(0, 0, 0, 0.26, 0.012, 0.15, primary);
      b.plain(0, 0.002, 0, 0.2, 0.012, 0.09, accent);
      for (const x of [-0.09, 0.09]) b.limb([[x, 0.03, -0.05, 0.018], [x, 0.03, 0.05, 0.018]], CREAM, 6);
      b.lathe(0, 0.012, 0, [[0.024, 0], [0.012, 0.02], [0.03, 0.04]], GOLD, 8);
    });
    pot(b, w * 0.36, 0, d * 0.34, 0.14, accent);
  },
};

interface Dress {
  /** Ao pé da parede da frente, à esquerda e à direita da porta, e no lado +X. */
  front: [string, string];
  side: string[];
  /** Sobre a porta. */
  door?: string;
  /** Terraço: o que há nele e a altura dele, em partes de `h`, por era. */
  roof?: [string, (age: number, h: number) => number | null];
  /** Se a casa é redonda, tudo fica no chão, nos cantos do terreno. */
  round?: (age: number, w: number, d: number) => boolean;
  ladder?: boolean;
}

const always = () => true;
const DRESSES: Record<string, Dress> = {
  roma: { front: ["jars", "bench"], side: ["vine", "pots"] },
  grecia: { front: ["pots", "jars"], side: ["vine", "bench"] },
  egito: { front: ["jars", "baskets"], side: ["rug", "jars"], roof: ["jars", (_, h) => h + 0.12], ladder: true },
  persia: { front: ["pots", "jars"], side: ["rug", "vat"] },
  china: { front: ["vat", "bamboo"], side: ["pots", "bench"] },
  vikings: { front: ["barrel", "wood"], side: ["fish", "hide"] },
  cartago: { front: ["jars", "pots"], side: ["rug", "barrel"], door: "awning", roof: ["laundry", (_, h) => h * 0.83], ladder: true },
  india: { front: ["pots", "vat"], side: ["bench", "jars"], door: "garland" },
  japao: { front: ["toro", "bamboo"], side: ["wood", "pots"], door: "noren" },
  mongolia: { front: ["saddle", "vat"], side: ["wood"], round: (age, w, d) => !(age >= 2 && Math.max(w, d) > Math.min(w, d) * 1.9) },
  maias: { front: ["baskets", "jars"], side: ["maize", "mortar"], roof: ["drying", (age, h) => (age ? h * 0.955 : null)] },
  mali: { front: ["jars", "drums"], side: ["mortar", "baskets"], ladder: true, round: (age, w, d) => age === 0 && Math.max(w, d) < Math.min(w, d) * 1.7 },
  otomanos: { front: ["pots", "bench"], side: ["vine", "vat"] },
  inglaterra: { front: ["barrel", "bench"], side: ["vine", "wood"] },
  khmer: { front: ["vat", "baskets"], side: ["mortar", "jars"] },
  franca: { front: ["pots", "barrel"], side: ["vine", "wood"] },
  germanicos: { front: ["wood", "barrel"], side: ["bench", "wood"] },
  russia: { front: ["wood", "bench"], side: ["sled", "barrel"] },
  brasil: { front: ["pots", "bench"], side: ["vat", "baskets"] },
  incas: { front: ["jars", "baskets"], side: ["rug", "maize"] },
  astecas: { front: ["cactus", "jars"], side: ["maize", "baskets"], roof: ["drying", (age, h) => (age ? h * 0.8 : null)], ladder: true },
  iroqueses: { front: ["baskets", "maize"], side: ["hide", "maize", "mortar"] },
  inuites: { front: ["sled", "fish"], side: ["hide", "fish"], round: always },
  bantu: { front: ["drums", "mortar"], side: ["shields"], round: always },
  etiopia: { front: ["jars", "tray"], side: ["baskets", "mortar"], roof: ["drying", (age, h) => (age ? h * 0.8 : null)], round: (age, w, d) => age === 0 && Math.max(w, d) < Math.min(w, d) * 1.6 },
  arabes: { front: ["jars", "bench"], side: ["rug", "pots"], roof: ["rugs", (age, h) => (age ? h * 0.845 : null)], round: (age, w, d) => age === 0 && Math.max(w, d) < 0.7 },
  java: { front: ["pots", "baskets"], side: ["cage", "vat"] },
};

/** A casa do povo com o que se vê em volta dela. */
export function dressed(nation: string, house: Style["house"]): Style["house"] {
  const dress = DRESSES[nation];
  return (c, w, d, h) => {
    house(c, w, d, h);
    const { b, age } = c;
    if (!b.fine || !dress || Math.min(w, d) < 0.36) return;
    const put = (name: string, x: number) => b.at(x, 0, 0, 0, () => ITEMS[name](c, h));
    if (dress.round?.(age, w, d)) {
      const items = [...dress.front, ...dress.side];
      items.slice(0, 3).forEach((name, i) => {
        const [x, z, yaw] = [[-0.4, 0.4, 0.5], [0.4, 0.38, 0.8], [0.42, -0.3, 1.5]][i];
        b.at(w * x, 0, d * z, yaw, () => ITEMS[name](c, h));
      });
      return;
    }
    b.at(0, 0, d / 2 + 0.012, 0, () => {
      put(dress.front[0], -w * 0.33);
      if (w > 0.6) put(dress.front[1], w * 0.34);
      if (dress.door) put(dress.door, 0);
    });
    b.at(w / 2 + 0.012, 0, 0, QUARTER, () => {
      const count = Math.min(dress.side.length, Math.max(1, Math.floor(d / 0.32)));
      b.spread(count, d * 0.56, (x, i) => put(dress.side[i], count === 1 ? d * 0.24 : x));
      if (dress.ladder && d > 0.6) ladder(b, -d * 0.02, 0, 0.13, 0, h * 0.98, 0.12);
    });
    const top = dress.roof?.[1](age, h);
    if (dress.roof && top && w * d > 0.24) b.at(0, top, 0, 0, () => TERRACES[dress.roof![0]](c, w, d));
    if (w * d > 0.5) hen(b, w * 0.2, 0, d / 2 + 0.13, w * 40);
  };
}

/** O que a guarda deixa ao pé da torre: armas, mantimentos e a escada. */
export function guardPost({ b, age }: Ctx): void {
  if (!b.fine) return;
  b.at(0.42, 0.08, -0.12, QUARTER, () => spearRack(b, 0, 0, 0), 0.9);
  stores(b, -0.34, 0.08, 0.36, 0.3);
  ladder(b, 0.42, 0.08, 0.2, QUARTER, 0.52, 0.07);
  if (age >= 3) shot(b, 0.32, 0.08, 0.38);
  edging(b, 0.45);
}
