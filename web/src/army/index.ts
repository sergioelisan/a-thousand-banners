// Unidades procedurais: cada civilização tem trajes, armas, montarias, navios e máquinas próprios,
// que evoluem por era. Salve qualquer arquivo desta pasta com o jogo aberto para ver a mudança na hora.

import type * as THREE from "three";
import { tint, type Rgb } from "../lowpoly";
import type { UnitClass } from "../types";
import { DARK, sack, WOOD } from "../architecture/kit";
import { ballista } from "./emblems";
import { Figure } from "./figure";
import type { WeaponName } from "./gear";
import { emperor, general } from "./general";
import { aircraft, ship, siege, supplyWagon, tradeCart } from "./machines";
import { camel, chariot, mount, mule, warElephant } from "./mounts";
import { ARMIES, type Army } from "./nations";
import type { Rig } from "./rig";
import { soldier, type Kit } from "./soldier";

export interface UnitLook {
  unitClass: UnitClass;
  kind: string;
  nation: string;
  /** Era em que a unidade está equipada, de 0 a 3. */
  tier: number;
  primary: Rgb;
  accent: Rgb;
  /** Cidadão na Universidade: em pé com a vareta ou sentado com um livro. */
  study?: "Teaching" | "Learning";
}

/** Tropas de linha: lança, espada, haste longa e mosquete. */
function infantryKit(army: Army, tier: number): Kit {
  const weapons: WeaponName[] = ["spear", army.sword, army.polearm, "musket"];
  return { weapon: weapons[tier], shield: army.shields[tier], back: tier === 3 ? "pack" : undefined };
}

const ARCHER_WEAPONS: WeaponName[] = ["sling", "bow", "crossbow", "musket"];

/** Unidades únicas a pé: mantêm a identidade em qualquer era. */
const ELITE_KITS: Record<string, Kit> = {
  legionary: { weapon: "gladius", shield: "scutum" },
  hoplite: { weapon: "dory", shield: "aspis" },
  immortal: { weapon: "pomegranate", shield: "dipylon", back: "bow" },
  chu_ko_nu: { weapon: "repeater", back: "quiver" },
  berserker: { weapon: "daneaxe" },
  samurai: { weapon: "katana" },
  holkan: { weapon: "atlatl", shield: "chimalli" },
  janissary: { weapon: "bow", back: "quiver" },
  longbowman: { weapon: "longbow", back: "quiver" },
  landsknecht: { weapon: "zweihander" },
  strelets: { weapon: "bow", back: "quiver" },
  andean_slinger: { weapon: "sling", back: "pack" },
  eagle_warrior: { weapon: "macuahuitl", shield: "chimalli" },
  mohawk_warrior: { weapon: "warclub", back: "quiver" },
  harpooner: { weapon: "harpoon" },
  impi: { weapon: "iklwa", shield: "nguni" },
  shotel_warrior: { weapon: "shotel", shield: "round" },
  bhayangkara: { weapon: "kris", shield: "round" },
};

/** Cavaleiros próprios de um povo, com o uniforme `elite` dele. */
const LIGHT_RIDERS: Record<string, (tier: number) => Kit> = {
  numidian: () => ({ weapon: "javelin", shield: "cowhide" }),
  mangudai: (tier) => ({ weapon: tier === 3 ? "musket" : "bow", back: "quiver" }),
  mandekalu: () => ({ weapon: "lance", shield: "round" }),
  gendarme: () => ({ weapon: "lance" }),
  independence_dragoon: (tier) => ({ weapon: tier === 3 ? "sabre" : "lance" }),
  camel_rider: (tier) => ({ weapon: tier === 3 ? "musket" : "lance", shield: "round" }),
};

/** Malha e esqueleto da unidade. `coarse`: versão leve, para a câmera afastada e o celular. */
export function buildUnitMesh(look: UnitLook, coarse = false): { geometry: THREE.BufferGeometry; rig: Rig } {
  const { unitClass, kind } = look;
  const b = new Figure(coarse);
  const army = ARMIES[look.nation] ?? ARMIES.roma;
  const tier = Math.min(3, Math.max(0, look.tier));
  const player = { primary: look.primary, accent: look.accent };
  switch (unitClass) {
    case "Citizen":
      soldier(b, army.citizen[tier], player,
        look.study === "Teaching" ? { weapon: "pointer" }
        : look.study === "Learning" ? { weapon: "book", seated: true }
        : { weapon: "tool", back: "basket" });
      break;
    case "Infantry":
    case "Archer": {
      const elite = ELITE_KITS[kind];
      // O janízaro e o strelets trocam o arco pelo mosquete quando a pólvora chega.
      const gunner = tier === 3 && (kind === "janissary" || kind === "strelets");
      if (elite && army.elite) soldier(b, army.elite, player, gunner ? { weapon: "musket", back: "pack" } : elite);
      else if (unitClass === "Infantry") soldier(b, army.infantry[tier], player, infantryKit(army, tier));
      else soldier(b, army.archer[tier], player, { weapon: ARCHER_WEAPONS[tier], back: tier === 1 || tier === 2 ? "quiver" : "pack" });
      break;
    }
    case "Cavalry": {
      if (kind === "general") {
        general(b, army, look.nation, tier, player);
        break;
      }
      if (kind === "emperor") {
        emperor(b, army, look.nation, tier, player);
        break;
      }
      const rider = army.rider[tier];
      if (kind === "war_chariot") {
        chariot(b, army, tier, player, (x, z, driver) => b.at(x, 0.29, z, 0, () => {
          if (driver) soldier(b, { ...rider, cape: undefined }, player, {});
          else soldier(b, rider, player, { weapon: tier === 3 ? "musket" : "bow", back: "quiver" });
        }, 0.82));
        break;
      }
      if (kind === "war_elephant") {
        warElephant(b, army, tier, player, (x, y, z, driver) => b.at(x, y, z, 0, () => soldier(b, rider, player,
          driver ? { seated: true } : { weapon: tier === 3 ? "musket" : z > 0 ? "lance" : "bow", back: "quiver" }), 0.66));
        break;
      }
      const light = kind in LIGHT_RIDERS ? LIGHT_RIDERS[kind] : null;
      const uniform = light ? army.elite ?? rider : rider;
      const kit: Kit = { seated: true, ...(light ? light(tier) : { weapon: tier === 3 ? "sabre" as const : "lance" as const }) };
      if (kind === "camel_rider") {
        camel(b, tier, player, () => b.at(-0.16, 0.54, 0, 0, () => soldier(b, uniform, player, kit), 0.92));
      } else mount(b, army, tier, player, () => soldier(b, uniform, player, kit), 0.94);
      break;
    }
    case "Siege":
      if (kind === "ballista_elephant") {
        warElephant(b, army, tier, player, (x, y, z, driver) => {
          if (driver) b.at(x, y, z, 0, () => soldier(b, army.rider[tier], player, { seated: true }), 0.62);
          else if (z > 0) b.at(x + 0.06, y, 0, 0, () => ballista(b, WOOD));
          else b.at(x - 0.2, y, 0, 0, () => soldier(b, army.infantry[tier], player, {}), 0.6);
        });
      } else siege(b, army, tier, player, (x, z) => b.at(x, 0, z, 0, () => soldier(b, army.citizen[tier], player, { pushing: true }), 0.9));
      break;
    case "Supply":
      supplyWagon(b, army, tier, player, (x, y) => b.at(x, y, 0, 0, () => soldier(b, army.citizen[tier], player, { seated: true }), 0.8));
      break;
    case "Trade":
      tradeCart(b, army, tier, player, (x, y) => b.at(x, y, 0, 0, () => soldier(b, army.citizen[tier], player, { seated: true }), 0.8));
      break;
    case "Merchant":
      // A pé, com a mula carregada atrás
      b.at(0.24, 0, 0.1, 0, () => soldier(b, army.citizen[tier], player, { back: "basket" }));
      b.at(-0.45, 0, -0.08, 0, () => mule(b, () => {
        b.box(-0.05, 0.7, 0, 0.36, 0.035, 0.26, look.primary);
        for (const side of [-1, 1]) {
          b.box(-0.05, 0.47, side * 0.215, 0.32, 0.22, 0.14, tint(WOOD, 1.3));
          b.box(-0.05, 0.68, side * 0.215, 0.34, 0.025, 0.16, look.accent);
          for (const x of [-0.14, 0.04]) b.box(x, 0.46, side * 0.288, 0.025, 0.24, 0.01, DARK);
        }
        sack(b, -0.1, 0.73, 0, 0.1, look.accent);
        b.beam([0.0, 0.79, -0.13], [0.0, 0.79, 0.13], 0.1, look.primary);
      }), 0.76);
      break;
    case "Naval": ship(b, army, kind === "warship", tier, player); break;
    case "Air": aircraft(b, army, tier, player); break;
  }
  return b.rigged();
}
