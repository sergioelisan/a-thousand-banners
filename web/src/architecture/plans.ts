// A planta comum das doze civilizações mais novas: cada povo entra com as casas, o salão, o santuário, a sede do governo
// e o que há de só seu na praça, e daqui saem o Centro Urbano, o templo, as bibliotecas, a torre e o palácio.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress, type Fort } from "./fortress";
import { brazier, DARK, type Ctx, type Materials, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { gallery } from "./parts";

type Shared = "palettes" | "crop" | "vaulted" | "house" | "wall" | "flag" | "monument" | "tree" | "column" | "shed";

export interface Pieces extends Pick<Style, Shared>, Omit<Fort, "keep"> {
  /** Salão do povo, com cerca de `w` x `d` de planta e `h` de altura de parede. */
  hall(c: Ctx, w: number, d: number, h: number): void;
  /** O santuário, em cerca de 1,4 x 1,3 em volta da origem. */
  shrine(c: Ctx): void;
  /** A sede do Imperador, em cerca de 2,8 x 1,6 em volta da origem. */
  royal(c: Ctx): void;
  /** Sala de estudo da Universidade, em cerca de 0,8 x 0,8; sem ela, vale uma torre. */
  study?(c: Ctx): void;
  /** O edifício do General; sem ele, vale o salão. */
  keep?(c: Ctx): void;
  /** O que há na praça do Centro Urbano, na frente do salão: de -1,2 a 1,2 em X e de 0,2 a 1,1 em Z. */
  plaza(c: Ctx): void;
  /** O pátio do palácio, nos dois lados do caminho: chamado com a origem no meio de cada lado. */
  court(c: Ctx, side: number): void;
  /** Se o terreno do templo e do palácio é murado. */
  open?: boolean;
  /** Cor do piso das praças; sem ela, vale a pedra. */
  floor?: Rgb | ((m: Materials) => Rgb);
}

export function civic(p: Pieces): Style {
  const { hall, shrine, royal, study, plaza, court, turret, gate, open, floor } = p;
  const paved = ({ m }: Ctx) => (typeof floor === "function" ? floor(m) : floor ?? tint(m.stone, 1.15));
  const keep = p.keep ?? ((c: Ctx) => {
    c.b.masonry(0, 0, 0, 1.5, 0.16, 1.16, c.m.stone, { inset: 0.03 });
    c.b.at(0, 0.16, -0.04, 0, () => hall(c, 1.24, 0.82, 0.8));
  });
  const { palettes, crop, vaulted, house, wall, flag, monument, tree, column, shed } = p;
  const style: Style = {
    palettes, crop, vaulted, house, wall, flag, monument, tree, column, shed,
    ...fortress(p, { turret, gate, keep }),
    villageHall(c) {
      hall(c, 1.4, 0.86, 0.72);
    },
    cityCenter(c) {
      const { b, m } = c;
      b.masonry(0, 0, -0.1, 2.74, 0.09, 2.46, m.stone);
      b.paving(0, 0.094, 0, 2.62, 2.34, paved(c), 0.24);
      b.at(0, 0.09, 0, 0, () => {
        b.at(-0.24, 0, -0.58, 0, () => hall(c, 1.76, 1.0, 0.98));
        b.at(1.02, 0, -0.74, 0, () => house(c, 0.5, 0.72, 0.6));
        b.at(-1.06, 0, 0.42, 0, () => house(c, 0.42, 0.54, 0.46));
        plaza(c);
        tree(c, 1.12, 0.94, 0.7);
      });
      flag(c, 0.34, 1.18, 1.25);
      flag(c, -1.2, 1.18, 1.15);
    },
    temple(c) {
      const { b, m, age } = c;
      b.masonry(0, 0, 0, 1.78, 0.1, 1.78, m.stone);
      b.paving(0, 0.104, 0, 1.72, 1.72, paved(c), 0.22);
      b.at(0, 0.1, -0.1, 0, () => shrine(c));
      if (!open) b.at(-0.84, 0.1, 0.1, QUARTER, () => wall(c, 1.4, 0.18));
      monument(c, -0.64, 0.74, 0.5);
      tree(c, 0.76, 0.76, 0.42);
      if (age >= 2) brazier(b, 0.34, 0.1, 0.78, 0.2);
      flag(c, -0.36, 0.84, 0.95);
    },
    library(c) {
      const { b, m } = c;
      b.masonry(0, 0, 0, 1.8, 0.08, 1.8, m.stone);
      b.paving(0, 0.084, 0.2, 1.7, 1.3, paved(c), 0.22);
      b.at(0, 0.08, 0, 0, () => {
        b.at(-0.24, 0, -0.46, 0, () => hall(c, 1.06, 0.66, 0.66));
        b.at(0.58, 0, -0.4, 0, () => (study ? study(c) : turret(c, 1.05, 0.2)));
        b.at(-0.24, 0, 0.12, 0, () => gallery(c, style, 0.9, 5, 0.38, 0.03));
        monument(c, -0.6, 0.56, 0.62);
        tree(c, 0.62, 0.36, 0.5);
      });
      flag(c, 0.78, 0.82, 1.0);
    },
    archive(c) {
      const { b, m, primary } = c;
      b.masonry(0, 0, -0.04, 1.8, 0.1, 1.64, m.stone);
      b.at(0, 0.1, 0, 0, () => {
        b.at(-0.14, 0, -0.42, 0, () => hall(c, 1.3, 0.64, 0.74));
        b.at(0.72, 0, -0.5, 0, () => house(c, 0.3, 0.5, 0.46));
        // Estantes ao ar livre, sob o alpendre da frente
        b.at(-0.14, 0, 0.12, 0, () => {
          shed(c, 1.2, 0.34, 0.5);
          b.box(0, 0, -0.1, 1.06, 0.05, 0.12, m.trim);
          for (const x of [-0.36, 0, 0.36]) shelves(c, x, 0.05, -0.1, 0.27, 0.32, m.trim);
        });
      });
      monument(c, -0.68, 0.7, 0.56);
      openBook(b, 0.54, 0.7, m.stone, primary);
      flag(c, 0.84, 0.42, 1.05);
    },
    tower(c) {
      const { b, m, age } = c;
      b.masonry(0, 0, 0, 0.84, 0.12, 0.84, m.stone, { inset: 0.02 });
      b.at(0, 0.12, 0, 0, () => {
        turret(c, 1.34, 0.29);
        b.at(0, 0, 0.29, 0, () => b.opening(0, 0, 0, 0.14, 0.28, DARK, m.trim, 0.022));
      });
      if (age === 2) brazier(b, 0.33, 0.12, 0.33, 0.2);
    },
    palace(c) {
      const { b, m } = c;
      b.masonry(0, 0, 0, 3.72, 0.18, 3.72, m.stone, { inset: 0.03 });
      b.paving(0, 0.185, 0, 3.58, 3.58, paved(c), 0.27);
      b.steps(0, 0, 1.84, 0.9, 0.18, 0.18, 4, m.trim);
      b.at(0, 0.18, 0, 0, () => {
        b.at(0, 0, -1.7, 0, () => wall(c, 3.4, 0.5));
        b.at(-1.7, 0, 0, QUARTER, () => wall(c, 3.4, 0.5));
        b.at(1.7, 0, 0, QUARTER, () => wall(c, 3.4, 0.3));
        b.at(0, 0, -0.78, 0, () => royal(c));
        for (const side of [-1, 1]) {
          b.at(side * 1.12, 0, 1.68, 0, () => wall(c, 1.1, 0.3));
          b.at(side * 1.62, 0, 1.62, 0, () => turret(c, 0.62, 0.14));
          b.at(side * 1.02, 0, 0.88, 0, () => court(c, side));
          monument(c, side * 0.46, 0.72, 1.05);
          brazier(b, side * 0.34, 0, 1.18, 0.32);
          flag(c, side * 0.66, 1.62, 1.45);
          tree(c, side * 1.5, 0.36, 0.7);
        }
        b.at(0, 0, 1.58, 0, () => gate(c, 0.84, 0.74));
      });
    },
  };
  return style;
}
