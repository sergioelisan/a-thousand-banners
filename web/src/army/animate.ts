// Movimento das unidades: a cada quadro, calcula onde está cada osso de `rig.ts`.
// Mãos e pés têm alvos, e cotovelos e joelhos se dobram para alcançá-los. Assim o pé não escorrega no chão,
// e quem segura uma arma com as duas mãos não a solta. Só o desenho usa isto: a simulação não sabe de poses.

import type { WorkAnim } from "../types";
import type { Point } from "./figure";
import { H, Q, type Beast, type Part, type Person, type Rig } from "./rig";

/** O que a unidade está fazendo, já suavizado entre um estado e outro. */
export interface Motion {
  time: number;
  /** Número só dela, para a tropa não se mexer em coro. */
  seed: number;
  /** Tiles andados, e a velocidade em tiles por segundo. */
  distance: number; speed: number;
  /** De 0 a 1: quanto está andando, em combate ou trabalhando. */
  move: number; fight: number; labor: number;
  work: WorkAnim;
  /** Segundos desde o último golpe e até o próximo; infinitos se não houver. */
  since: number; until: number;
  /** Quantos golpes já deu. */
  blows: number;
  carrying: string | null;
  reaction: "Block" | "Dodge" | "Hit" | null;
  /** Andamento da reação e da queda, de 0 a 1. */
  reacted: number; dying: number;
  /** Navio ou aeronave: afunda em vez de tombar. */
  vessel: boolean;
  /** Se há canhão, balista ou outra máquina: quem está com ela a empurra. */
  turn: number;
}

const TAU = Math.PI * 2;
const { sin, cos, abs, min, max, sqrt } = Math;
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const frac = (x: number) => x - Math.floor(x);
/** Sobe e desce uma vez enquanto `x` vai de 0 a 1. */
const bump = (x: number) => (x <= 0 || x >= 1 ? 0 : sin(Math.PI * x ** 0.6));
/** Pulso curto que se repete a cada `period` segundos. */
const gesture = (time: number, period: number, length: number) => {
  const t = (frac(time / period) * period) / length;
  return t < 1 ? sin(Math.PI * t) ** 2 : 0;
};

// Matrizes 3x4 por linhas, em `m` a partir de `o`.
type M = Float32Array;

/** Gira em torno de `pivot` (X, depois Z, depois Y) e leva o pivô para `to`. */
function pose(m: M, o: number, tx: number, ty: number, tz: number, rx: number, ry: number, rz: number, ox: number, oy: number, oz: number): void {
  const cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry), cz = cos(rz), sz = sin(rz);
  const a = cy * cz, b = -cy * sz * cx + sy * sx, c = cy * sz * sx + sy * cx;
  const d = sz, e = cz * cx, f = -cz * sx;
  const g = -sy * cz, h = sy * sz * cx + cy * sx, i = -sy * sz * sx + cy * cx;
  m[o] = a; m[o + 1] = b; m[o + 2] = c; m[o + 3] = tx - a * ox - b * oy - c * oz;
  m[o + 4] = d; m[o + 5] = e; m[o + 6] = f; m[o + 7] = ty - d * ox - e * oy - f * oz;
  m[o + 8] = g; m[o + 9] = h; m[o + 10] = i; m[o + 11] = tz - g * ox - h * oy - i * oz;
}
/** `out` = `a` x `b`; `out` pode ser `b`. */
function multiply(out: M, o: number, a: M, i: number, b: M, j: number): void {
  const a0 = a[i], a1 = a[i + 1], a2 = a[i + 2], a3 = a[i + 3], a4 = a[i + 4], a5 = a[i + 5];
  const a6 = a[i + 6], a7 = a[i + 7], a8 = a[i + 8], a9 = a[i + 9], a10 = a[i + 10], a11 = a[i + 11];
  for (let c = 0; c < 4; c++) {
    const x = b[j + c], y = b[j + 4 + c], z = b[j + 8 + c];
    const w = c === 3 ? 1 : 0;
    out[o + c] = a0 * x + a1 * y + a2 * z + a3 * w;
    out[o + 4 + c] = a4 * x + a5 * y + a6 * z + a7 * w;
    out[o + 8 + c] = a8 * x + a9 * y + a10 * z + a11 * w;
  }
}
const v = new Float64Array(3);
function transform(m: M, o: number, x: number, y: number, z: number): void {
  v[0] = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
  v[1] = m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7];
  v[2] = m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
}

/** Braço ou perna: comprimentos e eixos na pose em que a malha foi desenhada. */
interface Limb { from: Point; joint: Point; upper: number; lower: number; axes: Float64Array }
const cross = (o: Float64Array, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
  const k = 1 / (sqrt(x * x + y * y + z * z) || 1);
  o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k;
};
/** Eixos de um osso: ao longo dele, a dobradiça e o que sobra. */
function axes(o: Float64Array, i: number, px: number, py: number, pz: number, qx: number, qy: number, qz: number, hx: number, hy: number, hz: number): void {
  const x = qx - px, y = qy - py, z = qz - pz;
  const k = 1 / (sqrt(x * x + y * y + z * z) || 1);
  o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k;
  o[i + 3] = hx; o[i + 4] = hy; o[i + 5] = hz;
  cross(o, i + 6, hx, hy, hz, o[i], o[i + 1], o[i + 2]);
}
const hinge = new Float64Array(3);
function limb(from: Point, joint: Point, to: Point): Limb {
  const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const o = new Float64Array(18);
  cross(hinge, 0, to[0] - from[0], to[1] - from[1], to[2] - from[2], joint[0] - from[0], joint[1] - from[1], joint[2] - from[2]);
  axes(o, 0, ...from, ...joint, hinge[0], hinge[1], hinge[2]);
  axes(o, 9, ...joint, ...to, hinge[0], hinge[1], hinge[2]);
  return { from, joint, upper: length(from, joint), lower: length(joint, to), axes: o };
}
const bent = new Float64Array(9);
function align(m: M, o: number, l: Limb, part: number, bx: number, by: number, bz: number, x: number, y: number, z: number): void {
  const a = l.axes;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    m[o + r * 4 + c] = bent[r] * a[part + c] + bent[3 + r] * a[part + 3 + c] + bent[6 + r] * a[part + 6 + c];
  }
  m[o + 3] = x - m[o] * bx - m[o + 1] * by - m[o + 2] * bz;
  m[o + 7] = y - m[o + 4] * bx - m[o + 5] * by - m[o + 6] * bz;
  m[o + 11] = z - m[o + 8] * bx - m[o + 9] * by - m[o + 10] * bz;
}
/** Dobra o membro de `s` até `t`, com a junta para o lado do vetor `p`. Deixa em `v` aonde a ponta chegou. */
function reach(m: M, upper: number, lower: number, l: Limb, sx: number, sy: number, sz: number, tx: number, ty: number, tz: number, px: number, py: number, pz: number): void {
  let dx = tx - sx, dy = ty - sy, dz = tz - sz;
  const { upper: a, lower: b } = l;
  let d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
  const span = min(max(d, abs(a - b) + 0.01), (a + b) * 0.998);
  dx /= d; dy /= d; dz /= d;
  d = span;
  cross(hinge, 0, dx, dy, dz, px, py, pz);
  const hx = hinge[0], hy = hinge[1], hz = hinge[2];
  // Direção em que a junta sai da linha reta
  const ox = hy * dz - hz * dy, oy = hz * dx - hx * dz, oz = hx * dy - hy * dx;
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = sqrt(max(0, a * a - along * along));
  const jx = sx + dx * along + ox * out, jy = sy + dy * along + oy * out, jz = sz + dz * along + oz * out;
  const ex = sx + dx * d, ey = sy + dy * d, ez = sz + dz * d;
  axes(bent, 0, sx, sy, sz, jx, jy, jz, hx, hy, hz);
  align(m, upper, l, 0, l.from[0], l.from[1], l.from[2], sx, sy, sz);
  axes(bent, 0, jx, jy, jz, ex, ey, ez, hx, hy, hz);
  align(m, lower, l, 9, l.joint[0], l.joint[1], l.joint[2], jx, jy, jz);
  v[0] = ex; v[1] = ey; v[2] = ez;
}

function limbsOf(a: Person | Beast): Limb[] {
  let made = a.limbs as Limb[] | undefined;
  if (!made) {
    made = a.type === "person"
      ? [0, 1].map((i) => limb(a.shoulder[i], a.elbow[i], a.hand[i])).concat([0, 1].map((i) => limb(a.hip[i], a.knee[i], a.foot[i])))
      : a.hips.map((hip, i) => limb(hip, a.knees[i], a.feet[i]));
    a.limbs = made;
  }
  return made;
}

/** Preparo do golpe e golpe dado, de 0 a 1, em `wind` e `hit`. O golpe acerta no instante em que `since` volta a zero. */
let wind = 0;
let hit = 0;
function blow(m: Motion, windup = 0.34, recover = 0.32): void {
  wind = m.until < 0.09 ? m.until / 0.09 : ease(1 - (m.until - 0.09) / windup);
  hit = m.until < 0.09 ? (1 - m.until / 0.09) ** 2 : 0;
  hit = max(hit, m.since < 0.08 ? 1 : 1 - ease((m.since - 0.08) / recover));
}
/** O mesmo para um trabalho que se repete `rate` vezes por segundo. */
function stroke(m: Motion, rate: number): void {
  const t = frac(m.time * rate + m.seed * 0.37);
  wind = t < 0.55 ? ease(t / 0.55) : t < 0.67 ? 1 - (t - 0.55) / 0.12 : 0;
  hit = t < 0.55 ? 0 : t < 0.67 ? ((t - 0.55) / 0.12) ** 2 : 1 - ease((t - 0.74) / 0.26);
}

/** Passo de uma pata ou pé: em `v`, avanço, altura e inclinação da ponta. Pisa durante `duty` do ciclo. */
function step(phase: number, duty: number, length: number, lift: number): void {
  const t = frac(phase);
  if (t < duty) {
    const k = t / duty;
    v[0] = length * (1 - 2 * k); v[1] = 0; v[2] = k > 0.65 ? -(k - 0.65) * 1.6 : k < 0.15 ? 0.2 * (1 - k / 0.15) : 0;
  } else {
    const k = (t - duty) / (1 - duty);
    v[0] = length * (2 * ease(k) - 1); v[1] = lift * sin(Math.PI * k ** 0.8); v[2] = -0.75 * (1 - k) ** 1.5 + 0.2 * k;
  }
}

// Canais da pose de uma pessoa: somam-se à pose em que a malha foi desenhada.
const [PX, PY, PZ, PRX, PRY, PRZ, CRX, CRY, CRZ, HRX, HRY, HRZ, RX, RY, RZ, WRX, WRY, WRZ, LX, LY, LZ, SRX, , SRZ,
  FRX, FRY, FRZ, FRP, FLX, FLY, FLZ, FLP, CAPE, DRAW, GRIP, HIDE] = Array.from({ length: 36 }, (_, i) => i);
const p = new Float64Array(36);
const local = new Float32Array(12);
const chest = new Float32Array(12);
const pelvis = new Float32Array(12);
/** Ponto da arma em que a mão esquerda segura, contado da direita. */
const grip = new Float64Array(3);
const add = (k: number, x: number, y: number, z: number) => { p[k] += x; p[k + 1] += y; p[k + 2] += z; };

/** Como leva a arma quando não luta; `k` é o quanto. */
function carry(a: Person, m: Motion, k: number): void {
  switch (a.handling) {
    case "slash": add(RX, -0.02 * k, -0.02 * k, 0); p[WRZ] -= 0.35 * k; break;
    case "cleave": add(RX, -0.05 * k, 0.03 * k, 0.03 * k); p[WRZ] += 0.75 * k; p[GRIP] += k; break;
    case "bow":
      add(LX, -0.13 * k, -0.13 * k, -0.13 * k); p[SRZ] -= 0.75 * k;
      add(RX, 0.02 * k, -0.13 * k, 0.12 * k);
      break;
    case "gun": add(RX, -0.03 * k, -0.05 * k, 0.03 * k); p[WRZ] += 0.8 * k; p[GRIP] += k; break;
    case "throw": add(RX, 0.12 * k, -0.27 * k, 0.02 * k); p[WRZ] += 1.15 * k; break;
    case "lance": add(RX, 0.02 * k, 0.02 * k, 0.02 * k); p[WRZ] += 1.05 * k; break;
    case "push":
      add(RX, (0.14 + 0.02 * m.move) * k, 0.02 * k, -0.07 * k); add(LX, (0.14 + 0.02 * m.move) * k, 0.02 * k, 0.05 * k);
      p[CRZ] -= 0.12 * m.move;
      break;
    case "work": if (!m.carrying) p[WRZ] += (0.25 + 0.4 * m.move) * k; break;
    default:
  }
}

/** Golpes de cada arma; `k` é o quanto está em combate. */
function strike(a: Person, m: Motion, k: number): void {
  blow(m);
  const w = wind * k, h = hit * k;
  const foot = a.seated ? 0 : 1;
  // Guarda: joelhos dobrados e um pé atrás
  add(PX, 0, -0.03 * k * foot, 0);
  p[FRX] -= 0.09 * k; p[FLX] += 0.08 * k; p[FRZ] += 0.02 * k;
  p[CRY] += 0.12 * k;
  switch (a.handling) {
    case "thrust":
      // Por cima do escudo: recua o braço e estoca
      add(RX, -0.08 * k - 0.16 * w + 0.2 * h, 0.13 * k + 0.03 * w, 0.02 * k - 0.04 * h);
      p[WRZ] -= 1.42 * k + 0.06 * h; p[CRY] += -0.28 * w + 0.5 * h; p[PX] += -0.03 * w + 0.08 * h; p[CRZ] -= 0.16 * h; p[FLX] += 0.07 * h * foot;
      break;
    case "pole": {
      grip[1] = 0.3 * k; p[GRIP] += k;
      const chop = m.blows % 3 === 2;
      add(RX, -0.14 * k - 0.1 * w + (chop ? 0.12 : 0.22) * h, 0.02 * k + (chop ? 0.22 * w : 0), -0.04 * k);
      p[WRZ] += -1.3 * k + (chop ? 0.95 * w - 0.25 * h : 0);
      p[CRY] += -0.3 * w + 0.35 * h; p[PX] += 0.08 * h - 0.03 * w; p[CRZ] -= 0.18 * h; p[FLX] += 0.08 * h * foot;
      break;
    }
    case "slash": {
      // Alterna o talho de cima com o de fora
      const side = m.blows % 2 ? 1 : 0;
      add(RX, -0.02 * k - 0.12 * w + 0.13 * h, 0.06 * k + (0.27 - 0.17 * side) * w - 0.06 * h, (0.03 + 0.12 * side) * w - 0.24 * h);
      p[WRZ] += 0.1 * k + 0.75 * w - 1.05 * h; p[WRX] += side * (0.9 * w - 0.5 * h); p[WRY] += 0.55 * h;
      p[CRY] += -0.45 * w + 0.6 * h; p[CRZ] += 0.08 * w - 0.2 * h; p[PX] += 0.06 * h; p[FLX] += 0.05 * h * foot;
      break;
    }
    case "cleave": {
      const side = m.blows % 2 ? 1 : -1;
      p[GRIP] += k;
      add(RX, -0.08 * w + 0.14 * h, 0.05 * k + 0.32 * w - 0.1 * h, side * 0.05 * w - 0.03 * h);
      p[WRZ] += 0.15 * k + 1.0 * w - 1.35 * h; p[WRX] += side * 0.45 * w;
      p[CRY] += -side * 0.4 * w + side * 0.3 * h; p[CRZ] += 0.16 * w - 0.36 * h; p[PX] += 0.09 * h; p[PY] -= 0.03 * h * foot; p[FLX] += 0.08 * h * foot;
      break;
    }
    case "bow": {
      // Solta a corda no golpe, busca outra flecha nas costas e puxa de novo
      const total = m.since + m.until;
      const t = m.since < 90 ? m.since / max(0.6, total) : 1;
      const fetch = t < 0.45 ? sin((Math.PI * t) / 0.45) : 0;
      const draw = t < 0.45 ? 0 : ease((t - 0.45) / 0.38);
      p[DRAW] += draw * k; p[HIDE] += t < 0.3 ? 1 : 0; p[GRIP] += (t < 0.45 ? 0 : 1) * k;
      add(RX, -0.12 * fetch * k, 0.16 * fetch * k, 0.07 * fetch * k);
      if (t < 0.12) add(RX, -0.09 * k, 0.02 * k, 0.05 * k);
      p[CRY] -= 0.35 * k; p[HRY] += 0.35 * k; add(LX, 0.03 * k, 0.05 * k, 0.02 * k); p[CRZ] += 0.05 * draw * k;
      break;
    }
    case "gun": {
      // Mira, dá o coice, baixa a arma e recarrega
      const kick = m.since < 0.5 ? (1 - m.since / 0.5) ** 2 : 0;
      const load = m.since > 0.3 && m.until > 0.35 && m.since < 90 ? min(1, (m.since - 0.3) * 5, (m.until - 0.35) * 5) : 0;
      p[GRIP] += k * (load > 0.5 ? 0 : 1);
      add(RX, (0.02 - 0.09 * kick - 0.04 * load) * k, (0.13 - 0.1 * load) * k, -0.03 * k);
      p[WRZ] += (-0.17 + 0.32 * kick + 0.6 * load) * k; p[CRY] -= 0.3 * k; p[HRY] += 0.25 * k; p[HRX] += 0.12 * k * (1 - load);
      add(LX, 0, (0.1 + 0.07 * sin(m.time * 9)) * load * k, 0.03 * load * k); p[CRZ] += 0.14 * kick * k;
      break;
    }
    case "sling": {
      // Gira a funda sobre a cabeça e solta
      const spin = m.since > 0.35 ? k : 0;
      add(RX, (-0.12 + 0.05 * cos(m.time * 17)) * spin + 0.16 * h, 0.27 * spin + 0.08 * h, 0.05 * sin(m.time * 17) * spin - 0.05 * h);
      p[WRY] -= spin * (m.time * 17 % TAU); p[WRZ] += 0.9 * spin - 1.2 * h; p[CRY] += -0.2 * w + 0.45 * h; p[CRZ] += 0.06 * w - 0.2 * h;
      break;
    }
    case "throw": {
      const reload = m.since < 0.45;
      p[HIDE] += reload && m.since < 0.38 ? 1 : 0;
      add(RX, -0.12 * w + 0.27 * h, 0.05 * w - 0.12 * h, -0.08 * h); p[WRZ] += 0.12 * w - 0.3 * h;
      p[CRY] += -0.5 * w + 0.55 * h; p[CRZ] += 0.14 * w - 0.26 * h; add(LX, 0.07 * w - 0.1 * h, 0.1 * w - 0.08 * h, 0); p[PX] += -0.03 * w + 0.07 * h; p[FLX] += 0.09 * h * foot;
      break;
    }
    case "lance": add(RX, -0.13 * w + 0.16 * h, 0.02 * w, 0); p[WRZ] -= 0.1 * k; p[CRZ] += 0.05 * w - 0.2 * h; p[CRY] += -0.15 * w + 0.2 * h; break;
    default:
      // Soco ou a ferramenta que tiver na mão
      add(RX, -0.1 * w + 0.12 * h, 0.05 * k + 0.24 * w - 0.02 * h, -0.08 * h); p[WRZ] += 0.7 * w - 1.1 * h; p[CRY] += -0.3 * w + 0.4 * h; p[CRZ] -= 0.15 * h;
  }
  if (a.shield) add(LX, 0.03 * k - 0.03 * h, 0.05 * k, 0.03 * k);
}

function labor(m: Motion, k: number): void {
  const t = m.time + m.seed;
  switch (m.work) {
    case "Chopping": {
      stroke(m, 0.95);
      const w = wind * k, h = hit * k;
      grip[1] = -0.15; p[GRIP] += k;
      add(RX, -0.06 * k - 0.08 * w + 0.13 * h, 0.05 * k + 0.24 * w - 0.05 * h, -0.05 * k + 0.12 * w - 0.12 * h);
      p[WRZ] += 0.2 * k + 0.7 * w - 1.5 * h; p[WRX] += 0.7 * k; p[CRY] += -0.6 * w + 0.45 * h; p[CRZ] += -0.12 * k + 0.12 * w - 0.2 * h;
      p[FRX] -= 0.09 * k; p[FLX] += 0.09 * k; p[PY] -= (0.03 + 0.02 * h / (k || 1)) * k;
      break;
    }
    case "Mining": {
      stroke(m, 0.85);
      const w = wind * k, h = hit * k;
      grip[1] = -0.15; p[GRIP] += k;
      add(RX, -0.1 * w + 0.12 * h, 0.04 * k + 0.3 * w - 0.12 * h, -0.09 * k);
      p[WRZ] += 0.1 * k + 0.95 * w - 1.55 * h; p[CRZ] += -0.1 * k + 0.22 * w - 0.42 * h; p[HRZ] += 0.15 * h;
      p[FRX] -= 0.1 * k; p[FLX] += 0.1 * k; p[PY] -= 0.03 * k + 0.05 * h;
      break;
    }
    case "Building": {
      stroke(m, 1.7);
      const w = wind * k, h = hit * k;
      // De tempos em tempos se abaixa para pregar embaixo
      const low = ease(sin(t * 0.55) * 2.5 - 0.6) * k;
      add(RX, -0.03 * k + 0.1 * h, 0.05 * k + 0.15 * w, -0.06 * k); p[WRZ] += 0.55 * w - 1.25 * h;
      add(LX, 0.05 * k, 0.03 * k, 0.08 * k); p[CRZ] += -0.14 * k - 0.1 * h - 0.25 * low; p[PY] -= 0.13 * low; p[PX] -= 0.03 * low; p[FRX] -= 0.1 * low; p[FLX] += 0.08 * low; p[HRZ] += 0.1 * low;
      break;
    }
    case "Farming": {
      stroke(m, 0.7);
      const w = wind * k, h = hit * k;
      grip[1] = 0.16; p[GRIP] += k;
      add(RX, -0.05 * k + 0.1 * w - 0.02 * h, -0.05 * k + 0.12 * w - 0.03 * h, -0.08 * k);
      p[WRZ] += -1.25 * k + 0.45 * w - 0.75 * h; p[CRZ] += -0.3 * k + 0.12 * w - 0.14 * h; p[CRY] += 0.2 * k; p[HRZ] += 0.12 * k;
      p[FRX] -= 0.07 * k; p[FLX] += 0.08 * k; p[PY] -= 0.04 * k;
      break;
    }
    case "Market": {
      // Oferece a mercadoria, ora com uma mão, ora com a outra
      const [r, l] = [ease(sin(t * 1.9) * 1.6), ease(-sin(t * 1.9) * 1.6)];
      add(RX, 0.1 * r * k, (0.03 + 0.12 * r) * k, (0.05 * r - 0.04) * k); add(LX, 0.1 * l * k, (0.03 + 0.12 * l) * k, (0.04 - 0.05 * l) * k);
      p[CRY] += 0.3 * sin(t * 0.95) * k; p[HRY] += 0.35 * sin(t * 0.95 + 0.6) * k; p[HRZ] += 0.1 * sin(t * 3.8) * k; p[CRZ] -= 0.08 * k;
      break;
    }
    case "Teaching": {
      const point = ease(sin(t * 0.8) * 2);
      add(RX, 0.05 * point * k, 0.13 * point * k, 0); p[WRZ] += (0.35 * point + 0.12 * sin(t * 3.1)) * k;
      add(LX, 0.05 * sin(t * 1.7) * k, (0.06 + 0.06 * sin(t * 2.3)) * k, 0); p[CRY] += 0.3 * sin(t * 0.6) * k; p[HRY] += 0.4 * sin(t * 0.6 + 0.5) * k;
      break;
    }
    case "Learning": {
      // Lê, vira a página e ergue os olhos
      const look = ease(sin(t * 0.6) * 3 - 1.4);
      p[HRZ] += (-0.42 + 0.5 * look) * k; p[HRY] += 0.1 * sin(t * 1.2) * (1 - look) * k; add(LX, 0, 0.08 * gesture(t, 6, 0.7) * k, 0.12 * gesture(t, 6, 0.7) * k); p[CRZ] -= 0.1 * k;
      break;
    }
    case "Working": {
      const s = sin(t * 4.4);
      add(RX, (0.05 + 0.03 * s) * k, 0.03 * s * k, -0.07 * k); add(LX, (0.05 - 0.03 * s) * k, -0.03 * s * k, 0.05 * k);
      p[CRZ] += (-0.16 + 0.03 * s) * k; p[CRY] += 0.12 * sin(t * 1.1) * k; p[HRZ] -= 0.12 * k;
      break;
    }
    default:
  }
}

function react(a: Person, m: Motion): void {
  const k = bump(m.reacted);
  const foot = a.seated ? 0 : 1;
  const side = m.seed % 2 ? 1 : -1;
  if (m.reaction === "Block") {
    // Encolhe atrás do escudo, ou atravessa a arma na frente do rosto
    if (a.shield) { add(LX, 0.1 * k, 0.15 * k, 0.13 * k); p[SRZ] += 0.15 * k; p[CRY] += 0.35 * k; }
    else { add(RX, 0.04 * k, 0.2 * k, -0.12 * k); add(WRX, -1.1 * k, 0, 0.2 * k); add(LX, 0.04 * k, 0.15 * k, 0.03 * k); }
    p[PY] -= 0.05 * k * foot; p[CRZ] -= 0.12 * k; p[HRZ] -= 0.15 * k; p[FRX] -= 0.1 * k; p[FLX] += 0.05 * k;
  } else if (m.reaction === "Dodge") {
    // Salta de lado com o tronco inclinado para fora do golpe
    p[PRX] += side * 0.38 * k; p[CRX] += side * 0.22 * k; p[PY] -= 0.05 * k * foot; p[HRX] -= side * 0.3 * k;
    p[FRZ] += 0.09 * k; p[FLZ] -= 0.09 * k;
    p[side > 0 ? FLY : FRY] += 0.12 * k; add(LX, 0, 0.1 * k, -0.08 * k); add(RX, 0, 0.05 * k, 0.07 * k);
  } else {
    p[CRZ] += 0.32 * k; p[CRY] += side * 0.35 * k; p[HRZ] += 0.3 * k; p[PX] -= 0.05 * k; p[PY] -= 0.03 * k * foot; p[FRX] -= 0.08 * k;
    add(LX, 0.03 * k, 0.05 * k, -0.06 * k); add(RX, 0, 0.04 * k, 0.05 * k);
  }
}

function person(a: Person, m: Motion, out: M): void {
  const base = a.base * 12;
  const parent = a.parent * 12;
  const seed = m.seed * 1.73 + a.base;
  const t = m.time + seed;
  p.fill(0);
  grip[0] = a.hand[1][0] - a.hand[0][0]; grip[1] = a.hand[1][1] - a.hand[0][1]; grip[2] = a.hand[1][2] - a.hand[0][2];
  if (a.handling === "pole" || a.handling === "work") grip[0] = grip[1] = grip[2] = 0;
  const driver = a.handling === "none" || a.handling === "push";
  const fight = driver ? 0 : m.fight * (1 - m.labor);
  const work = a.worker || a.handling === "read" || a.handling === "point" ? m.labor : 0;
  const calm = (1 - m.move) * (1 - fight) * (1 - work);

  // Parado: respira, troca o peso de perna e olha em volta
  const breath = sin(t * 1.7);
  p[CRZ] += 0.014 * breath; p[RY] += 0.007 * breath; p[LY] += 0.007 * breath;
  if (calm > 0.01) {
    const sway = sin(t * 0.45);
    p[PZ] += 0.016 * sway * calm; p[PRX] -= 0.03 * sway * calm; p[CRX] += 0.03 * sway * calm;
    p[HRY] += (0.7 * gesture(t, 9, 2.6) - 0.6 * gesture(t + 4, 11, 2.2)) * calm; p[CRY] += 0.12 * sin(t * 0.31) * calm;
    p[HRZ] -= 0.12 * gesture(t + 2, 13, 1.6) * calm;
    // Ajeita a arma na mão
    p[WRZ] += 0.14 * gesture(t + 5, 10, 1.1) * calm; p[RY] += 0.035 * gesture(t + 5, 10, 1.1) * calm;
  }

  if (a.seated) {
    // Cavalga: o corpo cede ao passo da montaria
    const ride = sin(m.distance * 4.6 + seed);
    p[PY] += 0.018 * ride * m.move; p[CRZ] -= (0.05 + 0.03 * min(3, m.speed)) * m.move + 0.03 * ride * m.move; p[HRZ] += 0.05 * m.move;
    add(LX, 0, 0.012 * ride * m.move, 0);
  } else if (m.move > 0.01) {
    const k = m.move;
    const run = clamp((m.speed - 1.2) / 1.4);
    const duty = 0.52 - 0.13 * run;
    const stride = 0.72 + 0.36 * run;
    const cycle = m.distance / stride + seed;
    const length = (stride * duty) / 2;
    step(cycle, duty, length, 0.07 + 0.07 * run);
    p[FRX] += (v[0] - 0.02) * k; p[FRY] += v[1] * k; p[FRP] += v[2] * k;
    step(cycle + 0.5, duty, length, 0.07 + 0.07 * run);
    p[FLX] += (v[0] + 0.02) * k; p[FLY] += v[1] * k; p[FLP] += v[2] * k;
    const swing = cos(cycle * TAU);
    p[PY] += (-0.03 - 0.015 * cos(cycle * 2 * TAU + 0.6)) * k; p[PZ] += 0.012 * sin(cycle * TAU) * k;
    p[PRY] += 0.13 * swing * k; p[CRY] -= 0.27 * swing * k; p[PRX] += 0.05 * sin(cycle * TAU) * k; p[HRY] += 0.14 * swing * k;
    p[CRZ] -= (0.05 + 0.11 * run) * k; p[HRZ] += (0.03 + 0.07 * run) * k;
    if (a.handling !== "push") {
      const free = a.shield || a.handling === "bow" ? 0.05 : 0.11;
      add(RX, -0.075 * swing * k, 0.02 * abs(swing) * k, 0); add(LX, free * swing * k, 0.02 * abs(swing) * k, 0);
    }
    p[CAPE] += (0.35 + 0.25 * run + 0.12 * sin(cycle * 2 * TAU)) * k;
  }
  p[CAPE] += 0.05 + 0.05 * sin(t * 1.3);
  p[PRX] -= m.turn * 0.12 * m.move;

  const rest = (1 - fight) * (1 - work);
  if (rest > 0.01) carry(a, m, rest);
  if (fight > 0.01) strike(a, m, fight);
  if (work > 0.01) labor(m, work);
  if (m.carrying && a.worker) {
    if (m.carrying === "ore") { add(RX, 0.07, 0, -0.07); add(LX, 0.07, 0, 0.05); p[CRZ] += 0.08; }
    else { add(RX, 0.0, 0.2, -0.045); p[CRX] += 0.06; add(LX, 0, -0.02, -0.02); }
    p[PY] -= 0.012;
  }
  if (m.reaction) react(a, m);
  if (m.dying > 0) {
    // Larga o corpo: braços abertos, joelhos moles, cabeça para trás
    const k = ease(m.dying * 4);
    add(RX, -0.05 * k, 0.1 * k, 0.16 * k); add(LX, -0.05 * k, 0.12 * k, -0.16 * k); p[HRZ] += 0.35 * k; p[HRY] += 0.5 * k; p[CRY] += 0.25 * k; p[FRX] += 0.13 * k; p[FRY] += 0.05 * k; p[WRX] += 0.8 * k; p[GRIP] *= 1 - k;
  }

  // Bacia e peito, no espaço da figura
  const hipY = a.hip[0][1];
  pose(pelvis, 0, p[PX], hipY + p[PY], p[PZ], p[PRX], p[PRY], p[PRZ], 0, hipY, 0);
  pose(local, 0, 0, a.waist, 0, p[CRX], p[CRY], p[CRZ], 0, a.waist, 0);
  multiply(chest, 0, pelvis, 0, local, 0);
  out.set(pelvis, base + H.PELVIS * 12);
  out.set(chest, base + H.CHEST * 12);
  pose(local, 0, 0, a.neck, 0, p[HRX], p[HRY], p[HRZ], 0, a.neck, 0);
  multiply(out, base + H.HEAD * 12, chest, 0, local, 0);
  pose(local, 0, -0.1, a.neck - 0.02, 0, 0.04 * sin(t * 1.9), 0, -p[CAPE], -0.1, a.neck - 0.02, 0);
  multiply(out, base + H.CAPE * 12, chest, 0, local, 0);

  // Pernas: no estribo, acompanham a bacia; de pé, o chão
  const own = limbsOf(a);
  const armR = own[0], armL = own[1], legR = own[2], legL = own[3];
  for (let i = 0; i < 2; i++) {
    const hip = a.hip[i], foot = a.foot[i];
    const k = i ? FLX : FRX;
    let fx = foot[0] + p[k], fy = foot[1] + p[k + 1], fz = foot[2] + p[k + 2];
    if (a.seated) { transform(pelvis, 0, foot[0], foot[1] + p[k + 1], foot[2]); fx = v[0]; fy = v[1]; fz = v[2]; }
    transform(pelvis, 0, hip[0], hip[1], hip[2]);
    const upper = i ? H.THIGH_L : H.THIGH_R, lower = upper + 1, sole = upper + 2;
    reach(out, base + upper * 12, base + lower * 12, i ? legL : legR, v[0], v[1], v[2], fx, fy, fz, 1, 0.12, i ? -0.18 : 0.18);
    pose(out, base + sole * 12, v[0], v[1], v[2], 0, 0, p[k + 3], foot[0], foot[1], foot[2]);
  }

  // Mão da arma e a outra, que segura a arma, puxa a corda ou leva o escudo
  const right = a.hand[0], left = a.hand[1];
  const bow = a.handling === "bow";
  const handR = base + H.HAND_R * 12, handL = base + H.HAND_L * 12;
  const arm = (i: number, tx: number, ty: number, tz: number) => {
    const s = i ? -1 : 1;
    const from = a.shoulder[i];
    transform(chest, 0, from[0], from[1], from[2]);
    const x = v[0], y = v[1], z = v[2];
    const px = chest[0] * -0.5 + chest[1] * -0.75 + chest[2] * s * 0.55, py = chest[4] * -0.5 + chest[5] * -0.75 + chest[6] * s * 0.55, pz = chest[8] * -0.5 + chest[9] * -0.75 + chest[10] * s * 0.55;
    reach(out, base + (i ? H.ARM_L : H.ARM_R) * 12, base + (i ? H.FORE_L : H.FORE_R) * 12, i ? armL : armR, x, y, z, tx, ty, tz, px, py, pz);
  };
  /** Prende o osso da mão `i` onde o braço chegou, com a inclinação pedida, em relação ao peito. */
  const hold = (at: number, i: number, k: number) => {
    const x = v[0], y = v[1], z = v[2];
    const hand = a.hand[i];
    pose(local, 0, 0, 0, 0, p[k], p[k + 1], p[k + 2], 0, 0, 0);
    chestTurn.set(chest); chestTurn[3] = chestTurn[7] = chestTurn[11] = 0;
    multiply(out, at, chestTurn, 0, local, 0);
    out[at + 3] = x - (out[at] * hand[0] + out[at + 1] * hand[1] + out[at + 2] * hand[2]);
    out[at + 7] = y - (out[at + 4] * hand[0] + out[at + 5] * hand[1] + out[at + 6] * hand[2]);
    out[at + 11] = z - (out[at + 8] * hand[0] + out[at + 9] * hand[1] + out[at + 10] * hand[2]);
  };
  const g = clamp(p[GRIP]);
  if (bow) {
    transform(chest, 0, left[0] + p[LX], left[1] + p[LY], left[2] + p[LZ]);
    arm(1, v[0], v[1], v[2]);
    hold(handL, 1, SRX);
    // O meio da corda vai da linha do arco até a mão que puxa
    const pull = clamp(p[DRAW]);
    const slack = 0.13 * (1 - pull);
    const nock = base + H.NOCK * 12;
    pose(local, 0, slack, 0, 0, 0, 0, 0, 0, 0, 0);
    multiply(out, nock, out, handL, local, 0);
    // A corda, puxada, está a 0,18 atrás do arco, na altura da mão esquerda
    transform(out, nock, left[0] - 0.175, left[1], left[2] + 0.012);
    const nx = v[0], ny = v[1], nz = v[2];
    transform(chest, 0, right[0] + p[RX], right[1] + p[RY], right[2] + p[RZ]);
    arm(0, v[0] + (nx - v[0]) * g, v[1] + (ny - v[1]) * g, v[2] + (nz - v[2]) * g);
    hold(handR, 0, WRX);
    if (p[HIDE] > 0.5 || p[GRIP] < 0.5) out.fill(0, base + H.ARROW * 12, base + H.ARROW * 12 + 12);
    else out.copyWithin(base + H.ARROW * 12, nock, nock + 12);
  } else {
    transform(chest, 0, right[0] + p[RX], right[1] + p[RY], right[2] + p[RZ]);
    arm(0, v[0], v[1], v[2]);
    hold(handR, 0, WRX);
    transform(out, handR, right[0] + grip[0], right[1] + grip[1], right[2] + grip[2]);
    const gx = v[0], gy = v[1], gz = v[2];
    transform(chest, 0, left[0] + p[LX], left[1] + p[LY], left[2] + p[LZ]);
    arm(1, v[0] + (gx - v[0]) * g, v[1] + (gy - v[1]) * g, v[2] + (gz - v[2]) * g);
    hold(handL, 1, SRX);
  }

  if (a.worker) {
    const tool = m.carrying ? (m.carrying === "ore" ? H.ORE : H.LOG)
      : m.labor < 0.05 || m.work === "Chopping" ? H.AXE
      : m.work === "Mining" ? H.PICK : m.work === "Building" ? H.HAMMER : m.work === "Farming" ? H.HOE : -1;
    for (let i: number = H.AXE; i <= H.ORE; i++) {
      const at = base + i * 12;
      if (i !== tool) out.fill(0, at, at + 12);
      else if (i >= H.LOG) out.set(chest, at);
      else out.copyWithin(at, handR, handR + 12);
    }
  } else if (a.handling === "throw" && p[HIDE] > 0.5) {
    // O dardo já foi: some da mão até ele pegar outro
    for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) out[handR + i] = 0;
    transform(out, base + H.FORE_R * 12, right[0], right[1], right[2]);
    out[handR + 3] = v[0]; out[handR + 7] = v[1]; out[handR + 11] = v[2];
  }
  const count = a.worker ? H.ORE + 1 : bow ? H.ARROW + 1 : H.CAPE + 1;
  settle(a, parent, out, count);
}
/** Quanto já caiu cada um dos que estão em volta de uma máquina ou de uma mula: eles caem sozinhos. */
let collapse = 0;
const chestTurn = new Float32Array(12);
const place = new Float32Array(12);
/** Do espaço da figura para o da unidade, seguindo o osso que a leva. */
function settle(a: Person | Beast | Part, parent: number, out: M, count: number): void {
  place.set(a.place);
  if (collapse > 0 && a.parent === 0 && a.type !== "part") {
    const side = (a.base + (a.type === "person" ? 1 : 0)) % 2 ? 1 : -1;
    const lying = a.type === "person" ? 1.42 * side * collapse : 0;
    pose(local, 0, 0, 0.09 * collapse, 0, a.type === "beast" ? 1.3 * side * collapse : 0, 0, lying, 0, 0, 0);
    multiply(place, 0, place, 0, local, 0);
  }
  multiply(place, 0, out, parent, place, 0);
  for (let i = 0; i < count; i++) multiply(out, (a.base + i) * 12, place, 0, out, (a.base + i) * 12);
}

const TROT = [0, 0.5, 0.5, 0];
const GALLOP = [0, 0.11, 0.5, 0.62];
const AMBLE = [0, 0.5, 0.78, 0.28];

function beast(a: Beast, m: Motion, out: M): void {
  const base = a.base * 12;
  const seed = m.seed * 2.31 + a.base;
  const t = m.time + seed;
  const k = m.move;
  const gallop = !a.heavy && !a.harnessed && m.speed > 3.3;
  const [order, duty] = a.heavy ? [AMBLE, 0.62] : gallop ? [GALLOP, 0.3] : [TROT, 0.44];
  const leg = a.hips[0][1];
  const stride = a.stride * (gallop ? 1.25 : 0.8);
  const cycle = m.distance / stride + seed;
  const scale = Math.hypot(a.place[0], a.place[4], a.place[8]) || 1;
  const length = min(leg * 0.62, ((stride / scale) * duty) / 2);
  const free = a.harnessed || a.heavy ? 0 : m.fight;
  blow(m);
  const w = wind * m.fight, h = hit * m.fight;
  // Empina no preparo do golpe
  const rear = (w * 0.24 - h * 0.05) * free;
  const beat = cycle * TAU;
  const bob = (gallop ? 0.05 * sin(beat - 1) : a.heavy ? 0.012 * cos(beat * 2) : 0.022 * cos(beat * 2 + 0.6)) * k - 0.025 * k;
  const pitch = (gallop ? 0.1 * sin(beat + 0.6) : 0.012 * sin(beat * 2)) * k + rear;
  const idle = 1 - k;
  const jolt = m.reaction ? bump(m.reacted) : 0;
  const hip = a.hips[0];
  pose(out, base, hip[0] + (gallop ? 0 : 0), hip[1] + bob - 0.03 * jolt, 0.008 * sin(t * 0.5) * idle, 0.03 * sin(beat) * k * (a.heavy ? 1.4 : 0.5) + 0.12 * jolt * (m.seed % 2 ? 1 : -1), 0, pitch, hip[0], hip[1], 0);

  // Pescoço e cabeça: acompanham o passo; parados, pastam ou sacodem a crina
  const graze = a.heavy || a.harnessed ? 0 : ease(gesture(t, 17, 6.5) * 1.6) * idle * (1 - m.fight);
  const toss = gesture(t + 6, 8, 0.9) * idle;
  const nod = gallop ? 0.13 * sin(beat + 2.4) : 0.06 * sin(beat * 2);
  pose(local, 0, a.neck[0], a.neck[1], 0, 0, 0.22 * gesture(t + 3, 12, 2.4) * idle, nod * k - (gallop ? 0.22 * k : 0) - 1.25 * graze + 0.2 * toss - rear * 0.8 - 0.1 * h, a.neck[0], a.neck[1], 0);
  multiply(out, base + Q.NECK * 12, out, base, local, 0);
  pose(local, 0, a.head[0], a.head[1], 0, 0.1 * toss, 0.18 * gesture(t + 1, 10, 1.8) * idle, 0.3 * graze - 0.25 * toss - nod * 0.5 * k + 0.2 * w * free, a.head[0], a.head[1], 0);
  multiply(out, base + Q.HEAD * 12, out, base + Q.NECK * 12, local, 0);
  const swish = gesture(t, 4.3, 1.1);
  pose(local, 0, a.tail[0], a.tail[1], 0, 0.5 * sin(t * 6) * swish * idle + 0.1 * sin(t * 1.1), 0, -(gallop ? 0.75 : 0.25) * k - 0.12 * sin(beat * 2) * k, a.tail[0], a.tail[1], 0);
  multiply(out, base + Q.TAIL * 12, out, base, local, 0);

  const legs = limbsOf(a);
  for (let i = 0; i < 4; i++) {
    const hip = a.hips[i], foot = a.feet[i];
    const fx = foot[0], fy = foot[1], fz = foot[2];
    step(cycle + order[i], duty, length, leg * (gallop ? 0.26 : 0.17));
    let x = fx + v[0] * k, y = fy + v[1] * k;
    if (i > 1 && rear > 0) { x += 0.12 * rear * (i === 2 ? 3 : 2); y += rear * (i === 2 ? 1.9 : 1.5); }
    // Parado, descansa uma pata ou cava o chão
    if (i === 2 && !a.heavy) y += 0.05 * gesture(t + 2, 11, 0.8) * idle, x += 0.08 * sin(t * 9) * gesture(t + 2, 11, 1.6) * idle;
    if (m.dying > 0) x += 0.1 * ease(m.dying * 2) * (i % 2 ? 1 : -1);
    transform(out, base, hip[0], hip[1], hip[2]);
    reach(out, base + (Q.LEGS + i * 2) * 12, base + (Q.LEGS + i * 2 + 1) * 12, legs[i], v[0], v[1], v[2], x, y, fz, i < 2 ? -1 : 1, 0.1, 0);
  }
  if (a.trunk && a.tip && a.ears) {
    // Tromba que balança e se ergue no golpe; orelhas que abanam
    const curl = 0.12 * sin(t * 1.1) + 0.5 * gesture(t, 13, 3) * idle + 1.1 * w - 0.35 * h;
    pose(local, 0, a.trunk[0], a.trunk[1], 0, 0.12 * sin(t * 0.8), 0, curl, a.trunk[0], a.trunk[1], 0);
    multiply(out, base + Q.TRUNK * 12, out, base + Q.HEAD * 12, local, 0);
    pose(local, 0, a.tip[0], a.tip[1], 0, 0, 0, curl * 1.2 + 0.1 * sin(t * 1.7), a.tip[0], a.tip[1], 0);
    multiply(out, base + Q.TIP * 12, out, base + Q.TRUNK * 12, local, 0);
    const flap = 0.18 + 0.22 * sin(t * 2.1) + 0.35 * m.fight;
    for (const [i, ear] of a.ears.entries()) {
      pose(local, 0, ear[0], ear[1], ear[2], 0, (i ? 1 : -1) * -flap, 0, ear[0], ear[1], ear[2]);
      multiply(out, base + (i ? Q.EAR_L : Q.EAR_R) * 12, out, base + Q.HEAD * 12, local, 0);
    }
  }
  settle(a, a.parent * 12, out, a.trunk ? Q.EAR_L + 1 : Q.LEGS + 8);
}

function part(a: Part, m: Motion, out: M): void {
  const o = a.base * 12;
  const [x, y, z] = a.pivot;
  const t = m.time + a.phase + m.seed;
  // Disparo: sai de uma vez e volta devagar
  const shot = m.since < 90 ? min(1, m.since / 0.09) * (1 - ease((m.since - 0.3) / 1.1)) : 0;
  switch (a.drive) {
    case "wheel": {
      const scale = Math.hypot(a.place[0], a.place[4], a.place[8]) || 1;
      pose(out, o, x, y, z, 0, 0, -m.distance / (a.size * scale), x, y, z);
      break;
    }
    case "propeller": pose(out, o, x, y, z, m.time * 26 * a.size, 0, 0, x, y, z); break;
    case "throw": pose(out, o, x, y, z, 0, 0, -a.size * shot + (m.until < 0.3 ? 0.06 * sin(m.time * 60) : 0), x, y, z); break;
    case "recoil": pose(out, o, x - a.size * (m.since < 90 ? min(1, m.since / 0.05) * (1 - ease((m.since - 0.12) / 0.8)) : 0), y, z, 0, 0, 0.12 * max(0, 1 - m.since / 0.3), x, y, z); break;
    case "string": pose(out, o, x + a.size * shot, y, z, 0, 0, 0, x, y, z); break;
    case "load": {
      // A munição some no disparo, até recarregarem
      pose(out, o, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      if (m.since < a.size) out.fill(0, o, o + 12);
      break;
    }
    case "ram": {
      blow(m, 0.6, 0.5);
      pose(out, o, x + a.size * (hit - wind) * m.fight, y, z, 0, 0, 0.05 * sin(t * 2) * m.move, x, y, z);
      break;
    }
    case "sail": {
      // Enfuna: estica a vela para a frente do mastro
      pose(out, o, x, y, z, 0, 0.05 * sin(t * 0.7), 0, x, y, z);
      const belly = 1 + 0.22 * sin(t * 1.3) + 0.25 * m.move;
      for (const r of [0, 4, 8]) { out[o + r + 3] += out[o + r] * x * (1 - belly); out[o + r] *= belly; }
      break;
    }
    case "flag": pose(out, o, x, y, z, 0.4 * a.size * sin(t * 2.3), a.size * (0.5 * sin(t * 1.9) + 0.25 * sin(t * 4.7)), 0, x, y, z); break;
    case "oar": {
      // Remada: a pá vai para trás na água e volta por cima; quanto mais longe do casco, mais anda
      const beat = m.time * 4.4 + m.seed;
      const sweep = 0.6 * cos(beat) * m.move, lift = (0.32 + 0.32 * sin(beat)) * m.move;
      pose(out, o, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      out[o + 2] = a.size * sweep; out[o + 3] = -abs(z) * sweep;
      out[o + 6] = a.size * lift; out[o + 7] = -abs(z) * lift;
      break;
    }
  }
  settle(a, a.parent * 12, out, 1);
}

/** Preenche `out` com uma matriz 3x4 por osso de `rig`. */
export function animate(rig: Rig, m: Motion, out: Float32Array): void {
  const fall = m.dying > 0 ? ease(m.dying * 4.6) : 0;
  const crew = rig.actors.some((a) => a.type === "person" && a.parent === 0 && !a.seated) && rig.actors.length > 1;
  collapse = crew ? fall : 0;
  if (crew && !m.vessel) pose(out, 0, 0, -0.7 * ease((m.dying - 0.72) / 0.28), 0, 0.09 * fall, 0, -0.05 * fall, 0, 0, 0);
  else if (m.vessel) pose(out, 0, 0, -0.9 * ease(m.dying), 0, 0.5 * fall, 0, -0.35 * fall, 0, 0, 0);
  else {
    // Gente cai de costas ou de bruços, e o resto tomba de lado
    const alone = rig.actors.length === 1 && rig.actors[0].type === "person";
    const side = m.seed % 2 ? 1 : -1;
    const low = 0.09 * fall - 0.7 * ease((m.dying - 0.72) / 0.28);
    pose(out, 0, 0, low, 0, alone ? 0.15 * side * fall : 1.3 * side * fall, 0, alone ? 1.42 * side * fall : 0, 0, 0, 0);
  }
  for (const a of rig.actors) {
    if (a.type === "person") person(a, m, out);
    else if (a.type === "beast") beast(a, m, out);
    else part(a, m, out);
  }
}
