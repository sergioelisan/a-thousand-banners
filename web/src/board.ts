// O tabuleiro da Conquista do Mundo: a carta em 3D, com os setores em relevo, serras, matas e as peças de cada império.
// Só mostra e recebe toques; as ordens e a HUD ficam em `worldmap.ts`. Desenha apenas quando algo muda na tela.

import * as THREE from "three";
import { buildUnitMesh } from "./army";
import { animate, type Motion } from "./army/animate";
import { createCrowd, createMarks } from "./army/crowd";
import type { Rig } from "./army/rig";
import { createPrint, HIGH, LABELS, linesOf, printNames, shapes, WIDE, type Print } from "./boardprint";
import type { Game } from "./game";
import type { Keys } from "./input";
import { rgbToLinear, type Rgb } from "./lowpoly";
import { bindGestures, touchScreen, type Point } from "./touch";
import type { ByteRgb, Campaign, Sector, UnitClass } from "./types";
import { MARGIN } from "./worldchart";
import drawing from "./worldmap.json";

/** Altura dos setores sobre o mar. */
const TOP = 5;
/** Tamanho das peças: quantas unidades do desenho mede um tile das unidades da partida. */
const FIGURE = 9.5;
/** Quantas figuras aparecem num setor; daí em diante, só o número cresce. */
const SHOWN = 3;
const SPOTS: [number, number][][] = [[[0, -6]], [[-5.5, -6], [5.5, -6]], [[-8, -5], [0, -10], [8, -5]]];
const LOOKS: { unitClass: UnitClass; kind: string }[] = [
  { unitClass: "Infantry", kind: "infantry" }, { unitClass: "Cavalry", kind: "cavalry" }, { unitClass: "Archer", kind: "archer" },
];
const [NEAR, FAR] = [130, 780];
const EDGE = 6;
const MARCH_SECONDS = 1.6;
const NATIVE_COLORS: [Rgb, Rgb] = [[0.3, 0.22, 0.13], [0.62, 0.54, 0.38]];
const GLOW = { chosen: "#fff3c4", target: "#a3201a", march: "#e0ab3c", threat: "#e02418" };

const CONIFERS = ["alasca", "canada", "escandinavia", "russia", "siberia_ocidental", "siberia_oriental", "germania", "coreia", "japao", "nova_zelandia"];
const JUNGLES = ["brasil", "congo", "mesoamerica", "colombia", "indochina", "insulindia", "india", "madagascar"];
const WOODS = ["leste_americano", "galia", "britania", "china", "africa_ocidental", "grecia", "iberia", "italia"];

/** O que a tela pede para mostrar; muda a cada escolha do jogador. */
export interface BoardState {
  chosen: string | null;
  /** Setores que as peças do escolhido alcançam: para atacar e para marchar. */
  targets: string[];
  marches: string[];
  arrow: { from: string; to: string; attack: boolean } | null;
}
/** Peças do jogador que acabaram de andar. */
export interface March { from: string; to: string; pieces: number; at: number }

interface Events {
  pick(sector: string | null): void;
  /** Se as peças dali podem ser arrastadas. */
  canDrag(sector: string): boolean;
  drop(from: string, to: string): void;
}
export type Board = ReturnType<typeof createBoard>;

const noise = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const css = (c: ByteRgb) => `rgb(${c.map(Math.round).join(" ")})`;
const blend = (a: ByteRgb, b: ByteRgb, t: number) => a.map((v, i) => v + (b[i] - v) * t) as ByteRgb;
const PAPER: ByteRgb = [236, 220, 184];
const INK: ByteRgb = [60, 38, 20];

type Ring = [number, number][];
const ringsOf = (path: string): Ring[] =>
  path.split("Z").filter(Boolean).map((ring) => ring.slice(1).split("L").map((p) => p.split(" ").map(Number) as [number, number]));
function inside(ring: Ring, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const area = (ring: Ring) => ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0) / 2;
const rings = new Map(Object.entries(shapes).map(([id, { path }]) => [id, ringsOf(path)]));
const within = (id: string, x: number, y: number) => rings.get(id)!.reduce((hit, ring) => hit !== inside(ring, x, y), false);

/** O setor como peça de tabuleiro, com a face de cima pintada pela carta. */
function tileShape(list: Ring[]): THREE.BufferGeometry {
  const holes = list.filter((ring, i) => list.some((other, k) => k !== i && inside(other, ...ring[0])));
  const made = list.filter((ring) => !holes.includes(ring)).map((ring) => {
    const points = (r: Ring) => r.map(([x, y]) => new THREE.Vector2(x, -y));
    const shape = new THREE.Shape(points(ring));
    shape.holes.push(...holes.filter((hole) => inside(ring, ...hole[0])).map((hole) => new THREE.Path(points(hole))));
    return shape;
  });
  const geometry = new THREE.ExtrudeGeometry(made, { depth: TOP - 0.6, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelOffset: -0.5, bevelSegments: 1 });
  geometry.rotateX(-Math.PI / 2);
  const [position, uv] = [geometry.getAttribute("position"), geometry.getAttribute("uv")];
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) + MARGIN) / WIDE, 1 - (position.getZ(i) + MARGIN) / HIGH);
  return geometry;
}

/** Faixa que acende por dentro da fronteira de um setor. */
function rimShape(list: Ring[], width: number): THREE.BufferGeometry {
  const [positions, index]: [number[], number[]] = [[], []];
  for (const ring of list) {
    const side = Math.sign(area(ring)) * (list.some((other) => other !== ring && inside(other, ...ring[0])) ? -1 : 1);
    const start = positions.length / 3;
    ring.forEach(([x, y], i) => {
      const [[ax, ay], [bx, by]] = [ring[(i - 1 + ring.length) % ring.length], ring[(i + 1) % ring.length]];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / length) * side, ((bx - ax) / length) * side];
      positions.push(x, 0, y, x + nx * width, 0, y + ny * width);
      const [a, b] = [start + i * 2, start + ((i + 1) % ring.length) * 2];
      index.push(a, b, a + 1, b, b + 1, a + 1);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Rotas marítimas entre setores que não se tocam em terra. A do Pacífico sai por um lado do mapa e volta pelo outro. */
function seaRoutes(sectors: Sector[]): string {
  const landBorders = new Set(drawing.borders);
  let path = "";
  for (const s of sectors) {
    for (const id of s.neighbors.filter((n) => n > s.id && !landBorders.has(`${s.id} ${n}`))) {
      const [[x0, y0], [x1, y1]] = [shapes[s.id].at, shapes[id].at];
      if (Math.abs(x0 - x1) < drawing.width / 2) path += `M${x0} ${y0}L${x1} ${y1}`;
      else path += `M${x0} ${y0}L${x0 < x1 ? 0 : drawing.width} ${(y0 + y1) / 2}M${x1} ${y1}L${x1 < x0 ? 0 : drawing.width} ${(y0 + y1) / 2}`;
    }
  }
  return path;
}

const still: Motion = {
  time: 0, seed: 1, distance: 0, speed: 0, move: 0, fight: 0, labor: 0, work: "None", since: 99, until: 99, blows: 0,
  carrying: null, reaction: null, reacted: 0, dying: 0, vessel: false, turn: 0,
};

export function createBoard(game: Game, keys: Keys, on: Events) {
  const canvas = document.createElement("canvas");
  canvas.className = "board";
  const minimap = document.createElement("canvas");
  minimap.className = "board-minimap";
  [minimap.width, minimap.height] = [440, Math.round((440 * drawing.height) / drawing.width)];

  /** Para onde a câmera olha e a distância dela; dura entre uma abertura e outra. */
  const view = { x: 500, z: 260, distance: 330, nation: "" };
  let glide: { x: number; z: number } | null = null;
  let campaign: Campaign | null = null;
  let state: BoardState = { chosen: null, targets: [], marches: [], arrow: null };
  let march: March | null = null;
  /** O arrasto de uma peça: de onde saiu e o ponto do mapa sob o ponteiro. */
  let drag: { from: string; x: number; z: number } | null = null;
  let hover: string | null = null;
  let dirty = true;
  let covered = 0;
  let table: ReturnType<typeof open> | null = null;
  let lastSize = "";

  const colorOf = (nation: string): ByteRgb => game.nation(nation)?.primaryColorRgb ?? PAPER;
  /** Ponto do mapa de um setor. */
  const at = (id: string) => shapes[id].at;

  function open() {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1d0d08");
    const camera = new THREE.PerspectiveCamera(34, 1, 10, 3000);
    const sun = new THREE.DirectionalLight("#fff0d2", 2);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(touchScreen ? 1024 : 2048);
    sun.shadow.normalBias = 0.3;
    scene.add(sun, sun.target, new THREE.HemisphereLight("#fff6e4", "#8a6a48", 1.15));

    // --- A mesa, a moldura e a carta ---
    const own: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(thing: T): T => (own.push(thing), thing);
    const flat = (color: string, roughness = 0.8, metalness = 0) => keep(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
    const sheet = document.createElement("canvas");
    sheet.width = Math.min(touchScreen ? 3072 : 4096, renderer.capabilities.maxTextureSize);
    sheet.height = Math.round((sheet.width * HIGH) / WIDE);
    const print = keep(new THREE.CanvasTexture(sheet));
    print.colorSpace = THREE.SRGBColorSpace;
    print.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const paper = keep(new THREE.MeshStandardMaterial({ map: print, roughness: 0.92 }));
    const [middleX, middleZ] = [drawing.width / 2, drawing.height / 2];
    const slab = (w: number, d: number, high: number, x: number, y: number, z: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(w, high, d)), material);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const desk = keep(new THREE.CanvasTexture(woodGrain()));
    desk.colorSpace = THREE.SRGBColorSpace;
    desk.wrapS = desk.wrapT = THREE.RepeatWrapping;
    desk.repeat.set(10, 7);
    slab(3400, 2600, 10, middleX, -27, middleZ, keep(new THREE.MeshStandardMaterial({ map: desk, roughness: 0.6 })));
    slab(WIDE + 60, HIGH + 60, 20, middleX, -11.5, middleZ, flat("#4a2214", 0.5));
    const brass = flat("#c9983f", 0.35, 0.55);
    for (const side of [-1, 1]) {
      slab(WIDE + 8, 4, 5, middleX, 0.5, middleZ + side * (HIGH / 2 + 2), brass);
      slab(4, HIGH + 8, 5, middleX + side * (WIDE / 2 + 2), 0.5, middleZ, brass);
    }
    const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(WIDE, HIGH).rotateX(-Math.PI / 2)), paper);
    sea.position.set(middleX, 0, middleZ);
    sea.receiveShadow = true;
    scene.add(sea);

    const edge = flat("#7d5a34", 0.85);
    const tiles = new Map<string, THREE.Mesh>();
    const rims = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>();
    for (const [id, list] of rings) {
      const tile = new THREE.Mesh(keep(tileShape(list)), [paper, edge]);
      tile.userData.id = id;
      tile.castShadow = tile.receiveShadow = true;
      const rim = new THREE.Mesh(keep(rimShape(list, 1.5)), keep(new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false })));
      rim.position.y = TOP + 0.75;
      rim.visible = false;
      rim.renderOrder = 1;
      tile.add(rim);
      scene.add(tile);
      tiles.set(id, tile);
      rims.set(id, rim);
    }
    plant(scene, keep, campaign!.sectors);

    // --- Nomes, peças, números e a seta das ordens ---
    const labels = new THREE.Group();
    scene.add(labels);
    const figures = new THREE.Group();
    figures.scale.setScalar(FIGURE);
    scene.add(figures);
    const crowd = createCrowd(figures);
    const looks = new Map<string, { geometry: THREE.BufferGeometry; rig: Rig; bones: Float32Array }>();
    const solid = keep(new THREE.MeshStandardMaterial({ roughness: 0.55 }));
    const pedestals = createMarks(scene, keep(new THREE.CylinderGeometry(4.1, 4.6, 1.3, 24)), solid);
    const collars = createMarks(scene, keep(new THREE.TorusGeometry(4.5, 0.42, 6, 28).rotateX(Math.PI / 2)), keep(new THREE.MeshBasicMaterial()));
    const badges = new THREE.Group();
    scene.add(badges);
    const badgeLooks = new Map<string, THREE.SpriteMaterial>();
    const arrow = new THREE.Mesh(new THREE.BufferGeometry(), keep(new THREE.MeshStandardMaterial({ roughness: 0.5 })));
    const tip = new THREE.Mesh(keep(new THREE.ConeGeometry(4, 9, 14)), arrow.material);
    arrow.castShadow = tip.castShadow = true;
    scene.add(arrow, tip);

    let printer: Print | null = null;
    let painted = "";
    let closed = false;
    void createPrint(seaRoutes(campaign!.sectors)).then((ready) => {
      if (closed) return;
      printer = ready;
      const names = campaign!.sectors.map((s) => s.name);
      const page = keep(new THREE.CanvasTexture(printNames(names, 2048)));
      page.colorSpace = THREE.SRGBColorSpace;
      page.anisotropy = print.anisotropy;
      const ink = keep(new THREE.MeshBasicMaterial({ map: page, transparent: true, depthWrite: false }));
      const rows = Math.ceil(names.length / LABELS.columns);
      campaign!.sectors.forEach((s, i) => {
        const shape = keep(new THREE.PlaneGeometry(LABELS.wide, LABELS.high).rotateX(-Math.PI / 2));
        const uv = shape.getAttribute("uv");
        for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % LABELS.columns) + uv.getX(k)) / LABELS.columns, 1 - (Math.floor(i / LABELS.columns) + 1 - uv.getY(k)) / rows);
        const label = new THREE.Mesh(shape, ink);
        label.position.set(at(s.id)[0], TOP + 1, at(s.id)[1] + 6);
        label.renderOrder = 2;
        labels.add(label);
      });
      paint();
    });

    /** Repinta a carta quando algum setor muda de dono. */
    function paint(): void {
      const key = campaign!.sectors.map((s) => s.owner).join();
      if (!printer || key === painted) return;
      painted = key;
      printer.paint(sheet, new Map(campaign!.sectors.map((s) => {
        if (!s.owner) return [s.id, null];
        const color = colorOf(s.owner);
        return [s.id, { fill: css(blend(color, PAPER, 0.5)), wash: css(Math.min(...color) > 200 ? blend(color, INK, 0.45) : color) }];
      })));
      print.needsUpdate = true;
      dirty = true;
    }

    function lookOf(s: Sector, index: number) {
      const nation = s.owner ?? s.base ?? "roma";
      const key = `${s.owner ? nation : `${nation}*`}:${index}`;
      let look = looks.get(key);
      if (!look) {
        const def = game.nation(nation);
        const [primary, accent] = s.owner && def ? [rgbToLinear(def.primaryColorRgb), rgbToLinear(def.accentColorRgb)] : NATIVE_COLORS;
        const made = buildUnitMesh({ ...LOOKS[index], nation, tier: 1, primary, accent }, touchScreen);
        looks.set(key, (look = { ...made, bones: new Float32Array(made.rig.bones * 12) }));
      }
      return look;
    }

    function badge(text: string, color: ByteRgb): THREE.SpriteMaterial {
      const key = `${text}:${color}`;
      let look = badgeLooks.get(key);
      if (!look) {
        const page = document.createElement("canvas");
        page.width = page.height = 96;
        const g = page.getContext("2d")!;
        g.fillStyle = css(color);
        g.strokeStyle = "#f0d48a";
        g.lineWidth = 7;
        g.beginPath();
        g.arc(48, 48, 41, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        const light = color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11 > 150;
        g.fillStyle = light ? "#2b1a10" : "#fff8e6";
        g.font = '800 58px "Alegreya Sans", sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(text, 48, 52);
        const map = keep(new THREE.CanvasTexture(page));
        map.colorSpace = THREE.SRGBColorSpace;
        look = keep(new THREE.SpriteMaterial({ map, depthTest: false }));
        badgeLooks.set(key, look);
      }
      return look;
    }

    const [ready, tired] = [new THREE.Color("#ffd35c"), new THREE.Color("#5d4322")];
    function placePieces(now: number): void {
      crowd.begin();
      pedestals.begin();
      collars.begin();
      badges.clear();
      const color = new THREE.Color();
      const progress = march ? Math.min(1, (now - march.at) / 1000 / MARCH_SECONDS) : 1;
      const figure = (s: Sector, index: number, x: number, y: number, z: number, yaw: number, motion: Motion, able: boolean | null) => {
        const look = lookOf(s, index % LOOKS.length);
        animate(look.rig, motion, look.bones);
        crowd.add(look.geometry, look.bones, x / FIGURE, (y + 1.3) / FIGURE, z / FIGURE, yaw);
        const [r, g, b] = s.owner ? rgbToLinear(colorOf(s.owner)) : NATIVE_COLORS[0];
        pedestals.add(color.setRGB(r, g, b), x, y + 0.65, z);
        if (able !== null) collars.add(able ? ready : tired, x, y + 0.5, z);
      };
      for (const s of campaign!.sectors) {
        const lift = tiles.get(s.id)!.position.y + TOP;
        const [x, z] = at(s.id);
        const walking = march && progress < 1 && march.to === s.id ? march.pieces : 0;
        const count = s.pieces - walking;
        const spots = SPOTS[Math.min(SHOWN, count) - 1] ?? [];
        spots.forEach(([dx, dz], i) => {
          // As prontas são as últimas da fila: a primeira é a guarnição.
          const able = s.owner === campaign!.nation && !campaign!.threat ? spots.length - i <= s.ready : null;
          figure(s, i, x + dx, lift, z + dz, -Math.PI / 2 + 0.5, { ...still, seed: i + 1 }, able);
        });
        if (count > 1) {
          const sprite = new THREE.Sprite(badge(String(count), s.owner ? colorOf(s.owner) : [110, 90, 66]));
          sprite.scale.setScalar(6.2);
          // À frente das figuras, sobre o próprio setor: não tapa os vizinhos.
          sprite.position.set(x, lift + 2.5, z - 1.5);
          sprite.renderOrder = 5;
          badges.add(sprite);
        }
      }
      if (march && progress < 1) {
        const s = campaign!.sectors.find((o) => o.id === march!.to)!;
        const [[x0, z0], [x1, z1]] = [at(march.from), at(march.to)];
        const across = Math.abs(x1 - x0) > drawing.width / 2 ? Math.sign(x0 - x1) * drawing.width : 0;
        const [dx, dz] = [x1 + across - x0, z1 - z0];
        const ease = progress * progress * (3 - 2 * progress);
        const motion = { ...still, time: now / 1000, move: 1, speed: 2.2, distance: (now / 1000) * 2.2 };
        for (let i = 0; i < Math.min(SHOWN, march.pieces); i++) {
          figure(s, i, x0 + dx * ease - i * 6, TOP + 0.5, z0 - 6 + dz * ease + (i % 2) * 5, Math.atan2(-dz, dx), motion, null);
        }
      } else march = null;
      crowd.end();
      pedestals.end();
      collars.end();
    }

    let arrowKey = "";
    /** A seta em arco de um setor a outro, ou até o ponteiro. */
    function placeArrow(): void {
      const threat = campaign!.threat;
      const order = drag ? null : state.arrow ?? (threat?.from ? { from: threat.from, to: threat.sector, attack: true } : null);
      const from = drag?.from ?? order?.from;
      const to = drag ? [drag.x, drag.z] : order && at(order.to);
      const key = from ? `${from}:${to}` : "";
      arrow.visible = tip.visible = Boolean(from);
      const target = drag && sectorAt(drag.x, drag.z);
      const attack = order?.attack ?? (target ? campaign!.sectors.find((s) => s.id === target)?.owner !== campaign!.nation : false);
      arrow.material.color.set(attack ? GLOW.target : GLOW.march);
      if (key === arrowKey || !from || !to) return;
      arrowKey = key;
      const [x0, z0] = at(from);
      let [x1, z1] = to;
      // A rota do Pacífico sai pela borda do tabuleiro.
      if (order && Math.abs(x1 - x0) > drawing.width / 2) [x1, z1] = [x1 < x0 ? drawing.width + 14 : -14, (z0 + z1) / 2];
      const length = Math.hypot(x1 - x0, z1 - z0) || 1;
      const start = new THREE.Vector3(x0, TOP + 3, z0 - 3);
      const end = new THREE.Vector3(x1, TOP + 4, z1 - 3);
      const curve = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(end, 0.5).setY(TOP + 12 + length * 0.28), end);
      arrow.geometry.dispose();
      const stop = Math.max(0.3, 1 - 9 / length);
      arrow.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => curve.getPoint((i / 15) * stop))), 28, 1.3, 8);
      const [base, direction] = [curve.getPoint(stop), end.clone().sub(curve.getPoint(stop)).normalize()];
      tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      tip.position.copy(base).addScaledVector(direction, 4);
    }

    function light(now: number): void {
      const pulse = 0.62 + 0.38 * Math.sin(now / 260);
      const threatened = campaign!.threat?.sector;
      const over = drag && sectorAt(drag.x, drag.z);
      for (const [id, rim] of rims) {
        const kind = id === threatened ? "threat" : id === state.chosen ? "chosen" : state.targets.includes(id) ? "target" : state.marches.includes(id) ? "march" : null;
        rim.visible = kind !== null || id === hover;
        rim.material.color.set(kind ? GLOW[kind] : "#fff3c4");
        rim.material.opacity = kind === "threat" ? pulse : kind ? 0.92 : 0.45;
        const raised = id === state.chosen || id === over || id === state.arrow?.to ? 2.4 : 0;
        const tile = tiles.get(id)!;
        if (tile.position.y !== raised) tile.position.y = raised;
        labels.children[campaign!.sectors.findIndex((s) => s.id === id)]?.position.setY(TOP + 1 + raised);
      }
    }

    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
    const hit = new THREE.Vector3();
    /** O ponto do mapa sob um ponto da tela. */
    function groundAt({ x, y }: Point): { x: number; z: number } | null {
      pointer.set((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2);
      ray.setFromCamera(pointer, camera);
      return ray.ray.intersectPlane(ground, hit) && { x: hit.x, z: hit.z };
    }

    let [width, height] = [0, 0];
    function aim(): void {
      const w = canvas.clientWidth, ht = canvas.clientHeight;
      if (w !== width || ht !== height) {
        [width, height] = [w, ht];
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(w, ht, false);
      }
      const near = 1 - (view.distance - NEAR) / (FAR - NEAR);
      // De perto a câmera se inclina, para as peças aparecerem de pé.
      const pitch = THREE.MathUtils.degToRad(68 - 18 * near);
      camera.aspect = w / Math.max(1, ht);
      camera.position.set(view.x, Math.sin(pitch) * view.distance, view.z + Math.cos(pitch) * view.distance);
      camera.lookAt(view.x, 0, view.z);
      // O centro da vista é o do espaço livre acima da HUD.
      camera.setViewOffset(w, ht, 0, covered / 2, w, ht);
      camera.updateMatrixWorld();
      const reach = view.distance * 0.75 * Math.max(1, camera.aspect * 0.62);
      const box = sun.shadow.camera;
      [box.left, box.right, box.top, box.bottom, box.far] = [-reach, reach, reach, -reach, 1400];
      box.updateProjectionMatrix();
      sun.target.position.set(view.x, 0, view.z);
      sun.position.set(view.x - 260, 560, view.z - 190);
    }

    return {
      groundAt, paint,
      render(now: number): void {
        aim();
        light(now);
        placePieces(now);
        placeArrow();
        renderer.render(scene, camera);
        drawMinimap(groundAt);
      },
      close(): void {
        closed = true;
        crowd.dispose();
        for (const { geometry } of looks.values()) geometry.dispose();
        arrow.geometry.dispose();
        for (const thing of own) thing.dispose();
        renderer.dispose();
        // A próxima abertura usa o mesmo contexto, que guarda estes ajustes.
        const gl = renderer.getContext();
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      },
    };
  }

  const land = new Map(Object.entries(shapes).map(([id, { path }]) => [id, new Path2D(path)]));
  function drawMinimap(groundAt: (p: Point) => { x: number; z: number } | null): void {
    if (!minimap.clientWidth) return;
    const g = minimap.getContext("2d")!;
    const scale = minimap.width / drawing.width;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.fillStyle = "#b5c5b8";
    g.fillRect(0, 0, drawing.width, drawing.height);
    g.lineWidth = 2;
    for (const s of campaign!.sectors) {
      g.fillStyle = s.owner ? css(blend(colorOf(s.owner), PAPER, 0.15)) : "#e6d7b2";
      g.fill(land.get(s.id)!);
      g.strokeStyle = s.id === campaign!.threat?.sector ? "#e02418" : "#4a3019";
      g.lineWidth = s.id === campaign!.threat?.sector ? 9 : 2;
      g.stroke(land.get(s.id)!);
    }
    const [w, ht] = [canvas.clientWidth, canvas.clientHeight - covered];
    const corners = [[0, 0], [w, 0], [w, ht], [0, ht]].map(([x, y]) => groundAt({ x, y }));
    if (corners.some((c) => !c)) return;
    g.beginPath();
    for (const c of corners) g.lineTo(c!.x, c!.z);
    g.closePath();
    g.strokeStyle = "#fffaf0";
    g.lineWidth = 7;
    g.stroke();
  }

  const sectorAt = (x: number, z: number) => [...rings.keys()].find((id) => within(id, x, z)) ?? null;
  const sectorUnder = (p: Point) => {
    const spot = table?.groundAt(p);
    return spot ? sectorAt(spot.x, spot.z) : null;
  };
  /** O setor cujas peças estão sob o ponteiro, se elas podem sair dali. */
  function grabbed(p: Point): string | null {
    const spot = table?.groundAt(p);
    if (!spot || !campaign) return null;
    const reach = touchScreen ? 15 : 12;
    const near = campaign.sectors.find((s) => Math.hypot(at(s.id)[0] - spot.x, at(s.id)[1] - 8 - spot.z) < reach && on.canDrag(s.id));
    return near?.id ?? null;
  }

  // --- Câmera e ponteiro ---

  function clampView(): void {
    view.distance = Math.min(FAR, Math.max(NEAR, view.distance));
    view.x = Math.min(drawing.width, Math.max(0, view.x));
    view.z = Math.min(drawing.height, Math.max(0, view.z));
    dirty = true;
  }
  const pixel = () => (2 * view.distance * Math.tan(THREE.MathUtils.degToRad(17))) / Math.max(1, canvas.clientHeight);
  function pan(dx: number, dy: number): void {
    glide = null;
    view.x -= dx * pixel();
    view.z -= dy * pixel() * 1.15;
    clampView();
  }
  /** Muda a distância sem tirar do lugar o ponto do mapa sob `p`. */
  function zoom(scale: number, p: Point): void {
    const before = table?.groundAt(p);
    const old = view.distance;
    view.distance = Math.min(FAR, Math.max(NEAR, old * scale));
    if (before) {
      const share = 1 - view.distance / old;
      view.x += (before.x - view.x) * share;
      view.z += (before.z - view.z) * share;
    }
    glide = null;
    clampView();
  }
  function moveDrag(from: string, p: Point): void {
    const spot = table?.groundAt(p);
    if (spot) drag = { from, ...spot };
    dirty = true;
  }
  function endDrag(p: Point | null): void {
    const from = drag?.from;
    drag = null;
    dirty = true;
    const to = p && sectorUnder(p);
    if (from && to && to !== from) on.drop(from, to);
  }

  const never = new AbortController().signal;
  let boxed: { from: string | null; last: Point } | null = null;
  bindGestures(canvas, never, {
    tap: (p) => on.pick(sectorUnder(p)),
    doubleTap: (p) => zoom(0.6, p),
    hold: (p) => on.pick(sectorUnder(p)),
    holding: () => {},
    pan,
    pinch: (scale, center) => zoom(1 / scale, center),
    grabs: (p) => (grabbed(p) ? "box" : null),
    ghost: () => {},
    box(from, to, done) {
      boxed ??= { from: grabbed(from), last: from };
      if (boxed.from) moveDrag(boxed.from, to);
      else pan(to.x - boxed.last.x, to.y - boxed.last.y);
      boxed.last = to;
      if (!done) return;
      if (boxed.from) endDrag(to);
      boxed = null;
    },
    cancelBox() {
      boxed = null;
      endDrag(null);
    },
  });
  let mouse: { start: Point; last: Point; from: string | null; moved: boolean } | null = null;
  const point = (e: MouseEvent): Point => ({ x: e.offsetX, y: e.offsetY });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    canvas.setPointerCapture(e.pointerId);
    mouse = { start: point(e), last: point(e), from: e.button === 0 ? grabbed(point(e)) : null, moved: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const p = point(e);
    if (!mouse) {
      const over = sectorUnder(p);
      canvas.style.cursor = grabbed(p) ? "grab" : over ? "pointer" : "";
      if (over !== hover) [hover, dirty] = [over, true];
      return;
    }
    if (!mouse.moved && Math.hypot(p.x - mouse.start.x, p.y - mouse.start.y) < 5) return;
    mouse.moved = true;
    canvas.style.cursor = "grabbing";
    if (mouse.from) moveDrag(mouse.from, p);
    else pan(p.x - mouse.last.x, p.y - mouse.last.y);
    mouse.last = p;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerType === "touch" || !mouse) return;
    const { moved, from } = mouse;
    mouse = null;
    canvas.style.cursor = "";
    if (from && moved) endDrag(point(e));
    else if (!moved && e.button === 0) on.pick(sectorUnder(point(e)));
  });
  canvas.addEventListener("pointercancel", () => {
    mouse = null;
    endDrag(null);
  });
  canvas.addEventListener("pointerleave", () => ([hover, dirty] = [null, true]));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom(1.1 ** (e.deltaY / 100), point(e));
  }, { passive: false });
  const travel = (e: PointerEvent) => {
    if (!e.buttons) return;
    const box = minimap.getBoundingClientRect();
    glide = null;
    view.x = ((e.clientX - box.left) / box.width) * drawing.width;
    view.z = ((e.clientY - box.top) / box.height) * drawing.height;
    clampView();
  };
  minimap.addEventListener("pointerdown", travel);
  minimap.addEventListener("pointermove", travel);

  /** Teclas e bordas da janela movem o mapa, como na partida. */
  function steer(dt: number): void {
    const held = (...codes: string[]) => codes.some((code) => keys.held.has(code));
    let x = Number(held("KeyD", "ArrowRight")) - Number(held("KeyA", "ArrowLeft"));
    let y = Number(held("KeyS", "ArrowDown")) - Number(held("KeyW", "ArrowUp"));
    const p = mouse ? null : keys.pointer;
    if (p && document.hasFocus()) {
      x += Number(p.x >= innerWidth - EDGE) - Number(p.x <= EDGE);
      y += Number(p.y >= innerHeight - EDGE) - Number(p.y <= EDGE);
    }
    if (x || y) {
      const speed = (canvas.clientHeight || 1) * 0.9 * dt;
      pan(-Math.sign(x) * speed, -Math.sign(y) * speed);
    } else if (glide) {
      const t = 1 - Math.exp(-6 * dt);
      view.x += (glide.x - view.x) * t;
      view.z += (glide.z - view.z) * t;
      if (Math.hypot(glide.x - view.x, glide.z - view.z) < 0.5) glide = null;
      clampView();
    }
  }

  function focus(id: string, jump = false): void {
    const [x, z] = at(id);
    glide = { x, z };
    if (jump) {
      Object.assign(view, glide);
      glide = null;
    }
    dirty = true;
  }

  return {
    canvas, minimap, focus,
    /** Mostra a campanha; `hud` é quanto a HUD cobre embaixo, em pixels. */
    show(c: Campaign, next: BoardState, moved: March | null): void {
      campaign = c;
      state = next;
      march = moved && performance.now() - moved.at < MARCH_SECONDS * 1000 ? moved : null;
      if (view.nation !== c.nation) {
        const home = c.threat?.sector ?? c.sectors.find((s) => s.owner === c.nation)?.id;
        Object.assign(view, { nation: c.nation, distance: innerHeight > innerWidth ? 460 : touchScreen ? 270 : 330 });
        if (home) focus(home, true);
      }
      table ??= open();
      table.paint();
      dirty = true;
    },
    /** A cada quadro com o tabuleiro na tela; `idle` quando algo por cima dele recebe as teclas. */
    update(dt: number, now: number, idle: boolean, hud: number): void {
      if (!table || !campaign) return;
      if (!idle) steer(dt);
      const size = `${canvas.clientWidth}x${canvas.clientHeight}x${hud}`;
      if (size !== lastSize) [lastSize, covered, dirty] = [size, hud, true];
      if (!dirty && !march && !campaign.threat) return;
      dirty = false;
      table.render(now);
    },
    /** Solta a memória da placa de vídeo enquanto se joga uma partida ou se está no menu. */
    close(): void {
      table?.close();
      table = null;
      hover = drag = null;
    },
  };
}

/** Veio de mogno da mesa. */
function woodGrain(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#3a1a10";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = noise(i) > 0.5 ? "rgb(20 6 3 / 0.22)" : "rgb(150 80 45 / 0.1)";
    g.fillRect(0, noise(i + 100) * 256, 256, 0.6 + noise(i + 200) * 3);
  }
  return canvas;
}

/** Serras e matas de miniatura, sempre nos mesmos lugares, longe das peças e dos nomes. */
function plant(scene: THREE.Scene, keep: <T extends { dispose(): void }>(thing: T) => T, sectors: Sector[]): void {
  const spots = sectors.map(({ id, name }) => {
    const lines = linesOf(name);
    return { at: shapes[id].at, wide: Math.max(16, ...lines.map((line) => line.length * 3.5 + 5)), low: 15 + lines.length * 4.5 };
  });
  const free = (x: number, y: number) => spots.every(({ at: [sx, sy], wide, low }) => Math.abs(x - sx) > wide || y < sy - 14 || y > sy + low);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  type Spot = { x: number; z: number; size: number; tall: number };
  const scatter = (geometry: THREE.BufferGeometry, color: string, list: Spot[], base = 0) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(keep(geometry), keep(new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true })), list.length);
    list.forEach(({ x, z, size, tall }, i) => {
      turn.setFromAxisAngle(up, noise(x + z) * 6);
      mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, TOP + base * tall, z), turn, new THREE.Vector3(size, tall, size)));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    keep(mesh);
    scene.add(mesh);
  };
  const land = [...rings.keys()];
  const peaks: Spot[] = drawing.chart.peaks.filter(([x, y]) => free(x, y) && land.some((id) => within(id, x, y)))
    .flatMap(([x, y], i) => [
      { x, z: y, size: 4.6 + noise(i) * 1.6, tall: 8 + noise(i + 50) * 5 },
      { x: x + 3.6, z: y + 2.4, size: 3.4, tall: 5 + noise(i + 90) * 3 },
    ].filter((p) => free(p.x, p.z) && land.some((id) => within(id, p.x, p.z))));
  scatter(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), "#9a7f5c", peaks);
  scatter(new THREE.ConeGeometry(0.36, 0.36, 6).translate(0, 0.83, 0), "#f4ead2", peaks);

  const trees = (ids: string[], gap: number): Spot[] => ids.flatMap((id) => {
    const list = rings.get(id);
    if (!list) return [];
    const [xs, ys] = [list.flatMap((r) => r.map((p) => p[0])), list.flatMap((r) => r.map((p) => p[1]))];
    const found: Spot[] = [];
    for (let x = Math.min(...xs); x < Math.max(...xs); x += gap) for (let y = Math.min(...ys); y < Math.max(...ys); y += gap) {
      const [px, py] = [x + noise(x * 3 + y) * gap, y + noise(y * 5 + x) * gap];
      const clear = [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([dx, dy]) => within(id, px + dx, py + dy));
      // As matas crescem em manchas.
      const patch = Math.sin(px / 13 + id.length) + Math.cos(py / 11 + id.length * 2);
      if (clear && patch > 0.1 && free(px, py) && !peaks.some((p) => Math.hypot(p.x - px, p.z - py) < 6)) {
        found.push({ x: px, z: py, size: 1.5 + noise(px) * 0.7, tall: 1 });
      }
    }
    return found;
  });
  const [conifers, jungle, woods] = [trees(CONIFERS, 6.2), trees(JUNGLES, 5), trees(WOODS, 6)];
  scatter(new THREE.ConeGeometry(1, 5, 6).translate(0, 2.9, 0), "#4f6a4c", conifers);
  scatter(new THREE.IcosahedronGeometry(1.15, 0).translate(0, 2.3, 0), "#5f7a3d", jungle);
  scatter(new THREE.IcosahedronGeometry(1, 0).translate(0, 2.2, 0), "#7c8a4a", woods);
  scatter(new THREE.CylinderGeometry(0.2, 0.28, 1.8, 5).translate(0, 0.9, 0), "#5b3d22", [...conifers, ...jungle, ...woods]);
}
