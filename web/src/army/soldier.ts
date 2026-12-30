// O corpo comum a toda unidade humana, vestido segundo um uniforme.

import { DARK, GOLD, WOOD } from "../architecture/kit";
import { tint, v3, type Rgb } from "../lowpoly";
import type { Figure, Point, Ring, Skin } from "./figure";
import { HAIR, HATS, LEATHER, LINEN, SHIELDS, WEAPONS, type Colors, type HatName, type ShieldName, type WeaponName } from "./gear";
import { BOW_BONES, H, PERSON_BONES, WORKER_BONES, type Handling, type Person } from "./rig";

export type Armor =
  | "bare" | "tunic" | "robe" | "linen" | "muscle" | "segmented" | "scale" | "lamellar" | "mail" | "plate" | "coat";
/** Uma cor fixa ou uma das cores do jogador. */
export type Cloth = Rgb | "primary" | "accent";

export interface Uniform {
  skin: Rgb;
  armor: Armor;
  /** Cor da couraça, do tecido ou da casaca. */
  body: Cloth;
  /** Mangas e barra da túnica. */
  cloth: Cloth;
  legs: "bare" | "greaves" | "trousers" | "baggy" | "boots";
  legColor: Cloth;
  metal: Rgb;
  hat: HatName;
  beard?: boolean;
  cape?: Cloth;
  /** Comprimento da barra, de 0 (nenhuma) a 1 (até o pé). */
  hem: number;
}

export interface Kit {
  weapon?: WeaponName;
  shield?: ShieldName;
  back?: "quiver" | "basket" | "bow" | "pack";
  seated?: boolean;
  /** Empurra uma máquina, com as duas mãos à frente. */
  pushing?: boolean;
}

const HANDLING: Record<WeaponName, Handling> = {
  spear: "thrust", dory: "thrust", pomegranate: "thrust", iklwa: "thrust", pike: "pole", ji: "pole", halberd: "pole", naginata: "pole",
  gladius: "slash", kopis: "slash", khopesh: "slash", scimitar: "slash", jian: "slash", axe: "slash", macuahuitl: "slash", warclub: "slash",
  shotel: "slash", kris: "slash", sabre: "slash", daneaxe: "cleave", katana: "cleave", zweihander: "cleave",
  bow: "bow", longbow: "bow", crossbow: "gun", repeater: "gun", musket: "gun", sling: "sling",
  javelin: "throw", harpoon: "throw", atlatl: "throw", lance: "lance", tool: "work", book: "read", pointer: "point",
};

const HANDS: Partial<Record<WeaponName, { right: Point; left: Point; held?: "left" }>> = {
  bow: { right: [0.1, 0.55, 0.07], left: [0.3, 0.55, -0.02], held: "left" },
  longbow: { right: [0.1, 0.58, 0.07], left: [0.31, 0.58, -0.02], held: "left" },
  javelin: { right: [0.02, 0.76, 0.2], left: [0.18, 0.48, -0.14] },
  atlatl: { right: [0.0, 0.74, 0.22], left: [0.2, 0.5, -0.14] },
  harpoon: { right: [0.02, 0.76, 0.2], left: [0.18, 0.48, -0.14] },
  zweihander: { right: [0.17, 0.5, 0.08], left: [0.12, 0.4, -0.04] },
  daneaxe: { right: [0.16, 0.5, 0.12], left: [0.15, 0.4, -0.08] },
  katana: { right: [0.17, 0.5, 0.08], left: [0.13, 0.42, -0.04] },
  crossbow: { right: [0.13, 0.5, 0.05], left: [0.26, 0.5, -0.04] },
  repeater: { right: [0.13, 0.48, 0.05], left: [0.27, 0.48, -0.04] },
  musket: { right: [0.13, 0.48, 0.08], left: [0.34, 0.54, 0.02] },
  sling: { right: [0.02, 0.8, 0.24], left: [0.2, 0.5, -0.16] },
  sabre: { right: [0.14, 0.64, 0.24], left: [0.16, 0.46, -0.1] },
  book: { right: [0.2, 0.46, 0.09], left: [0.2, 0.46, -0.09] },
  pointer: { right: [0.2, 0.64, 0.2], left: [0.16, 0.5, -0.2] },
  lance: { right: [0.12, 0.48, 0.2], left: [0.16, 0.46, -0.1] },
};

/** Quanto a parte de cima do corpo sobe em quem está de pé: pernas mais longas do que nos sentados. */
const LIFT = 0.05;
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Braço ou perna numa malha só, que dobra na articulação. `radii`: começo, meio de cima, junta, meio de baixo e fim. */
function limb(b: Figure, [from, joint, to]: [Point, Point, Point], [upper, lower]: [number, number], radii: number[], [top, bottom]: [Rgb, Rgb], sides = 7): void {
  const [r0, r1, r2, r3, r4] = radii;
  const rings: Ring[] = [
    { at: from, r: r0, skin: upper }, { at: mix(from, joint, 0.5), r: r1, skin: upper },
    { at: mix(from, joint, 0.86), r: r2, skin: [upper, lower, 0.2] }, { at: mix(joint, to, 0.14), r: r2, skin: [upper, lower, 0.8] },
    { at: mix(joint, to, 0.42), r: r3, skin: lower }, { at: to, r: r4, skin: lower },
  ];
  b.tube(rings, (row) => (row < 3 ? top : bottom), sides);
}

export function soldier(b: Figure, u: Uniform, player: { primary: Rgb; accent: Rgb }, kit: Kit): Person {
  const c: Colors = { ...player, metal: u.metal };
  const dye = (cloth: Cloth): Rgb => (typeof cloth === "string" ? player[cloth] : cloth);
  const [body, cloth, legs] = [dye(u.body), dye(u.cloth), dye(u.legColor)];
  const seated = Boolean(kit.seated);
  const lift = seated ? 0 : LIFT;
  const up = ([x, y, z]: Point): Point => [x, y + lift, z];
  const hold = (kit.weapon && HANDS[kit.weapon]) ?? { right: [0.17, 0.44, 0.19] as Point, left: [0.17, 0.45, -0.17] as Point };
  const left = kit.shield ? [0.18, 0.46, -0.19] as Point : hold.left;
  const sides = [1, -1];
  const shoulder = sides.map((s) => up([0, 0.6, s * 0.145])) as [Point, Point];
  const hand = [up(hold.right), up(left)] as [Point, Point];
  const elbow = sides.map((s, i): Point => [(shoulder[i][0] + hand[i][0]) / 2 - 0.045, (shoulder[i][1] + hand[i][1]) / 2 - 0.06, (shoulder[i][2] + hand[i][2]) / 2 + s * 0.045]) as [Point, Point];
  const hip = sides.map((s): Point => (seated ? [0, 0.34, s * 0.07] : [0, 0.41, s * 0.062])) as [Point, Point];
  const knee = sides.map((s): Point => (seated ? [0.15, 0.29, s * 0.175] : [0.045, 0.225, s * 0.07])) as [Point, Point];
  const foot = sides.map((s): Point => (seated ? [0.09, 0.07, s * 0.185] : [s * -0.02, 0.045, s * 0.078])) as [Point, Point];
  const archer = kit.weapon === "bow" || kit.weapon === "longbow";
  const worker = kit.weapon === "tool";
  return b.actor(worker ? WORKER_BONES : archer ? BOW_BONES : PERSON_BONES, (placed): Person => ({
    ...placed, type: "person", handling: kit.pushing ? "push" : kit.weapon ? HANDLING[kit.weapon] : "none", seated, shield: Boolean(kit.shield),
    cape: Boolean(u.cape), worker, shoulder, elbow, hand, hip, knee, foot, waist: 0.38 + lift, neck: 0.665 + lift,
  }), () => {
  /** A cintura torce: a barriga fica entre a bacia e o peito. */
  const spine = (p: { y: number }): Skin => [H.PELVIS, H.CHEST, (p.y - lift - 0.36) / 0.13];

  // Pernas: calça, bota ou grevas sobre coxa e panturrilha
  const covered = u.legs === "trousers" || u.legs === "baggy" || u.legs === "boots";
  const baggy = u.legs === "baggy";
  sides.forEach((_, i) => {
    const [thigh, shin, sole] = i ? [H.THIGH_L, H.SHIN_L, H.FOOT_L] : [H.THIGH_R, H.SHIN_R, H.FOOT_R];
    const boots = u.legs === "boots";
    limb(b, [hip[i], knee[i], foot[i]], [thigh, shin], baggy ? [0.07, 0.078, 0.07, 0.066, 0.036] : [0.062, 0.058, 0.044, 0.046, 0.029],
      [covered ? legs : u.skin, boots ? LEATHER : covered ? tint(legs, 0.92) : u.skin]);
    const [k, f] = [knee[i], foot[i]];
    if (u.legs === "greaves") {
      b.tube([{ at: mix(k, f, 0.06), r: 0.05, skin: shin }, { at: mix(k, f, 0.4), r: 0.052, skin: shin }, { at: mix(k, f, 0.92), r: 0.036, skin: shin }], u.metal, 7);
    } else if (boots) b.tube([{ at: mix(k, f, 0.12), r: 0.056, skin: shin }, { at: mix(k, f, 0.3), r: 0.053, skin: shin }], tint(LEATHER, 1.9), 7);
    else if (!covered) for (const t of [0.5, 0.75]) b.tube([{ at: mix(k, f, t), r: 0.043 - t * 0.008, skin: shin }, { at: mix(k, f, t + 0.06), r: 0.043 - t * 0.008, skin: shin }], LEATHER, 6);
    // Pé com calcanhar e bico
    b.tube([
      { at: [f[0] - 0.035, f[1] - 0.012, f[2]], r: [0.03, 0.028], skin: sole }, { at: [f[0] + 0.03, f[1] - 0.012, f[2]], r: [0.032, 0.036], skin: sole },
      { at: [f[0] + 0.095, f[1] - 0.024, f[2]], r: [0.019, 0.031], skin: sole },
    ], LEATHER, 7);
  });

  // Barra da túnica, saiote de tiras ou manto longo: cada lado segue a coxa dele
  const drop = 0.41 - 0.37 * u.hem;
  const strips = ["muscle", "segmented", "linen"].includes(u.armor);
  if (u.hem > 0) {
    const swing = (p: { y: number; z: number }): Skin => [H.PELVIS, p.z > 0 ? H.THIGH_R : H.THIGH_L, Math.min(0.75, Math.abs(p.z) * 9) * Math.min(1, Math.max(0, (0.44 - p.y) * 4))];
    b.on(swing, () => {
      if (seated) return b.loftY([[0.27, 0.15, 0.185], [0.33, 0.14, 0.165], [0.39, 0.106, 0.13]], (_, k) => tint(cloth, k % 2 ? 0.9 : 1.06), 12);
      const wide = 0.125 + 0.05 * u.hem;
      const paint = (row: number, k: number) => (row === 0 ? player.accent : strips && k % 2 ? tint(LEATHER, 2.2) : tint(cloth, k % 2 ? 0.86 : 1.06));
      b.loftY([[drop, wide, wide * 1.12], [drop + 0.03, wide * 0.98, wide * 1.1], [(drop + 0.46) / 2, wide * 0.9, wide * 1.04], [0.43, 0.108, 0.13]], paint, 14);
    });
  }

  b.on(spine, () => b.at(0, lift, 0, 0, () => {
  // Tronco: seções comuns, com o desenho da couraça por cima
  const chest: [number, number, number][] = [[0.35, 0.108, 0.13], [0.45, 0.1, 0.122], [0.57, 0.12, 0.152], [0.64, 0.1, 0.14], [0.675, 0.05, 0.06]];
  const plates = (rows: number, paint: (row: number, side: number) => Rgb, sides = 12) => {
    // Fileiras que se sobrepõem como telhas: cada uma abre um pouco na borda de baixo
    const step = 0.3 / rows;
    for (let r = 0; r < rows; r++) {
      const y = 0.35 + r * step;
      const swell = 0.112 + 0.012 * Math.sin((r / rows) * Math.PI);
      b.loftY([[y, swell + 0.012, swell * 1.24 + 0.012], [y + step + 0.004, swell, swell * 1.22]], (_, k) => paint(r, k), sides);
    }
    b.loftY([[0.64, 0.105, 0.14], [0.675, 0.05, 0.06]], paint(rows, 0), 10);
  };
  switch (u.armor) {
    case "segmented":
      plates(6, (r) => tint(u.metal, r % 2 ? 0.78 : 1.15), 10);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.tube([-0.075, 0, 0.075].map((x) => ({ at: [x, 0.665 - i * 0.032, s * (0.115 + i * 0.026)] as Point, r: [x ? 0.02 : 0.026, x ? 0.034 : 0.042] as [number, number] })), tint(u.metal, i % 2 ? 0.8 : 1.2), 7);
      b.box(0.125, 0.4, 0, 0.02, 0.2, 0.025, GOLD);
      break;
    case "scale":
      plates(6, (r, k) => tint(u.metal, (r + k) % 2 ? 0.68 : 1.15));
      break;
    case "lamellar":
      plates(5, (r, k) => (r % 2 ? tint(body, k % 2 ? 0.9 : 1.15) : tint(u.metal, k % 2 ? 0.6 : 1)), 14);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.tube([-0.06, 0, 0.06].map((x) => ({ at: [x, 0.625 - i * 0.052, s * (0.172 + i * 0.01)] as Point, r: [0.03, x ? 0.018 : 0.03] as [number, number] })), i % 2 ? body : tint(u.metal, 0.85), 7);
      break;
    case "mail":
      plates(7, (r, k) => tint(u.metal, (r * 3 + k) % 2 ? 0.5 : 0.8), 14);
      // Sobreveste nas cores da nação
      b.box(0.115, 0.34, 0, 0.04, 0.3, 0.15, body);
      b.box(-0.115, 0.34, 0, 0.04, 0.3, 0.15, body);
      b.box(0.134, 0.47, 0, 0.012, 0.08, 0.08, player.accent);
      break;
    case "plate":
      b.loftY([[0.35, 0.13, 0.15], [0.42, 0.105, 0.125], [0.55, 0.14, 0.155], [0.64, 0.1, 0.14], [0.675, 0.05, 0.06]], tint(u.metal, 1.15), 10);
      b.beam([0.12, 0.62, -0.1], [0.12, 0.4, 0.1], 0.035, body);
      for (const s of [-1, 1]) b.addFacetedCrown(v3(0, 0.62, s * 0.16), 0.085, 0.065, 0, tint(u.metal, 1.3));
      break;
    case "muscle":
      b.loftY(chest, u.metal, 10);
      for (const s of [-1, 1]) {
        b.box(0.095, 0.53, s * 0.052, 0.05, 0.075, 0.085, tint(u.metal, 1.25));
        for (const y of [0.42, 0.475]) b.box(0.09, y, s * 0.032, 0.035, 0.04, 0.05, tint(u.metal, 1.12));
        b.box(0, 0.625, s * 0.1, 0.18, 0.04, 0.06, tint(u.metal, 0.85));
      }
      break;
    case "linen":
      b.loftY(chest, (row) => (row === 0 ? body : row === 1 ? LINEN : tint(LINEN, 1.08)), 10);
      b.loftY([[0.45, 0.108, 0.13], [0.49, 0.112, 0.138]], (_, k) => (k % 2 ? GOLD : body), 14);
      for (const s of [-1, 1]) b.beam([-0.09, 0.64, s * 0.085], [0.12, 0.58, s * 0.07], 0.05, body);
      break;
    case "coat":
      b.loftY([[0.22, 0.165, 0.18], [0.38, 0.115, 0.135], [0.57, 0.12, 0.152], [0.64, 0.1, 0.14], [0.675, 0.05, 0.06]], (row, k) => tint(body, row === 0 && k % 2 ? 0.86 : 1), 10);
      b.box(0.118, 0.28, 0, 0.03, 0.34, 0.055, player.accent);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box(0.124, 0.42 + i * 0.05, s * 0.042, 0.025, 0.016, 0.016, GOLD);
      for (const s of [-1, 1]) b.beam([0.115, 0.62, s * 0.1], [0.125, 0.39, s * -0.1], 0.032, LINEN);
      break;
    case "bare":
      b.loftY(chest, u.skin, 10);
      for (const s of [-1, 1]) b.box(0.09, 0.54, s * 0.05, 0.045, 0.06, 0.08, tint(u.skin, 1.12));
      // Colar largo em faixas
      b.loftY([[0.6, 0.128, 0.158], [0.635, 0.112, 0.142], [0.67, 0.07, 0.085]], (row, k) => (row ? player.primary : k % 2 ? GOLD : player.accent), 12);
      break;
    case "robe":
      b.loftY(chest, (_, k) => (k % 2 ? body : tint(body, 0.82)), 12);
      b.beam([0.115, 0.63, -0.09], [0.12, 0.39, 0.1], 0.045, player.accent);
      for (const [y, z] of [[0.45, -0.06], [0.52, 0.06], [0.58, -0.02]]) b.box(0.122, y, z, 0.02, 0.035, 0.035, GOLD);
      break;
    default:
      b.loftY(chest, body, 10);
      b.box(0.09, 0.6, 0, 0.04, 0.05, 0.07, u.skin);
  }
  // Cinto
  b.loftY([[0.375, 0.122, 0.146], [0.41, 0.12, 0.144]], LEATHER, 10);
  b.box(0.124, 0.37, 0, 0.022, 0.045, 0.05, GOLD);


  }));

  if (u.cape) {
    // Capa em dobras, presa nos ombros
    const cape = dye(u.cape);
    const long = seated ? 0.4 : 0.52;
    b.cloth(5, 6, (t, s): Point => [-0.1 - 0.02 * Math.cos(s * 9) * t - 0.1 * t - 0.05 * (1 - Math.abs(s)), 0.66 + lift - long * t, s * (0.115 + 0.075 * t)],
      (row, k) => (row === 4 ? player.accent : tint(cape, k % 2 ? 0.82 : 1.1)), (t): Skin => [H.CHEST, H.CAPE, t]);
    b.on(H.CHEST, () => { for (const s of sides) b.beam([-0.09, 0.66 + lift, s * 0.11], [0.09, 0.64 + lift, s * 0.05], 0.045, cape); });
  }

  // Cabeça: maxilar, nariz, orelhas, sobrancelhas e olhos
  b.on((p): Skin => [H.CHEST, H.HEAD, (p.y - lift - 0.65) / 0.05], () => b.cylinder(0, 0.64 + lift, 0, 0.044, 0.08, tint(u.skin, 0.92), 7));
  b.on(H.HEAD, () => b.at(0, 0.695 + lift, 0, 0, () => {
    b.loftY([[-0.004, 0.035, 0.036, 0.034], [0.022, 0.062, 0.058, 0.022], [0.06, 0.086, 0.08, 0.008], [0.11, 0.096, 0.09], [0.155, 0.09, 0.086], [0.19, 0.06, 0.06], [0.205, 0.012, 0.012]], u.skin, 11);
    b.tube([{ at: [0.092, 0.112, 0], r: 0.009 }, { at: [0.112, 0.074, 0], r: 0.016 }], tint(u.skin, 1.1), 5);
    b.box(0.077, 0.036, 0, 0.02, 0.008, 0.042, tint(u.skin, 0.55));
    for (const s of sides) {
      b.box(0.089, 0.1, s * 0.037, 0.012, 0.015, 0.022, LINEN);
      b.box(0.094, 0.1, s * 0.036, 0.009, 0.015, 0.012, DARK);
      b.beam([0.095, 0.124, s * 0.018], [0.082, 0.126, s * 0.058], 0.012, HAIR);
      b.box(-0.005, 0.07, s * 0.092, 0.03, 0.045, 0.014, tint(u.skin, 0.92));
    }
    if (u.beard) b.loftY([[-0.065, 0.018, 0.02, 0.07], [-0.02, 0.043, 0.05, 0.05], [0.025, 0.06, 0.07, 0.035], [0.055, 0.05, 0.079, 0.026]], (row, k) => tint(HAIR, (row + k) % 2 ? 1.8 : 2.8), 9);
    HATS[u.hat](b, c);
  }, 0.86));

  // Braços e o que eles seguram
  const sleeve = u.armor === "bare" ? u.skin : u.armor === "coat" ? body : cloth;
  const long = u.armor === "coat" || u.armor === "robe" || u.armor === "lamellar" || u.armor === "mail" || u.armor === "plate";
  sides.forEach((s, i) => {
    const [arm, fore, palm] = i ? [H.ARM_L, H.FORE_L, H.HAND_L] : [H.ARM_R, H.FORE_R, H.HAND_R];
    limb(b, [shoulder[i], elbow[i], hand[i]], [arm, fore], long ? [0.05, 0.047, 0.041, 0.04, 0.034] : [0.05, 0.047, 0.034, 0.036, 0.024],
      [sleeve, long ? tint(sleeve, 0.9) : u.skin]);
    // Punho da manga ou braçadeira
    const cuff = [mix(elbow[i], hand[i], 0.62), mix(elbow[i], hand[i], 0.84)];
    b.tube(cuff.map((at) => ({ at, r: long ? 0.041 : 0.036, skin: fore })), long ? player.accent : u.armor === "bare" ? GOLD : LEATHER, 6);
    if (!long && u.armor !== "bare") b.tube([{ at: mix(shoulder[i], elbow[i], 0.55), r: 0.054, skin: arm }, { at: mix(shoulder[i], elbow[i], 0.7), r: 0.055, skin: arm }], player.accent, 7);
    // Mão fechada, com o polegar
    const [x, y, z] = hand[i];
    b.tube([{ at: [x - 0.028, y, z], r: 0.026, skin: palm }, { at: [x + 0.012, y - 0.004, z], r: 0.034, skin: palm }, { at: [x + 0.034, y - 0.012, z], r: 0.024, skin: palm }], u.skin, 6);
    b.tube([{ at: [x - 0.006, y + 0.02, z - s * 0.018], r: 0.012, skin: palm }, { at: [x + 0.026, y + 0.024, z - s * 0.012], r: 0.01, skin: palm }], tint(u.skin, 1.08), 4);
  });
  if (worker) workTools(b, hand[0], c);
  else if (kit.weapon) {
    const inLeft = "held" in hold && hold.held === "left";
    const [x, y, z] = hand[inLeft ? 1 : 0];
    b.on(inLeft ? H.HAND_L : H.HAND_R, () => b.at(x, y, z, 0, () => WEAPONS[kit.weapon!](b, c)));
  }
  if (kit.shield) b.on(H.HAND_L, () => b.at(0.225, 0.46 + lift, -0.2, 0, () => SHIELDS[kit.shield!](b, c)));

  b.on(H.CHEST, () => b.at(0, lift, 0, 0, () => {
  switch (kit.back) {
    case "quiver":
      b.beam([-0.15, 0.36, -0.05], [-0.17, 0.64, 0.07], 0.085, tint(LEATHER, 1.8));
      b.beam([-0.165, 0.58, 0.045], [-0.168, 0.61, 0.058], 0.096, player.accent);
      for (const [dx, dz] of [[-0.02, 0], [0.02, 0.02], [0, -0.025]]) {
        b.beam([-0.17 + dx, 0.62, 0.07 + dz], [-0.175 + dx, 0.74, 0.11 + dz], 0.013, tint(WOOD, 2));
        b.box(-0.175 + dx, 0.71, 0.11 + dz, 0.034, 0.06, 0.012, player.primary);
      }
      break;
    case "basket":
      b.at(-0.19, 0.38, 0, 0, () => {
        b.loftY([[0, 0.07, 0.085], [0.12, 0.085, 0.105], [0.23, 0.09, 0.115]], (row, k) => tint([0.46, 0.29, 0.11], (row + k) % 2 ? 0.75 : 1.2), 9);
        b.loftY([[0.215, 0.096, 0.121], [0.245, 0.096, 0.121]], player.accent, 9);
      });
      for (const s of [-1, 1]) b.beam([-0.12, 0.63, s * 0.09], [0.1, 0.58, s * 0.09], 0.028, LEATHER);
      break;
    case "bow":
      // Arco de reserva, com a corda atravessada no peito
      b.tube([[-0.13, 0.26, -0.13], [-0.17, 0.34, -0.1], [-0.19, 0.5, 0], [-0.17, 0.66, 0.1], [-0.13, 0.76, 0.14]].map((at) => ({ at: at as Point, r: 0.014 })), tint(WOOD, 1.6), 5);
      b.beam([-0.13, 0.26, -0.13], [-0.13, 0.76, 0.14], 0.01, LINEN);
      break;
    case "pack":
      b.box(-0.17, 0.42, 0, 0.1, 0.17, 0.2, LEATHER);
      b.beam([-0.17, 0.62, -0.12], [-0.17, 0.62, 0.12], 0.075, player.accent);
      break;
  }
  }));
  });
}

/** Machado, picareta, martelo e enxada na mão, e a tora e o minério no ombro: aparece um de cada vez. */
function workTools(b: Figure, [x, y, z]: Point, c: Colors): void {
  const handle = tint(WOOD, 1.6);
  b.on(H.AXE, () => b.at(x, y, z, 0, () => {
    b.beam([0, -0.2, 0], [0.0, 0.32, 0], 0.03, handle);
    b.beam([-0.04, 0.29, 0], [0.05, 0.29, 0], 0.05, c.metal);
    b.slab([[0.03, 0.25], [0.12, 0.2], [0.135, 0.29], [0.12, 0.38], [0.03, 0.33]], 0, 0, 0.01, 0.02, tint(c.metal, 1.4));
  }));
  b.on(H.PICK, () => b.at(x, y, z, 0, () => {
    b.beam([0, -0.2, 0], [0, 0.36, 0], 0.03, handle);
    b.blade([[0, 0.35, 0], [0.12, 0.335, 0], [0.22, 0.27, 0]], 0.036, tint(c.metal, 1.3));
    b.blade([[0, 0.35, 0], [-0.1, 0.335, 0], [-0.18, 0.28, 0]], 0.036, tint(c.metal, 1.1));
  }));
  b.on(H.HAMMER, () => b.at(x, y, z, 0, () => {
    b.beam([0, -0.08, 0], [0, 0.22, 0], 0.028, handle);
    b.beam([-0.06, 0.22, 0], [0.09, 0.22, 0], 0.07, tint(c.metal, 1.2));
  }));
  b.on(H.HOE, () => b.at(x, y, z, 0, () => {
    b.beam([0, -0.3, 0], [0, 0.44, 0], 0.026, handle);
    b.beam([0, 0.43, 0], [0.07, 0.41, 0], 0.03, c.metal);
    b.box(0.1, 0.355, 0, 0.02, 0.075, 0.11, tint(c.metal, 1.3));
  }));
  b.on(H.LOG, () => {
    const at = (t: number): Point => [-0.28 + t * 0.62, 0.755, 0.13];
    b.tube([{ at: at(0), r: 0.06 }, { at: at(0.5), r: 0.066 }, { at: at(1), r: 0.06 }], (_, k) => tint([0.24, 0.13, 0.06], k % 2 ? 0.8 : 1.2), 8);
    for (const t of [-0.045, 1.045]) b.tube([{ at: at(t), r: 0.045 }, { at: at(t + 0.012), r: 0.045 }], [0.62, 0.42, 0.2], 8);
    b.beam([0.12, 0.79, 0.13], [0.16, 0.87, 0.17], 0.026, [0.24, 0.13, 0.06]);
  });
  b.on(H.ORE, () => {
    b.loftY([[0.42, 0.075, 0.1, 0.24], [0.56, 0.1, 0.135, 0.24]], (row, k) => tint([0.46, 0.29, 0.11], (row + k) % 2 ? 0.75 : 1.2), 10);
    for (const [px, pz, r] of [[0.2, -0.05, 0.065], [0.28, 0.05, 0.06], [0.2, 0.06, 0.055], [0.29, -0.05, 0.05]]) b.addFacetedCrown(v3(px, 0.58, pz), r, r, px * 9, [0.2, 0.075, 0.045]);
  });
}
