// O esqueleto de cada figura que forma uma unidade: gente, animais e peças de máquinas.

import type { Point } from "./figure";

/** Ossos de uma pessoa. As mãos levam as armas e os escudos. */
export const H = {
  PELVIS: 0, CHEST: 1, HEAD: 2, ARM_R: 3, FORE_R: 4, HAND_R: 5, ARM_L: 6, FORE_L: 7, HAND_L: 8,
  THIGH_R: 9, SHIN_R: 10, FOOT_R: 11, THIGH_L: 12, SHIN_L: 13, FOOT_L: 14, CAPE: 15,
  /** Corda e flecha, só em quem leva arco. */
  NOCK: 16, ARROW: 17,
  /** O que o cidadão leva, uma coisa de cada vez. */
  AXE: 16, PICK: 17, HAMMER: 18, HOE: 19, LOG: 20, ORE: 21,
} as const;
export const PERSON_BONES = 16;
export const BOW_BONES = 18;
export const WORKER_BONES = 22;

/** Ossos de um animal de quatro patas; as patas são trás direita e esquerda, frente direita e esquerda. */
export const Q = { BODY: 0, NECK: 1, HEAD: 2, TAIL: 3, LEGS: 4, TRUNK: 12, TIP: 13, EAR_R: 14, EAR_L: 15 } as const;
export const BEAST_BONES = 12;
export const ELEPHANT_BONES = 16;

/** Como a pessoa segura e usa o que leva. */
export type Handling =
  | "none" | "thrust" | "pole" | "slash" | "cleave" | "bow" | "gun" | "sling" | "throw" | "lance" | "work" | "read" | "point" | "push";

interface Placed { base: number; parent: number; /** Posição na unidade, em matriz 3x4 por linhas. */ place: number[];
  /** Medidas de braços e pernas, que `animate.ts` guarda aqui. */ limbs?: unknown }
export interface Person extends Placed {
  type: "person";
  handling: Handling;
  seated: boolean;
  shield: boolean;
  cape: boolean;
  worker: boolean;
  /** Pivôs na pose em que a malha foi desenhada, da direita e da esquerda. */
  shoulder: [Point, Point]; elbow: [Point, Point]; hand: [Point, Point];
  hip: [Point, Point]; knee: [Point, Point]; foot: [Point, Point];
  waist: number; neck: number;
}
export interface Beast extends Placed {
  type: "beast";
  /** Comprimento de uma passada completa, em tiles, já na escala da unidade. */
  stride: number;
  /** Trota e galopa, ou só anda, como o elefante. */
  heavy: boolean;
  /** Puxa um carro: não empina nem morde. */
  harnessed: boolean;
  hips: Point[]; knees: Point[]; feet: Point[];
  neck: Point; head: Point; tail: Point; trunk?: Point; tip?: Point; ears?: [Point, Point];
}
export type Drive = "wheel" | "propeller" | "oar" | "sail" | "flag" | "throw" | "recoil" | "string" | "load" | "ram";
export interface Part extends Placed { type: "part"; drive: Drive; pivot: Point; /** Raio da roda, quanto a peça se mexe ou em quantos segundos a munição volta. */ size: number; phase: number }

export type Actor = Person | Beast | Part;
export interface Rig { bones: number; actors: Actor[] }
