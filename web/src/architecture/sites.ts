// Recursos exclusivos e cidades independentes, fora das civilizações: ninguém os constrói.

import type * as THREE from "three";
import { tint, v2, v3, type Rgb } from "../lowpoly";
import type { Builder } from "./builder";
import { amphora, beast, bush, cart, crate, DARK, GOLD, LEAF, log, palm, roundTree, sack, SOIL, stall, STRAW, WATER, WOOD, type Ctx, type Style } from "./kit";

import { Model } from "./model";
import { edging, firewood, hen, ladder, laundry, pot, stores } from "./props";

type Spot = [number, number];
/** Põe algo no chão, na altura do terreno daquele ponto. */
type Place = (x: number, z: number, yaw: number, draw: () => void, scale?: number) => void;

const ROCK: Rgb = [0.24, 0.22, 0.2];
const MARBLE: Rgb = [0.66, 0.62, 0.53];
const ADOBE: Rgb = [0.6, 0.38, 0.2];
const THATCH: Rgb = [0.5, 0.33, 0.1];

/** Em volta do entreposto, no canto de trás; livre, o recurso ocupa também o lugar dele. */
const AROUND: Spot[] = [[-1.05, 0.9], [-1.1, -0.1], [-0.95, -1.05], [0.05, -1.1], [1.05, -1.0]];
const INSIDE: Spot[] = [[0.15, 0.25], [1.05, 0.2], [0.3, 1.1]];

const RESOURCES: Record<string, (b: Builder, place: Place, spots: Spot[]) => void> = {
  wild_horses(b, place, spots) {
    const coats: Rgb[] = [[0.3, 0.14, 0.06], [0.62, 0.56, 0.46], [0.13, 0.08, 0.06], [0.46, 0.26, 0.1]];
    spots.forEach(([x, z], i) => place(x, z, i * 2.4, () => {
      const coat = coats[i % coats.length];
      beast(b, 0, 0, 0, 0.92, coat, { head: tint(coat, 0.9) });
      // Crina e cauda
      b.beam([0, 0.56, 0.2], [0, 0.76, 0.33], 0.07, tint(coat, 0.45));
      b.beam([0, 0.5, -0.34], [0, 0.18, -0.46], 0.06, tint(coat, 0.45));
      bush(b, 0.34, 0, 0.3, 0.09, tint(LEAF, 1.6));
    }));
  },
  bison(b, place, spots) {
    const HIDE: Rgb = [0.15, 0.08, 0.045];
    spots.forEach(([x, z], i) => place(x, z, i * 1.9 + 0.5, () => {
      b.box(0, 0.24, -0.16, 0.32, 0.32, 0.5, tint(HIDE, 1.7));
      b.addFacetedCrown(v3(0, 0.5, 0.14), 0.29, 0.31, i, HIDE);
      b.box(0, 0.2, 0.42, 0.22, 0.26, 0.2, tint(HIDE, 0.8));
      for (const s of [-1, 1]) {
        b.beam([s * 0.1, 0.42, 0.42], [s * 0.2, 0.54, 0.44], 0.035, [0.7, 0.62, 0.48]);
        for (const pz of [-0.32, 0.2]) b.box(s * 0.1, 0, pz, 0.08, 0.28, 0.09, tint(HIDE, 0.9));
      }
    }, i % 3 ? 1 : 0.8));
  },
  gold_mine(b, place, spots) {
    spots.forEach(([x, z], i) => place(x, z, i * 1.3, () => {
      b.addFacetedCrown(v3(0, 0.2, 0), 0.42, 0.42, i, ROCK);
      b.addFacetedCrown(v3(0.26, 0.1, 0.2), 0.24, 0.24, i * 2, tint(ROCK, 1.25));
      for (const [gx, gy, gz, r] of [[0.1, 0.44, 0.24, 0.1], [-0.2, 0.34, 0.26, 0.085], [0.32, 0.26, 0.24, 0.09], [-0.08, 0.58, 0.05, 0.08], [0.3, 0.32, -0.12, 0.07]]) {
        b.addFacetedCrown(v3(gx, gy, gz), r, r, gx * 20, tint(GOLD, 1.15));
      }
    }, 0.85 + 0.15 * (i % 3)));
  },
  strategic_minerals(b, place, spots) {
    const ORES: Rgb[] = [[0.1, 0.42, 0.34], [0.62, 0.27, 0.1], [0.22, 0.3, 0.55]];
    spots.forEach(([x, z], i) => place(x, z, i * 2.1, () => {
      b.addFacetedCrown(v3(0, 0.16, 0), 0.4, 0.34, i, tint(ROCK, 0.7));
      const ore = ORES[i % ORES.length];
      for (const [dx, dz, h, lean] of [[0, 0.05, 0.75, 0.05], [0.2, 0.12, 0.5, 0.2], [-0.18, 0.14, 0.55, -0.18], [0.05, 0.26, 0.4, 0.05]]) {
        b.beam([dx, 0.1, dz], [dx + lean, h, dz + 0.04], 0.12, ore);
        b.addCone(v3(dx + lean, h - 0.02, dz + 0.04), 0.085, 0.13, 4, 0.8, tint(ore, 1.5));
      }
    }));
  },
  ruins(b, place, spots) {
    spots.forEach(([x, z], i) => place(x, z, i * 0.4 - 0.4, () => {
      b.box(0, 0, 0, 0.62, 0.08, 0.62, tint(MARBLE, 0.75));
      if (i % 4 === 3) {
        // Coluna tombada
        b.beam([-0.4, 0.14, 0.1], [0.36, 0.14, -0.12], 0.2, tint(MARBLE, 0.9));
        b.box(0.2, 0.08, 0.24, 0.24, 0.16, 0.2, MARBLE);
      } else {
        const h = [0.95, 0.5, 1.2][i % 3];
        b.cylinder(0, 0.08, 0, 0.17, 0.08, MARBLE, 10);
        b.cylinder(0, 0.16, 0, 0.135, h, tint(MARBLE, 0.95), 10, 0.115);
        if (i % 3 !== 1) b.box(0, h + 0.16, 0, 0.34, 0.09, 0.34, MARBLE);
      }
      bush(b, 0.3, 0.02, 0.26, 0.1);
      bush(b, -0.3, 0.02, -0.2, 0.08, tint(LEAF, 1.4));
    }));
  },
  noble_timber(b, place, spots) {
    spots.forEach(([x, z], i) => place(x, z, i, () => {
      if (i % 4 === 2) {
        [[0, 0], [0, 0.2], [0.17, 0.1]].forEach(([y, dz]) => log(b, 0, y, dz - 0.1, 0.9, 0.1));
        return;
      }
      b.cylinder(0, 0, 0, 0.13, 1.15, [0.26, 0.1, 0.05], 7, 0.08);
      for (const [y, r] of [[1.0, 0.44], [1.35, 0.36], [1.65, 0.24]]) b.addFacetedCrown(v3(0, y, 0), r, 0.26, y * 3 + i, tint(LEAF, 0.7 + y * 0.35));
    }, 0.9 + 0.12 * (i % 3)));
  },
  salt_flats(b, place, spots) {
    const SALT: Rgb = [0.92, 0.9, 0.86];
    spots.forEach(([x, z], i) => place(x, z, 0, () => {
      b.box(0, 0, 0, 0.92, 0.07, 0.92, tint(SALT, 0.72));
      b.box(0, 0.045, 0, 0.8, 0.035, 0.8, i % 2 ? [0.55, 0.68, 0.72] : SALT);
      if (i % 2) return;
      b.addCone(v3(-0.1, 0.07, 0.05), 0.27, 0.34, 7, i, SALT);
      b.addCone(v3(0.24, 0.07, -0.18), 0.17, 0.2, 7, i, tint(SALT, 0.93));
    }));
  },
};

/** Recurso exclusivo, em volta do centro do tile dele. */
export function buildResource(id: string, exploited: boolean, heightAt: (x: number, z: number) => number): THREE.BufferGeometry {
  const b = new Model();
  const place: Place = (x, z, yaw, draw, scale = 1) => b.at(x, heightAt(x, z), z, yaw, draw, scale);
  (RESOURCES[id] ?? RESOURCES.ruins)(b, place, exploited ? AROUND : [...AROUND, ...INSIDE]);
  return b.build();
}

/** Casa redonda de palha. */
function hut(b: Builder, i: number): void {
  b.cylinder(0, -0.2, 0, 0.72, 0.62, tint(ADOBE, 0.95 + 0.08 * (i % 3)), 12);
  b.lathe(0, 0.36, 0, [[0.92, 0], [0.7, 0.34], [0.36, 0.72], [0, 0.98]], tint(THATCH, 0.9 + 0.1 * (i % 2)), 12, 0.86);
  b.at(0, 0, 0.7, 0, () => b.arch(0, 0, 0.02, 0.26, 0.36, DARK, WOOD, 0.04));
  amphora(b, 0.72, 0, 0.62, 0.22);
  // Faixa pintada, esteios do beiral e o que se guarda em volta
  if (b.fine) for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    b.at(0, 0, 0, a, () => {
      b.beam([0, 0, 0.8], [0, 0.42, 0.84], 0.035, tint(WOOD, 1.2));
      b.plate([[-0.07, 0], [0.07, 0], [0, 0.1]], 0, 0.22, 0.72, 0.02, k % 2 ? [0.55, 0.16, 0.07] : [0.8, 0.7, 0.5]);
    });
  }
  b.lathe(0, 1.28, 0, [[0.09, 0], [0.05, 0.08], [0, 0.18]], tint(WOOD, 1.3), 7);
  if (i % 2) firewood(b, -0.74, 0, 0.56, 0.6);
  else laundry(b, 0.86, 0, -0.1, 1.5, 0.6, [[0.7, 0.2, 0.1], [0.84, 0.76, 0.56], [0.16, 0.36, 0.42]]);
  hen(b, 0.5, 0, 0.94, i);
}

/** Casa grande dos povos originários, comprida e coberta de palha. */
function longhouse(b: Builder): void {
  b.box(0, -0.3, 0, 2.7, 0.36, 2.3, SOIL);
  b.box(0, 0.06, 0, 2.3, 0.6, 1.3, ADOBE);
  b.at(0, 0.62, 0, Math.PI / 2, () => b.gable(0, 0, 0, 1.9, 2.7, 1.05, THATCH, { spacing: 0.09, front: ADOBE, trim: WOOD }));
  b.beam([-1.38, 1.66, 0], [1.38, 1.66, 0], 0.09, tint(THATCH, 0.7));
  b.spread(6, 2.2, (x) => {
    b.beam([x, 0.06, 0.86], [x, 0.7, 0.86], 0.07, WOOD);
    b.beam([x, 0.06, -0.86], [x, 0.7, -0.86], 0.07, WOOD);
  });
  b.at(0, 0.06, 0.66, 0, () => b.arch(0, 0, 0.02, 0.4, 0.46, DARK, WOOD, 0.05));
  // Paredes de esteiras entre esteios, travessas do telhado e fumeiros
  if (b.fine) {
    b.spread(12, 2.2, (x, i) => {
      if (Math.abs(x) < 0.32) return;
      b.box(x, 0.1, 0.655, 0.03, 0.54, 0.03, WOOD);
      for (const y of [0.18, 0.36, 0.54]) b.box(x, y, 0.652, 0.17, 0.03, 0.014, tint(THATCH, i % 2 ? 1.3 : 0.9));
    });
    for (const [t, y] of [[0.78, 0.84], [0.46, 1.18], [0.14, 1.52]]) for (const s of [-1, 1]) b.beam([-1.36, y, s * t], [1.36, y, s * t], 0.032, tint(WOOD, 1.5));
    for (const x of [-0.7, 0.7]) b.at(x, 1.6, 0, 0, () => b.gable(0, 0, 0, 0.3, 0.3, 0.16, THATCH, { spacing: 0.08, rim: 0.02 }));
  }
  firewood(b, -0.95, 0.06, 0.98, 0, 0.5);
  stores(b, 1.0, 0.06, 0.96, 0.2);
  // Postes esculpidos
  for (const s of [-1, 1]) {
    b.box(s * 0.55, 0.06, 1.05, 0.15, 0.95, 0.15, tint(WOOD, 1.6));
    for (const [y, color] of [[0.35, [0.62, 0.12, 0.05]], [0.6, [0.85, 0.6, 0.12]], [0.84, [0.1, 0.34, 0.4]]] as [number, Rgb][]) b.box(s * 0.55, y, 1.05, 0.2, 0.12, 0.2, color);
  }
}

/** Casa de adobe com terraço. */
function adobeHouse(b: Builder, i: number): void {
  const wall = tint([0.68, 0.5, 0.3], 0.92 + 0.08 * (i % 3));
  b.box(0, -0.25, 0, 1.5, 0.95, 1.4, wall);
  for (const s of [-1, 1]) {
    b.box(s * 0.71, 0.7, 0, 0.08, 0.13, 1.4, tint(wall, 1.12));
    b.box(0, 0.7, s * 0.66, 1.5, 0.13, 0.08, tint(wall, 1.12));
  }
  if (i % 2) {
    b.box(-0.3, 0.7, -0.25, 0.8, 0.6, 0.75, tint(wall, 1.05));
    b.box(-0.3, 1.3, -0.25, 0.86, 0.07, 0.81, tint(wall, 0.8));
  }
  b.spread(4, 1.1, (x) => b.beam([x, 0.58, 0.68], [x, 0.58, 0.82], 0.05, WOOD));
  b.at(0.2, 0, 0.7, 0, () => b.arch(0, 0, 0.01, 0.28, 0.42, DARK, tint(wall, 1.2), 0.04));
  // Janelas de treliça, tijolos à mostra onde o reboco caiu, terraço em uso
  b.at(-0.36, 0, 0.7, 0, () => b.opening(0, 0.26, 0, 0.2, 0.24, DARK, tint(WOOD, 1.4)));
  b.at(0.75, 0, 0, Math.PI / 2, () => b.spread(2, 0.7, (x) => b.arch(x, 0.24, 0, 0.18, 0.28, DARK, tint(wall, 1.2), 0.03)));
  if (b.fine) {
    for (const [x, y, z, turn] of [[-0.6, 0.06, 0.701, 0], [0.56, 0.46, 0.701, 0], [0.751, 0.05, -0.5, 1], [0.751, 0.48, 0.42, 1]]) b.at(x, y, z, turn * Math.PI / 2, () => {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - (r % 2); k++) b.box((k - 1 + (r % 2) / 2) * 0.075, r * 0.04, 0, 0.068, 0.034, 0.014, [0.5, 0.27, 0.15]);
    });
    b.spread(5, 1.1, (z) => b.beam([0.7, 0.58, z], [0.84, 0.58, z], 0.05, WOOD));
  }
  ladder(b, 0.92, 0, 0.3, Math.PI / 2, 0.86, 0.16);
  if (i % 2) laundry(b, 0.3, 0.7, 0.2, 0.5, 0.7, [[0.76, 0.24, 0.1], [0.86, 0.8, 0.66], [0.2, 0.4, 0.5]]);
  else for (const [x, z] of [[-0.4, -0.3], [0.1, 0.2]]) b.at(x, 0.7, z, 0.3, () => b.box(0, 0, 0, 0.5, 0.02, 0.34, x < 0 ? [0.62, 0.16, 0.08] : [0.2, 0.36, 0.46]));
  pot(b, 0.52, 0, 0.84, 0.24, [0.85, 0.2, 0.15]);
  amphora(b, -0.62, 0, 0.84, 0.26);
  amphora(b, -0.48, 0, 0.9, 0.22);
}

/** Sede da cidade independente do Velho Mundo: pórtico e cúpula. */
function domedHall(b: Builder): void {
  const wall: Rgb = [0.72, 0.56, 0.36];
  b.box(0, -0.3, 0, 2.75, 0.42, 2.6, tint(MARBLE, 0.8));
  b.box(0, 0.12, -0.2, 2.2, 0.95, 1.7, wall);
  b.box(0, 1.07, -0.2, 2.32, 0.1, 1.82, tint(wall, 1.15));
  b.cylinder(0, 1.17, -0.2, 0.72, 0.22, wall, 14);
  b.dome(0, 1.39, -0.2, 0.7, 0.66, [0.2, 0.42, 0.42], 14);
  b.spread(5, 1.9, (x) => b.cylinder(x, 0.12, 0.9, 0.085, 0.8, MARBLE, 9));
  b.box(0, 0.92, 0.9, 2.2, 0.13, 0.3, tint(MARBLE, 1.05));
  b.at(0, 0.12, 0.65, 0, () => {
    b.arch(0, 0, 0.02, 0.42, 0.6, DARK, tint(wall, 1.2), 0.05);
    for (const x of [-0.78, 0.78]) b.arch(x, 0.24, 0, 0.24, 0.42, DARK, tint(wall, 1.2), 0.04);
  });
  b.at(1.1, 0.12, -0.2, Math.PI / 2, () => b.spread(4, 1.26, (x) => b.arch(x, 0.24, 0, 0.22, 0.42, DARK, tint(wall, 1.2), 0.035)));
  // Tambor com janelas, remate da cúpula, escada e cobertura do pórtico
  for (let i = 0; i < 14; i++) b.at(0, 1.2, -0.2, (i / 14) * Math.PI * 2, () => b.at(0, 0, 0.71, 0, () => b.arch(0, 0, 0, 0.13, 0.17, DARK, tint(wall, 1.2), 0.02)));
  b.lathe(0, 2.03, -0.2, [[0.1, 0], [0.05, 0.08], [0.09, 0.14], [0, 0.34]], GOLD, 8);
  b.at(0, 1.05, 0.88, Math.PI / 2, () => b.gable(0, 0, 0, 0.42, 2.3, 0.16, [0.42, 0.13, 0.05], { spacing: 0.09, front: wall, trim: MARBLE }));
  b.steps(0, -0.02, 1.28, 1.3, 0.14, 0.16, 3, MARBLE);
  for (const s of [-1, 1]) {
    pot(b, s * 0.5, 0.12, 1.12, 0.3, [0.85, 0.2, 0.15]);
    b.lathe(s * 1.0, 1.17, 0.52, [[0.08, 0], [0.12, 0.1], [0.05, 0.16], [0, 0.26]], MARBLE, 8);
  }
}

/** Cidade independente, em volta do centro. `houses` são os cantos e os lados das casas em relação a ele. */
export function buildFreeCity(
  native: boolean, houses: { x: number; z: number; footprint: number }[], heightAt: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const b = new Model();
  houses.forEach(({ x, z, footprint }, i) => {
    const [cx, cz] = [x + footprint / 2, z + footprint / 2];
    b.at(cx, heightAt(cx, cz), cz, 0, () => {
      if (footprint > 2) (native ? longhouse : domedHall)(b);
      else (native ? hut : adobeHouse)(b, i);
    });
  });
  const place: Place = (x, z, yaw, draw, scale = 1) => b.at(x, heightAt(x, z), z, yaw, draw, scale);
  // Fogueira da praça, roça e o que se troca ali
  place(1.9, 2.6, 0, () => {
    b.cylinder(0, 0, 0, 0.3, 0.07, ROCK, 9);
    for (const a of [0, 1, 2]) b.beam([Math.cos(a * 2.1) * 0.2, 0.05, Math.sin(a * 2.1) * 0.2], [0, 0.32, 0], 0.06, WOOD);
    b.addCone(v3(0, 0.1, 0), 0.13, 0.34, 6, 0, [1, 0.42, 0.06]);
  });
  place(-2.4, 0.4, 0, () => {
    b.box(0, 0, 0, 1.0, 0.05, 1.5, SOIL);
    for (const x of [-0.3, 0, 0.3]) for (let i = 0; i < 6; i++) b.addCone(v3(x, 0.04, -0.6 + i * 0.24), 0.07, native ? 0.42 : 0.28, 4, i, native ? [0.16, 0.34, 0.04] : tint(STRAW, 1.1));
  });
  place(-0.9, 2.7, 0.3, () => [0, 1, 2].forEach((i) => sack(b, i * 0.22, 0, (i % 2) * 0.14, 0.1)));
  place(3.0, -1.2, 0.2, () => (native ? roundTree(b, 0, 0, 1.4, [0.09, 0.26, 0.05]) : palm(b, 0, 0, 1.5)));
  place(-3.1, -1.2, 0.2, () => (native ? roundTree(b, 0, 0, 1.2, [0.12, 0.3, 0.06]) : palm(b, 0, 0, 1.3)));
  return b.build();
}

/** Entreposto que o Mercador ergue num recurso exclusivo. */
export function tradingPost(c: Ctx, s: Style): void {
  const { b, primary, accent } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.36, 0.26, 0.15], 0.3);
  // Tenda do Mercador
  b.at(-0.36, 0, -0.38, 0, () => {
    b.box(0, 0, 0, 0.84, 0.42, 0.72, [0.82, 0.74, 0.56]);
    b.addGabledRoof(v2(0, 0), 0.4, v2(1.02, 0.92), 0.46, primary);
    if (b.fine) {
      // Listras, estais e estacas da tenda
      for (let i = 0; i < 5; i++) b.at(-0.408 + i * 0.204, 0, 0, 0, () => {
        const at = (z: number, y: number): [number, number, number] => [0, y, z];
        for (const s of [-1, 1]) b.beam(at(s * 0.46, 0.405), at(0, 0.865), 0.022, i % 2 ? accent : [0.88, 0.82, 0.68]);
      });
      for (const x of [-0.5, 0, 0.5]) b.beam([x, 0.4, 0.45], [x * 1.1, 0.01, 0.66], 0.008, [0.8, 0.72, 0.5]);
      b.spread(8, 0.96, (x, i) => b.plate([[-0.055, 0], [0, -0.07], [0.055, 0]], x, 0.41, 0.47, 0.012, i % 2 ? accent : primary));
    }
    b.beam([-0.55, 0.86, 0], [0.55, 0.86, 0], 0.05, accent);
    b.at(0, 0, 0.36, 0, () => b.arch(0, 0, 0.01, 0.26, 0.34, DARK, accent, 0.04));
  });
  b.at(0.5, 0, -0.46, 0, () => stall(b, 0.62, 0.4, accent, primary, [GOLD, [0.62, 0.3, 0.13], [0.3, 0.5, 0.1]]));
  cart(b, 0.44, 0.42, 0.35, () => {
    crate(b, -0.08, 0, 0, 0.16);
    sack(b, 0.12, 0, 0.02, 0.07);
  });
  crate(b, -0.62, 0.012, 0.42, 0.2);
  crate(b, -0.4, 0.012, 0.5, 0.16, 0.5);
  crate(b, -0.6, 0.21, 0.42, 0.14, 0.7);
  for (const [x, z, h] of [[-0.16, 0.6, 0.24], [-0.05, 0.7, 0.2]]) amphora(b, x, 0.012, z, h);
  b.box(-0.7, 0.012, 0.78, 0.3, 0.1, 0.16, WATER);
  s.flag(c, 0.82, 0.82, 1.3);
  if (b.fine) {
    // Tapetes enrolados, fogareiro e o camelo de carga do Mercador
    for (const [i, color] of [primary, accent, [0.14, 0.34, 0.42] as Rgb].entries()) b.beam([-0.84, 0.05 + (i === 2 ? 0.07 : 0), 0.08 + i * 0.09 - (i === 2 ? 0.13 : 0)], [-0.6, 0.05 + (i === 2 ? 0.07 : 0), 0.08 + i * 0.09 - (i === 2 ? 0.13 : 0)], 0.075, color);
  }
  beast(b, 0.1, 0, 0.18, 0.62, [0.58, 0.4, 0.2], { yaw: 0.9 });
  stores(b, 0.8, 0.012, -0.12, 0.6);
  edging(b, 0.89);
}
