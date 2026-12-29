// Guarda-roupa de cada civilização: tropas de linha, atiradores, cavaleiros e cidadãos por era.

import { BRONZE, GOLD } from "../architecture/kit";
import { tint, type Rgb } from "../lowpoly";
import type { Crest } from "./emblems";
import { LEATHER, LINEN, RED, STEEL, type ShieldName, type WeaponName } from "./gear";
import type { Uniform } from "./soldier";

type Ages<T> = [T, T, T, T];
type Prow = "ram" | "eye" | "lotus" | "lion" | "dragon" | Crest;

export interface Army {
  infantry: Ages<Uniform>;
  archer: Ages<Uniform>;
  rider: Ages<Uniform>;
  citizen: Ages<Uniform>;
  /** O que o General usa por cima do uniforme de cavaleiro. */
  general: Partial<Uniform>[];
  /** Uniforme da unidade única; os carros e elefantes usam os de `rider`. */
  elite?: Uniform;
  shields: [ShieldName, ShieldName, ShieldName];
  /** Arma corpo a corpo da Era Clássica e haste da Idade Média. */
  sword: WeaponName;
  polearm: WeaponName;
  horse: Rgb;
  barding: "saddle" | "pelt" | "plumes" | "scale" | "tassels";
  /** O que os cavaleiros montam, se não for cavalo. */
  mount?: "sled";
  prow: Prow;
  hull: Rgb;
  sail: "square" | "lateen" | "battened";
}

const BRONZE_BRIGHT: Rgb = [0.66, 0.4, 0.12];
const NAVY: Rgb = [0.05, 0.08, 0.16];
const WHITE: Rgb = [0.82, 0.79, 0.72];
const BLACK_IRON: Rgb = [0.13, 0.12, 0.12];
const BUCKSKIN: Rgb = [0.56, 0.38, 0.2];
const FURS: Rgb = [0.5, 0.37, 0.22];
const BATIK: Rgb = [0.3, 0.15, 0.07];
/** Placas de osso ou marfim das couraças do Ártico. */
const BONE: Rgb = [0.8, 0.76, 0.66];
/** Ripas de madeira das armaduras iroquesas. */
const SLATS: Rgb = [0.5, 0.33, 0.16];

const uniform = (skin: Rgb, base: Partial<Uniform>) => (over: Partial<Uniform>): Uniform => ({
  skin, armor: "tunic", body: "primary", cloth: "primary", legs: "bare", legColor: LINEN, metal: BRONZE_BRIGHT, hat: "none",
  hem: 0.4, ...base, ...over,
});

const rome = uniform([0.62, 0.36, 0.22], {});
const greece = uniform([0.6, 0.34, 0.2], {});
const egypt = uniform([0.4, 0.2, 0.1], { cloth: LINEN });
const persia = uniform([0.5, 0.28, 0.16], { beard: true, legs: "trousers", legColor: "accent" });
const china = uniform([0.68, 0.42, 0.25], { legs: "trousers", legColor: NAVY });
const norse = uniform([0.68, 0.44, 0.32], { beard: true, legs: "trousers", legColor: [0.24, 0.16, 0.09] });
const punic = uniform([0.5, 0.28, 0.16], {});
const hindu = uniform([0.34, 0.18, 0.09], { legs: "baggy", legColor: LINEN });
const nippon = uniform([0.68, 0.44, 0.28], { legs: "baggy", legColor: NAVY });
const mongol = uniform([0.62, 0.38, 0.22], { legs: "boots", legColor: [0.24, 0.13, 0.06] });
const maya = uniform([0.46, 0.25, 0.13], { cloth: LINEN });
const mande = uniform([0.16, 0.08, 0.045], { legs: "baggy", legColor: LINEN });
const turk = uniform([0.58, 0.34, 0.21], { legs: "baggy", legColor: "accent" });
const english = uniform([0.68, 0.45, 0.33], { legs: "trousers", legColor: [0.3, 0.24, 0.17] });
const angkor = uniform([0.42, 0.23, 0.12], {});
const frank = uniform([0.68, 0.45, 0.33], { legs: "trousers", legColor: [0.24, 0.2, 0.18] });
const german = uniform([0.68, 0.46, 0.34], { legs: "trousers", legColor: [0.28, 0.2, 0.12] });
const slav = uniform([0.68, 0.46, 0.34], { beard: true, legs: "boots", legColor: "accent" });
const brazilian = uniform([0.42, 0.24, 0.14], { legs: "trousers", legColor: WHITE });
const andean = uniform([0.48, 0.27, 0.15], { hem: 0.45 });
const mexica = uniform([0.46, 0.25, 0.13], { cloth: LINEN });
const mohawk = uniform([0.52, 0.3, 0.18], { body: BUCKSKIN, cloth: BUCKSKIN, legs: "trousers", legColor: BUCKSKIN });
const inuk = uniform([0.58, 0.36, 0.23], { armor: "robe", body: FURS, cloth: FURS, legs: "boots", legColor: [0.36, 0.26, 0.16], hem: 0.35 });
const nguni = uniform([0.17, 0.085, 0.05], { cloth: [0.6, 0.38, 0.14] });
const habesha = uniform([0.25, 0.13, 0.07], { body: WHITE, cloth: WHITE, legs: "baggy", legColor: WHITE });
const arab = uniform([0.48, 0.28, 0.16], { beard: true, legs: "baggy", legColor: LINEN });
const javanese = uniform([0.46, 0.26, 0.14], {});

export const ARMIES: Record<string, Army> = {
  roma: {
    infantry: [
      rome({ armor: "muscle", hat: "montefortino", legs: "greaves" }),
      rome({ armor: "mail", metal: STEEL, hat: "galea", hem: 0.45 }),
      rome({ armor: "plate", metal: STEEL, hat: "bascinet", legs: "trousers", legColor: "accent", hem: 0.25 }),
      rome({ armor: "plate", metal: STEEL, hat: "morion", legs: "baggy", legColor: "primary", hem: 0 }),
    ],
    archer: [
      rome({ body: WHITE, cloth: WHITE, hat: "hair", hem: 0.4 }),
      rome({ armor: "tunic", hat: "pilos", metal: BRONZE_BRIGHT }),
      rome({ armor: "mail", metal: STEEL, hat: "bascinet", legs: "trousers", legColor: "primary", hem: 0.3 }),
      rome({ armor: "coat", hat: "morion", metal: STEEL, legs: "boots", legColor: WHITE, hem: 0 }),
    ],
    rider: [
      rome({ armor: "muscle", hat: "montefortino", cape: "primary" }),
      rome({ armor: "scale", metal: STEEL, hat: "galea", cape: "primary" }),
      rome({ armor: "plate", metal: STEEL, hat: "bascinet", legs: "trousers", legColor: STEEL, cape: "accent" }),
      rome({ armor: "plate", metal: STEEL, hat: "morion", legs: "boots", legColor: "primary", cape: "primary" }),
    ],
    citizen: [
      rome({ body: "primary", hat: "hair" }), rome({ body: "primary", hat: "petasos" }),
      rome({ hat: "petasos", legs: "trousers", legColor: [0.24, 0.15, 0.08] }),
      rome({ hat: "petasos", legs: "boots", legColor: [0.24, 0.15, 0.08], cloth: LINEN }),
    ],
    elite: rome({ armor: "segmented", metal: STEEL, hat: "galea", cape: "primary", hem: 0.45 }),
    shields: ["round", "scutum", "kite"], sword: "gladius", polearm: "halberd",
    general: [{ armor: "muscle", hat: "centurion" }, { armor: "muscle", hat: "centurion" }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.3, 0.14, 0.06], barding: "saddle", prow: "ram", hull: [0.26, 0.11, 0.05], sail: "square",
  },
  grecia: {
    infantry: [
      greece({ armor: "linen", body: "primary", hat: "pilos", hem: 0.35 }),
      greece({ armor: "linen", hat: "corinthian", legs: "greaves", hem: 0.4 }),
      greece({ armor: "lamellar", metal: STEEL, hat: "kranos", legs: "boots", legColor: "primary", hem: 0.5, beard: true }),
      greece({ armor: "tunic", body: "primary", cloth: WHITE, hat: "fez", legs: "trousers", legColor: WHITE, hem: 0.55 }),
    ],
    archer: [
      greece({ body: WHITE, cloth: WHITE, hat: "petasos" }),
      greece({ armor: "linen", hat: "felt" }),
      greece({ armor: "scale", metal: STEEL, hat: "kranos", legs: "boots", legColor: "primary", hem: 0.45 }),
      greece({ body: "primary", cloth: WHITE, hat: "fez", legs: "trousers", legColor: WHITE, hem: 0.5 }),
    ],
    rider: [
      greece({ armor: "tunic", hat: "petasos", cape: "primary" }),
      greece({ armor: "muscle", hat: "corinthian", cape: "primary" }),
      greece({ armor: "lamellar", metal: STEEL, hat: "kranos", legs: "trousers", legColor: STEEL, cape: "primary", beard: true }),
      greece({ armor: "coat", hat: "fez", legs: "boots", legColor: WHITE, cape: "accent" }),
    ],
    citizen: [
      greece({ body: "primary", cloth: "primary", hat: "petasos" }), greece({ body: "primary", hat: "petasos", hem: 0.5 }),
      greece({ hat: "petasos", hem: 0.55, beard: true }), greece({ cloth: WHITE, hat: "petasos", legs: "baggy", legColor: "primary", hem: 0 }),
    ],
    elite: greece({ armor: "muscle", hat: "corinthian", legs: "greaves", cape: "primary", hem: 0.4 }),
    shields: ["round", "aspis", "kite"], sword: "kopis", polearm: "pike",
    general: [{ armor: "muscle", metal: BRONZE_BRIGHT }, { metal: GOLD }, { metal: GOLD }, { cape: "primary" }],
    horse: [0.5, 0.44, 0.36], barding: "pelt", prow: "eye", hull: [0.24, 0.12, 0.05], sail: "square",
  },
  egito: {
    infantry: [
      egypt({ armor: "bare", hat: "wig", hem: 0.35 }),
      egypt({ armor: "scale", metal: BRONZE, hat: "nemes", hem: 0.45 }),
      egypt({ armor: "mail", metal: STEEL, hat: "mamluk", legs: "baggy", legColor: LINEN, hem: 0.4, cloth: "primary", beard: true }),
      egypt({ armor: "coat", hat: "tarboosh", legs: "baggy", legColor: LINEN, hem: 0, beard: true }),
    ],
    archer: [
      egypt({ armor: "bare", hat: "headcloth", hem: 0.3 }),
      egypt({ armor: "bare", hat: "nemes", hem: 0.45 }),
      egypt({ armor: "robe", hat: "mamluk", metal: STEEL, legs: "baggy", cloth: "primary", hem: 0.5, beard: true }),
      egypt({ armor: "tunic", hat: "tarboosh", legs: "baggy", legColor: "accent", hem: 0.2, beard: true }),
    ],
    rider: [
      egypt({ armor: "bare", hat: "wig" }),
      egypt({ armor: "scale", metal: GOLD, hat: "khepresh", cape: "accent" }),
      egypt({ armor: "mail", metal: STEEL, hat: "mamluk", legs: "baggy", legColor: "accent", cloth: "primary", cape: "primary", beard: true }),
      egypt({ armor: "coat", hat: "tarboosh", legs: "baggy", legColor: LINEN, cape: "accent", beard: true }),
    ],
    citizen: [
      egypt({ armor: "bare", hat: "headcloth", hem: 0.35 }), egypt({ armor: "bare", hat: "headcloth", hem: 0.5 }),
      egypt({ body: "primary", cloth: "primary", hat: "headcloth", hem: 0.8 }), egypt({ body: "primary", cloth: "primary", hat: "tarboosh", hem: 0.85 }),
    ],
    shields: ["cowhide", "cowhide", "round"], sword: "khopesh", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "nemes" }, { cape: "primary" }, { metal: GOLD }, { cape: "primary" }],
    horse: [0.38, 0.2, 0.09], barding: "plumes", prow: "lotus", hull: [0.42, 0.27, 0.1], sail: "lateen",
  },
  persia: {
    infantry: [
      persia({ armor: "tunic", hat: "assyrian", hem: 0.5 }),
      persia({ armor: "scale", metal: BRONZE, hat: "assyrian", hem: 0.6 }),
      persia({ armor: "mail", metal: STEEL, hat: "kulahKhud", legs: "boots", hem: 0.5 }),
      persia({ armor: "robe", hat: "qizilbash", legs: "boots", hem: 0.6 }),
    ],
    archer: [
      persia({ armor: "tunic", hat: "headcloth", hem: 0.45 }),
      persia({ armor: "robe", hat: "felt", hem: 0.65 }),
      persia({ armor: "scale", metal: STEEL, hat: "kulahKhud", legs: "boots", hem: 0.45 }),
      persia({ armor: "coat", hat: "qizilbash", legs: "boots", hem: 0 }),
    ],
    rider: [
      persia({ armor: "tunic", hat: "felt" }),
      persia({ armor: "scale", metal: BRONZE, hat: "assyrian", cape: "primary" }),
      persia({ armor: "scale", metal: STEEL, hat: "kulahKhud", legColor: STEEL, cape: "primary" }),
      persia({ armor: "plate", metal: STEEL, hat: "qizilbash", legs: "boots", cape: "primary" }),
    ],
    citizen: [
      persia({ hat: "headcloth", hem: 0.5 }), persia({ hat: "felt", hem: 0.55 }),
      persia({ armor: "robe", hat: "headcloth", hem: 0.7 }), persia({ armor: "robe", hat: "qizilbash", hem: 0.7 }),
    ],
    elite: persia({ armor: "robe", hat: "tiara", hem: 0.85, cloth: "primary", metal: GOLD }),
    shields: ["round", "wicker", "round"], sword: "scimitar", polearm: "pike",
    general: [{ armor: "scale", metal: GOLD, hat: "tiara" }, { metal: GOLD, hat: "tiara" }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.09, 0.06, 0.05], barding: "scale", prow: "lion", hull: [0.2, 0.1, 0.05], sail: "lateen",
  },
  china: {
    infantry: [
      china({ armor: "tunic", hat: "topknot", hem: 0.45 }),
      china({ armor: "lamellar", metal: BLACK_IRON, hat: "han", hem: 0.5 }),
      china({ armor: "lamellar", metal: STEEL, hat: "ming", legs: "boots", legColor: "primary", hem: 0.6 }),
      china({ armor: "coat", hat: "qing", legs: "boots", hem: 0 }),
    ],
    archer: [
      china({ armor: "tunic", body: LINEN, hat: "topknot", hem: 0.4 }),
      china({ armor: "robe", hat: "topknot", hem: 0.55 }),
      china({ armor: "scale", metal: BLACK_IRON, hat: "ming", hem: 0.5 }),
      china({ armor: "coat", hat: "qing", legs: "boots", hem: 0 }),
    ],
    rider: [
      china({ armor: "tunic", hat: "topknot", cape: "accent" }),
      china({ armor: "lamellar", metal: BLACK_IRON, hat: "han", cape: "primary" }),
      china({ armor: "lamellar", metal: STEEL, hat: "ming", legs: "boots", cape: RED }),
      china({ armor: "coat", hat: "qing", legs: "boots", cape: "accent" }),
    ],
    citizen: [
      china({ hat: "bamboo", hem: 0.3 }), china({ hat: "bamboo", hem: 0.4 }),
      china({ hat: "bamboo", hem: 0.45, cloth: "primary" }), china({ hat: "bamboo", legs: "boots", hem: 0.4 }),
    ],
    elite: china({ armor: "lamellar", metal: BLACK_IRON, hat: "han", hem: 0.5, cape: "accent" }),
    shields: ["round", "tiger", "round"], sword: "jian", polearm: "ji",
    general: [{ armor: "lamellar", metal: GOLD, hat: "han", cape: "primary" }, { metal: GOLD, cape: RED }, { metal: GOLD, cape: "primary" }, { cape: "primary" }],
    horse: [0.34, 0.2, 0.12], barding: "tassels", prow: "dragon", hull: [0.3, 0.08, 0.04], sail: "battened",
  },
  vikings: {
    infantry: [
      norse({ armor: "tunic", hat: "hair", hem: 0.4 }),
      norse({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.35 }),
      norse({ armor: "mail", metal: STEEL, hat: "kettle", hem: 0.45, cape: "accent" }),
      norse({ armor: "coat", hat: "tricorne", legs: "boots", legColor: WHITE, hem: 0, beard: false }),
    ],
    archer: [
      norse({ body: LINEN, hat: "hair", hem: 0.35 }),
      norse({ armor: "tunic", hat: "hood", hem: 0.4 }),
      norse({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.3 }),
      norse({ armor: "coat", hat: "tricorne", legs: "boots", hem: 0 }),
    ],
    rider: [
      norse({ armor: "tunic", hat: "hair", cape: [0.24, 0.17, 0.12] }),
      norse({ armor: "mail", metal: STEEL, hat: "spangenhelm", cape: "primary" }),
      norse({ armor: "plate", metal: STEEL, hat: "spangenhelm", legColor: STEEL, cape: "accent" }),
      norse({ armor: "plate", metal: STEEL, hat: "tricorne", legs: "boots", cape: "primary" }),
    ],
    citizen: [norse({ hat: "hair" }), norse({ hat: "hood" }), norse({ hat: "hood", hem: 0.5 }), norse({ hat: "petasos", legs: "boots", hem: 0.4 })],
    elite: norse({ armor: "bare", hat: "wolf", hem: 0.3, cloth: [0.24, 0.17, 0.12], cape: [0.2, 0.16, 0.13] }),
    shields: ["planks", "planks", "kite"], sword: "axe", polearm: "daneaxe",
    general: [{ armor: "mail", hat: "spangenhelm", metal: GOLD }, { metal: GOLD }, { metal: GOLD, cape: "primary" }, { metal: GOLD }],
    horse: [0.56, 0.42, 0.24], barding: "saddle", prow: "raven", hull: [0.24, 0.13, 0.06], sail: "square",
  },
  cartago: {
    infantry: [
      punic({ armor: "linen", hat: "pilos", hem: 0.35 }),
      punic({ armor: "linen", hat: "phrygian", legs: "greaves", hem: 0.4 }),
      punic({ armor: "mail", metal: STEEL, hat: "phrygian", legs: "boots", hem: 0.45, beard: true }),
      punic({ armor: "coat", hat: "tarboosh", legs: "baggy", legColor: LINEN, hem: 0, beard: true }),
    ],
    archer: [
      punic({ body: WHITE, cloth: WHITE, hat: "headcloth", hem: 0.4 }),
      punic({ armor: "tunic", hat: "pilos", hem: 0.4 }),
      punic({ armor: "scale", metal: STEEL, hat: "phrygian", hem: 0.45 }),
      punic({ armor: "robe", hat: "tarboosh", legs: "baggy", hem: 0.3, beard: true }),
    ],
    rider: [
      punic({ armor: "tunic", hat: "hair", cape: "primary" }),
      punic({ armor: "muscle", hat: "phrygian", cape: "primary" }),
      punic({ armor: "mail", metal: STEEL, hat: "phrygian", legs: "boots", cape: "primary", beard: true }),
      punic({ armor: "plate", metal: STEEL, hat: "tarboosh", legs: "boots", cape: "accent", beard: true }),
    ],
    citizen: [
      punic({ hat: "headcloth" }), punic({ hat: "headcloth", hem: 0.6, beard: true }),
      punic({ armor: "robe", hat: "headcloth", hem: 0.75, beard: true }), punic({ armor: "robe", hat: "tarboosh", hem: 0.75, beard: true }),
    ],
    elite: uniform([0.24, 0.12, 0.06], { hat: "hair", hem: 0.3 })({ body: LINEN, cloth: LINEN, cape: [0.6, 0.36, 0.1] }),
    shields: ["round", "aspis", "round"], sword: "kopis", polearm: "pike",
    general: [{ armor: "muscle", hat: "phrygian" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.44, 0.32, 0.2], barding: "pelt", prow: "tanit", hull: [0.26, 0.08, 0.08], sail: "square",
  },
  india: {
    infantry: [
      hindu({ armor: "bare", hat: "turban", hem: 0.4, cloth: LINEN }),
      hindu({ armor: "linen", hat: "turban", hem: 0.4 }),
      hindu({ armor: "mail", metal: STEEL, hat: "kulahKhud", hem: 0.45, beard: true }),
      hindu({ armor: "coat", hat: "turban", hem: 0, beard: true }),
    ],
    archer: [
      hindu({ armor: "bare", hat: "headcloth", hem: 0.35, cloth: LINEN }),
      hindu({ armor: "tunic", hat: "turban", hem: 0.5 }),
      hindu({ armor: "scale", metal: STEEL, hat: "turban", hem: 0.45, beard: true }),
      hindu({ armor: "robe", hat: "turban", hem: 0.45, beard: true }),
    ],
    rider: [
      hindu({ armor: "tunic", hat: "turban", cape: "accent" }),
      hindu({ armor: "scale", metal: BRONZE, hat: "turban", cape: "primary" }),
      hindu({ armor: "mail", metal: STEEL, hat: "kulahKhud", cape: "primary", beard: true }),
      hindu({ armor: "plate", metal: STEEL, hat: "turban", cape: "accent", beard: true }),
    ],
    citizen: [
      hindu({ armor: "bare", hat: "headcloth", hem: 0.3, cloth: LINEN }), hindu({ body: LINEN, cloth: LINEN, hat: "turban", hem: 0.5 }),
      hindu({ body: LINEN, cloth: LINEN, hat: "turban", hem: 0.55 }), hindu({ armor: "robe", hat: "turban", hem: 0.6 }),
    ],
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.68, 0.6, 0.5], barding: "plumes", prow: "wheel", hull: [0.34, 0.16, 0.06], sail: "lateen",
  },
  japao: {
    infantry: [
      nippon({ armor: "tunic", hat: "topknot", hem: 0.35 }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "jingasa", hem: 0.3 }),
      nippon({ armor: "lamellar", metal: STEEL, hat: "kabuto", hem: 0.35 }),
      nippon({ armor: "coat", hat: "jingasa", hem: 0 }),
    ],
    archer: [
      nippon({ armor: "tunic", body: LINEN, hat: "topknot", hem: 0.4 }),
      nippon({ armor: "robe", hat: "topknot", hem: 0.45 }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "jingasa", hem: 0.3 }),
      nippon({ armor: "robe", hat: "jingasa", hem: 0.3 }),
    ],
    rider: [
      nippon({ armor: "tunic", hat: "topknot", cape: "accent" }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "kabuto" }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "kabuto", cape: "accent" }),
      nippon({ armor: "plate", metal: BLACK_IRON, hat: "kabuto", cape: "primary" }),
    ],
    citizen: [
      nippon({ hat: "bamboo", hem: 0.3 }), nippon({ hat: "bamboo", hem: 0.45 }),
      nippon({ armor: "robe", hat: "bamboo", hem: 0.5 }), nippon({ armor: "robe", hat: "bamboo", legColor: "accent", hem: 0.5 }),
    ],
    elite: nippon({ armor: "lamellar", metal: BLACK_IRON, body: "accent", cloth: "primary", hat: "kabuto", hem: 0.4 }),
    shields: ["round", "wicker", "round"], sword: "katana", polearm: "naginata",
    general: [{ armor: "lamellar", metal: GOLD, hat: "kabuto" }, { metal: GOLD, cape: "accent" }, { metal: GOLD }, { metal: GOLD, cape: "accent" }],
    horse: [0.16, 0.1, 0.07], barding: "tassels", prow: "mon", hull: [0.2, 0.09, 0.05], sail: "battened",
  },
  mongolia: {
    infantry: [
      mongol({ armor: "tunic", hat: "malgai", hem: 0.55 }),
      mongol({ armor: "lamellar", metal: LEATHER, hat: "mongolHelm", hem: 0.5 }),
      mongol({ armor: "lamellar", metal: STEEL, hat: "mongolHelm", hem: 0.55, beard: true }),
      mongol({ armor: "coat", hat: "malgai", hem: 0 }),
    ],
    archer: [
      mongol({ armor: "tunic", hat: "malgai", hem: 0.5 }),
      mongol({ armor: "robe", hat: "malgai", hem: 0.55 }),
      mongol({ armor: "scale", metal: LEATHER, hat: "mongolHelm", hem: 0.5 }),
      mongol({ armor: "coat", hat: "malgai", hem: 0 }),
    ],
    rider: [
      mongol({ armor: "tunic", hat: "malgai" }),
      mongol({ armor: "lamellar", metal: LEATHER, hat: "mongolHelm", cape: "primary" }),
      mongol({ armor: "lamellar", metal: STEEL, hat: "mongolHelm", cape: "primary", beard: true }),
      mongol({ armor: "plate", metal: STEEL, hat: "mongolHelm", cape: "accent" }),
    ],
    citizen: [
      mongol({ hat: "malgai", hem: 0.5 }), mongol({ armor: "robe", hat: "malgai", hem: 0.6 }),
      mongol({ armor: "robe", hat: "malgai", hem: 0.65 }), mongol({ armor: "robe", hat: "malgai", hem: 0.7 }),
    ],
    elite: mongol({ armor: "lamellar", metal: LEATHER, hat: "malgai", hem: 0.5 }),
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "halberd",
    general: [{ armor: "lamellar", metal: GOLD, hat: "mongolHelm", cape: "primary" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.4, 0.24, 0.11], barding: "tassels", prow: "tamga", hull: [0.26, 0.13, 0.06], sail: "battened",
  },
  maias: {
    infantry: [
      maya({ armor: "bare", hat: "featherband", hem: 0.3 }),
      maya({ armor: "linen", hat: "featherband", hem: 0.35 }),
      maya({ armor: "scale", metal: [0.05, 0.4, 0.27], hat: "jaguar", hem: 0.35 }),
      maya({ armor: "linen", hat: "jaguar", legs: "trousers", legColor: "primary", hem: 0.3 }),
    ],
    archer: [
      maya({ armor: "bare", hat: "hair", hem: 0.3 }),
      maya({ armor: "bare", hat: "featherband", hem: 0.35 }),
      maya({ armor: "linen", hat: "featherband", hem: 0.35 }),
      maya({ armor: "tunic", hat: "featherband", legs: "trousers", legColor: LINEN, hem: 0.3 }),
    ],
    rider: [
      maya({ armor: "bare", hat: "featherband", cape: "accent" }),
      maya({ armor: "linen", hat: "jaguar", cape: "primary" }),
      maya({ armor: "scale", metal: [0.05, 0.4, 0.27], hat: "jaguar", cape: "primary" }),
      maya({ armor: "linen", hat: "jaguar", legs: "trousers", legColor: "primary", cape: "accent" }),
    ],
    citizen: [
      maya({ armor: "bare", hat: "hair", hem: 0.3 }), maya({ armor: "bare", hat: "petasos", hem: 0.4 }),
      maya({ body: LINEN, hat: "petasos", hem: 0.5 }), maya({ body: LINEN, hat: "petasos", legs: "trousers", hem: 0.4 }),
    ],
    elite: maya({ armor: "linen", hat: "jaguar", cape: [0.64, 0.38, 0.1], hem: 0.35 }),
    shields: ["chimalli", "chimalli", "chimalli"], sword: "macuahuitl", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "jaguar" }, { armor: "scale", metal: GOLD }, { metal: GOLD }, { armor: "scale", metal: GOLD }],
    horse: [0.46, 0.26, 0.12], barding: "plumes", prow: "glyph", hull: [0.3, 0.17, 0.07], sail: "square",
  },
  mali: {
    infantry: [
      mande({ armor: "bare", hat: "kufi", hem: 0.35, cloth: LINEN }),
      mande({ armor: "tunic", hat: "kufi", hem: 0.5 }),
      mande({ armor: "linen", hat: "quilted", hem: 0.5 }),
      mande({ armor: "robe", hat: "turban", hem: 0.5 }),
    ],
    archer: [
      mande({ armor: "bare", hat: "headcloth", hem: 0.3, cloth: LINEN }),
      mande({ armor: "tunic", body: LINEN, cloth: LINEN, hat: "kufi", hem: 0.5 }),
      mande({ armor: "robe", hat: "turban", hem: 0.55 }),
      mande({ armor: "robe", hat: "turban", hem: 0.5 }),
    ],
    rider: [
      mande({ armor: "tunic", hat: "kufi", cape: "accent" }),
      mande({ armor: "linen", hat: "quilted", cape: "primary" }),
      mande({ armor: "mail", metal: STEEL, hat: "quilted", cape: "accent" }),
      mande({ armor: "robe", hat: "turban", cape: "primary" }),
    ],
    citizen: [
      mande({ armor: "bare", hat: "headcloth", hem: 0.35, cloth: LINEN }), mande({ body: LINEN, cloth: LINEN, hat: "kufi", hem: 0.7 }),
      mande({ armor: "robe", hat: "kufi", hem: 0.8 }), mande({ armor: "robe", body: LINEN, cloth: LINEN, hat: "turban", hem: 0.85 }),
    ],
    elite: mande({ armor: "mail", metal: GOLD, hat: "quilted", cape: "accent" }),
    shields: ["cowhide", "cowhide", "round"], sword: "scimitar", polearm: "pike",
    general: [{ armor: "linen", hat: "quilted" }, { armor: "mail", metal: GOLD }, { metal: GOLD }, { armor: "mail", metal: GOLD, hat: "quilted" }],
    horse: [0.3, 0.15, 0.07], barding: "tassels", prow: "sun", hull: [0.34, 0.2, 0.08], sail: "square",
  },
  otomanos: {
    infantry: [
      turk({ armor: "tunic", hat: "felt", hem: 0.5 }),
      turk({ armor: "robe", hat: "turban", hem: 0.5, beard: true }),
      turk({ armor: "mail", metal: STEEL, hat: "chichak", hem: 0.45, beard: true }),
      turk({ armor: "coat", hat: "fez", hem: 0 }),
    ],
    archer: [
      turk({ armor: "tunic", body: LINEN, hat: "felt", hem: 0.45 }),
      turk({ armor: "robe", hat: "turban", hem: 0.55, beard: true }),
      turk({ armor: "scale", metal: STEEL, hat: "chichak", hem: 0.45, beard: true }),
      turk({ armor: "coat", hat: "fez", hem: 0 }),
    ],
    rider: [
      turk({ armor: "tunic", hat: "felt", cape: "primary" }),
      turk({ armor: "mail", metal: STEEL, hat: "chichak", cape: "primary", beard: true }),
      turk({ armor: "plate", metal: STEEL, hat: "chichak", cape: "accent", beard: true }),
      turk({ armor: "coat", hat: "turban", cape: [0.6, 0.34, 0.1], beard: true }),
    ],
    citizen: [
      turk({ hat: "felt", hem: 0.4 }), turk({ hat: "turban", hem: 0.5, beard: true }),
      turk({ armor: "robe", hat: "turban", hem: 0.65, beard: true }), turk({ armor: "robe", hat: "fez", hem: 0.6 }),
    ],
    elite: turk({ armor: "robe", hat: "bork", body: "primary", cloth: "primary", hem: 0.6 }),
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "chichak" }, { metal: GOLD }, { metal: GOLD }, { armor: "plate", metal: GOLD, hat: "chichak" }],
    horse: [0.5, 0.47, 0.44], barding: "scale", prow: "crescent", hull: [0.28, 0.13, 0.05], sail: "lateen",
  },
  inglaterra: {
    infantry: [
      english({ armor: "tunic", hat: "hair", hem: 0.4, beard: true }),
      english({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.45 }),
      english({ armor: "plate", metal: STEEL, hat: "kettle", legColor: STEEL, hem: 0.25 }),
      english({ armor: "coat", hat: "tricorne", legs: "boots", legColor: WHITE, hem: 0 }),
    ],
    archer: [
      english({ body: LINEN, hat: "hood", hem: 0.35 }),
      english({ armor: "tunic", hat: "hood", hem: 0.4 }),
      english({ armor: "linen", hat: "kettle", hem: 0.35 }),
      english({ armor: "coat", hat: "tricorne", legs: "boots", hem: 0 }),
    ],
    rider: [
      english({ armor: "tunic", hat: "hair", cape: "primary" }),
      english({ armor: "mail", metal: STEEL, hat: "spangenhelm", cape: "primary" }),
      english({ armor: "plate", metal: STEEL, hat: "bascinet", legColor: STEEL, cape: "accent" }),
      english({ armor: "plate", metal: STEEL, hat: "tricorne", legs: "boots", cape: "primary" }),
    ],
    citizen: [
      english({ hat: "hair", hem: 0.4 }), english({ hat: "hood", hem: 0.45 }),
      english({ hat: "hood", hem: 0.5 }), english({ hat: "petasos", legs: "boots", hem: 0.35, cloth: LINEN }),
    ],
    elite: english({ armor: "linen", hat: "hood", hem: 0.4 }),
    shields: ["round", "kite", "heater"], sword: "gladius", polearm: "halberd",
    general: [{ armor: "mail", metal: GOLD, hat: "spangenhelm" }, { metal: GOLD }, { metal: GOLD, cape: "primary" }, { metal: GOLD }],
    horse: [0.24, 0.13, 0.07], barding: "saddle", prow: "cross", hull: [0.3, 0.16, 0.07], sail: "square",
  },
  khmer: {
    infantry: [
      angkor({ armor: "bare", hat: "topcloth", hem: 0.3, cloth: "primary" }),
      angkor({ armor: "scale", metal: BRONZE, hat: "topcloth", hem: 0.35 }),
      angkor({ armor: "scale", metal: STEEL, hat: "lotushelm", hem: 0.4 }),
      angkor({ armor: "tunic", hat: "lotushelm", legs: "baggy", legColor: "accent", hem: 0.25 }),
    ],
    archer: [
      angkor({ armor: "bare", hat: "hair", hem: 0.3, cloth: LINEN }),
      angkor({ armor: "bare", hat: "topcloth", hem: 0.35, cloth: "primary" }),
      angkor({ armor: "tunic", hat: "topcloth", hem: 0.35 }),
      angkor({ armor: "tunic", hat: "topcloth", legs: "baggy", legColor: LINEN, hem: 0.2 }),
    ],
    rider: [
      angkor({ armor: "bare", hat: "topcloth", cape: "primary" }),
      angkor({ armor: "scale", metal: BRONZE, hat: "lotushelm", cape: "primary" }),
      angkor({ armor: "scale", metal: STEEL, hat: "lotushelm", cape: "accent" }),
      angkor({ armor: "scale", metal: GOLD, hat: "lotushelm", legs: "baggy", legColor: "accent", cape: "primary" }),
    ],
    citizen: [
      angkor({ armor: "bare", hat: "hair", hem: 0.3, cloth: LINEN }), angkor({ armor: "bare", hat: "bamboo", hem: 0.35, cloth: "primary" }),
      angkor({ hat: "bamboo", hem: 0.45 }), angkor({ hat: "bamboo", legs: "baggy", legColor: LINEN, hem: 0.3 }),
    ],
    shields: ["round", "wicker", "round"], sword: "scimitar", polearm: "naginata",
    general: [{ armor: "scale", metal: GOLD, hat: "lotushelm" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.36, 0.22, 0.13], barding: "plumes", prow: "naga", hull: [0.32, 0.15, 0.06], sail: "square",
  },
  franca: {
    infantry: [
      frank({ armor: "tunic", hat: "hair", hem: 0.4 }),
      frank({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.45 }),
      frank({ armor: "plate", metal: STEEL, hat: "kettle", legColor: STEEL, hem: 0.25 }),
      frank({ armor: "coat", hat: "tricorne", legs: "boots", legColor: WHITE, hem: 0 }),
    ],
    archer: [
      frank({ body: LINEN, hat: "hood", hem: 0.35 }),
      frank({ armor: "tunic", hat: "hood", hem: 0.4 }),
      frank({ armor: "linen", hat: "kettle", hem: 0.35 }),
      frank({ armor: "coat", hat: "tricorne", legs: "boots", legColor: "accent", hem: 0 }),
    ],
    rider: [
      frank({ armor: "tunic", hat: "hair", cape: "primary" }),
      frank({ armor: "mail", metal: STEEL, hat: "spangenhelm", cape: "primary" }),
      frank({ armor: "plate", metal: STEEL, hat: "bascinet", legColor: STEEL, cape: "primary" }),
      frank({ armor: "plate", metal: STEEL, hat: "tricorne", legs: "boots", cape: "accent" }),
    ],
    citizen: [
      frank({ hat: "hair", hem: 0.4 }), frank({ hat: "hood", hem: 0.45 }),
      frank({ hat: "hood", hem: 0.5, cloth: LINEN }), frank({ hat: "petasos", legs: "baggy", legColor: LINEN, hem: 0.2, cloth: WHITE }),
    ],
    elite: frank({ armor: "plate", metal: tint(STEEL, 1.5), hat: "bascinet", legColor: STEEL, cape: "primary" }),
    shields: ["round", "kite", "heater"], sword: "gladius", polearm: "halberd",
    general: [{ armor: "mail", metal: GOLD, hat: "spangenhelm" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD, cape: "primary" }],
    horse: [0.42, 0.36, 0.32], barding: "plumes", prow: "lily", hull: [0.3, 0.17, 0.08], sail: "square",
  },
  germanicos: {
    infantry: [
      german({ armor: "bare", hat: "hair", hem: 0.2, cloth: LEATHER, beard: true }),
      german({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.4, beard: true }),
      german({ armor: "plate", metal: STEEL, hat: "kettle", legs: "baggy", legColor: "accent", hem: 0.2 }),
      german({ armor: "coat", hat: "pickelhaube", metal: GOLD, legs: "boots", legColor: [0.3, 0.32, 0.34], hem: 0 }),
    ],
    archer: [
      german({ body: LINEN, hat: "hair", hem: 0.35 }),
      german({ armor: "tunic", hat: "hood", hem: 0.4 }),
      german({ armor: "mail", metal: STEEL, hat: "kettle", hem: 0.35 }),
      german({ armor: "coat", hat: "pickelhaube", metal: GOLD, legs: "boots", hem: 0 }),
    ],
    rider: [
      german({ armor: "tunic", hat: "hair", cape: LEATHER, beard: true }),
      german({ armor: "mail", metal: STEEL, hat: "spangenhelm", cape: "primary" }),
      german({ armor: "plate", metal: STEEL, hat: "bascinet", legColor: STEEL, cape: "accent" }),
      german({ armor: "plate", metal: STEEL, hat: "pickelhaube", legs: "boots", cape: "primary" }),
    ],
    citizen: [
      german({ hat: "hair", hem: 0.4, beard: true }), german({ hat: "hood", hem: 0.45, cloth: LINEN }),
      german({ hat: "barett", hem: 0.4, cloth: LINEN }), german({ hat: "petasos", legs: "boots", hem: 0.3, cloth: LINEN }),
    ],
    elite: german({ armor: "plate", metal: STEEL, hat: "barett", cloth: "accent", legs: "baggy", legColor: "accent", hem: 0, beard: true }),
    shields: ["planks", "round", "heater"], sword: "gladius", polearm: "pike",
    general: [{ armor: "mail", metal: GOLD, hat: "spangenhelm" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD, cape: "accent" }],
    horse: [0.12, 0.09, 0.08], barding: "saddle", prow: "eagle", hull: [0.22, 0.13, 0.07], sail: "square",
  },
  russia: {
    infantry: [
      slav({ armor: "tunic", hat: "furhat", hem: 0.45 }),
      slav({ armor: "mail", metal: STEEL, hat: "shishak", hem: 0.45 }),
      slav({ armor: "lamellar", metal: STEEL, hat: "shishak", hem: 0.5, cape: "accent" }),
      slav({ armor: "coat", hat: "tricorne", legColor: WHITE, hem: 0, beard: false }),
    ],
    archer: [
      slav({ body: LINEN, hat: "furhat", hem: 0.45 }),
      slav({ armor: "robe", hat: "furhat", hem: 0.55 }),
      slav({ armor: "scale", metal: STEEL, hat: "shishak", hem: 0.5 }),
      slav({ armor: "coat", hat: "furhat", hem: 0 }),
    ],
    rider: [
      slav({ armor: "tunic", hat: "furhat", cape: "accent" }),
      slav({ armor: "mail", metal: STEEL, hat: "shishak", cape: "primary" }),
      slav({ armor: "lamellar", metal: STEEL, hat: "shishak", cape: "primary" }),
      slav({ armor: "coat", hat: "furhat", cape: [0.2, 0.16, 0.13] }),
    ],
    citizen: [
      slav({ body: LINEN, hat: "hair", hem: 0.5 }), slav({ hat: "furhat", hem: 0.5 }),
      slav({ armor: "robe", hat: "furhat", hem: 0.6 }), slav({ armor: "robe", hat: "furhat", hem: 0.55, cloth: LINEN }),
    ],
    elite: slav({ armor: "robe", hat: "kolpak", hem: 0.75, body: "primary", cloth: "primary" }),
    shields: ["round", "kite", "kite"], sword: "gladius", polearm: "halberd",
    general: [{ armor: "mail", metal: GOLD, hat: "shishak" }, { metal: GOLD }, { metal: GOLD }, { armor: "coat", metal: GOLD, cape: "primary" }],
    horse: [0.3, 0.19, 0.12], barding: "tassels", prow: "rider", hull: [0.3, 0.19, 0.1], sail: "square",
  },
  brasil: {
    infantry: [
      brazilian({ body: LINEN, cloth: LINEN, hat: "petasos", hem: 0.2, legs: "bare" }),
      brazilian({ armor: "linen", hat: "petasos", hem: 0.3 }),
      brazilian({ armor: "plate", metal: STEEL, hat: "morion", legs: "baggy", legColor: "primary", hem: 0 }),
      brazilian({ armor: "coat", hat: "tricorne", legs: "boots", legColor: WHITE, hem: 0 }),
    ],
    archer: [
      brazilian({ body: LINEN, cloth: LINEN, hat: "headcloth", hem: 0.2 }),
      brazilian({ armor: "tunic", hat: "petasos", hem: 0.25 }),
      brazilian({ armor: "linen", hat: "morion", metal: STEEL, hem: 0.25 }),
      brazilian({ armor: "coat", hat: "petasos", hem: 0 }),
    ],
    rider: [
      brazilian({ body: LINEN, hat: "petasos", cape: "primary" }),
      brazilian({ armor: "linen", hat: "petasos", cape: "primary" }),
      brazilian({ armor: "plate", metal: STEEL, hat: "morion", legs: "boots", cape: "primary" }),
      brazilian({ armor: "coat", hat: "tricorne", legs: "boots", cape: "accent" }),
    ],
    citizen: [
      brazilian({ body: LINEN, cloth: LINEN, hat: "petasos", hem: 0.15 }), brazilian({ hat: "petasos", hem: 0.2, cloth: LINEN }),
      brazilian({ body: WHITE, cloth: WHITE, hat: "petasos", legColor: "primary", hem: 0.15 }), brazilian({ hat: "petasos", hem: 0, cloth: WHITE, legs: "boots", legColor: LINEN }),
    ],
    elite: brazilian({ armor: "coat", body: WHITE, cloth: WHITE, hat: "dragoon", legs: "boots", legColor: WHITE, cape: "primary", hem: 0 }),
    shields: ["round", "round", "heater"], sword: "gladius", polearm: "halberd",
    general: [{ armor: "linen" }, { armor: "muscle", metal: GOLD }, { metal: GOLD }, { hat: "dragoon", cape: "primary" }],
    horse: [0.44, 0.24, 0.11], barding: "saddle", prow: "lozenge", hull: [0.34, 0.2, 0.09], sail: "square",
  },
  incas: {
    infantry: [
      andean({ armor: "tunic", hat: "llautu", hem: 0.4 }),
      andean({ armor: "linen", hat: "umachina", metal: BRONZE, hem: 0.45 }),
      andean({ armor: "scale", metal: BRONZE, hat: "umachina", hem: 0.45, cape: "accent" }),
      andean({ armor: "linen", hat: "umachina", metal: STEEL, legs: "trousers", legColor: "primary", hem: 0.4, cape: "primary" }),
    ],
    archer: [
      andean({ body: LINEN, cloth: LINEN, hat: "llautu", hem: 0.4 }),
      andean({ armor: "tunic", hat: "llautu", hem: 0.45 }),
      andean({ armor: "linen", hat: "umachina", metal: BRONZE, hem: 0.45 }),
      andean({ armor: "tunic", hat: "umachina", metal: STEEL, legs: "trousers", legColor: LINEN, hem: 0.4 }),
    ],
    rider: [
      andean({ armor: "tunic", hat: "llautu", cape: "accent" }),
      andean({ armor: "linen", hat: "umachina", metal: BRONZE, cape: "primary" }),
      andean({ armor: "scale", metal: BRONZE, hat: "umachina", cape: "accent" }),
      andean({ armor: "linen", hat: "umachina", metal: STEEL, legs: "trousers", legColor: "primary", cape: "primary" }),
    ],
    citizen: [
      andean({ body: LINEN, hat: "llautu", hem: 0.45 }), andean({ hat: "llautu", hem: 0.5, cape: "accent" }),
      andean({ armor: "robe", hat: "llautu", hem: 0.55 }), andean({ armor: "robe", hat: "felt", hem: 0.5, legs: "trousers", legColor: LINEN }),
    ],
    elite: andean({ armor: "linen", hat: "umachina", metal: BRONZE, hem: 0.45, cape: "accent" }),
    shields: ["pullqanqa", "pullqanqa", "pullqanqa"], sword: "axe", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "umachina" }, { armor: "scale", metal: GOLD }, { metal: GOLD }, { armor: "scale", metal: GOLD }],
    horse: [0.54, 0.42, 0.28], barding: "tassels", prow: "chakana", hull: [0.62, 0.46, 0.18], sail: "square",
  },
  astecas: {
    infantry: [
      mexica({ armor: "bare", hat: "temillotl", hem: 0.3 }),
      mexica({ armor: "linen", hat: "temillotl", hem: 0.35 }),
      mexica({ armor: "linen", hat: "jaguar", hem: 0.35, cape: "accent" }),
      mexica({ armor: "linen", hat: "featherband", legs: "trousers", legColor: "primary", hem: 0.3 }),
    ],
    archer: [
      mexica({ armor: "bare", hat: "hair", hem: 0.3 }),
      mexica({ armor: "bare", hat: "temillotl", hem: 0.35, cape: "primary" }),
      mexica({ armor: "linen", hat: "featherband", hem: 0.35 }),
      mexica({ armor: "tunic", hat: "featherband", legs: "trousers", legColor: LINEN, hem: 0.3 }),
    ],
    rider: [
      mexica({ armor: "bare", hat: "temillotl", cape: "primary" }),
      mexica({ armor: "linen", hat: "jaguar", cape: "accent" }),
      mexica({ armor: "scale", metal: GOLD, hat: "jaguar", cape: "primary" }),
      mexica({ armor: "linen", hat: "eaglehelm", legs: "trousers", legColor: "primary", cape: "accent" }),
    ],
    citizen: [
      mexica({ armor: "bare", hat: "hair", hem: 0.3 }), mexica({ body: LINEN, hat: "hair", hem: 0.4, cape: "primary" }),
      mexica({ body: LINEN, hat: "petasos", hem: 0.45 }), mexica({ body: LINEN, hat: "petasos", legs: "trousers", hem: 0.35 }),
    ],
    elite: mexica({ armor: "scale", metal: [0.42, 0.26, 0.13], body: "primary", hat: "eaglehelm", hem: 0.3, cape: [0.36, 0.21, 0.1] }),
    shields: ["chimalli", "chimalli", "chimalli"], sword: "macuahuitl", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "jaguar" }, { armor: "scale", metal: GOLD, hat: "eaglehelm" }, { hat: "eaglehelm" }, { armor: "scale", metal: GOLD }],
    horse: [0.36, 0.19, 0.09], barding: "plumes", prow: "sunstone", hull: [0.36, 0.21, 0.09], sail: "square",
  },
  iroqueses: {
    infantry: [
      mohawk({ armor: "bare", hat: "roach", hem: 0.25 }),
      mohawk({ armor: "lamellar", metal: SLATS, body: SLATS, hat: "roach", hem: 0.3 }),
      mohawk({ armor: "lamellar", metal: SLATS, body: "primary", hat: "gustoweh", hem: 0.3 }),
      mohawk({ armor: "tunic", body: "primary", cloth: WHITE, hat: "gustoweh", hem: 0.4 }),
    ],
    archer: [
      mohawk({ armor: "bare", hat: "hair", hem: 0.25 }),
      mohawk({ armor: "tunic", hat: "roach", hem: 0.35 }),
      mohawk({ armor: "tunic", hat: "gustoweh", hem: 0.4, cape: "primary" }),
      mohawk({ armor: "tunic", body: WHITE, cloth: WHITE, hat: "roach", hem: 0.45 }),
    ],
    rider: [
      mohawk({ armor: "bare", hat: "roach" }),
      mohawk({ armor: "tunic", hat: "gustoweh", cape: "primary" }),
      mohawk({ armor: "lamellar", metal: SLATS, body: "primary", hat: "gustoweh", cape: "primary" }),
      mohawk({ armor: "tunic", body: "primary", cloth: WHITE, hat: "gustoweh", cape: "accent" }),
    ],
    citizen: [
      mohawk({ hat: "hair", hem: 0.4 }), mohawk({ hat: "hair", hem: 0.5, cape: "primary" }),
      mohawk({ hat: "gustoweh", hem: 0.5 }), mohawk({ body: "primary", cloth: WHITE, hat: "hair", hem: 0.55 }),
    ],
    elite: mohawk({ armor: "bare", hat: "roach", hem: 0.3, cloth: "primary", cape: BUCKSKIN }),
    shields: ["round", "round", "round"], sword: "axe", polearm: "pike",
    general: [{ hat: "gustoweh", cape: "primary" }, { armor: "robe", body: "primary" }, { metal: GOLD }, { cape: "primary" }],
    horse: [0.5, 0.36, 0.22], barding: "tassels", prow: "pine", hull: [0.6, 0.44, 0.27], sail: "square",
  },
  inuites: {
    infantry: [
      inuk({ hat: "parka" }),
      inuk({ armor: "lamellar", metal: BONE, body: FURS, hat: "parka", hem: 0.4 }),
      inuk({ armor: "lamellar", metal: BONE, body: "primary", hat: "goggles", hem: 0.4 }),
      inuk({ armor: "coat", body: "primary", hat: "parka", hem: 0 }),
    ],
    archer: [
      inuk({ hat: "parka", body: [0.62, 0.52, 0.38] }),
      inuk({ hat: "goggles" }),
      inuk({ armor: "scale", metal: BONE, hat: "parka", hem: 0.4 }),
      inuk({ armor: "coat", body: FURS, hat: "goggles", hem: 0 }),
    ],
    rider: [
      inuk({ hat: "parka" }),
      inuk({ hat: "goggles", cape: "primary" }),
      inuk({ armor: "lamellar", metal: BONE, body: "primary", hat: "goggles" }),
      inuk({ body: "primary", hat: "goggles", cape: FURS }),
    ],
    citizen: [
      inuk({ hat: "parka" }), inuk({ hat: "parka", body: [0.6, 0.5, 0.36], hem: 0.45 }),
      inuk({ hat: "goggles", hem: 0.45 }), inuk({ hat: "parka", body: "primary", cloth: "primary", hem: 0.3 }),
    ],
    elite: inuk({ armor: "lamellar", metal: BONE, body: "primary", cloth: FURS, hat: "goggles", hem: 0.35 }),
    shields: ["round", "round", "round"], sword: "javelin", polearm: "pike",
    general: [{ armor: "lamellar", metal: BONE, body: "primary" }, { armor: "lamellar", metal: BONE, body: "primary" }, { metal: GOLD }, { cape: "accent" }],
    horse: [0.4, 0.34, 0.3], barding: "saddle", mount: "sled", prow: "ulu", hull: [0.6, 0.48, 0.31], sail: "square",
  },
  bantu: {
    infantry: [
      nguni({ armor: "bare", hat: "hair", hem: 0.25 }),
      nguni({ armor: "bare", hat: "umqhele", hem: 0.3 }),
      nguni({ armor: "linen", hat: "umqhele", hem: 0.3, cloth: "primary" }),
      nguni({ armor: "tunic", hat: "umqhele", hem: 0.3, legs: "greaves", metal: LINEN }),
    ],
    archer: [
      nguni({ armor: "bare", hat: "headcloth", hem: 0.3, cloth: LINEN }),
      nguni({ armor: "bare", hat: "isicoco", hem: 0.3 }),
      nguni({ armor: "bare", hat: "umqhele", hem: 0.35, cape: "primary" }),
      nguni({ armor: "tunic", hat: "isicoco", hem: 0.35, cloth: LINEN }),
    ],
    rider: [
      nguni({ armor: "bare", hat: "isicoco" }),
      nguni({ armor: "bare", hat: "umqhele", cape: "primary" }),
      nguni({ armor: "linen", hat: "umqhele", cape: [0.7, 0.46, 0.14] }),
      nguni({ armor: "tunic", hat: "umqhele", legs: "trousers", legColor: LINEN, cape: "accent" }),
    ],
    citizen: [
      nguni({ armor: "bare", hat: "hair", hem: 0.3 }), nguni({ armor: "bare", hat: "isicoco", hem: 0.4, cloth: "primary" }),
      nguni({ hat: "headcloth", hem: 0.6, cloth: "primary" }), nguni({ hat: "headcloth", hem: 0.65, cloth: "primary", cape: "accent" }),
    ],
    elite: nguni({ armor: "bare", hat: "umqhele", hem: 0.3, legs: "greaves", metal: LINEN }),
    shields: ["nguni", "nguni", "nguni"], sword: "axe", polearm: "pike",
    general: [{ cape: [0.7, 0.46, 0.14], hat: "umqhele" }, { cape: [0.7, 0.46, 0.14] }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.34, 0.2, 0.1], barding: "pelt", prow: "shield", hull: [0.3, 0.17, 0.07], sail: "square",
  },
  etiopia: {
    infantry: [
      habesha({ hat: "hair", hem: 0.45 }),
      habesha({ armor: "linen", hat: "shash", hem: 0.45 }),
      habesha({ armor: "mail", metal: STEEL, hat: "shash", hem: 0.45, cape: "accent", body: "primary" }),
      habesha({ armor: "robe", body: "primary", hat: "lionmane", hem: 0.45 }),
    ],
    archer: [
      habesha({ armor: "bare", hat: "hair", hem: 0.35 }),
      habesha({ hat: "shash", hem: 0.5 }),
      habesha({ armor: "robe", hat: "shash", hem: 0.55, body: "primary" }),
      habesha({ armor: "tunic", hat: "shash", hem: 0.45, cape: "primary" }),
    ],
    rider: [
      habesha({ hat: "shash", cape: "primary" }),
      habesha({ armor: "linen", hat: "shash", cape: "primary" }),
      habesha({ armor: "mail", metal: STEEL, hat: "lionmane", cape: "primary", body: "primary" }),
      habesha({ armor: "robe", body: "primary", hat: "lionmane", cape: [0.12, 0.09, 0.08] }),
    ],
    citizen: [
      habesha({ hat: "hair", hem: 0.55 }), habesha({ hat: "shash", hem: 0.65 }),
      habesha({ hat: "shash", hem: 0.7, cape: "primary" }), habesha({ armor: "robe", hat: "shash", hem: 0.7 }),
    ],
    elite: habesha({ armor: "linen", hat: "lionmane", hem: 0.4, cape: "primary" }),
    shields: ["cowhide", "round", "round"], sword: "scimitar", polearm: "pike",
    general: [{ armor: "scale", metal: GOLD }, { armor: "scale", metal: GOLD, hat: "lionmane" }, { metal: GOLD }, { cape: "primary" }],
    horse: [0.24, 0.13, 0.08], barding: "tassels", prow: "lattice", hull: [0.34, 0.2, 0.09], sail: "lateen",
  },
  arabes: {
    infantry: [
      arab({ armor: "tunic", hat: "keffiyeh", hem: 0.55, cloth: LINEN }),
      arab({ armor: "robe", hat: "turban", hem: 0.6, cloth: LINEN }),
      arab({ armor: "mail", metal: STEEL, hat: "mamluk", hem: 0.5 }),
      arab({ armor: "robe", hat: "keffiyeh", hem: 0.6, legs: "boots", cape: "accent" }),
    ],
    archer: [
      arab({ body: LINEN, cloth: LINEN, hat: "keffiyeh", hem: 0.55 }),
      arab({ armor: "tunic", hat: "keffiyeh", hem: 0.55 }),
      arab({ armor: "scale", metal: STEEL, hat: "turban", hem: 0.5 }),
      arab({ armor: "robe", body: LINEN, cloth: LINEN, hat: "keffiyeh", hem: 0.6 }),
    ],
    rider: [
      arab({ armor: "tunic", hat: "keffiyeh", cape: LINEN }),
      arab({ armor: "mail", metal: STEEL, hat: "turban", cape: "primary" }),
      arab({ armor: "scale", metal: STEEL, hat: "mamluk", cape: "primary" }),
      arab({ armor: "robe", hat: "keffiyeh", legs: "boots", cape: "accent" }),
    ],
    citizen: [
      arab({ body: LINEN, cloth: LINEN, hat: "keffiyeh", hem: 0.65 }), arab({ hat: "keffiyeh", hem: 0.7, cloth: LINEN }),
      arab({ armor: "robe", hat: "turban", hem: 0.75 }), arab({ armor: "robe", hat: "keffiyeh", hem: 0.75 }),
    ],
    elite: arab({ armor: "robe", hat: "keffiyeh", hem: 0.6, cape: LINEN }),
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "pike",
    general: [{ armor: "scale", metal: GOLD, cape: "primary" }, { metal: GOLD }, { metal: GOLD }, { armor: "scale", metal: GOLD }],
    horse: [0.62, 0.57, 0.52], barding: "tassels", prow: "star", hull: [0.36, 0.21, 0.09], sail: "lateen",
  },
  java: {
    infantry: [
      javanese({ armor: "bare", hat: "udeng", hem: 0.35, cloth: BATIK }),
      javanese({ armor: "scale", metal: BRONZE, hat: "tekes", hem: 0.4, cloth: BATIK }),
      javanese({ armor: "scale", metal: BRONZE, hat: "tekes", hem: 0.45, cloth: "primary", cape: "accent" }),
      javanese({ armor: "coat", hat: "udeng", legs: "baggy", legColor: BATIK, hem: 0 }),
    ],
    archer: [
      javanese({ armor: "bare", hat: "hair", hem: 0.35, cloth: BATIK }),
      javanese({ armor: "bare", hat: "udeng", hem: 0.4, cloth: "primary" }),
      javanese({ armor: "tunic", hat: "udeng", hem: 0.45, cloth: BATIK }),
      javanese({ armor: "tunic", hat: "udeng", legs: "baggy", legColor: BATIK, hem: 0.25 }),
    ],
    rider: [
      javanese({ armor: "bare", hat: "udeng", cape: "primary" }),
      javanese({ armor: "scale", metal: BRONZE, hat: "tekes", cape: "primary" }),
      javanese({ armor: "scale", metal: GOLD, hat: "tekes", cape: "accent" }),
      javanese({ armor: "coat", hat: "udeng", legs: "baggy", legColor: BATIK, cape: "accent" }),
    ],
    citizen: [
      javanese({ armor: "bare", hat: "bamboo", hem: 0.4, cloth: BATIK }), javanese({ armor: "bare", hat: "bamboo", hem: 0.5, cloth: "primary" }),
      javanese({ hat: "bamboo", hem: 0.6, cloth: BATIK }), javanese({ hat: "udeng", hem: 0.65, cloth: BATIK }),
    ],
    elite: javanese({ armor: "scale", metal: GOLD, hat: "tekes", hem: 0.45, cloth: BATIK, cape: "primary" }),
    shields: ["round", "wicker", "round"], sword: "kris", polearm: "naginata",
    general: [{ armor: "scale", metal: GOLD, hat: "tekes" }, { metal: GOLD }, { metal: GOLD, cape: "primary" }, { armor: "scale", metal: GOLD, hat: "tekes" }],
    horse: [0.4, 0.24, 0.13], barding: "plumes", prow: "surya", hull: [0.3, 0.15, 0.07], sail: "battened",
  },
};
