// Malhas de unidade: formas arredondadas e, em cada vértice, os ossos que o movem.
// Os ossos de cada figura estão em `rig.ts`, e quem os move é `animate.ts`.

import * as THREE from "three";
import { Builder, type Paint } from "../architecture/builder";
import { BRONZE, GOLD, IRON } from "../architecture/kit";
import type { Rgb } from "../lowpoly";
import type { Actor, Rig } from "./rig";

type V3 = THREE.Vector3;
export type Point = [number, number, number];
/** Osso que leva o vértice, ou dois ossos e quanto vale o segundo, de 0 a 1. Contados a partir do primeiro da figura. */
export type Skin = number | [number, number, number];
type Skinning = Skin | ((p: V3) => Skin);
/** Seção de um tubo: centro, raio (ou raio no plano vertical e raio lateral) e osso. */
export interface Ring { at: Point; r: number | [number, number]; skin?: Skin }

const TAU = Math.PI * 2;
/** Faces vizinhas até uns 60° uma da outra são desenhadas como uma superfície curva só. */
const CREASE = 0.5;
const vec = ([x, y, z]: Point) => new THREE.Vector3(x, y, z);

/** Metais brilham: são reconhecidos pela proporção entre as cores, que `tint` não muda. */
const METALS: Rgb[] = [BRONZE, GOLD, IRON, [0.36, 0.39, 0.43], [0.66, 0.4, 0.12]];
const isMetal = (color: Rgb) => METALS.some((metal) => {
  const k = color[0] / metal[0];
  return k > 0.4 && Math.abs(color[1] - metal[1] * k) < 0.015 * k && Math.abs(color[2] - metal[2] * k) < 0.015 * k;
});

export class Figure extends Builder {
  readonly actors: Actor[] = [];
  bones = 1;
  private base = 0;
  private skin: Skinning = 0;
  private skins: number[] = [];

  /** `coarse` tira lados e miudezas, para quando as unidades são só alguns pixels na tela. */
  constructor(readonly coarse = false) {
    super();
  }

  /** Reserva `count` ossos para uma figura com a origem aqui e a desenha no espaço dela. */
  actor<T extends Actor>(count: number, make: (place: { base: number; parent: number; place: number[] }) => T, draw: () => void): T {
    const outer = [this.matrix, this.base, this.skin] as const;
    const m = this.matrix.elements;
    const parent = typeof this.skin === "number" ? this.base + this.skin : 0;
    const made = make({ base: this.bones, parent, place: [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]] });
    this.actors.push(made);
    [this.matrix, this.base, this.skin] = [new THREE.Matrix4(), this.bones, 0];
    this.bones += count;
    draw();
    [this.matrix, this.base, this.skin] = outer;
    return made;
  }

  /** Escala em que se desenha agora, contada da figura de fora. */
  get scale(): number {
    return this.matrix.getMaxScaleOnAxis();
  }

  /** O que `draw` desenha acompanha o osso; a função recebe o ponto no espaço da figura. */
  on(skin: Skinning, draw: () => void): void {
    const outer = this.skin;
    this.skin = skin;
    draw();
    this.skin = outer;
  }

  private vertex(p: V3, n: V3, color: Rgb, shine: number, skin?: Skin): void {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(color[0], color[1], color[2], shine);
    const s = skin ?? (typeof this.skin === "function" ? this.skin(p) : this.skin);
    if (typeof s === "number") this.skins.push(this.base + s, 0, 0, 0);
    else this.skins.push(this.base + s[0], this.base + s[1], Math.round(Math.min(1, Math.max(0, s[2])) * 255), 0);
  }

  override tri(a: V3, b: V3, c: V3, color: Rgb): void {
    const [p, q, r] = [a, b, c].map((v) => v.clone().applyMatrix4(this.matrix));
    const normal = q.clone().sub(p).cross(r.clone().sub(p)).normalize();
    const shine = isMetal(color) ? 1 : 0;
    for (const v of [p, q, r]) this.vertex(v, normal, color, shine);
  }

  /** Superfície entre anéis de pontos, curva onde as faces quase se alinham. `closed` fecha cada anel. */
  surface(rings: V3[][], color: Paint, { closed = true, skins }: { closed?: boolean; skins?: (Skin | undefined)[] } = {}): void {
    const points = rings.map((ring) => ring.map((p) => p.clone().applyMatrix4(this.matrix)));
    const sides = points[0].length;
    const [rows, columns] = [points.length - 1, closed ? sides : sides - 1];
    const faces = points.slice(0, -1).map((ring, i) => Array.from({ length: columns }, (_, k) => {
      const l = (k + 1) % sides;
      return points[i + 1][l].clone().sub(ring[k]).cross(points[i + 1][k].clone().sub(ring[l])).normalize();
    }));
    const normal = new THREE.Vector3();
    const smooth = (i: number, k: number, ri: number, rk: number) => {
      const own = faces[i][k];
      normal.set(0, 0, 0);
      for (const y of [ri - 1, ri]) for (const x of [rk - 1, rk]) {
        if (y < 0 || y >= rows || (!closed && (x < 0 || x >= columns))) continue;
        const other = faces[y][(x + columns) % columns];
        if (other.dot(own) > CREASE) normal.add(other);
      }
      return normal.lengthSq() ? normal.normalize() : own;
    };
    for (let i = 0; i < rows; i++) {
      for (let k = 0; k < columns; k++) {
        const paint = typeof color === "function" ? color(i, k) : color;
        const shine = isMetal(paint) ? 1 : 0;
        const l = (k + 1) % sides;
        const corner = (ri: number, rk: number) => this.vertex(points[ri][rk % sides], smooth(i, k, ri, rk), paint, shine, skins?.[ri]);
        if (points[i + 1][k].distanceToSquared(points[i + 1][l]) > 1e-9) [[i, k], [i + 1, k + 1], [i + 1, k]].forEach(([y, x]) => corner(y, x));
        if (points[i][k].distanceToSquared(points[i][l]) > 1e-9) [[i, k], [i, k + 1], [i + 1, k + 1]].forEach(([y, x]) => corner(y, x));
      }
    }
  }

  /** Tubo por seções, com as pontas arredondadas: braços, pernas, pescoços, caudas. */
  tube(rings: Ring[], color: Paint, sides = 7): void {
    if (this.coarse) sides = Math.min(4, sides);
    const centers = rings.map((ring) => vec(ring.at));
    const around: V3[][] = [];
    const skins: (Skin | undefined)[] = [];
    rings.forEach(({ r, skin }, i) => {
      const dir = centers[Math.min(i + 1, centers.length - 1)].clone().sub(centers[Math.max(0, i - 1)]).normalize();
      // Lado estável: horizontal, salvo em tubos ao longo do próprio Z.
      const side = Math.abs(dir.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      side.addScaledVector(dir, -side.dot(dir)).normalize();
      const up = dir.clone().cross(side);
      const [ru, rs] = typeof r === "number" ? [r, r] : r;
      const circle = (scale: number, push: number) => Array.from({ length: sides }, (_, k) => {
        const angle = (TAU * k) / sides;
        return centers[i].clone().addScaledVector(dir, push).addScaledVector(up, Math.cos(angle) * ru * scale).addScaledVector(side, -Math.sin(angle) * rs * scale);
      });
      const cap = Math.min(ru, rs);
      if (i === 0) around.push(circle(0, -cap * 0.55)), skins.push(skin);
      around.push(circle(1, 0)), skins.push(skin);
      if (i === rings.length - 1) around.push(circle(0, cap * 0.55)), skins.push(skin);
    });
    this.surface(around, typeof color === "function" ? (row, k) => color(Math.min(rings.length - 2, Math.max(0, row - 1)), k) : color, { skins });
  }

  /** Lâmina entre pontos: larga no plano da arma e fina de lado, com a ponta afilada. */
  blade(points: Point[], width: number, color: Rgb): void {
    this.tube([...points.map((at, i): Ring => {
      const w = width * (i === points.length - 1 ? 0.25 : i ? 0.72 : 0.6);
      return { at, r: [w, Math.max(0.006, w * 0.2)] };
    })], (_, k) => color.map((c) => Math.min(1, c * (k % 2 ? 0.85 : 1.12))) as Rgb, 4);
  }

  override beam(from: Point, to: Point, thick: number, color: Rgb): void {
    if (this.coarse && thick < 0.018) return;
    const [p, q] = [vec(from), vec(to)];
    const dir = q.clone().sub(p).normalize();
    const side = (Math.abs(dir.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(dir)).normalize();
    const up = dir.clone().cross(side);
    const sides = thick < 0.03 || this.coarse ? 3 : thick < 0.05 ? 5 : 7;
    const r = thick * 0.56;
    const circle = (center: V3, scale = 1) => Array.from({ length: sides }, (_, k) => {
      const angle = (TAU * (k + 0.5)) / sides;
      return center.clone().addScaledVector(up, Math.cos(angle) * r * scale).addScaledVector(side, -Math.sin(angle) * r * scale);
    });
    this.surface([circle(p, 0), circle(p), circle(q), circle(q, 0)], color);
  }

  override box(x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb): void {
    if (this.coarse && Math.max(w, h, d) < 0.06) return;
    super.box(x, y, z, w, h, d, color);
  }

  override loftX(sections: [number, number, number, number][], color: Paint, sides = 8): void {
    this.loft(sections.map(([x, y, ry, rz]) => (cos, sin) => new THREE.Vector3(x, y + cos * ry, sin * rz)), color, sides, true, true);
  }

  override loftY(sections: [number, number, number, number?][], color: Paint, sides = 8): void {
    this.loft(sections.map(([y, rx, rz, x = 0]) => (cos, sin) => new THREE.Vector3(x + cos * rx, y, sin * rz)), color, sides, false, false);
  }

  override lathe(x: number, y: number, z: number, profile: [number, number][], color: Rgb, sides = 10, stripe = 1): void {
    const striped = color.map((c) => c * stripe) as Rgb;
    this.loft(profile.map(([r, h]) => (cos, sin) => new THREE.Vector3(x + cos * r, y + h, z + sin * r)), (_, k) => (k % 2 ? striped : color), sides, false, false);
  }

  private loft(rows: ((cos: number, sin: number) => V3)[], color: Paint, sides: number, start: boolean, alongX: boolean): void {
    if (this.coarse) sides = Math.min(5, sides);
    const ring = (at: (cos: number, sin: number) => V3) => Array.from({ length: sides }, (_, k) => {
      const angle = ((alongX ? 1 : -1) * TAU * (k + 0.5)) / sides;
      return at(Math.cos(angle), Math.sin(angle));
    });
    const rings = rows.map(ring);
    const flat = (points: V3[]) => {
      const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / sides);
      return points.map(() => center.clone());
    };
    const last = rows.length - 2;
    rings.push(flat(rings[rings.length - 1]));
    if (start) rings.unshift(flat(rings[0]));
    const shift = start ? 1 : 0;
    this.surface(rings, typeof color === "function"
      ? (row, k) => color(Math.min(last, Math.max(0, row - shift)), alongX ? k : (2 * sides - 2 - k) % sides) : color);
  }

  /** Pano visto dos dois lados: capas, bandeiras. `at` recebe a posição ao longo (0 a 1) e através (-1 a 1). */
  cloth(rows: number, columns: number, at: (t: number, s: number) => Point, color: Paint, skin?: (t: number, s: number) => Skin): void {
    for (const back of [false, true]) {
      const rings = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns + 1 }, (_, k) => {
        const [x, y, z] = at(i / rows, ((back ? columns - k : k) / columns) * 2 - 1);
        return new THREE.Vector3(x, y, z);
      }));
      const paint: Paint = typeof color === "function" ? (row, k) => color(row, back ? columns - 1 - k : k) : color;
      this.surface(rings, paint, { closed: false, skins: skin ? rings.map((_, i) => skin(i / rows, 0)) : undefined });
    }
  }

  override get triangles(): number {
    return this.positions.length / 9;
  }

  /** Geometria comum, sem ossos. */
  override build(): THREE.BufferGeometry {
    this.colors = this.colors.filter((_, i) => i % 4 < 3);
    return super.build();
  }

  /** Geometria compacta: 24 bytes por vértice, com a cor em raiz quadrada, que `crowd.ts` desfaz. */
  rigged(): { geometry: THREE.BufferGeometry; rig: Rig } {
    const count = this.positions.length / 3;
    // Vértices iguais viram um só: a placa de vídeo os calcula uma vez, na cena e na sombra
    const seen = new Map<string, number>();
    const index = new Uint32Array(count);
    const position: number[] = [];
    const [normal, color, skin]: number[][] = [[], [], []];
    for (let i = 0; i < count; i++) {
      const p = [0, 1, 2].map((k) => Math.round(this.positions[i * 3 + k] * 4096));
      const n = [0, 1, 2].map((k) => Math.round(this.normals[i * 3 + k] * 127));
      const c = [0, 1, 2].map((k) => Math.round(Math.sqrt(Math.min(1, Math.max(0, this.colors[i * 4 + k]))) * 255));
      const s = this.skins.slice(i * 4, i * 4 + 4);
      const key = `${p},${n},${c},${s}`;
      let at = seen.get(key);
      if (at === undefined) {
        seen.set(key, (at = seen.size));
        position.push(this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]);
        normal.push(...n, 0);
        color.push(...c, this.colors[i * 4 + 3] * 255);
        skin.push(...s);
      }
      index[i] = at;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(seen.size < 65536 ? new Uint16Array(index) : index, 1));
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.Int8BufferAttribute(new Int8Array(normal), 4, true));
    geometry.setAttribute("color", new THREE.Uint8BufferAttribute(new Uint8Array(color), 4, true));
    geometry.setAttribute("skin", new THREE.Uint8BufferAttribute(new Uint8Array(skin), 4));
    return { geometry, rig: { bones: this.bones, actors: this.actors } };
  }
}
