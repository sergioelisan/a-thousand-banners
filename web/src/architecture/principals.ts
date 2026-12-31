// Construções principais, de base 4x4: Fórum, Templo Supremo, Grande Biblioteca, Academia e Parlamento. A planta é a
// mesma para todos, montada com o templo, a biblioteca, as casas e as colunas de cada civilização. O Palácio
// Imperial, também principal, tem um modelo inteiro por civilização.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { amphora, brazier, bush, cart, crate, DARK, GOLD, sack, stall, WATER, WOOD, type Ctx, type Style } from "./kit";
import { archive, openBook } from "./libraries";
import { edging, lamp, pot, rope, stores } from "./props";

type Plan = (c: Ctx, s: Style, nation: string) => void;
const CREAM: Rgb = [0.88, 0.82, 0.68];

/** Colunata ao longo de X, centrada na origem, com arquitrave na cor do jogador. */
function colonnade(c: Ctx, s: Style, length: number, count: number, h: number, r: number): void {
  const { b, m, primary } = c;
  b.spread(count, length, (x) => s.column(c, x, 0, 0, h, r));
  b.box(0, h, 0, length + 0.2, 0.08, 0.2, m.trim);
  b.box(0, h + 0.025, 0, length + 0.21, 0.03, 0.21, primary);
  // Telhadinho de duas águas e dentículos sob a cornija
  b.at(0, h + 0.08, 0, QUARTER, () => b.gable(0, 0, 0, 0.3, length + 0.28, 0.11, m.roof, { spacing: 0.085, front: m.trim, trim: m.trim, rim: 0.02 }));
  if (b.fine) b.spread(Math.round(length / 0.08), length + 0.1, (x) => b.box(x, h + 0.055, 0.115, 0.03, 0.022, 0.03, m.trim));
}

/** Mosaico redondo no piso: anéis de pedras claras e escuras em volta de uma estrela. */
function mosaic({ b, m, primary, accent }: Ctx, x: number, z: number, r: number): void {
  if (!b.fine) return;
  b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0.008, 0, r, 0.006, tint(m.stone, 0.7), 24);
    b.cylinder(0, 0.01, 0, r * 0.93, 0.007, m.trim, 24);
    b.cylinder(0, 0.012, 0, r * 0.8, 0.007, tint(primary, 0.8), 24);
    b.cylinder(0, 0.014, 0, r * 0.74, 0.007, tint(m.trim, 0.94), 24);
    for (let i = 0; i < 16; i++) b.at(0, 0, 0, (i / 16) * Math.PI * 2, () => {
      b.plain(0, 0.018, r * 0.865, r * 0.13, 0.004, r * 0.09, i % 2 ? accent : tint(m.stone, 0.6));
      const at = (w: number, d: number): [number, number, number] => [w * r, 0.023, d * r];
      if (i % 2) return;
      const [p, q, t] = [at(-0.09, 0.3), at(0.09, 0.3), at(0, 0.7)].map((v) => v3(...v));
      b.tri(p, q, t, i % 4 ? tint(accent, 0.8) : primary);
    });
  });
}

/** Canteiro elevado de flores, com mureta de pedra. */
function planter({ b, m, primary, accent }: Ctx, x: number, z: number, w: number, d: number): void {
  b.box(x, 0, z, w, 0.09, d, m.trim);
  b.box(x, 0.08, z, w - 0.06, 0.02, d - 0.06, [0.14, 0.08, 0.035]);
  if (!b.fine) return;
  const [nx, nz] = [Math.max(1, Math.round(w / 0.1)), Math.max(1, Math.round(d / 0.1))];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const [px, pz] = [x + ((i + 0.5) / nx - 0.5) * (w - 0.08), z + ((k + 0.5) / nz - 0.5) * (d - 0.08)];
    bush(b, px, 0.08, pz, 0.05, tint([0.08, 0.22, 0.05], 1 + 0.3 * ((i + k) % 2)));
    b.addFacetedCrown(v3(px + 0.012, 0.16, pz + 0.012), 0.022, 0.02, i + k, (i + k) % 3 ? ((i + k) % 2 ? primary : [0.9, 0.84, 0.7]) : accent);
  }
}

/** Tanque com borda de pedra. */
function pool({ b, m }: Ctx, x: number, z: number, w: number, d: number): void {
  b.box(x, 0, z, w, 0.07, d, m.trim);
  b.box(x, 0.05, z, w - 0.12, 0.03, d - 0.12, WATER);
}

/**
 * Fórum: a basílica ao fundo, galerias dos dois lados e a praça aberta em volta do monumento. Os mercadores
 * andam na praça, nos pontos de `marketWorkSpot` da simulação, que ficam livres aqui.
 */
export const forum: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  b.masonry(0, -0.04, 0, 3.8, 0.07, 3.8, m.stone);
  b.paving(0, 0.035, 0, 3.74, 3.74, tint(m.stone, 1.14), 0.26);
  b.at(0, 0.03, 0, 0, () => {
    // Basílica dos negócios, em dois corpos
    b.at(0, 0, -1.42, 0, () => s.house(c, 3.1, 0.66, 0.78));
    b.at(0, 0, -1.42, 0, () => s.house(c, 1.24, 0.76, 1.24));
    b.at(0, 0, -0.92, 0, () => colonnade(c, s, 3.0, 11, 0.6, 0.038));
    // Galerias com barracas
    const goods: Rgb[][] = [
      [[0.72, 0.1, 0.05], [0.85, 0.5, 0.06]], [[0.4, 0.08, 0.3], [0.8, 0.62, 0.12]], [GOLD, [0.2, 0.36, 0.5]],
    ];
    for (const side of [-1, 1]) {
      b.at(side * 1.58, 0, 0.3, 0, () => b.spread(3, 1.5, (z, i) => b.at(0, 0, z, QUARTER, () =>
        stall(b, 0.54, 0.38, i % 2 ? accent : primary, i % 2 ? primary : CREAM, goods[(i + side + 1) % 3]))));
    }
    // Monumento sobre plataforma, no centro da praça
    b.cylinder(0, 0, 0.6, 0.5, 0.06, m.stone, 16);
    b.cylinder(0, 0.06, 0.6, 0.4, 0.06, m.trim, 16);
    b.at(0, 0.12, 0.6, 0, () => s.monument(c, 0, 0, 1.7));
    mosaic(c, 0, 0.6, 0.94);
    for (const side of [-1, 1]) {
      planter(c, side * 1.0, 1.72, 0.5, 0.2);
      lamp(b, side * 1.24, 0, -0.62, 0.62);
      pot(b, side * 0.62, 0, -0.72, 0.24, side > 0 ? accent : primary);
      pot(b, side * 1.24, 0, 1.36, 0.2, side > 0 ? primary : accent);
    }
    cart(b, 1.0, 1.36, 2.6, () => { sack(b, -0.08, 0, 0, 0.06); sack(b, 0.07, 0, 0.02, 0.055); });
    stores(b, -1.72, 0, -0.62, 0.3);
    rope(b, -1.36, 0, 1.44);
    edging(b, 1.88, -0.02);
    // Mercadorias nas quinas da frente
    for (const [x, z, h] of [[-1.68, 1.5, 0.26], [-1.54, 1.6, 0.3], [-1.7, 1.7, 0.24]]) amphora(b, x, 0, z, h);
    crate(b, 1.62, 0, 1.6, 0.22);
    crate(b, 1.38, 0, 1.7, 0.18, -0.3);
    crate(b, 1.62, 0.19, 1.6, 0.16, 0.6);
    for (const [x, z] of [[-1.34, 1.72], [-1.22, 1.62]]) sack(b, x, 0, z, 0.085);
    for (const side of [-1, 1]) {
      s.flag(c, side * 0.5, 1.72, 1.35);
      s.tree(c, side * 1.72, -0.72, 0.7);
      if (age >= 2) brazier(b, side * 0.26, 0, 1.74, 0.3);
    }
  });
};

/** Templo Supremo: o templo do povo, monumental, sobre três terraços, com pórticos, estátuas e piras. */
export const supremeTemple: Plan = (c, s) => {
  const { b, m, age, accent } = c;
  b.masonry(0, 0, 0, 3.8, 0.16, 3.8, m.stone);
  b.paving(0, 0.165, 0, 3.74, 3.74, tint(m.stone, 1.12), 0.28);
  b.steps(0, 0, 1.88, 1.6, 0.16, 0.14, 3, m.trim);
  b.masonry(0, 0.16, -0.34, 3.0, 0.2, 2.86, m.stone);
  b.box(0, 0.34, -0.34, 3.04, 0.03, 2.9, GOLD);
  b.steps(0, 0.16, 1.09, 1.3, 0.21, 0.26, 4, m.trim);
  b.at(0, 0.37, -0.36, 0, () => s.temple(c), 1.5);
  // Muros dos terraços em painéis, com medalhões dourados
  if (b.fine) b.at(0, 0.16, -0.34, 0, () => b.faces(3.0, 2.86, (length, front) => b.spread(Math.round(length / 0.42), length - 0.3, (x) => {
    if (front && Math.abs(x) < 0.76) return;
    b.box(x, 0.02, 0.006, 0.3, 0.13, 0.024, m.trim);
    b.at(x, 0.085, 0.02, 0, () => b.plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos((i / 10) * Math.PI * 2) * 0.04, Math.sin((i / 10) * Math.PI * 2) * 0.04]), 0, 0, 0.01, 0.02, GOLD));
  })));
  b.at(0, 0.165, 0, 0, () => mosaic(c, 0, 1.56, 0.26));
  edging(b, 1.88);
  b.at(0, 0.16, 0, 0, () => {
    // Pórticos dos dois lados, baixos para não esconder o templo
    for (const side of [-1, 1]) {
      b.at(side * 1.72, 0, -0.36, QUARTER, () => colonnade(c, s, 2.7, 10, 0.5, 0.036));
      s.monument(c, side * 0.94, 1.36, 1.25);
      s.monument(c, side * 1.62, 1.36, 0.95);
      brazier(b, side * 1.28, 0, 1.58, 0.46);
      s.flag(c, side * 1.68, 1.72, 1.7);
      if (age >= 2) brazier(b, side * 0.56, 0, 1.72, 0.34);
      planter(c, side * 1.36, 0.94, 0.6, 0.18);
      pot(b, side * 0.76, 0, 1.2, 0.26, accent);
      lamp(b, side * 1.36, 0, 1.12, 0.6);
      // Tapete de flores ao pé dos degraus
      for (let i = 0; i < 4; i++) bush(b, side * (0.86 + i * 0.13), 0, 1.76, 0.055, i % 2 ? accent : [0.1, 0.24, 0.06]);
    }
  });
};

/** Grande Biblioteca: a biblioteca do povo, ampliada, entre duas alas de salas de leitura e um pátio com tanque. */
export const grandLibrary: Plan = (c, s, nation) => {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 3.8, 0.12, 3.8, m.stone);
  b.paving(0, 0.125, 0, 3.74, 3.74, tint(m.stone, 1.12), 0.26);
  b.steps(0, 0, 1.88, 1.2, 0.12, 0.12, 3, m.trim);
  b.at(0, 0.12, 0, 0, () => {
    b.at(0, 0, -0.62, 0, () => archive(c, s, nation), 1.32);
    // Alas de leitura
    for (const side of [-1, 1]) {
      b.at(side * 1.52, 0, -0.7, 0, () => s.house(c, 0.58, 2.2, 0.72));
      b.at(side * 1.42, 0, 0.72, 0, () => colonnade(c, s, 0.66, 4, 0.5, 0.034));
      s.tree(c, side * 1.62, 1.1, 0.72);
      s.monument(c, side * 0.98, 1.0, 1.0);
      s.flag(c, side * 1.66, 1.7, 1.35);
    }
    // O livro aberto, maior que o das bibliotecas comuns, entre dois tanques
    for (const side of [-1, 1]) pool(c, side * 0.92, 1.5, 0.9, 0.44);
    b.at(0, 0, 1.32, 0, () => openBook(b, 0, 0, m.stone, primary), 1.9);
    if (age >= 2) for (const side of [-1, 1]) brazier(b, side * 0.34, 0, 1.72, 0.3);
    mosaic(c, 0, 1.32, 0.42);
    for (const side of [-1, 1]) {
      planter(c, side * 1.72, 0.44, 0.2, 0.46);
      lamp(b, side * 0.44, 0, 1.08, 0.6);
      for (const x of [0.5, 1.36]) pot(b, side * x, 0, 1.76, 0.2, x > 1 ? primary : c.accent);
      // Nenúfares nos tanques
      if (b.fine) for (const [dx, dz] of [[-0.24, 0.08], [0.1, -0.06], [0.26, 0.1], [-0.06, 0.12]]) {
        b.cylinder(side * 0.92 + dx, 0.082, 1.5 + dz, 0.042, 0.006, [0.1, 0.3, 0.08], 8);
        if (dx > 0) b.addFacetedCrown(v3(side * 0.92 + dx, 0.1, 1.5 + dz), 0.02, 0.02, dx * 9, c.accent);
      }
    }
    edging(b, 1.88, -0.12);
  });
};

/**
 * Academia: a universidade do povo entre duas alas, no fundo, e uma sala de aula ao ar livre para sete. Os
 * lugares são os de `libraryWorkSpot` na simulação e ficam livres para quem trabalha ali.
 */
export const academy: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  b.box(0, -0.04, 0, 3.8, 0.06, 3.8, m.stone);
  b.paving(0, 0.022, 0, 3.76, 3.76, tint(m.stone, 1.12), 0.25);
  b.at(0, 0.02, 0, 0, () => {
    b.at(0, 0, -0.94, 0, () => s.library(c), [1.36, 1.56, 0.98]);
    for (const side of [-1, 1]) {
      b.at(side * 1.55, 0, -1.08, 0, () => s.house(c, 0.52, 1.42, 0.86));
      b.at(side * 1.52, 0, -0.18, 0, () => colonnade(c, s, 0.5, 3, 0.52, 0.034));
    }
  });
  // Tapete da aula e estrado de quem leciona
  b.box(0.4, 0.024, 1.08, 2.24, 0.012, 1.34, primary);
  b.box(0.4, 0.028, 1.08, 2.1, 0.012, 1.2, tint(accent, 0.85));
  b.cylinder(-1.38, 0.02, 1.08, 0.36, 0.03, m.trim, 16);
  // Bancos voltados para o estrado
  for (const x of [-0.3, 0.4, 1.1]) for (const z of [0.68, 1.48]) {
    b.at(x, 0.02, z, Math.atan2(1.08 - z, x + 1.38), () => {
      for (const side of [-0.15, 0.15]) b.box(0, 0, side, 0.16, 0.22, 0.05, m.stone);
      b.box(0, 0.22, 0, 0.24, 0.045, 0.42, tint(WOOD, 1.6));
    });
  }
  // Quadro da lição, atrás do estrado
  b.at(-1.62, 0.02, 0.5, 0.5, () => {
    for (const x of [-0.17, 0.17]) b.box(x, 0, -0.02, 0.035, 0.76, 0.035, WOOD);
    b.box(0, 0.32, 0, 0.44, 0.42, 0.025, [0.82, 0.76, 0.6]);
    b.box(0, 0.74, 0, 0.48, 0.035, 0.05, tint(WOOD, 1.3));
    b.plate([[-0.13, 0], [0.11, 0], [0.11, 0.22]], 0, 0.4, 0.018, 0.01, primary);
    b.box(0, 0.68, 0.016, 0.3, 0.015, 0.006, DARK);
  });
  for (const [x, z, w, d] of [[1.72, 1.1, 0.2, 0.6], [-1.74, 1.24, 0.18, 0.5]]) b.at(0, 0.02, 0, 0, () => planter(c, x, z, w, d));
  for (const x of [-0.9, 1.7]) lamp(b, x, 0.02, 0.3, 0.66);
  for (const [x, z] of [[-0.5, 0.26], [0.5, 0.26], [1.36, 0.26], [-1.2, 1.76], [0.9, 1.8]]) pot(b, x, 0.02, z, 0.22, z > 1 ? accent : primary);
  if (b.fine) {
    // Livros e rolos nos bancos, tinteiro do mestre
    [[-0.3, 0.68], [1.1, 1.48], [0.4, 0.68]].forEach(([x, z], i) => b.at(x - 0.02, 0.29, z + 0.13, 0.4 + i, () => b.box(0, 0, 0, 0.09, 0.022, 0.07, i % 2 ? primary : [0.14, 0.28, 0.42])));
    b.box(-1.66, 0.02, 1.62, 0.2, 0.16, 0.14, WOOD);
    for (let i = 0; i < 4; i++) b.at(-1.66, 0.18 + i * 0.03, 1.62, i * 0.3, () => b.box(0, 0, 0, 0.13, 0.028, 0.1, [primary, accent, [0.14, 0.28, 0.42] as Rgb, [0.4, 0.2, 0.08] as Rgb][i]));
  }
  edging(b, 1.88, -0.02);
  s.monument(c, 1.66, 0.44, 0.95);
  s.tree(c, 1.7, 1.7, 0.55);
  s.flag(c, -1.7, 1.72, 1.35);
  if (age >= 2) {
    // Esfera armilar
    b.cylinder(-0.72, 0.02, 1.7, 0.07, 0.2, m.trim, 8);
    b.lathe(-0.72, 0.22, 1.7, [[0.02, 0], [0.1, 0.07], [0.1, 0.14], [0.02, 0.21]], GOLD, 9);
  }
};

/**
 * Parlamento: a sala do conselho ao fundo, com pórtico, e na frente o hemiciclo ao ar livre, com degraus em meia-lua
 * voltados para a tribuna, as estelas das leis e a caixa dos impostos.
 */
export const parliament: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  b.masonry(0, 0, 0, 3.8, 0.12, 3.8, m.stone);
  b.paving(0, 0.125, 0, 3.74, 3.74, tint(m.stone, 1.13), 0.27);
  b.steps(0, 0, 1.88, 1.1, 0.12, 0.12, 3, m.trim);
  b.at(0, 0.12, 0, 0, () => {
    // Sala do conselho, mais alta no meio, atrás do pórtico
    b.at(0, 0, -1.3, 0, () => s.house(c, 3.2, 0.84, 0.86));
    b.at(0, 0, -1.24, 0, () => s.house(c, 1.5, 1.0, 1.42));
    b.at(0, 0, -0.62, 0, () => colonnade(c, s, 2.9, 9, 0.66, 0.042));
    // Hemiciclo: três degraus de bancos, abertos para a tribuna
    const rows = 3;
    const seats = 9;
    for (let row = 0; row < rows; row++) {
      const radius = 0.72 + row * 0.24;
      const high = 0.1 + row * 0.1;
      const width = (Math.PI * radius) / seats + 0.03;
      for (let i = 0; i < seats; i++) {
        const angle = (Math.PI * (i + 0.5)) / seats;
        // A passagem do meio leva da escada à tribuna.
        if (i === (seats - 1) / 2) continue;
        b.at(Math.cos(angle) * radius, 0, 0.16 + Math.sin(angle) * radius, Math.PI / 2 - angle, () => {
          b.box(0, 0, 0, width, high, 0.24, row % 2 ? m.trim : m.stone);
          b.box(0, high, 0, width * 0.9, 0.03, 0.13, i % 2 ? primary : accent);
        });
      }
    }
    mosaic(c, 0, 0.62, 0.36);
    for (const side of [-1, 1]) {
      planter(c, side * 1.0, 1.76, 0.42, 0.16);
      lamp(b, side * 1.42, 0, 1.36, 0.62);
      pot(b, side * 0.62, 0, -0.42, 0.24, side > 0 ? accent : primary);
      pot(b, side * 1.32, 0, -0.42, 0.2, side > 0 ? primary : accent);
      if (b.fine) b.at(side * 0.5, 0, 0.0, side * -0.3, () => {
        // Mesa do escrivão, com o livro das atas
        for (const x of [-0.11, 0.11]) b.box(x, 0, 0, 0.024, 0.18, 0.12, WOOD);
        b.box(0, 0.18, 0, 0.3, 0.022, 0.18, tint(WOOD, 1.6));
        for (const x of [-0.035, 0.035]) b.box(x, 0.202, 0, 0.066, 0.016, 0.1, [0.86, 0.8, 0.64]);
        b.box(0.11, 0.202, -0.03, 0.022, 0.03, 0.022, DARK);
      });
    }
    edging(b, 1.88, -0.12);
    // Tribuna
    b.cylinder(0, 0, 0.12, 0.34, 0.08, m.trim, 16);
    b.box(0, 0.08, 0.2, 0.26, 0.24, 0.1, WOOD);
    b.box(0, 0.32, 0.2, 0.32, 0.03, 0.16, GOLD);
    for (const side of [-1, 1]) {
      // Estelas com as leis
      b.box(side * 1.6, 0, 0.2, 0.3, 0.62, 0.09, m.stone);
      b.box(side * 1.6, 0.62, 0.2, 0.34, 0.05, 0.13, GOLD);
      for (let i = 0; i < 4; i++) b.box(side * 1.6, 0.16 + i * 0.1, 0.25, 0.2, 0.02, 0.012, DARK);
      s.monument(c, side * 1.62, -0.36, 1.1);
      s.flag(c, side * 1.66, 1.7, 1.55);
      s.tree(c, side * 1.62, 1.02, 0.55);
      if (age >= 2) brazier(b, side * 0.62, 0, 1.72, 0.32);
    }
    // Caixa dos impostos, com moedas à vista
    crate(b, -1.24, 0, 1.68, 0.22, 0.2);
    b.cylinder(-1.24, 0.21, 1.68, 0.08, 0.04, GOLD, 10);
    sack(b, -1.0, 0, 1.74, 0.085);
  });
};
