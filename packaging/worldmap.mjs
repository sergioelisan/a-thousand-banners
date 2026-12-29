// Desenha os 43 setores do mapa-múndi da Conquista do Mundo a partir de `coasts.mjs` e grava `web/src/worldmap.json`.
// Uso: node packaging/worldmap.mjs. Rode de novo ao mudar um contorno, um setor ou a projeção.
// Os nomes, os vizinhos e os povos dos setores ficam em `data/world.ron`; os ids têm de ser os mesmos.

import { writeFileSync } from "node:fs";
import { LAKES, LAND } from "./coasts.mjs";

/** Cada ponto de terra fica com o setor da semente mais próxima, em longitude e latitude. */
const SEEDS = {
  alasca: [[-152, 65], [-160, 60], [-142, 64], [-135, 59]],
  canada: [[-120, 62], [-105, 62], [-90, 57], [-75, 58], [-120, 53], [-100, 54], [-80, 51], [-70, 53], [-60, 53], [-56, 49], [-75, 68], [-66, 67], [-72, 71], [-82, 72], [-110, 71], [-122, 73], [-85, 75], [-75, 81], [-84, 64]],
  groenlandia: [[-42, 74], [-45, 63], [-30, 70], [-40, 81], [-60, 78]],
  oeste_americano: [[-119, 45], [-110, 45], [-118, 37], [-107, 36], [-101, 45], [-101, 38]],
  leste_americano: [[-90, 45], [-90, 38], [-90, 32], [-82, 36], [-75, 43], [-66, 46], [-81, 28]],
  mexico: [[-108, 26], [-101, 25], [-99, 19], [-113, 28]],
  mesoamerica: [[-90, 17], [-85, 12], [-79, 21.5], [-71, 19], [-80, 8.5]],
  colombia: [[-74, 5], [-66, 7], [-77, 1], [-60, 6]],
  andes: [[-77, -7], [-73, -14], [-67, -18], [-69, -24]],
  brasil: [[-60, -3], [-50, -4], [-41, -7], [-45, -15], [-55, -13], [-50, -23], [-64, -9], [-53, 2]],
  patagonia: [[-70, -34], [-62, -33], [-68, -42], [-70, -50], [-59, -28], [-55, -31]],
  escandinavia: [[14, 61], [20, 67], [26, 69], [9, 60], [15, 57.5], [9.5, 56.3], [-19, 65], [17, 79], [26, 63.5]],
  britania: [[-2, 53], [-4, 57], [-8, 53]],
  iberia: [[-4, 40], [-7, 41], [-1, 41.5]],
  galia: [[2, 47], [-1, 47.5], [4, 44.8], [4, 50]],
  germania: [[10, 51], [14, 50], [19, 52], [8, 53], [20, 49]],
  italia: [[12, 43], [9.5, 45.4], [15.5, 40.5], [14, 37.5], [9, 40]],
  grecia: [[22, 40], [21, 44], [25.5, 43], [17, 45], [25, 46.3], [24.5, 35.3]],
  russia: [[32, 50], [38, 55], [30, 56], [45, 60], [48, 53], [42, 47], [46, 45], [34, 63], [52, 64], [55, 57], [42, 67], [60, 74]],
  magrebe: [[-6, 33], [3, 34], [9, 34], [-1, 30], [8, 29], [15, 29.5]],
  egito: [[30, 28], [24, 29], [32, 25], [25, 25], [34, 29.5], [20, 28]],
  africa_ocidental: [[-10, 20], [0, 18], [-10, 11], [2, 10], [9, 11], [12, 19]],
  nubia: [[31, 17], [36, 13], [40, 9], [46, 8], [30, 10], [24, 16], [40, 4]],
  congo: [[18, 2], [23, -4], [15, -7], [29, -4], [35, -5], [38, 0], [16, 7], [12, 3]],
  africa_austral: [[24, -28], [18, -20], [28, -18], [34, -15], [20, -14], [32, -23]],
  madagascar: [[47, -19]],
  anatolia: [[31, 39], [38, 39], [44, 41], [33, 35], [42, 42.5]],
  mesopotamia: [[42, 34], [37, 34], [46, 31.5], [36, 32]],
  arabia: [[43, 25], [47, 19], [55, 21], [39, 27]],
  persia: [[53, 33], [58, 32], [48, 36], [59, 28], [63, 30]],
  asia_central: [[60, 42], [68, 43], [66, 37], [75, 47], [58, 48], [70, 50], [80, 43]],
  siberia_ocidental: [[66, 60], [75, 62], [85, 58], [70, 68], [90, 68], [88, 74], [62, 66]],
  siberia_oriental: [[110, 63], [125, 65], [140, 63], [155, 66], [170, 66], [185, 66], [160, 56], [130, 56], [112, 72], [143, 51], [143, 48], [104, 57]],
  mongolia: [[104, 46.5], [95, 47.5], [112, 46.5], [98, 51]],
  coreia: [[127, 37], [126, 44], [128, 48], [135, 47], [121, 48]],
  japao: [[138, 36], [143, 43.5], [131, 33], [134, 33.7]],
  china: [[108, 35], [115, 36], [112, 29], [106, 25.5], [115, 25], [99, 37], [121, 24], [110, 19]],
  tibete: [[88, 32], [95, 31.5], [82, 33], [90, 37]],
  india: [[78, 24], [73, 27], [78, 17], [84, 23], [77, 11], [81, 7.5], [74, 32]],
  indochina: [[103, 15], [96, 21], [105, 20], [107, 13], [99, 8], [102, 6]],
  insulindia: [[95.5, 4.5], [98, 1.5], [101, -1], [104, -4], [114, 0], [110, -7.5], [121, -2], [121, 16], [125, 8], [119, -8.5], [135, -3], [145, -6.5], [118.5, 10], [150.5, -5.5], [128, 1]],
  australia: [[134, -25], [120, -27], [146, -25], [145, -36], [147, -42], [135, -15]],
  nova_zelandia: [[176, -38], [170, -44]],
};

// Projeção: a Europa e o Oriente Médio, onde os setores são pequenos, ficam maiores; o Ártico e os oceanos, menores.
const X_SCALE = [[-180, 0.75], [-125, 0.95], [-62, 0.9], [-45, 0.55], [-22, 0.6], [-8, 1.6], [45, 1.6], [62, 1.1], [100, 1.0], [150, 0.95], [192, 0.7]];
const Y_SCALE = [[84, 0.35], [74, 0.6], [67, 1.25], [60, 1.6], [36, 1.75], [22, 1.25], [0, 1.05], [-35, 1.0], [-57, 0.7]];
const WEST = -170;

/** Soma as escalas do começo da tabela até `value`. */
function along(table, value) {
  let sum = 0;
  for (let i = 1; i < table.length; i++) {
    const [[a, from], [b, to]] = [table[i - 1], table[i]];
    const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
    sum += Math.abs(b - a) * (from * t + ((to - from) * t * t) / 2);
  }
  return sum;
}
const PAD = 5;
/** Um pouco mais alto que na projeção, para os setores ganharem espaço na tela. */
const TALL = 1.18;
const SCALE = 1000 / (along(X_SCALE, 191) - along(X_SCALE, WEST) + 2 * PAD);
const project = ([lon, lat]) => [
  (along(X_SCALE, lon) - along(X_SCALE, WEST) + PAD) * SCALE,
  (along(Y_SCALE, lat) + PAD) * SCALE * TALL,
];
const WIDTH = 1000;
const HEIGHT = Math.round((along(Y_SCALE, -57) + 2 * PAD) * SCALE * TALL);
/** Quadrados da grade por unidade do desenho. */
const FINE = 2;
const [W, H] = [WIDTH * FINE, HEIGHT * FINE];

function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [points[i], points[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Ruído suave, para fronteiras e costas não saírem retas. */
const hash = (x, y, s) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
function noise(x, y, s) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const smooth = (t) => t * t * (3 - 2 * t);
  const [fx, fy] = [smooth(x - ix), smooth(y - iy)];
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(mix(hash(ix, iy, s), hash(ix + 1, iy, s), fx), mix(hash(ix, iy + 1, s), hash(ix + 1, iy + 1, s), fx), fy) - 0.5;
}
const wobble = (x, y, size, by, s) => [
  x + by * (noise(x / size, y / size, s) + noise((x * 2.3) / size, (y * 2.3) / size, s + 1) / 2),
  y + by * (noise(x / size, y / size, s + 2) + noise((x * 2.3) / size, (y * 2.3) / size, s + 3) / 2),
];

const outline = ({ points }) => {
  // O extremo da Sibéria passa da linha da data e fica à direita, junto da Ásia.
  const wraps = points.some(([lon]) => lon < WEST);
  const list = points.map(([lon, lat]) => project([wraps ? lon + 360 : lon, lat]));
  const xs = list.map((p) => p[0]);
  const ys = list.map((p) => p[1]);
  return { list, box: [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4] };
};
const [land, lakes] = [LAND.map(outline), LAKES.map(outline)];
const within = (shapes, x, y) => shapes.some(({ list, box: [a, b, c, d] }) => x > a && x < c && y > b && y < d && inside(list, x, y));

const ids = Object.keys(SEEDS);
const seeds = ids.flatMap((id, i) => SEEDS[id].map((p) => [...project(p), i + 1]));
const cells = new Uint8Array(W * H);
for (let gy = 1; gy < H - 1; gy++) {
  for (let gx = 1; gx < W - 1; gx++) {
    const [x, y] = [(gx + 0.5) / FINE, (gy + 0.5) / FINE];
    const [cx, cy] = wobble(x, y, 9, 4, 1);
    if (!within(land, cx, cy) || within(lakes, cx, cy)) continue;
    const [sx, sy] = wobble(x, y, 26, 13, 7);
    let best = Infinity;
    for (const [px, py, id] of seeds) {
      const away = (px - sx) ** 2 + (py - sy) ** 2;
      if (away < best) [best, cells[gy * W + gx]] = [away, id];
    }
  }
}

/** Pedaços soltos: os que não são ilhas passam ao vizinho, e ilhotas somem. */
function groups() {
  const seen = new Uint8Array(W * H);
  const found = [];
  for (let start = 0; start < cells.length; start++) {
    if (!cells[start] || seen[start]) continue;
    const label = cells[start];
    const list = [start];
    const around = {};
    seen[start] = 1;
    for (let k = 0; k < list.length; k++) {
      for (const step of [1, -1, W, -W]) {
        const next = list[k] + step;
        if (cells[next] !== label) around[cells[next]] = (around[cells[next]] ?? 0) + 1;
        else if (!seen[next]) {
          seen[next] = 1;
          list.push(next);
        }
      }
    }
    found.push({ label, list, around });
  }
  return found;
}
for (let round = 0; round < 3; round++) {
  const all = groups();
  const largest = {};
  for (const g of all) largest[g.label] = Math.max(largest[g.label] ?? 0, g.list.length);
  for (const { label, list, around } of all) {
    if (list.length === largest[label]) continue;
    const [neighbor] = Object.entries(around).filter(([id]) => id !== "0").sort((a, b) => b[1] - a[1]);
    if (neighbor) for (const c of list) cells[c] = Number(neighbor[0]);
    else if (list.length < 24) for (const c of list) cells[c] = 0;
  }
}

// --- Contornos: cada trecho entre dois setores é traçado e suavizado uma vez só, e as fronteiras encaixam. ---

const corner = (x, y) => y * (W + 1) + x;
/** Por canto, os lados que saem dele: `{ to, left, right }`, com o setor de cada lado. */
const sides = new Map();
const link = (a, b, left, right) => {
  if (!sides.has(a)) sides.set(a, []);
  sides.get(a).push({ to: b, left, right });
};
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const here = cells[y * W + x];
    const east = x + 1 < W ? cells[y * W + x + 1] : 0;
    const south = y + 1 < H ? cells[(y + 1) * W + x] : 0;
    if (here !== east) {
      link(corner(x + 1, y), corner(x + 1, y + 1), east, here);
      link(corner(x + 1, y + 1), corner(x + 1, y), here, east);
    }
    if (here !== south) {
      link(corner(x, y + 1), corner(x + 1, y + 1), here, south);
      link(corner(x + 1, y + 1), corner(x, y + 1), south, here);
    }
  }
}
const point = (c) => [(c % (W + 1)) / FINE, Math.floor(c / (W + 1)) / FINE];
const isNode = (c) => sides.get(c).length !== 2;

function smooth(points, closed) {
  let list = points;
  for (let round = 0; round < 3; round++) {
    list = list.map((p, i) => {
      if (!closed && (i === 0 || i === list.length - 1)) return p;
      const a = list[(i - 1 + list.length) % list.length];
      const b = list[(i + 1) % list.length];
      return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
    });
  }
  return list;
}
/** Douglas-Peucker. */
function simplify(list, tolerance) {
  if (list.length < 3) return list;
  const [a, b] = [list[0], list[list.length - 1]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [far, at] = [0, 0];
  for (let i = 1; i < list.length - 1; i++) {
    const p = list[i];
    const away = length < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1])
      : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length;
    if (away > far) [far, at] = [away, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(list.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(list.slice(at), tolerance)];
}

const arcs = [];
const used = new Set();
function trace(start, side) {
  const list = [start];
  let [from, current] = [start, side];
  for (;;) {
    used.add(`${from}:${current.to}`).add(`${current.to}:${from}`);
    list.push(current.to);
    if (current.to === start || isNode(current.to)) break;
    const next = sides.get(current.to).find((s) => s.to !== from);
    [from, current] = [current.to, next];
  }
  const closed = list[0] === list[list.length - 1] && !isNode(start);
  const raw = list.map(point);
  let points;
  if (closed) {
    const ring = smooth(raw.slice(0, -1), true);
    const half = Math.floor(ring.length / 2);
    points = [...simplify(ring.slice(0, half + 1), 0.35).slice(0, -1), ...simplify([...ring.slice(half), ring[0]], 0.35)];
  } else points = simplify(smooth(raw, false), 0.35);
  arcs.push({ from: list[0], to: list[list.length - 1], left: side.left, right: side.right, points });
}
for (const [c, list] of sides) if (list.length !== 2) for (const s of list) if (!used.has(`${c}:${s.to}`)) trace(c, s);
for (const [c, list] of sides) if (!used.has(`${c}:${list[0].to}`)) trace(c, list[0]);

const number = (v) => String(Math.round(v * 10) / 10);
function pathOf(label) {
  // Com o setor sempre à direita, os trechos dele se emendam em voltas.
  const mine = arcs.filter((a) => a.left === label || a.right === label)
    .map((a) => (a.right === label ? a : { from: a.to, to: a.from, points: [...a.points].reverse() }));
  let path = "";
  while (mine.length) {
    const first = mine.pop();
    const ring = [...first.points];
    let end = first.to;
    while (end !== first.from) {
      const at = mine.findIndex((a) => a.from === end);
      if (at < 0) throw new Error(`contorno aberto em ${ids[label - 1]}`);
      const [next] = mine.splice(at, 1);
      ring.push(...next.points.slice(1));
      end = next.to;
    }
    path += `M${ring.slice(0, -1).map((p) => p.map(number).join(" ")).join("L")}Z`;
  }
  return path;
}

/** O ponto mais longe de qualquer borda, para o nome e o escudo. */
function heart(label) {
  let [best, at] = [-1, 0];
  const own = [];
  for (let c = 0; c < cells.length; c++) if (cells[c] === label) own.push(c);
  const edge = own.filter((c) => [1, -1, W, -W].some((s) => cells[c + s] !== label));
  const every = Math.max(1, Math.floor(own.length / 1500));
  for (let i = 0; i < own.length; i += every) {
    const [x, y] = [own[i] % W, Math.floor(own[i] / W)];
    let away = Infinity;
    for (const e of edge) away = Math.min(away, (((e % W) - x) * 0.7) ** 2 + (Math.floor(e / W) - y) ** 2);
    if (away > best) [best, at] = [away, own[i]];
  }
  return [Math.round((at % W) / FINE), Math.round(Math.floor(at / W) / FINE)];
}

/** Pares de setores que se tocam em terra. */
const borders = new Set();
for (const { left, right, points } of arcs) {
  if (left && right && points.length > 1) borders.add([ids[left - 1], ids[right - 1]].sort().join(" "));
}

const sectors = Object.fromEntries(ids.map((id, i) => [id, { at: heart(i + 1), path: pathOf(i + 1) }]));

// --- O que enfeita a carta: a grade de coordenadas, as cordilheiras e os nomes dos mares. ---

const round = ([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
const RANGES = [
  [[-122, 52], [-117, 48], [-113, 45], [-109, 41], [-107, 37]], [[-81, 38], [-77, 41]], [[-103, 24], [-100, 20]],
  [[-76, 3], [-78, -4], [-75, -11], [-69, -17], [-68, -25], [-70, -33], [-72, -42]], [[8, 60.5], [14, 65]], [[-4, 42.6], [0, 42.6]], [[7.5, 46], [12, 46.8]], [[23, 47], [25, 45.5]],
  [[59, 56], [60, 61], [62, 66]], [[42, 43], [46, 42]], [[-6, 32], [2, 34.5]], [[38, 12], [39, 8]], [[29, -29], [27, -31]], [[47, 33.5], [52, 31]], [[69, 35], [74, 36], [80, 31.5], [86, 28.5], [92, 28.5]],
  [[75, 41.5], [82, 42.5]], [[88, 49], [95, 50]], [[115, 56], [126, 58], [138, 61], [145, 65]], [[102, 30], [100, 26]], [[137.5, 36.4]], [[148, -33], [146, -37]],
];
/** Um morro a cada tantos pontos do desenho ao longo da cordilheira. */
const peaks = RANGES.flatMap((range) => {
  const line = range.map(project);
  if (line.length === 1) return [round(line[0])];
  return line.slice(1).flatMap((b, i) => {
    const a = line[i];
    const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
    return Array.from({ length: count + Number(i === line.length - 2) }, (_, k) => round([a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count]));
  });
});
const SEAS = [["Oceano", "Pacífico", -145, 14], ["Oceano", "Atlântico", -42, 33], ["Atlântico", "Sul", -9, -27], ["Oceano", "Índico", 78, -12], ["Oceano", "Pacífico", 166, 24]];
const chart = {
  meridians: Array.from({ length: 18 }, (_, i) => -160 + 20 * i).map((lon) => [lon, round(project([lon, 0]))[0]]),
  parallels: [80, 60, 40, 20, 0, -20, -40].map((lat) => [lat, round(project([0, lat]))[1]]),
  // O último número é a longitude onde o nome começa, longe da terra e da rosa dos ventos.
  // Nome, latitude e a longitude onde o nome começa, longe da terra e da rosa dos ventos.
  circles: [["Círculo Polar Ártico", 66.5, -24], ["Trópico de Câncer", 23.4, -169], ["Equador", 0, -169], ["Trópico de Capricórnio", -23.4, 152]].map(([name, lat, lon]) => [name, ...round(project([lon, lat]))]),
  peaks,
  seas: SEAS.map(([first, second, lon, lat]) => [first, second, ...round(project([lon, lat]))]),
};
const map = { width: WIDTH, height: HEIGHT, borders: [...borders].sort(), chart, sectors };
const text = JSON.stringify(map).replaceAll('},"', '},\n"');
writeFileSync(new URL("../web/src/worldmap.json", import.meta.url), `${text}\n`);
console.log(`${ids.length} setores, ${WIDTH} x ${HEIGHT}, ${Math.round(text.length / 1024)} KB`);
console.log(map.borders.join("\n"));
