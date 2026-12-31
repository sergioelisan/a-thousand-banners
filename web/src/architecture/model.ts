// Construções vistas de perto: as mesmas peças de `Builder`, com relevo. A pedra ganha blocos salientes, a madeira
// vira tábuas, as telhas são assentadas uma a uma, o que é redondo fica liso e cada canto recebe a sua sombra.
// Sem `fine`, as peças são as simples, para quando a câmera está longe e cada construção tem poucos pixels.

import * as THREE from "three";
import { tint, v3, type Rgb } from "../lowpoly";
import { Builder, QUARTER, speckle, type Paint } from "./builder";
import { BRONZE, GOLD, IRON, WOOD } from "./kit";

type V3 = THREE.Vector3;
type Outline = [number, number][];
const TAU = Math.PI * 2;

/** A câmera e o sol têm direção fixa: o que nenhum dos dois vê não precisa existir. Ver `camera.ts` e `main.ts`. */
const EYE = v3(Math.SQRT1_2 * Math.cos(Math.PI / 6), 0.5, Math.SQRT1_2 * Math.cos(Math.PI / 6));
const SUN = v3(-12, 16, 5).normalize();

/** `tint` não muda a proporção entre as cores: é por ela que se reconhece o material. */
const like = (color: Rgb, [r, g, b]: Rgb, slack: number) => {
  const k = color[0] / r;
  return k > 0.25 && Math.abs(color[1] - g * k) < slack * k && Math.abs(color[2] - b * k) < slack * k;
};
const METALS: Rgb[] = [BRONZE, GOLD, IRON];
const isMetal = (color: Rgb) => METALS.some((metal) => like(color, metal, 0.004));
const isWood = (color: Rgb) => like(color, WOOD, 0.015);
const isThatch = (color: Rgb) => !isMetal(color) && straw(color);
const straw = ([r, g, b]: Rgb) => g / r > 0.58 && g / r < 0.8 && b / r < 0.38;
/** Pedra: cores apagadas, nem madeira nem pintura. */
const isStone = ([r, g, b]: Rgb) => Math.max(r, g, b) - Math.min(r, g, b) < Math.max(r, g, b) * 0.36 && Math.max(r, g, b) > 0.16;
/** Telhado de barro ou esmaltado, para as cúpulas e os cones. */
const isTile = ([r, g, b]: Rgb) => (r > g * 2.2 && r > b * 2.4 && r < 0.6) || b > r * 1.12 || (g > r * 1.3 && g > b);
/** Ardósia, chumbo e cobre: placas planas, e não telhas de canudo. */
const isSlate = ([r, g, b]: Rgb) => r < Math.max(g, b) * 1.18;

export class Model extends Builder {
  private index: number[] = [];
  private shine: number[] = [];

  constructor(override readonly fine = true) {
    super();
  }

  /** Tamanho com que uma unidade daqui sai no mapa. */
  private get unit(): number {
    return this.matrix.getMaxScaleOnAxis();
  }

  private hidden(n: V3): boolean {
    return n.dot(EYE) <= 0.001 && n.dot(SUN) <= 0.001;
  }

  private vertex(p: V3, n: V3, color: Rgb, shine: number): number {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(color[0], color[1], color[2]);
    this.shine.push(shine);
    return this.shine.length - 1;
  }

  override tri(a: V3, b: V3, c: V3, color: Rgb): void {
    const [p, q, r] = [a, b, c].map((v) => v.clone().applyMatrix4(this.matrix));
    const n = q.clone().sub(p).cross(r.clone().sub(p)).normalize();
    if (this.hidden(n)) return;
    const shine = isMetal(color) ? 1 : 0;
    this.index.push(this.vertex(p, n, color, shine), this.vertex(q, n, color, shine), this.vertex(r, n, color, shine));
  }

  override quad(a: V3, b: V3, c: V3, d: V3, color: Rgb): void {
    const [p, q, r, s] = [a, b, c, d].map((v) => v.clone().applyMatrix4(this.matrix));
    const n = r.clone().sub(p).cross(s.clone().sub(q)).normalize();
    if (this.hidden(n)) return;
    const shine = isMetal(color) ? 1 : 0;
    const [i, j, k, l] = [p, q, r, s].map((v) => this.vertex(v, n, color, shine));
    this.index.push(i, j, k, i, k, l);
  }

  /** Quadrilátero curvo, com uma normal por canto. */
  private curved(points: V3[], normals: V3[], color: Rgb): void {
    const placed = points.map((v) => v.clone().applyMatrix4(this.matrix));
    const turn = new THREE.Matrix3().getNormalMatrix(this.matrix);
    const n = normals.map((v) => v.clone().applyMatrix3(turn).normalize());
    if (n.every((v) => this.hidden(v))) return;
    const shine = isMetal(color) ? 1 : 0;
    const [i, j, k, l] = placed.map((p, at) => this.vertex(p, n[at], color, shine));
    this.index.push(i, j, k, i, k, l);
  }

  override get triangles(): number {
    return this.index.length / 3;
  }

  override box(x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb): void {
    const { unit } = this;
    const [thin, mid, long] = [w, h, d].sort((p, q) => p - q);
    if (!this.fine || long * unit < 0.1) return this.plain(x, y, z, w, h, d, color);
    if ((isWood(color) || (isThatch(color) && thin === h)) && mid * unit > 0.1) {
      // Tábuas ao longo do lado maior, cada uma com o seu tom e um pouco mais ou menos saliente
      const count = Math.min(isWood(color) ? 9 : 14, Math.max(2, Math.round((mid * unit) / 0.06)));
      const step = mid / count;
      for (let i = 0; i < count; i++) {
        const shift = (i + 0.5) * step - mid / 2;
        const seed = speckle(i, x * 9 + z * 4, y * 7 + mid);
        const tone = tint(color, 0.82 + 0.36 * seed);
        const less = Math.min(thin * 0.2, 0.008) * speckle(i, 5, x + y + z);
        const cut = step * 0.94;
        if (mid === w) this.plain(x + shift, y, z, cut, h - (h === thin ? less : 0), d - (d === thin ? less : 0), tone);
        else if (mid === h) this.plain(x, y + h / 2 + shift - cut / 2, z, w - (w === thin ? less : 0), cut, d - (d === thin ? less : 0), tone);
        else this.plain(x, y, z + shift, w - (w === thin ? less : 0), h - (h === thin ? less : 0), cut, tone);
      }
      return;
    }
    if (thin * unit < 0.03) return this.plain(x, y, z, w, h, d, color);
    // Quinas de cima gastas: o chanfro pega a luz
    const c = Math.min(0.016 / unit, thin * 0.22);
    const p = (sx: number, sz: number, up: number, inset: number) => v3(x + sx * (w / 2 - inset), y + up, z + sz * (d / 2 - inset));
    const ring = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    ring.forEach(([sx, sz], i) => {
      const [tx, tz] = ring[(i + 1) % 4];
      const tone = [1, 0.95, 0.9, 0.86][i];
      this.quad(p(sx, sz, 0, 0), p(tx, tz, 0, 0), p(tx, tz, h - c, 0), p(sx, sz, h - c, 0), tint(color, tone));
      this.quad(p(sx, sz, h - c, 0), p(tx, tz, h - c, 0), p(tx, tz, h, c), p(sx, sz, h, c), tint(color, 1.16));
    });
    this.quad(p(-1, -1, h, c), p(-1, 1, h, c), p(1, 1, h, c), p(1, -1, h, c), tint(color, 1.08));
  }

  override masonry(
    x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb,
    options: { inset?: number; course?: number; block?: number; vary?: number } = {},
  ): void {
    const { unit } = this;
    const { inset = 0, course = 0.11, block = 0.24, vary = 0.28 } = options;
    if (!this.fine || course * unit < 0.028) return super.masonry(x, y, z, w, h, d, color, options);
    const p = (sx: number, t: number, sz: number) => v3(x + sx * (w / 2 - inset * t), y + h * t, z + sz * (d / 2 - inset * t));
    this.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), tint(color, 1.08));
    this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), tint(color, 0.86));
    const rows = Math.max(1, Math.round(h / course));
    // Reboco e mármore, de tom parelho, são lisos
    const rough = vary < 0.21 ? 0 : 1;
    const face = (length: number, at: (u: number, t: number, out: number) => V3, salt: number, lit: number) => {
      const columns = Math.max(1, Math.round(length / block));
      const seam = Math.min(0.0045 / unit, block * 0.05);
      this.quad(at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0), tint(color, rough ? 0.55 : 0.8));
      for (let r = 0; r < rows; r++) {
        const cuts = [0];
        for (let k = r % 2 ? 0.5 : 1; k < columns; k++) {
          cuts.push((k + 0.34 * (speckle(k, r + y * 11, salt + x + z) - 0.5)) / columns);
        }
        cuts.push(1);
        const [low, high] = [(r + seam / course) / rows, (r + 1 - seam / course) / rows];
        // A base da parede guarda a umidade e a poeira do chão
        const wet = rows > 3 ? 0.86 + 0.18 * Math.min(1, (y + h * low) / 0.4) : 1;
        for (let k = 0; k + 1 < cuts.length; k++) {
          const seed = speckle(k + x * 3, r + y * 5, salt + z * 7);
          const spread = vary * 1.35;
          const tone = tint(color, wet * (1.02 - spread / 2 + spread * seed));
          const [from, to] = [cuts[k] + (k ? seam / length : 0), cuts[k + 1] - (k + 2 < cuts.length ? seam / length : 0)];
          const raised = speckle(k * 1.7 + z, r * 2.3 + x, salt + y) > 1 - 0.5 * rough;
          const out = (raised ? 0.004 + 0.007 * seed : 0.0015) / unit;
          this.quad(at(from, low, out), at(to, low, out), at(to, high, out), at(from, high, out), tone);
          if (!raised) continue;
          this.quad(at(from, high, out), at(to, high, out), at(to, high, 0), at(from, high, 0), tint(tone, 1.18));
          const [side, inner, outer] = lit > 0 ? [to, out, 0] : [from, 0, out];
          this.quad(at(side, low, inner), at(side, low, outer), at(side, high, outer), at(side, high, inner), tint(tone, 0.9));
          // Junta de sombra sob o bloco saliente
          this.quad(at(from, low, 0), at(to, low, 0), at(to, low, out), at(from, low, out), tint(tone, 0.6));
        }
      }
    };
    face(w, (u, t, out) => p(u * 2 - 1, t, 1).add(v3(0, 0, out)), 1, 1);
    face(d, (u, t, out) => p(1, t, 1 - u * 2).add(v3(out, 0, 0)), 2, -1);
  }

  override paving(x: number, y: number, z: number, w: number, d: number, color: Rgb, size = 0.26): void {
    const { unit } = this;
    if (!this.fine || size * unit < 0.1) return super.paving(x, y, z, w, d, color, size);
    // Lajes desencontradas sobre a junta escura
    this.quad(v3(x - w / 2, y, z - d / 2), v3(x - w / 2, y, z + d / 2), v3(x + w / 2, y, z + d / 2), v3(x + w / 2, y, z - d / 2), tint(color, 0.66));
    const rows = Math.max(1, Math.round(d / (size * 0.86)));
    const gap = 0.007 / unit;
    for (let r = 0; r < rows; r++) {
      const [z0, z1] = [z - d / 2 + (d * r) / rows + gap, z - d / 2 + (d * (r + 1)) / rows - gap];
      let from = 0;
      for (let k = 0; from < w - 0.001; k++) {
        let to = from + size * (0.7 + 0.75 * speckle(k, r, w + x));
        if (w - to < size * 0.45) to = w;
        const seed = speckle(k + x, r + z, 9);
        const up = y + (0.003 + 0.004 * seed) / unit;
        const [x0, x1] = [x - w / 2 + from + gap, x - w / 2 + to - gap];
        const tone = tint(color, 0.86 + 0.27 * speckle(r * 3 + z, k, 4 + x));
        this.quad(v3(x0, up, z0), v3(x0, up, z1), v3(x1, up, z1), v3(x1, up, z0), tone);
        from = to;
      }
    }
  }

  override lathe(x: number, y: number, z: number, profile: [number, number][], color: Rgb, sides = 10, stripe = 1): void {
    const reach = Math.max(...profile.map(([r]) => r)) * this.unit;
    // Até seis lados, a forma é facetada de propósito
    if (!this.fine || (sides <= 6 && reach > 0.09)) return super.lathe(x, y, z, profile, color, sides, stripe);
    const smooth = sides <= 6 ? 7 : reach > 0.3 ? Math.round(sides * 1.6) : reach > 0.1 ? Math.max(12, Math.round(sides * 1.25)) : Math.max(8, sides);
    const count = profile.length - 1;
    // Normal de cada trecho do perfil, no plano (raio, altura)
    const slopes = Array.from({ length: count }, (_, k) => {
      const [dr, dh] = [profile[k + 1][0] - profile[k][0], profile[k + 1][1] - profile[k][1]];
      const size = Math.hypot(dr, dh) || 1;
      return [dh / size, -dr / size];
    });
    const blend = (k: number, other: number) => {
      const [own, next] = [slopes[k], slopes[other]];
      return next && own[0] * next[0] + own[1] * next[1] > 0.72 ? [own[0] + next[0], own[1] + next[1]] : own;
    };
    const ring = Array.from({ length: smooth + 1 }, (_, i) => {
      const angle = (TAU * (i % smooth)) / smooth + Math.PI / smooth;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const at = (i: number, [r, h]: [number, number]) => v3(x + ring[i][0] * r, y + h, z + ring[i][1] * r);
    const facing = (i: number, [out, up]: number[]) => v3(ring[i][0] * out, up, ring[i][1] * out);
    const crown = profile[count];
    const [thatch, stone, tile] = [isThatch(color) && reach > 0.12, isStone(color) && reach > 0.09, isTile(color) && reach > 0.14];
    for (let i = 0; i < smooth; i++) {
      const tone = Math.floor((i * sides) / smooth) % 2 ? tint(color, stripe) : color;
      for (let k = 0; k < count; k++) {
        const [low, high] = [profile[k], profile[k + 1]];
        if (low[0] < 0.001 && high[0] < 0.001) continue;
        const [below, above] = [blend(k, k - 1), blend(k, k + 1)];
        const tall = Math.hypot(high[0] - low[0], high[1] - low[1]) * this.unit;
        const rows = thatch && slopes[k][1] > 0.1 ? Math.round(tall / 0.12) : (stone && slopes[k][1] < 0.3) || (tile && slopes[k][1] > 0.25) ? Math.round(tall / 0.1) : 1;
        if (rows > 1) {
          this.courses(rows, thatch, (u, t, out) => {
            const [r, h] = [low[0] + (high[0] - low[0]) * t + slopes[k][0] * out, low[1] + (high[1] - low[1]) * t + slopes[k][1] * out];
            const [p, q] = [at(i, [r, h]), at(i + 1, [r, h])];
            return p.lerp(q, u);
          }, [facing(i, slopes[k]), facing(i + 1, slopes[k])], i + k * 31 + x + z, tone);
          continue;
        }
        this.curved(
          [at(i, low), at(i, high), at(i + 1, high), at(i + 1, low)],
          [facing(i, below), facing(i, above), facing(i + 1, above), facing(i + 1, below)], tone,
        );
      }
      if (crown[0] > 0.001) this.tri(at(i, crown), v3(x, y + crown[1], z), at(i + 1, crown), tint(color, 1.06));
    }
  }

  /** Fiadas de pedra ou camadas de palha num gomo de um sólido de revolução. */
  private courses(
    rows: number, thatch: boolean, at: (u: number, t: number, out: number) => V3, [left, right]: V3[], seed: number, color: Rgb,
  ): void {
    const parts = thatch ? 2 : 1;
    for (let r = 0; r < rows; r++) for (let part = 0; part < parts; part++) {
      const pick = speckle(seed, r, part);
      const tone = tint(color, thatch ? 0.8 + 0.38 * pick : 0.84 + 0.3 * pick);
      const [u0, u1] = [part / parts, (part + 1) / parts];
      if (!thatch) {
        this.curved([at(u0, r / rows, 0), at(u0, (r + 0.93) / rows, 0), at(u1, (r + 0.93) / rows, 0), at(u1, r / rows, 0)], [left, left, right, right], tone);
        this.curved([at(u0, (r + 0.93) / rows, 0), at(u0, (r + 1) / rows, 0), at(u1, (r + 1) / rows, 0), at(u1, (r + 0.93) / rows, 0)], [left, left, right, right], tint(color, 0.6));
        continue;
      }
      const low = (r - 0.16 * pick) / rows;
      const high = Math.min(1, (r + 1.1) / rows);
      const out = 0.03 + 0.012 * pick;
      this.curved([at(u0, low, out), at(u0, high, 0.004), at(u1, high, 0.004), at(u1, low, out)], [left, left, right, right], tone);
      this.quad(at(u0, low, -0.005), at(u0, low, out), at(u1, low, out), at(u1, low, -0.005), tint(tone, 0.6));
    }
  }

  protected override shell(rings: V3[][], color: Paint): void {
    if (!this.fine) return super.shell(rings, color);
    const sides = rings[0].length;
    const paint = (row: number, side: number) => (typeof color === "function" ? color(row, side) : color);
    const centers = rings.map((ring) => ring.reduce((sum, p) => sum.add(p), v3(0, 0, 0)).multiplyScalar(1 / sides));
    const last = rings.length - 1;
    // Pontas arredondadas
    const cap = (at: number, next: number) => {
      const push = centers[at].clone().sub(centers[next]);
      const r = rings[at][0].distanceTo(centers[at]);
      return push.lengthSq() ? push.setLength(r * 0.55) : push;
    };
    const tips = [centers[0].clone().add(cap(0, 1)), centers[last].clone().add(cap(last, last - 1))];
    const all = [rings[0].map(() => tips[0]), ...rings, rings[0].map(() => tips[1])];
    const faces = all.slice(0, -1).map((ring, i) => ring.map((p, k) => {
      const l = (k + 1) % sides;
      return all[i + 1][l].clone().sub(p).cross(all[i + 1][k].clone().sub(ring[l])).normalize();
    }));
    /** Normal do canto (`row`, `column`), visto da face (`i`, `k`): a média das vizinhas quase alinhadas com ela. */
    const normal = (row: number, column: number, i: number, k: number) => {
      const sum = v3(0, 0, 0);
      for (const y of [row - 1, row]) for (const x of [column - 1, column]) {
        const face = faces[y]?.[(x + sides) % sides];
        if (face && faces[i][k].dot(face) > 0.2) sum.add(face);
      }
      return sum.lengthSq() ? sum : faces[i][k].clone();
    };
    for (let i = 0; i + 1 < all.length; i++) for (let k = 0; k < sides; k++) {
      const l = (k + 1) % sides;
      const n = (row: number, column: number) => normal(row, column, i, k);
      this.curved([all[i][k], all[i][l], all[i + 1][l], all[i + 1][k]], [n(i, k), n(i, k + 1), n(i + 1, k + 1), n(i + 1, k)], paint(Math.min(last - 1, Math.max(0, i - 1)), k));
    }
  }

  override loftX(sections: [number, number, number, number][], color: Paint, sides = 8): void {
    if (!this.fine) return super.loftX(sections, color, sides);
    this.shell(sections.map(([x, y, ry, rz]) => Array.from({ length: sides }, (_, k) => {
      const angle = (TAU * (k + 0.5)) / sides;
      return v3(x, y + Math.cos(angle) * ry, Math.sin(angle) * rz);
    })), color);
  }

  override loftY(sections: [number, number, number, number?][], color: Paint, sides = 8): void {
    if (!this.fine) return super.loftY(sections, color, sides);
    this.shell(sections.map(([y, rx, rz, x = 0]) => Array.from({ length: sides }, (_, k) => {
      const angle = (-TAU * (k + 0.5)) / sides;
      return v3(x + Math.cos(angle) * rx, y, Math.sin(angle) * rz);
    })), color);
  }

  override dome(x: number, y: number, z: number, r: number, h: number, color: Rgb, sides = 14, stripe = 0.92): void {
    if (!this.fine) return super.dome(x, y, z, r, h, color, sides, stripe);
    const steps = r * this.unit > 0.2 ? 9 : 6;
    this.lathe(x, y, z, Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const angle = (QUARTER * i) / steps;
      return [i === steps ? 0 : r * Math.cos(angle), h * Math.sin(angle)];
    }), color, sides, stripe);
  }

  /** Pedras, copas e montes: mais faces, e nenhuma igual à outra. */
  override addFacetedCrown(center: V3, radius: number, halfHeight: number, yaw: number, color: Rgb): void {
    if (!this.fine || radius * this.unit < 0.06) return super.addFacetedCrown(center, radius, halfHeight, yaw, color);
    const sides = radius * this.unit > 0.14 ? 9 : 7;
    const point = (level: number, i: number) => {
      const [y, r] = [[-0.62, 0.62], [0.02, 1], [0.6, 0.72]][level];
      const angle = yaw + (TAU * ((i % sides) + (level % 2) * 0.5)) / sides;
      const rough = 0.86 + 0.26 * speckle(i % sides, level, yaw + radius * 31);
      return v3(
        center.x + Math.cos(angle) * radius * r * rough, center.y + halfHeight * (y + 0.14 * (rough - 1)),
        center.z + Math.sin(angle) * radius * r * rough,
      );
    };
    const top = v3(center.x, center.y + halfHeight, center.z);
    for (let i = 0; i < sides; i++) {
      const tone = (k: number, light: number) => tint(color, light * (0.9 + 0.2 * speckle(i, k, yaw)));
      this.tri(point(0, i), point(1, i), point(0, i + 1), tone(0, 0.84));
      this.tri(point(0, i + 1), point(1, i), point(1, i + 1), tone(1, 0.9));
      this.tri(point(1, i), point(2, i), point(1, i + 1), tone(2, 1));
      // Os anéis ímpares são defasados: o vizinho de cima é o seguinte
      this.tri(point(2, i), point(2, i + 1), point(1, i + 1 - 1), tone(3, 1.04));
      this.tri(point(1, i), point(2, i + 1), point(1, i + 1), tone(4, 0.98));
      this.tri(point(2, i), top, point(2, i + 1), tone(5, 1.12));
    }
  }

  /** Bloco de pedra de uma moldura, da face até `depth` para fora. */
  private voussoir(points: Outline, x: number, y: number, z: number, out: number, color: Rgb): void {
    this.plate(points, x, y, z + out, out + 0.004, color);
  }

  override arch(x: number, y: number, z: number, w: number, h: number, inside: Rgb, frame: Rgb, rim = 0.035): void {
    if (!this.fine || w * this.unit < 0.055) return super.arch(x, y, z, w, h, inside, frame, rim);
    const r = w / 2;
    const spring = h - r;
    const on = (angle: number, radius: number): [number, number] => [Math.cos(angle) * radius, spring + Math.sin(angle) * radius];
    const count = w * this.unit > 0.18 ? 9 : 7;
    // Aduelas, com a chave maior
    for (let i = 0; i < count; i++) {
      const [a, b] = [(Math.PI * i) / count, (Math.PI * (i + 1)) / count];
      const key = i === (count - 1) / 2;
      const out = r + rim * (key ? 1.45 : 1);
      this.voussoir([on(a, r), on(a, out), on(b, out), on(b, r)], x, y, z, key ? 0.034 : 0.026, tint(frame, i % 2 ? 0.88 : 1.05));
    }
    // Ombreiras em blocos alternados
    const blocks = Math.max(1, Math.round((spring * this.unit) / 0.09));
    for (const s of [-1, 1]) for (let i = 0; i < blocks && spring > 0.01; i++) {
      const wide = rim * (i % 2 ? 0.86 : 1.22);
      const [low, high] = [(spring * i) / blocks, (spring * (i + 1)) / blocks];
      const [x0, x1] = s > 0 ? [r, r + wide] : [-r - wide, -r];
      this.voussoir([[x0, low], [x1, low], [x1, high], [x0, high]], x, y, z, 0.026, tint(frame, i % 2 ? 0.92 : 1.04));
    }
    const curve = Array.from({ length: 9 }, (_, i) => on((Math.PI * i) / 8, r));
    this.pane([[-r, 0], [r, 0], ...curve], x, y, z + 0.008, w, h, inside, frame, y < 0.05 && h > 0.26);
  }

  /** Fundo de um vão: caixilhos na janela e, na porta, a soleira e a sombra de dentro. */
  private pane(points: Outline, x: number, y: number, z: number, w: number, h: number, inside: Rgb, frame: Rgb, door: boolean): void {
    for (let i = 1; i + 1 < points.length; i++) {
      this.tri(v3(x + points[0][0], y, z), v3(x + points[i][0], y + points[i][1], z), v3(x + points[i + 1][0], y + points[i + 1][1], z), inside);
    }
    if (w * this.unit < 0.075) return;
    if (door) return this.plain(x, y, z + 0.012, w * 1.15, 0.018, 0.05, tint(frame, 0.95));
    const bar = Math.min(0.012 / this.unit, w * 0.12);
    const tone = inside[2] > inside[0] ? tint(frame, 0.72) : tint(WOOD, 1.5);
    this.plain(x, y, z + 0.003, bar, h * 0.96, 0.008, tone);
    for (const t of h > w * 1.5 ? [0.32, 0.62] : [0.5]) this.plain(x, y + h * t, z + 0.003, w * 0.94, bar, 0.008, tone);
    this.plain(x, y - 0.022, z + 0.012, w + 0.07, 0.024, 0.05, tint(frame, 1.06));
  }

  override opening(x: number, y: number, z: number, w: number, h: number, inside: Rgb, frame: Rgb, rim = 0.03): void {
    if (!this.fine || w * this.unit < 0.055) return super.opening(x, y, z, w, h, inside, frame, rim);
    const out = 0.026;
    for (const s of [-1, 1]) this.box(x + s * (w / 2 + rim / 2), y, z + out / 2 - 0.004, rim, h, out + 0.008, frame);
    // Verga saliente
    this.box(x, y + h, z + out / 2, w + rim * 2.8, rim * 1.2, out + 0.016, tint(frame, 1.04));
    const r = w / 2;
    this.pane([[-r, 0], [r, 0], [r, h], [-r, h]], x, y, z + 0.008, w, h, inside, frame, y < 0.05 && h > 0.22);
  }

  override steps(x: number, y: number, z: number, w: number, h: number, depth: number, count: number, color: Rgb): void {
    super.steps(x, y, z, w, h, depth, this.fine && (h / count) * this.unit > 0.05 ? count + 1 : count, color);
  }

  /** Telhas de canudo, placas ou feixes de palha, em fiadas sobrepostas do beiral à cumeeira. */
  override slope(a: V3, b: V3, c: V3, d: V3, color: Rgb, spacing: number): void {
    if (!this.fine) return super.slope(a, b, c, d, color, spacing);
    const along = b.clone().sub(a);
    const length = along.length();
    along.normalize();
    const uD = d.clone().sub(a).dot(along);
    const uC = c.clone().sub(a).dot(along);
    const up = d.clone().sub(a).addScaledVector(along, -uD);
    const rise = up.length();
    const normal = along.clone().cross(up).normalize();
    const { unit } = this;
    this.quad(a, b, c, d, tint(color, 0.62));
    if (length < 0.02 || rise * unit < 0.05) return this.quad(a.clone().add(normal.clone().multiplyScalar(0.01)), b.clone().add(normal.clone().multiplyScalar(0.01)), c, d, color);
    const thatch = isThatch(color);
    const cloth = !thatch && spacing <= 0;
    if (cloth) {
      // Panos costurados lado a lado
      const parts = Math.max(1, Math.round((length * unit) / 0.17));
      const lift = (p: V3, q: V3, t: number, out: number) => p.clone().lerp(q, t).addScaledVector(normal, out);
      for (let i = 0; i < parts; i++) {
        const [s, e] = [i / parts, (i + 1) / parts];
        this.quad(lift(a, b, s, 0.007), lift(a, b, e, 0.007), lift(d, c, e, 0.007), lift(d, c, s, 0.007), tint(color, i % 2 ? 0.93 : 1.05));
        if (i) this.ribbon(lift(a, b, s, 0.008), lift(d, c, s, 0.008), tint(color, 0.74));
      }
      return;
    }
    const flat = isSlate(color) || isWood(color);
    const pitch = Math.max(thatch ? 0.075 : flat ? 0.08 : spacing || 0.09, 0.05 / unit);
    const rows = Math.max(2, Math.min(9, Math.round((rise * unit) / (thatch ? 0.13 : 0.105))));
    const count = Math.max(2, Math.round(length / pitch));
    const wide = length / count;
    /** Limites da água na altura `t`: ela pode afinar para os dois lados. */
    const edge = (t: number) => [uD * t, length + (uC - length) * t];
    const at = (u: number, t: number, lift: number) => a.clone().addScaledVector(along, u).addScaledVector(up, t).addScaledVector(normal, lift);
    const thick = (thatch ? 0.034 : flat ? 0.016 : 0.012) / Math.sqrt(unit);
    for (let r = 0; r < rows; r++) {
      const [t0, t1] = [r / rows, Math.min(1, (r + 1.12) / rows)];
      const [left, right] = edge(t0);
      const [leftTop, rightTop] = edge(t1);
      const shift = flat && r % 2 ? 0.5 : 0;
      for (let i = -shift; i < count; i++) {
        const u0 = Math.max(left, i * wide);
        const u1 = Math.min(right, (i + 1) * wide);
        if (u1 - u0 < wide * 0.12) continue;
        const [v0, v1] = [Math.min(Math.max(leftTop, u0), rightTop), Math.max(Math.min(rightTop, u1), leftTop)];
        const seed = speckle(i + 3, r, length * 5 + a.x + a.z * 3);
        const tone = tint(color, 0.84 + 0.34 * seed);
        const low = thatch ? t0 - (0.05 * seed) / rows : t0;
        const lift = thick * (0.8 + 0.5 * seed);
        if (thatch || flat) {
          const [p, q] = [at(u0, low, lift), at(u1 - (flat ? 0.006 : 0), low + (thatch ? 0.02 * speckle(i, r, 2) : 0), lift)];
          this.quad(p, q, at(v1, t1, 0.004), at(v0, t1, 0.004), tone);
          this.quad(at(u0, low, -0.002), at(u1, low, -0.002), q, p, tint(tone, 0.62));
          continue;
        }
        const [m, n] = [(u0 + u1) / 2, (v0 + v1) / 2];
        const [w0, w1] = [(u1 - u0) * 0.4, (v1 - v0) * 0.4];
        const crest = lift + 0.026 / Math.sqrt(unit);
        const top = at(m, t0, crest);
        const high = at(n, t1, crest * 0.62);
        this.quad(at(m - w0, t0, lift * 0.4), top, high, at(n - w1, t1, 0.002), tone);
        this.quad(top, at(m + w0, t0, lift * 0.4), at(n + w1, t1, 0.002), high, tint(tone, 0.9));
        this.tri(at(m - w0, t0, lift * 0.4), at(m + w0, t0, lift * 0.4), top, tint(tone, 0.55));
      }
    }
    // Pontas dos caibros sob o beiral
    if (length * unit < 0.45 || a.y !== b.y || thatch) return;
    const tails = Math.max(2, Math.round((length * unit) / 0.17));
    for (let i = 0; i < tails; i++) {
      const u = (length * (i + 0.5)) / tails;
      const [p, q] = [at(u, 0.02, -0.024), at(u, 0.3, -0.024)];
      this.beam([p.x, p.y, p.z], [q.x, q.y, q.z], 0.03, tint(WOOD, 1.25));
    }
  }

  private ribbon(p: V3, q: V3, color: Rgb): void {
    if (p.distanceTo(q) > 0.05) this.beam([p.x, p.y, p.z], [q.x, q.y, q.z], 0.012, color);
  }

  override ridgeCap(from: [number, number, number], to: [number, number, number], thick: number, color: Rgb): void {
    const [p, q] = [v3(...from), v3(...to)];
    const count = Math.round((p.distanceTo(q) * this.unit) / 0.09);
    if (!this.fine || count < 2 || isThatch(color)) return this.beam(from, to, isThatch(color) ? thick * 1.5 : thick, color);
    for (let i = 0; i < count; i++) {
      const [s, e] = [p.clone().lerp(q, i / count), p.clone().lerp(q, (i + 1) / count)];
      this.beam([s.x, s.y, s.z], [e.x, e.y, e.z], thick * (i % 2 ? 1 : 1.24), tint(color, 1.02 + 0.2 * speckle(i, thick, 8)));
    }
  }

  override curvedRoof(
    x: number, y: number, z: number, w: number, d: number, h: number, ridge: number, roof: Rgb, trim: Rgb, lift = 0.13,
  ): void {
    super.curvedRoof(x, y, z, w, d, h, ridge, roof, trim, lift);
    if (!this.fine) return;
    // Rufos em relevo, com a ponta redonda no beiral, e as pontas dos caibros embaixo
    const point = this.curve(x, y, z, w, d, h, ridge, lift);
    for (let side = 0; side < 4; side++) {
      const size = side % 2 ? d : w;
      const strips = Math.max(4, Math.round((size * this.unit) / 0.1));
      const half = 0.3 / strips;
      const levels = 5;
      for (let i = 0; i < strips; i++) {
        const s = (2 * (i + 0.5)) / strips - 1;
        const tone = tint(roof, 0.95 + 0.28 * speckle(i, side, w));
        for (let k = 0; k < levels; k++) {
          const [t0, t1] = [k / levels, (k + 1) / levels];
          if ((1 - t0) * size < 0.12) break;
          const top = (t: number, bump: number) => point(side, s, t, -bump);
          const [p, q] = [top(t0, 0.034), top(t1, 0.026)];
          this.quad(point(side, s - half, t0, -0.004), p, q, point(side, s - half, t1, -0.004), tone);
          this.quad(p, point(side, s + half, t0, -0.004), point(side, s + half, t1, -0.004), q, tint(tone, 0.88));
        }
        const end = point(side, s, 0, 0.012);
        this.at(end.x, end.y, end.z, side * QUARTER, () => {
          const r = 0.026;
          this.plate(Array.from({ length: 7 }, (_, k): [number, number] => [Math.cos((k / 7) * TAU) * r, Math.sin((k / 7) * TAU) * r]), 0, 0, 0.014, 0.02, tint(trim, 1.12));
        });
        if (i % 2) continue;
        const [p, q] = [point(side, s, 0.03, 0.055), point(side, s, 0.22, 0.05)];
        this.beam([p.x, p.y, p.z], [q.x, q.y, q.z], 0.028, tint(trim, 0.8));
      }
    }
  }

  /** Quanto cada vértice está cercado: cantos, beirais e o pé das paredes escurecem. */
  private shade(): Float32Array {
    const CELL = 0.07;
    const { positions, normals, index } = this;
    const low = [Infinity, 0, Infinity];
    const high = [-Infinity, 0, -Infinity];
    for (let i = 0; i < positions.length; i++) {
      const k = i % 3;
      low[k] = Math.min(low[k], positions[i]);
      high[k] = Math.max(high[k], positions[i]);
    }
    const from = low.map((v) => v - CELL * 2);
    const [nx, ny, nz] = high.map((v, k) => Math.ceil((v - from[k]) / CELL) + 3);
    const solid = new Uint8Array(nx * ny * nz);
    const [fx, fy, fz] = from;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      const [ax, ay, az] = [(positions[a] - fx) / CELL, (positions[a + 1] - fy) / CELL, (positions[a + 2] - fz) / CELL];
      const [bx, by, bz] = [(positions[b] - fx) / CELL - ax, (positions[b + 1] - fy) / CELL - ay, (positions[b + 2] - fz) / CELL - az];
      const [cx, cy, cz] = [(positions[c] - fx) / CELL - ax, (positions[c + 1] - fy) / CELL - ay, (positions[c + 2] - fz) / CELL - az];
      const steps = Math.ceil(Math.max(
        Math.abs(bx), Math.abs(by), Math.abs(bz), Math.abs(cx), Math.abs(cy), Math.abs(cz), Math.abs(cx - bx), Math.abs(cy - by), Math.abs(cz - bz),
      )) || 1;
      for (let s = 0; s <= steps; s++) for (let t = 0; t <= steps - s; t++) {
        const [u, v] = [s / steps, t / steps];
        solid[(((ay + by * u + cy * v) | 0) * nz + ((az + bz * u + cz * v) | 0)) * nx + ((ax + bx * u + cx * v) | 0)] = 1;
      }
    }
    const seen = new Map<number, number>();
    const count = positions.length / 3;
    const light = new Float32Array(count);
    const step = CELL * 1.1;
    const floor = -from[1];
    let [last, same] = [-1, 1];
    for (let i = 0; i < count; i++) {
      const p = i * 3;
      const [nx0, ny0, nz0] = [normals[p], normals[p + 1], normals[p + 2]];
      const x = (positions[p] + nx0 * CELL * 1.35 - from[0]) / CELL;
      const y = (positions[p + 1] + ny0 * CELL * 1.35 - from[1]) / CELL;
      const z = (positions[p + 2] + nz0 * CELL * 1.35 - from[2]) / CELL;
      // Vizinhos na mesma célula, virados para o mesmo lado, têm a mesma sombra
      const turn = Math.round(nx0 * 3) * 49 + Math.round(ny0 * 3) * 7 + Math.round(nz0 * 3) + 171;
      const key = ((((y * 2) | 0) * nz * 2 + ((z * 2) | 0)) * nx * 2 + ((x * 2) | 0)) * 343 + turn;
      if (key === last) {
        light[i] = same;
        continue;
      }
      last = key;
      const known = seen.get(key);
      if (known !== undefined) {
        light[i] = same = known;
        continue;
      }
      let open = 0;
      let all = 0;
      for (let r = 0; r < RAYS.length; r++) {
        const ray = RAYS[r];
        const facing = ray[0] * nx0 + ray[1] * ny0 + ray[2] * nz0;
        if (facing < 0.3) continue;
        all += facing;
        let free = 1;
        for (let t = 0.02; t < 0.46; t += step) {
          const k = t / CELL;
          const cy = y + ray[1] * k;
          if (cy * CELL < floor) {
            free = 0.35 + t;
            break;
          }
          const cx = x + ray[0] * k;
          const cz = z + ray[2] * k;
          if (cx < 0 || cz < 0 || cx >= nx || cy >= ny || cz >= nz) break;
          if (solid[((cy | 0) * nz + (cz | 0)) * nx + (cx | 0)]) {
            free = t * 1.6;
            break;
          }
        }
        open += facing * free;
      }
      same = all ? 0.5 + 0.56 * (open / all) : 1;
      seen.set(key, same);
      light[i] = same;
    }
    return light;
  }

  /** Geometria compacta, de 24 bytes por vértice; o alfa da cor diz quanto o material brilha. */
  override build(): THREE.BufferGeometry {
    const count = this.shine.length;
    const light = this.shade();
    const normal = new Int8Array(count * 4);
    const color = new Uint16Array(count * 4);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        normal[i * 4 + k] = Math.round(this.normals[i * 3 + k] * 127);
        color[i * 4 + k] = Math.round(Math.min(1, this.colors[i * 3 + k] * light[i]) * 65535);
      }
      color[i * 4 + 3] = this.shine[i] * 65535;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(count < 65536 ? new Uint16Array(this.index) : new Uint32Array(this.index), 1));
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
    geometry.setAttribute("color", new THREE.BufferAttribute(color, 4, true));
    return geometry;
  }
}

/** Direções espalhadas por igual em volta de um ponto. */
const RAYS = Array.from({ length: 18 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 18;
  const [r, a] = [Math.sqrt(1 - y * y), i * 2.39996];
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

/**
 * Material das construções: um grão fino quebra as faces lisas, e o que é metal brilha. O grão some de longe, antes
 * de virar chuvisco.
 */
export function modelMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, shadowSide: THREE.FrontSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrain;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrain = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vGrain;
float grainHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float grainNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( grainHash( i ), grainHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( grainHash( i + vec3( 0, 1, 0 ) ), grainHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( grainHash( i + vec3( 0, 0, 1 ) ), grainHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( grainHash( i + vec3( 0, 1, 1 ) ), grainHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float pixel = length( fwidth( vGrain ) );
  float fine = grainNoise( vGrain * 62.0 ) - 0.5, broad = grainNoise( vGrain * 9.0 ) - 0.5;
  diffuseColor.rgb *= 1.0 + ( 1.0 - vColor.a ) * ( 0.3 * fine * ( 1.0 - smoothstep( 0.012, 0.03, pixel ) ) + 0.2 * broad );
}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.44, vColor.a );");
  };
  return material;
}
