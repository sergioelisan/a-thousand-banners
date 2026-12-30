// Ícones em estilo de gravura colorida: contorno de tinta, luz vinda do alto à esquerda e sombra hachurada.
// SVG de 64x64. Cada peça tem volume próprio; os detalhes ficam presos ao contorno dela.
const INK = "#2a1a10";
const CREAM = "#fff3d2";
const GOLD = "#c8973a";
const PAPER = "#f0e2bd";
const STONE = "#c0b398";
const BRICK = "#a84331";
const TILE = "#b35a3c";
const WOOD = "#99683c";
const OAK = "#7a5030";
const CUT = "#d3a567";
const STRAW = "#c9a455";
const SKIN = "#d2a07a";
const IRON = "#7f8a90";
const STEEL = "#b4bec2";
const NAVY = "#3d5877";
const LEAF = "#66783e";
const EARTH = "#9a8150";
const FIRE = "#df7d2c";

interface Part { under: string; over: string }
type Point = readonly [number, number];
type Drawing = (Part | Part[])[];

let clips = 0;
const n1 = (n: number) => +n.toFixed(1);
const poly = (...points: Point[]) => `M${points.map(([x, y]) => `${n1(x)} ${n1(y)}`).join("L")}z`;
const disc = (x: number, y: number, rx: number, ry = rx) => `M${n1(x - rx)} ${n1(y)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;

// Detalhes presos a uma peça
const paint = (d: string, color: string) => `<path d="${d}" fill="${color}" stroke="none"/>`;
const shade = (d: string, depth = 0.34) => `<path d="${d}" fill="${INK}" fill-opacity="${depth}" stroke="none"/>`;
const glow = (d: string, strength = 0.5) => `<path d="${d}" fill="${CREAM}" fill-opacity="${strength}" stroke="none"/>`;
const etch = (d: string, width = 1, opacity = 0.75) => `<path d="${d}" stroke-width="${width}" stroke-opacity="${opacity}"/>`;
const stripe = (d: string, color: string, width = 1.6) => `<path d="${d}" stroke="${color}" stroke-width="${width}"/>`;

/** Superfície com luz e sombra. */
const solid = (d: string, color: string, ...details: string[]): Part => {
  const id = `c${++clips}`;
  return {
    under: `<path d="${d}" fill="${INK}" stroke-width="3.4"/>`,
    over: `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="${color}" stroke="none"/>` +
      `<path d="${d}" fill="url(#v)" stroke="none"/>${details.join("")}</g><path d="${d}" stroke-width="1.3"/>`,
  };
};
/** Haste, corda ou correia: um traço colorido com borda de tinta. */
const rod = (d: string, color: string, width = 3): Part => ({
  under: `<path d="${d}" stroke-width="${width + 3}"/>`,
  over: `<path d="${d}" stroke-width="${width + 0.9}"/><path d="${d}" stroke="${color}" stroke-width="${width - 0.6}"/>` +
    `<path d="${d}" stroke="${CREAM}" stroke-opacity="0.35" stroke-width="${n1(width / 3)}" transform="translate(-0.5 -0.5)"/>`,
});
const line = (d: string, width = 1.4): Part => ({ under: "", over: `<path d="${d}" stroke-width="${width}"/>` });
const turned = (transform: string, ...parts: Drawing): Part => {
  const all = parts.flat();
  return { under: `<g transform="${transform}">${all.map((p) => p.under).join("")}</g>`, over: `<g transform="${transform}">${all.map((p) => p.over).join("")}</g>` };
};

// --- Peças que se repetem ---

const ground = (color = EARTH, y = 53) => solid(`M7 ${y}C14 ${y - 5} 50 ${y - 6} 57 ${y - 1}C54 ${y + 6} 12 ${y + 7} 7 ${y}z`, color);

const grain = (x: number, y: number, angle: number, length: number, width: number) => {
  const a = (angle * Math.PI) / 180, [ux, uy] = [Math.sin(a), -Math.cos(a)];
  const at = (t: number, s: number) => `${n1(x + ux * t * length - uy * s * width)} ${n1(y + uy * t * length + ux * s * width)}`;
  return `M${at(0, 0)}C${at(0.25, 1)} ${at(0.7, 0.9)} ${at(1, 0)}C${at(0.7, -0.9)} ${at(0.25, -1)} ${at(0, 0)}z`;
};
/** Espiga: pares de grãos subindo por uma haste. */
const ear = (x: number, y: number, angle: number, rows: number, size = 9): Part[] => {
  const a = (angle * Math.PI) / 180, gap = size * 0.55, out: Part[] = [];
  for (let i = 0; i < rows; i++) {
    const [px, py] = [x + Math.sin(a) * gap * i, y - Math.cos(a) * gap * i];
    out.push(solid(grain(px, py, angle - 38, size, size * 0.36), "#dcb04e"), solid(grain(px, py, angle + 38, size, size * 0.36), "#b98530"));
  }
  out.push(solid(grain(x + Math.sin(a) * gap * rows, y - Math.cos(a) * gap * rows, angle, size, size * 0.36), "#d2a344"));
  return out;
};

/** Tora deitada, com o corte virado para quem olha. */
const log = (x: number, y: number, r: number, length: number, rise = 0.36): Part[] => [
  solid(`M${x} ${y - r}l${length} ${n1(-length * rise)}a${r * 0.85} ${r} 0 0 1 0 ${2 * r}L${x} ${y + r}z`, WOOD,
    shade(`M${x} ${y + r * 0.3}l${length} ${n1(-length * rise)}v${r}L${x} ${y + r + 1}z`),
    etch([-0.55, -0.1, 0.4].map((k, i) => `M${x + 9 + 3 * i} ${n1(y + r * k - 3)}l${n1(length * 0.55)} ${n1(-length * 0.55 * rise)}`).join(""))),
  solid(disc(x, y, r * 0.85, r), CUT, etch(disc(x, y, r * 0.52, r * 0.62) + disc(x, y, r * 0.2, r * 0.25), 1), etch(`M${x} ${y}l${n1(r * 0.5)} ${n1(r * 0.6)}`, 1.1)),
];

const SLANT = 0.42;
/** Casa em três quartos: frente com empena, lado na sombra e a água do telhado. */
const house = (x: number, y: number, w: number, h: number, depth: number, rise: number, wall: string, roof: string, ...front: string[]): Part[] => {
  const dy = depth * SLANT, peak: Point = [x + w / 2, y - h - rise], over = 2;
  return [
    solid(poly([x + w, y], [x + w + depth, y - dy], [x + w + depth, y - dy - h], [x + w, y - h]), wall, shade(poly([x + w, y + 9], [x + w + depth, y + 9], [x + w + depth, 0], [x + w, 0]), 0.36)),
    solid(poly([x, y], [x + w, y], [x + w, y - h], peak, [x, y - h]), wall, ...front),
    solid(poly(peak, [peak[0] + depth + over, peak[1] - dy], [x + w + depth + over + 1, y - h - dy + over], [x + w + over, y - h + over]), roof,
      etch([0.25, 0.5, 0.75].map((t) => {
        const px = peak[0] + (w / 2 + over) * t, py = peak[1] + (rise + over) * t;
        return `M${n1(px)} ${n1(py)}l${depth + over} ${n1(-dy)}`;
      }).join("") + [0.2, 0.45, 0.7, 0.9].map((t) => `M${n1(peak[0] + depth * t)} ${n1(peak[1] - dy * t)}l${n1(w / 2 + over)} ${rise + over}`).join(""), 0.9, 0.38)),
    rod(`M${n1(x - over)} ${y - h + over}L${n1(peak[0])} ${n1(peak[1])}L${n1(x + w + over)} ${y - h + over}`, roof, 2.2),
  ];
};

/** Torre ou muro com ameias, em três quartos. */
const keep = (x: number, y: number, w: number, h: number, depth: number, color = STONE, teeth = 2, ...front: string[]): Part[] => {
  const dy = depth * SLANT, top = y - h, k = 3.6;
  const crown = (x0: number, y0: number, x1: number, y1: number, count: number) => {
    const out: Point[] = [], steps = count * 2 - 1;
    for (let i = 0; i < steps; i++) {
      const up = i % 2 === 0 ? k : 0;
      for (const t of [i / steps, (i + 1) / steps]) out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - up]);
    }
    return out;
  };
  const courses: string[] = [];
  for (let i = 1, r = top + 5; r < y - 2; r += 5, i++) courses.push(`M${x + (i % 2 ? 1.5 : w * 0.45)} ${n1(r)}h${n1(w * 0.36)}`);
  return [
    solid(poly([x + w, y], ...crown(x + w, top, x + w + depth, top - dy, Math.max(2, teeth - 1)), [x + w + depth, y - dy]), color,
      shade(poly([x + w, y + 9], [x + w + depth, y + 9], [x + w + depth, 0], [x + w, 0]), 0.4)),
    solid(poly([x, y], ...crown(x, top, x + w, top, teeth), [x + w, y]), color, etch(courses.join(""), 1, 0.55), ...front),
  ];
};

const door = (x: number, y: number, w: number, h: number) => {
  const r = w / 2;
  return paint(`M${x - r} ${y}V${y - h + r}a${r} ${r} 0 0 1 ${w} 0V${y}z`, INK) + stripe(`M${x - r - 0.8} ${y}V${y - h + r}a${r + 0.8} ${r + 0.8} 0 0 1 ${w + 1.6} 0V${y}`, CREAM, 0.7);
};
const flag = (x: number, y: number, height: number, color = BRICK, size = 9): Part[] => [
  rod(`M${x} ${y}V${y - height}`, OAK, 1.5),
  solid(`M${x + 0.6} ${y - height}c${size * 0.35} -1.5 ${size * 0.6} 1.5 ${size} 0l-2 ${size * 0.3} 2 ${size * 0.35}c${-size * 0.4} 1.5 ${-size * 0.65} -1.5 ${-size} 0z`, color),
];
const wheel = (x: number, y: number, r: number, squash = 0.85): Part[] => {
  const rim = disc(x, y, n1(r * squash * 0.86), n1(r * 0.86)), [sx, sy] = [r * squash * 0.7, r * 0.45];
  return [
    { under: `<path d="${disc(x, y, n1(r * squash), r)}" stroke-width="3.8"/>`,
      over: `<path d="${rim}" stroke-width="${n1(r * 0.42)}"/><path d="${rim}" stroke="${WOOD}" stroke-width="${n1(r * 0.24)}"/>` +
        `<path d="M${x} ${n1(y - r * 0.8)}v${n1(r * 1.6)}M${n1(x - sx)} ${n1(y - sy)}L${n1(x + sx)} ${n1(y + sy)}M${n1(x + sx)} ${n1(y - sy)}L${n1(x - sx)} ${n1(y + sy)}" stroke-width="1.5"/>` },
    solid(disc(x, y, n1(r * 0.22)), GOLD),
  ];
};
const column = (x: number, top: number, bottom: number, w = 5): Part[] => [
  solid(poly([x - w / 2, top], [x + w / 2, top], [x + w / 2 + 0.4, bottom], [x - w / 2 - 0.4, bottom]), PAPER, shade(poly([x + w * 0.12, top], [x + w, top], [x + w, bottom], [x + w * 0.12, bottom]), 0.32), etch(`M${x - w * 0.14} ${top + 2}V${bottom - 1}`, 0.7, 0.5)),
];
const steps = (x: number, y: number, w: number): Part[] => [
  solid(poly([x + 2, y], [x + w - 2, y], [x + w - 2, y - 3], [x + 2, y - 3]), STONE),
  solid(poly([x, y + 3.2], [x + w, y + 3.2], [x + w, y], [x, y]), STONE),
];

/** Espada em pé, com a ponta para cima e o punho embaixo. */
const sword = (hilt = GOLD): Part[] => [
  solid("M32 3l3.8 6V43h-7.6V9z", STEEL, shade("M32 0h9v46h-9z", 0.36), glow("M29 8h1.4v35H29z", 0.7), etch("M32 10V38", 0.8)),
  rod("M32 45V56", OAK, 3.6),
  solid("M21 41.5c3 1.5 19 1.5 22 0l.800 4.2c-3 1.8-20.6 1.8-23.6 0z", hilt),
  solid(disc(32, 58.5, 3.2), hilt),
];

/** Cabeça de cavalo de perfil, virada para a esquerda. */
const horse = (coat: string, mane = "#33231a", tack = true): Part[] => [
  solid("M34 9C49 13 59 31 59 57H46C48 42 44 26 33 17z", mane, etch("M40 14c9 8 13 22 13 42M37 15c8 8 12 20 12 40", 1, 0.5), glow("M36 9c10 3 18 14 20 25-6-10-12-17-21-21z", 0.18)),
  solid("M36.5 4l2.5 10C46 21 50 36 50 57H25c0-10 3-16 7-22-4 2.5-7.5 3.5-11 7-3.5 3.2-9 2.5-11-1.5-1-2.5 0-5 1.5-7C16 28 18.5 20 25 14.5c2.5-2 5.5-3 7.5-3.5z", coat,
    shade("M50 58V34C46 24 41 17 38 14c4 13 2 21-6 21-4 6-6 12-5 23z", 0.26), shade("M10 40c4 2 8 1 11-1 4-3 8-3 11-4-2 6-10 10-14 10s-9-1-8-5z", 0.3), glow("M12 33C17 27 19 20 26 15l3 2C22 21 21 28 15 34z", 0.35),
    etch("M34 14l2-5M31 34c4-3 6-7 5.5-12M28 56c1-7 3-12 6-17", 1, 0.6)),
  ...(tack ? [rod("M17 29l5.5 11M22.5 40L31 28l1.5-14M20 34.5L31 28", OAK, 1.6), solid(disc(21, 34.5, 1.7), GOLD)] : []),
  { under: "", over: `<path d="M24.5 22.5c1.5-2 4-1.5 4.5.5-1.5 1.2-3 1.2-4.5-.500z" fill="${INK}" stroke-width="1"/><path d="${disc(13.2, 37, 1.3, 1)}" fill="${INK}" stroke="none"/>` },
];

const polar = (x: number, y: number, r: number, degrees: number): Point => [x + r * Math.sin((degrees * Math.PI) / 180), y - r * Math.cos((degrees * Math.PI) / 180)];
const star = (x: number, y: number, r: number, color = GOLD, points = 5, inner = 0.45): Part =>
  solid(poly(...Array.from({ length: points * 2 }, (_, i) => polar(x, y, i % 2 ? r * inner : r, (180 / points) * i))), color,
    shade(Array.from({ length: points }, (_, i) => poly([x, y], polar(x, y, r, (360 / points) * i), polar(x, y, r * inner, (360 / points) * (i + 0.5)))).join(""), 0.26));
const gear = (x: number, y: number, r: number, color = IRON, teeth = 8, hub = PAPER): Part[] => [
  solid(poly(...Array.from({ length: teeth }, (_, i) => [[-0.32, 0.78], [-0.2, 1], [0.2, 1], [0.32, 0.78]].map(([t, k]) => polar(x, y, r * k, (360 / teeth) * (i + t)))).flat()), color, etch(disc(x, y, r * 0.58), 1)),
  solid(disc(x, y, n1(r * 0.28)), hub),
];
const coin = (x: number, y: number, r: number, ...mark: string[]): Part[] => [
  solid(disc(x, y, r), GOLD), solid(disc(x, y, n1(r * 0.74)), "#dbb155", ...(mark.length ? mark : [paint(poly([x, y - r * 0.5], [x + r * 0.4, y], [x, y + r * 0.5], [x - r * 0.4, y]), "#a87527"), etch(poly([x, y - r * 0.5], [x + r * 0.4, y], [x, y + r * 0.5], [x - r * 0.4, y]), 0.9)])),
];
/** Chama com o pé em (x, y). */
const flame = (x: number, y: number, h: number): Part => {
  const k = h / 20, q = (d: string) => d.replace(/-?\d+(\.\d+)?/g, (v) => `${n1(+v * k)}`);
  return solid(`M${x} ${y}${q("c-9 0-11-7-7-12 1 2 2 3 3.5 2.5-1-5 0-8 4-11.5 0 5 6 7 6.5 13 0.4 5-2.5 8-7 8")}z`, FIRE, paint(`M${x} ${y}${q("c-5 0-5-4-2.5-7 1-1.5 2-3 2.5-5 2 3 4 4.5 4 8 0 2.5-1.5 4-4 4")}z`, "#f3c65f"));
};
const smoke = (x: number, y: number, k = 1): Part => solid(`M${x} ${y}c${-3 * k} ${-1 * k} ${-3 * k} ${-5 * k} ${0.5 * k} ${-5.5 * k}c${-0.5 * k} ${-4 * k} ${4 * k} ${-6 * k} ${6.5 * k} ${-3.5 * k}c${3 * k} ${-2.5 * k} ${7 * k} ${0.5 * k} ${5.5 * k} ${4 * k}c${2.5 * k} ${1.5 * k} ${1 * k} ${5 * k} ${-2 * k} ${4.5 * k}c${-2 * k} ${2 * k} ${-5 * k} ${1.5 * k} ${-6 * k} ${0.2 * k}c${-1.5 * k} ${1 * k} ${-3.5 * k} ${1 * k} ${-4.5 * k} ${0.3 * k}z`, "#cfc4ab");
const heater = (color: string, rim: string, ...details: string[]): Part[] => [
  solid("M32 4c7 4 15 5.5 23 5.5C56 32 50 50 32 60 14 50 8 32 9 9.5 17 9.5 25 8 32 4z", rim),
  solid("M32 9.5c6 3 12 4.5 18 4.8C50 33 45 46.5 32 54.5 19 46.5 14 33 14 14.3 20 14 26 12.5 32 9.5z", color, shade("M32 0h30v60H32z", 0.24), ...details),
];
/** Folha de papel com as pontas enroladas. */
const scroll = (...details: string[]): Part[] => [
  solid("M12 10h38v44H12z", PAPER, ...details),
  solid("M8 5h46c4 0 4 8 0 8H8c-4 0-4-8 0-8z", "#d9c493", etch("M12 9h38", 0.9)), solid("M8 51h46c4 0 4 8 0 8H8c-4 0-4-8 0-8z", "#d9c493", etch("M12 55h38", 0.9)),
];
const seal = (x: number, y: number, r = 6): Part[] => [solid(`M${x - 4} ${y}l-2 ${r + 7} 4-2 2 3 2-3 4 2-2-${r + 7}z`, "#7c2f22"), solid(disc(x, y, r), BRICK, etch(disc(x, y, r * 0.55), 1))];
/** Rosto de frente, com barba opcional. */
const face = (skin = SKIN, beard = ""): Part => solid("M21 24h22v11c0 7-5 12-11 12s-11-5-11-12z", skin, shade("M34 20h12v30H31c4-6 4-14 3-30z", 0.22),
  beard ? paint("M20 34c3 4 6 5 8 4.5 2-1 6-1 8 0 2 .500 5-.500 8-4.5v16H20z", beard) + etch("M25 42v5M29 42v5M33 42v5M37 42v5", 0.8, 0.6) + stripe("M29.5 40.5h5", "#7c3a2c", 1.4) : etch("M29 41.5h6", 1.2),
  paint("M24 30h5v1.8h-5zM35 30h5v1.8h-5z", INK), etch("M31.5 31l-1.5 5.5h3.5", 1.1));
const shoulders = (color: string, ...details: string[]): Part => solid("M5 62c0-13 8-19 27-19s27 6 27 19z", color, shade("M42 40h20v24H46z", 0.26), ...details);
const barrel = (x: number, y: number, w: number, h: number): Part => solid(`M${x - w / 2} ${y - h}h${w}c${w * 0.16} ${h * 0.35} ${w * 0.16} ${h * 0.65} 0 ${h}h${-w}c${-w * 0.16} ${-h * 0.35} ${-w * 0.16} ${-h * 0.65} 0 ${-h}z`, WOOD,
  etch(`M${x - w * 0.2} ${y - h}v${h}M${x + w * 0.2} ${y - h}v${h}`, 1), stripe(`M${x - w} ${y - h * 0.78}h${w * 2}M${x - w} ${y - h * 0.22}h${w * 2}`, IRON, 2.6));
const pine = (x: number, y: number, h: number): Part[] => [rod(`M${x} ${y}v${-h * 0.25}`, OAK, 3), ...[0.18, 0.42, 0.64].map((t, i) => {
  const w = h * (0.32 - 0.07 * i), top = y - h * (0.62 + 0.19 * i), base = y - h * t;
  return solid(poly([x, top], [x + w, base], [x + w * 0.4, base + 1], [x, base + 2.5], [x - w * 0.4, base + 1], [x - w, base]), "#55703c", shade(poly([x, top], [x + w, base], [x + w, base + 4], [x + w * 0.1, base + 4]), 0.3), glow(poly([x, top], [x - w, base], [x - w * 0.6, base]), 0.25));
})];
const sprout = (x: number, y: number, h: number): Part[] => [rod(`M${x} ${y}v${-h}`, LEAF, 1.6), solid(grain(x, y - h * 0.5, -55, h * 0.8, h * 0.24), "#7f9449"), solid(grain(x, y - h * 0.5, 55, h * 0.8, h * 0.24), LEAF)];
const waves = (y = 48): Part => solid(`M3 ${y}c5-4 9 2 14 0s9-3 14 0 9 2 14 0 9-3 16 0c-3 ${62 - y - 3}-14 ${62 - y}-29 ${62 - y}S5 ${62 - 3} 3 ${y}z`, "#5d8291", etch(`M10 ${y + 5}c5-2 8 1 12 0M30 ${y + 6}c5-2 9 1 14 0M20 ${y + 10}c5-2 9 1 14 0`, 1.1));
const anvil = (y = 0): Part => solid(`M4 ${34 + y}h40c6 0 11-2 15-5-1 9-7 14-16 15l3 8h5v7H13v-7h5l3-8C11 ${44 + y} 5 ${41 + y} 4 ${34 + y}z`, IRON, glow(`M4 ${34 + y}h40c6 0 11-2 15-5l-1 4c-5 3-9 4-14 4H5z`, 0.4), shade("M34 40h30v24H34z", 0.2));

/** Elefante de lado, virado para a direita. */
const elephant = (): Part[] => [
  solid("M12 58V40h12v18zM37 58V42h9v16z", "#7d766a"),
  solid("M5 58V38c0-10 8-15 20-15 7 0 11 1 14 2 8-4 17 0 18 8 1 7 1 12 2.5 17 1.5 5-4.5 7-6 2-1-4-2-7-4-9-1.5 2-4 3-7 3l-1 12h-9l-1-10H18l-1 10z", "#a39b8b", shade("M5 44c14 4 28 3 38-2l8 1-6 16H4z", 0.22), etch("M7 32c-3 3-3 8-2 12M54 42l5-1M55 46l4.5-1M20 58l1-9", 1)),
  solid("M36 27c8-4 14 1 13 9-1 7-6 11-12 6-4-4-5-11-1-15z", "#b7af9f", etch("M39 31c4-1 6 2 5 6", 1)), solid("M50 41c3 3 8 3 12-1-1 6-9 8-13 4z", PAPER), { under: "", over: paint(disc(52, 32, 1.4), INK) },
];
const crossbowLimb = (y: number): Part => rod(`M4 ${y + 7}C14 ${y - 4} 50 ${y - 4} 60 ${y + 7}`, WOOD, 4);

const DRAWINGS: Record<string, Drawing> = {
  // Recursos
  food: [turned("translate(0 2.1) scale(0.974)",
    rod("M32 60C31 48 24 38 20 30M32 60V30M32 60C33 48 40 38 44 30M27 60L36 40M37 60L28 40", STRAW, 1.8),
    ear(18, 28, -26, 3, 10), ear(46, 28, 26, 3, 10), ear(32, 28, 0, 3, 11),
    solid("M25 43c4 2 10 2 14 0l1 5.5c-4 2-12 2-16 0z", BRICK, etch("M29 43.5l-1 6M33 44v6", 0.9)),
  )],
  wood: [log(14, 47, 9.5, 28), log(36, 50, 9.5, 18), log(24, 30, 9.5, 24)].flat(),
  metal: [([[5, 54], [31, 54], [18, 36]] as const).map(([x, y]) => [
    solid(poly([x + 22, y], [x + 30, y - 7], [x + 26, y - 19], [x + 18, y - 13]), IRON, shade(poly([x + 10, y], [x + 40, y], [x + 40, y - 30], [x + 10, y - 30]), 0.38)),
    solid(poly([x + 4, y - 13], [x + 18, y - 13], [x + 26, y - 19], [x + 12, y - 19]), STEEL, glow(poly([x + 4, y - 13], [x + 10, y - 13], [x + 18, y - 19], [x + 12, y - 19]), 0.5)),
    solid(poly([x, y], [x + 22, y], [x + 18, y - 13], [x + 4, y - 13]), IRON, etch(`M${x + 6.5} ${y - 9.5}h9.5l1 5h-11.5z`, 0.9, 0.55), glow(poly([x + 1, y], [x + 4, y], [x + 7, y - 13], [x + 4, y - 13]), 0.45)),
  ]).flat()],
  wealth: [
    [54, 48.5, 43, 37.5, 32].map((y, i) => solid(`M${8 + (i % 2)} ${y - 5}v4.5c0 4 6 7 14 7s14-3 14-7V${y - 5}z`, "#b8852f", etch([0, 1, 2, 3, 4, 5, 6].map((k) => `M${11 + 3.7 * k} ${n1(y + 1 - Math.abs(k - 3) * 0.7)}v5`).join(""), 0.9, 0.5))),
    solid(disc(22, 26.5, 14, 6.8), "#dbb155", etch(disc(22, 26.5, 10, 4.5), 1)),
    solid(disc(44, 43, 15.5), GOLD, shade(disc(47, 46, 15.5) + "M0 0", 0.12)),
    solid(disc(44, 43, 11.8), "#dbb155", shade("M44 34c6 1 7 7 4 11l3 9h-9z", 0.2),
      paint("M39 53v-4.5l-2.5-.800.5-3-1.8-1.2 2.3-4C38 35 42 33 46 34.5c5 2 5 8 2.5 11L50 53z", "#a87527"), etch("M39 38c3-3 8-3 9.5 1M47 34l3-2M49 37l3.5-1M50 41h3", 1.1)),
  ],
  knowledge: [
    solid("M4 16L30 21h4L60 16V50L35 56h-6L4 50z", BRICK),
    solid("M7 13C16 10 27 12 32 18V52C26 46 15 45 7 47.5z", PAPER, shade("M32 14v40l-7-6V13z", 0.22), etch("M12 19.5c5-1 10 0 15 3M12 25.5c5-1 10 0 15 3M12 31.5c5-1 10 0 15 3M12 37.5c5-1 9 0 12 2", 1.2, 0.7), stripe("M12 18v5", BRICK, 2.6)),
    solid("M57 13C48 10 37 12 32 18V52C38 46 49 45 57 47.5z", PAPER, shade("M32 14v40l5-6V13z", 0.3), etch("M52 34c-5-1-10 0-15 3M52 40c-5-1-9 0-13 2", 1.2, 0.7), paint("M38 21c4-2.5 9-3 14-2v9c-5-1-10 0-14 2z", "#c8b48a"), etch("M38 21c4-2.5 9-3 14-2v9c-5-1-10 0-14 2zM39 29l4-5 3 2.5 3-4 3 4", 0.9)),
    solid("M42 47l5-1v12l-2.5-2.5L42 58z", NAVY),
  ],

  // Ordens
  move: [
    solid(disc(32, 32, 28), GOLD), solid(disc(32, 32, 22.5), PAPER, etch([0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), k = a % 90 ? 19.5 : 17; return `M${n1(32 + 22 * c)} ${n1(32 + 22 * s)}L${n1(32 + k * c)} ${n1(32 + k * s)}`; }).join(""), 1.5), shade("M32 32l16 16A22.5 22.5 0 0 0 54 26z", 0.1)),
    turned("rotate(28 32 32)", solid("M32 11l5 21H27z", BRICK, shade("M32 0h9v40h-9z", 0.35)), solid("M32 53l5-21H27z", STEEL, shade("M32 30h9v30h-9z", 0.35))),
    solid(disc(32, 32, 3), GOLD),
  ],
  attack: [turned("rotate(-42 32 34)", sword()), turned("rotate(42 32 34)", sword())],
  stance_attack: [
    turned("rotate(45 32 32)", sword(), solid("M33 47c6 0 8 5 13 3-1 5-7 6-12 3z", BRICK)),
    line("M9 21h13M5 29h11M8 37h6", 2.2),
  ],
  stance_defend: [
    solid("M32 4c7 4 15 5.5 23 5.5C56 32 50 50 32 60 14 50 8 32 9 9.5 17 9.5 25 8 32 4z", STEEL),
    solid("M32 9.5c6 3 12 4.5 18 4.8C50 33 45 46.5 32 54.5 19 46.5 14 33 14 14.3 20 14 26 12.5 32 9.5z", NAVY, shade("M32 0h30v60H32z", 0.26), stripe("M32 8v48M12 29h40", PAPER, 5), etch("M29.3 8v18.5H12M34.7 8v18.5H52M29.3 56V31.7H12M34.7 56V31.7H52", 0.9)),
    solid(disc(32, 29, 5.5), GOLD, glow(disc(30.5, 27.5, 2), 0.6)),
  ],
  stance_hold: [
    ground(), rod("M46 54V12", WOOD, 2.8), solid("M46 2l4.5 8-4.5 6-4.5-6z", STEEL, shade("M46 0h9v20h-9z", 0.4)),
    solid(disc(27, 35, 20), GOLD), solid(disc(27, 35, 16), BRICK, etch("M27 19v32M11 35h32M15.5 23.5l23 23M38.5 23.5l-23 23", 1, 0.5), shade("M27 35L50 20v40H20z", 0.2)),
    solid(disc(27, 35, 5.5), GOLD, glow(disc(25.5, 33.5, 2), 0.6)),
  ],
  explore: [
    rod("M30 30L18 58M31 30V60M32 30L46 58", OAK, 2.6),
    turned("rotate(-24 32 27)", solid("M6 22h16v11H6z", GOLD, etch("M10 22v11", 1)), solid("M21 20h19v15H21z", OAK, etch("M23 25h15M23 30h15", 0.8, 0.5)), solid("M39 17.5h15v20H39z", GOLD, etch("M43 17v21", 1)), solid("M53 16h4.5v23H53z", "#dbb155")),
    solid(disc(31, 32, 3.4), IRON),
  ],
  build: [
    turned("rotate(38 32 32)", rod("M32 20V60", WOOD, 5), solid("M17 9c6-3 20-3 24-1l6 2c4 2 5 6 4 10-3-3-6-4-10-4v5H17z", IRON, glow("M17 8h24v3.5H17z", 0.5), etch("M24 8v13M41 8v9", 1)), solid("M13.5 7.5h5v15h-5z", STEEL)),
  ],
  repair: [
    turned("rotate(42 32 32)", solid("M28.5 26h7v31c0 4-7 4-7 0z", IRON, etch("M32 30v24", 1.4)), solid("M27 3.5v11l5 3.5 5-3.5v-11c6 2 9 7 8 13-1 6-6 10-9 11h-8c-3-1-8-5-9-11-1-6 2-11 8-13z", STEEL)),
    turned("rotate(-42 32 32)", rod("M32 26V60", WOOD, 4.6), solid("M20 9h23c3 1 5 4 5 8-3-2-5-2.5-8-2.5V21H20z", IRON, glow("M20 8h23v3.5H20z", 0.5))),
  ],
  demolish: [
    solid("M8 56V26h6v-5h9l3 9 7 4-2 7 8 5 1 10z", STONE, etch("M8 33h9M20 33h7M12 40h12M27 41h6M8 47h7M19 47h13M15 26v7M22 40v7M29 47v8", 1.1, 0.7)),
    solid("M41 57l2-6 6-2 5 4 1 4z", STONE), solid("M33 58l2-4 4 0 2 4z", STONE),
    turned("rotate(40 44 22)", rod("M44 22V52", WOOD, 3.6), solid("M33 10h22v13H33z", IRON, glow("M33 10h22v3H33z", 0.5), etch("M38 10v13M50 10v13", 1))),
  ],

  // Unidades
  citizen: [
    rod("M50 60L45 10", WOOD, 2.6), solid("M35 10c5-4 13-4 19 0-2 2-4 3-7 3-5-1-8-1-12-3z", IRON),
    solid("M9 60c0-12 6-18 18-18s18 6 18 18z", "#8d6b45", shade("M30 40h20v22H33z", 0.22), etch("M27 44l-4 8 4 8M17 50l-2 9M38 50l2 9", 1)),
    solid("M20 42l7 7 7-7-2-4H22z", PAPER),
    solid("M18 26h18v8c0 6-4 10-9 10s-9-4-9-10z", SKIN, shade("M29 24h9v20h-7z", 0.24), etch("M26 32l-2 4.5h2.5M24 40h5", 1.1), paint("M20.5 30.5h3v1.6h-3zM29 30.5h3v1.6h-3z", INK)),
    solid("M5 27c6-5 12-6 13-11 1-5 17-5 18 0 1 5 7 6 13 11-12 4-32 4-44 0z", STRAW, shade("M18 21c6 2 12 2 18 0l1 3.5c-7 2-13 2-20 0z", 0.45), etch("M9 26c5-1 8-3 10-4M45 26c-5-1-8-3-10-4M23 14l-1 6M27 13v7M31 14l1 6M27 25v4M18 25l-2 4M36 25l2 4", 0.9, 0.55)),
  ],
  infantry: [turned("translate(0 0) scale(0.97)",
    rod("M50 61V14", WOOD, 2.8), solid("M50 2l5 9-5 7-5-7z", STEEL, shade("M50 0h9v20h-9z", 0.4)),
    solid("M9 31C9 14 17 7 27 7s16 8 16 20l-1 12H12z", IRON, glow("M17 12c3-3 7-4 10-4l-3 20h-9z", 0.35), etch("M27 7v18", 1.4), etch("M12 27h30", 1.2)),
    solid("M17 27h19v9c0 6-4 9-9.5 9S17 42 17 36z", SKIN, shade("M29 26h9v20h-7z", 0.25), paint("M19.5 32h4v1.7h-4zM29 32h4v1.7h-4z", INK), etch("M26 32v6h2.5M23.5 41h6", 1.1)),
    solid("M25 25h4v11l-2 2-2-2z", IRON), solid("M10 26h7v17l-5-4zM43 26h-7v17l5-4z", IRON),
    solid("M12 25h30v3.5H12z", GOLD),
    solid(disc(25, 51, 13) , BRICK, shade("M25 51l16-8v26H20z", 0.22), etch("M25 38v26M12 51h26", 1, 0.5)), solid(disc(25, 51, 4), GOLD),
  )],
  archer: [
    solid("M25 5C47 9 57 22 57 32S47 55 25 59l-1-3.5C40 50 50 42 50 32S40 14 24 8.5z", WOOD, glow("M26 5C44 10 54 21 55 31 50 20 40 12 25 8z", 0.4), etch("M48 26h9M48 38h9", 1.6)),
    line("M25 7L20 32L25 57", 1.1), rod("M8 32H54", CUT, 2), solid("M52 26.5L63 32 52 37.5 54.5 32z", STEEL, shade("M50 32h14v7H50z", 0.4)),
    solid("M4 24.5h9L19 32H10z", BRICK, etch("M8 25l5 6M12 25l5 6", 0.8)), solid("M4 39.5h9L19 32H10z", BRICK, shade("M0 30h20v12H0z", 0.25), etch("M8 39l5-6M12 39l5-6", 0.8)),
  ],
  cavalry: [horse("#90623b")],
  siege: [
    ground(), wheel(48, 46, 8), wheel(23, 41, 6.5),
    solid("M6 45l34 3.5 14-7-33-4z", WOOD, etch("M12 44l27 3M20 40l27 3.5", 0.9)), solid("M6 45l34 3.5V54L6 50z", OAK), solid("M40 48.5l14-7V47l-14 7z", OAK, shade("M38 40h20v20H38z", 0.3)),
    rod("M31 44L39 20M45 43L39 20", WOOD, 3), rod("M46 42L15 15", OAK, 3.6), rod("M33 30l8 13M36 27l8 15", STRAW, 1.3),
    solid("M8 14c1 6 7 9 13 6l-3-9z", IRON), solid(disc(13, 11, 6.2), STONE, shade("M14 6h8v14h-8z", 0.25), etch("M10 8l3 3M12 14l3-1", 0.9)),
    wheel(13, 50, 8.5), wheel(39, 54, 7.5),
  ],
  general: [
    solid("M6 61c0-12 8-18 25-18s26 6 26 18z", BRICK, shade("M40 40h20v24H44z", 0.26), etch("M16 48l-3 12M48 48l3 12", 1.1)), solid("M17 46c8-3 20-3 28 0l-4 15H21z", IRON, etch("M31 46v15M21 52c6 3 14 3 20 0", 1)),
    solid("M21 25h20v10c0 7-4 11-10 11s-10-4-10-11z", SKIN, shade("M33 22h10v26h-8z", 0.25), paint("M23.5 31h4.5v1.8h-4.5zM34 31h4.5v1.8H34z", INK), etch("M31 31l-2 6h3.5M27.5 41h7", 1.1)),
    solid("M15 32c0-14 5-20 16-20s16 6 16 20v10l-6-4V29l-10-3-10 3v9l-6 4z", GOLD, shade("M35 10h14v34h-8V29l-6-2z", 0.24), glow("M19 18c3-4 7-5 10-5l-4 10-7 4z", 0.45), etch("M16 28c8-6 22-6 30 0", 1.1)),
    solid("M31 13c-8-1-17-2-22 4 0-11 11-15 22-15s22 4 22 15c-5-6-14-5-22-4z", BRICK, etch("M14 11l3 3M19 6.5l3 6M25 4l1.5 8M31 3v9M37 4l-1.5 8M43 6.5l-3 6M48 11l-3 3", 1, 0.6)),
  ],

  // Edificações
  city_center: [
    ground(LEAF), house(36, 50, 15, 13, 8, 7, PAPER, TILE, door(43.5, 50, 5, 8)), 
    keep(20, 47, 12, 33, 6, STONE, 2, paint(disc(26, 23, 3.8), CREAM), etch(disc(26, 23, 3.8) + "M26 20.5V23l2 1", 1), paint("M24 30h4v5h-4z", INK)),
    flag(27, 11, 9, BRICK, 10),
    house(7, 54, 17, 14, 10, 8, PAPER, TILE, door(15.5, 54, 6, 9), etch("M9 42h3v4H9zM19 42h3v4h-3z", 1)),
  ],
  farm: [
    solid("M4 53C12 47 50 46 60 51 56 61 10 62 4 53z", "#b39449"), house(7, 52, 25, 20, 16, 14, "#b24a35", "#8a7358", paint("M13 52V37h13v15z", PAPER), etch("M13 52V37h13v15zM13 37l13 15M26 37L13 52", 1.5), paint("M16 25h7v5h-7z", INK)),
    ear(41, 58, -10, 3, 9), ear(53, 58, 10, 3, 9),
  ],
  lumber_camp: [
    log(35, 49, 9.5, 17, 0.25), solid("M5 57c4-4 5-10 5-19h27c0 9 1 15 5 19-9 4-28 4-37 0z", "#a06c3e", shade("M28 36h16v24H28z", 0.24), etch("M18 42c0 6-1 10-3 14M29 43c0 6 1 10 3 13", 1.2)), solid(disc(23.5, 37.5, 13.5, 5.5), CUT, etch(disc(23.5, 37.5, 8, 3.2), 1.1)),
    rod("M27 33L52 6", CUT, 4), solid("M12 31c-1-10 5-18 14-20l10 11c-1 7-6 11-12 14-3-3-7-5-12-5z", STEEL, glow("M12 31c-1-10 5-18 14-20l2 2c-8 3-13 9-12 18z", 0.7), shade("M26 34l10-12 2 6-12 9z", 0.3)),
  ],
  mine: [
    solid("M2 57L13 27l9-6L34 5l11 9 6 15 6 6 5 22z", "#bdb096", shade("M34 5l3 16-3 8 13 10 4 18h12L46 14z", 0.24), glow("M13 27l9-6L34 5l1 12-11 8-7 14z", 0.35), etch("M34 5l3 16-3 8", 1)),
    solid("M15 58V36l6-7h20l6 7v22z", "#33241b"), rod("M17 58V33M45 58V33", CUT, 4.6), rod("M12 32H50", CUT, 5), solid("M21 44h20l-3 11H24z", IRON), solid("M22 44c1-5 5-3 6-6 4-1 5 1 8 2 2 0 3 2 4 4z", "#e0aa45"), solid(disc(26, 57, 3), GOLD), solid(disc(36, 57, 3), GOLD),
  ],
  market: [
    ground(), solid("M12 28h34v24H12z", OAK), solid("M46 28l8-4v23l-8 5z", OAK, shade("M44 0h14v60H44z", 0.4)),
    rod("M11 54V26M46 54V26M55 48V23", WOOD, 2.4),
    solid("M9 42h40v11H9z", WOOD, etch("M9 47h40M22 42v11M36 42v11", 1)), solid("M49 42l7-4v10l-7 5z", OAK, shade("M44 0h14v60H44z", 0.3)),
    solid(disc(16, 40, 3.4), BRICK), solid(disc(22, 40, 3.4), "#b7652f"), solid(disc(19, 36, 3.2), BRICK), solid("M29 42c-2-6 0-8 2-9l-1-3h7l-1 3c3 1 4 4 2 9z", STRAW), solid(disc(44, 39.5, 3.2), LEAF),
    solid("M15 11h30l9-4 5 14-10 7H5z", PAPER, ...[0, 1, 2].map((i) => paint(`M${15 + 10 * i} 11h5l${n1(-0.6 + 1.7 * i)} 17h-${n1(7.5)}z`, BRICK)), shade("M45 11l4 17 12-7L54 6z", 0.3), etch("M45 11l4 17", 1)),
    solid("M5 27h44v2c0 5-7.3 5-7.3 0 0 5-7.3 5-7.3 0 0 5-7.4 5-7.4 0 0 5-7.3 5-7.3 0 0 5-7.4 5-7.4 0 0 5-7.3 5-7.3 0z", "#8a3528"),
  ],
  temple: [
    steps(8, 53, 48), solid("M14 27h36v26H14z", INK, paint("M27 36h10v17H27z", "#6b3a22")),
    ...[16, 25, 39, 48].map((x) => column(x, 27, 50, 5.4)),
    solid("M9 22h46v5H9z", PAPER, etch("M14 24.5h3M21 24.5h3M28 24.5h3M35 24.5h3M42 24.5h3M49 24.5h2", 1.4)),
    solid("M7 22L32 7l25 15z", TILE), solid("M15 20.5L32 10.5l17 10z", PAPER, paint(disc(32, 16.6, 3), GOLD), etch(disc(32, 16.6, 3) + "M22 19l3-2M42 19l-3-2", 1)),
  ],
  library: [
    steps(6, 53, 52), solid("M8 30h48v23H8z", TILE, shade("M40 28h20v30H40z", 0.18), etch("M11 34h4v12h-4zM18 34h4v12h-4zM42 34h4v12h-4zM49 34h4v12h-4z", 1.2), paint("M12 35h2.5v10H12zM19 35h2.5v10H19zM43 35h2.5v10H43zM50 35h2.5v10H50z", "#e3c06a")),
    solid("M17 24c0-11 7-16 15-16s15 5 15 16z", NAVY, etch("M32 8v16M25 10c-3 4-3.5 9-3.5 14M39 10c3 4 3.5 9 3.5 14", 1, 0.6), glow("M20 21c0-6 3-10 7-12-2 4-3 8-3 13z", 0.35)), solid("M30 3h4v6h-4z", GOLD),
    solid("M6 25h52v5H6z", PAPER), solid("M25 38l7-6 7 6v15H25z", PAPER, door(32, 53, 7, 12)),
  ],
  barracks: [
    ground(), keep(43, 48, 9, 24, 6, STONE, 2, paint("M46.5 31h2v5h-2z", INK)),
    keep(7, 54, 12, 30, 5, STONE, 2, paint("M12 33h2.5v6H12z", INK)), keep(19, 54, 24, 20, 13, STONE, 4, door(31, 54, 10, 14), etch("M28 45v9M31 41v13M34 45v9M26 48h10", 1, 0.9)),
    flag(13, 21, 14, BRICK, 13),
  ],
  stable: [
    solid("M4 58V28L32 5l28 23v30z", "#a5713f", etch("M4 36h56M4 44h56M4 52h56", 1, 0.4)), solid("M14 58V34c0-20 36-20 36 0v24z", "#3a261a"), turned("translate(11 17) scale(0.7)", horse("#b07c4a", "#33231a", false)), rod("M3 29L32 5l29 24", TILE, 5), solid("M10 51h44v8H10z", CUT, etch("M14 55h36", 1)),
  ],
  castle: [
    ground(LEAF, 54), keep(24, 42, 15, 28, 8, STONE, 3, paint("M30 22h3v7h-3z", INK)), flag(33, 10, 8, BRICK, 11),
    keep(6, 52, 11, 28, 5, STONE, 2, paint("M10.5 32h2.5v6h-2.5z", INK)), keep(45, 52, 10, 28, 5, STONE, 2, paint("M49 32h2.5v6H49z", INK)),
    keep(17, 55, 28, 17, 2, STONE, 5, door(31, 55, 10, 13), etch("M28 46v9M31 42v13M34 46v9M26 49h10", 1, 0.9)),
  ],
  tower: [
    ground(), keep(22, 54, 17, 32, 9, STONE, 2, door(30.5, 54, 7, 9), paint("M29 29h3v8h-3z", INK)),
    keep(18, 24, 24, 9, 12, STONE, 3), rod("M22 25l2 4M30 25v4M38 25l-2 4", STONE, 2), flag(34, 12, 10, BRICK, 12),
  ],
  siege_workshop: [
    solid("M9 34L48 9c5-2 11 8 6 12L18 47c-8 4-16-8-9-13z", IRON, glow("M10 34L49 9l2 1L13 37z", 0.6), shade("M16 47L56 20l2 6-38 24z", 0.25), etch("M20 27l9 13M37 16l8 12", 1.6)), solid(disc(51.5, 15, 4, 6.5), "#3b3f40"), solid("M9 47l22-8 26 16-2 5-26-8-18 4z", WOOD), wheel(29, 45, 15, 0.95), solid(disc(52, 40, 5), IRON), 
  ],
  dock: [
    rod("M44 14c12 3 12 16 3 18", STRAW, 2.4), solid("M28.5 14h7v38h-7z", IRON), solid("M17 21h30v6.5H17z", WOOD, etch("M22 21v6M42 21v6", 1)), solid("M32 60C18 58 8 50 7 36l-4 3 2-12 10 6-4 2c2 9 9 15 17 16h8c8-1 15-7 17-16l-4-2 10-6 2 12-4-3c-1 14-11 22-25 24z", IRON, glow("M7 36c1 14 11 22 25 24v-3C20 55 12 48 10 35z", 0.4)),
    rod(disc(32, 9, 5), IRON, 3.4),
  ],
  mill: [turned("translate(0 0.6)",
    ground(LEAF), solid("M20 55l4-29h17l5 29z", PAPER, shade("M34 24h14v34H37z", 0.26), etch("M22 45h8M36 40h7M24 35h6M37 50h7", 0.9, 0.5), door(32, 55, 7, 10)), solid("M21 27c2-9 7-13 11.5-13S42 18 44 27z", TILE, etch("M32 14v13M27 16l-2 11M38 16l2 11", 0.9, 0.5)),
    turned("rotate(18 32 25)", ...[0, 90, 180, 270].map((a) => turned(`rotate(${a} 32 25)`, solid("M33 21V0h7.5v19z", PAPER, etch("M33 4h8M33 8.5h8M33 13h8M36.5 0v20", 0.9, 0.7)), rod("M32 25V0", OAK, 2))), solid(disc(32, 25, 2.8), GOLD)),
  )],

  // Botões das telas de toque
  marquee: [
    solid("M9 9h46v46H9z", PAPER, paint("M14 14h36v36H14z", "#d9c493")), line("M6 18V6h12M46 6h12v12M58 46v12H46M18 58H6V46", 4),
    solid(disc(24, 24, 5), IRON), solid("M15 38c0-10 18-10 18 0z", BRICK), solid(disc(42, 34, 5), IRON), solid("M33 48c0-10 18-10 18 0z", BRICK),
  ],
  queue: [
    [47, 31, 15].map((y, i) => solid(`M4 ${y - 6}h36v11H4z`, [WOOD, "#a5713f", CUT][i], etch(`M10 ${y - 6}v11M34 ${y - 6}v11`, 1), etch(`M15 ${y - 0.5}h14`, 1.2, 0.5))),
    solid("M46 22h7v7h7v7h-7v7h-7v-7h-7v-7h7z", GOLD),
  ],
  cancel: [solid("M13 6L32 24 51 6l7 7-18 19 18 19-7 7-19-18-19 18-7-7 18-19L6 13z", BRICK, glow("M13 6L32 24 51 6l2 2-21 20L9 9z", 0.3))],
  confirm: [solid("M5 34l8-8 12 12L52 10l8 8-35 37z", "#4f7a3c", glow("M5 34l8-8 12 12L52 10l3 3-30 30-12-12-5 6z", 0.35))],

  // Formações: homens vistos do alto, com o escudo à frente
  box: [[13, 32, 51].map((x) => [13, 32, 51].map((y) => [solid(disc(x, y, 7), x === 32 && y === 32 ? NAVY : BRICK), solid(disc(x, y, 3), IRON)]).flat()).flat()],
  line: [[9, 24.5, 40, 55].map((x) => [solid(disc(x, 40, 6.6), NAVY), solid(disc(x, 40, 2.8), IRON), solid(disc(x, 22, 6.6), BRICK), solid(disc(x, 22, 2.8), IRON)]).flat()],
  wedge: [([[32, 10], [22, 29], [42, 29], [12, 48], [32, 48], [52, 48]] as const).map(([x, y], i) => [solid(disc(x, y, 7.4), i < 3 ? BRICK : NAVY), solid(disc(x, y, 3.1), IRON)]).flat()],

  // Biblioteca e categorias de pesquisa
  archive: [
    solid("M7 5h50v54H7z", WOOD, etch("M9 5v54M55 5v54", 1)), ...[9, 26, 43].map((y) => solid(`M11 ${y}h42v13H11z`, "#3a261a")),
    ...[[13, 12], [19, 10], [25, 12.5]].map(([x, y], i) => solid(`M${x} ${y}h5v${22 - y}h-5z`, [BRICK, NAVY, LEAF][i], stripe(`M${x} ${y + 3}h5`, GOLD, 1.2))), ...[[36, 18], [44, 18], [40, 13]].map(([x, y]) => solid(disc(x, y, 3.7), PAPER, etch(disc(x, y, 1.6), 1))),
    ...[[15, 35], [23, 35], [19, 30]].map(([x, y]) => solid(disc(x, y, 3.7), PAPER, etch(disc(x, y, 1.6), 1))), solid("M33 30l5-1 3 10h-5z", NAVY), solid("M42 28h6v11h-6z", BRICK, stripe("M42 31h6", GOLD, 1.2)),
    ...[0, 1, 2, 3].map((i) => solid(`M${13 + 6 * i} ${46 - (i % 2)}h5.5v${10 + (i % 2)}h-5.5z`, [GOLD, BRICK, PAPER, NAVY][i])), solid("M40 56l2-8c3-2 7-2 9 0v8z", STONE),
    solid("M4 3h56v5H4z", CUT), solid("M4 56h56v5H4z", CUT),
  ],
  military: [heater(BRICK, GOLD, etch("M32 9v46", 1, 0.4)).flat(), turned("translate(9 8) scale(0.72)", sword())],
  civic: [
    steps(6, 53, 52), solid("M13 28h38v25H13z", "#4a3324"), ...[16, 26.6, 37.3, 48].map((x) => column(x, 28, 50, 6)).flat(), solid("M8 23h48v5.5H8z", PAPER, etch("M8 25.5h48", 0.9)),
    solid("M5 23L32 6l27 17z", NAVY), solid("M14 21.5L32 10l18 11.5z", PAPER), star(32, 17.3, 4.6),
  ],
  commerce: [
    rod("M32 58V9M10 16H54", GOLD, 3), solid("M20 60c0-4 5-6 12-6s12 2 12 6z", GOLD), solid(disc(32, 8, 4), GOLD), line("M11 17L4 38M11 17l7 21M53 17l-7 27M53 17l7 27", 1.2),
    ...coin(11, 34, 5.5), solid("M2 38h18c0 11-18 11-18 0z", GOLD), solid("M47 38l6-3 6 3v6H47z", BRICK), solid("M44 44h18c0 11-18 11-18 0z", GOLD),
  ],
  science: [
    solid("M27 8h10v16L54 52c2 4 0 7-4 7H14c-4 0-6-3-4-7L27 24z", "#dfe3d8"), solid("M20.5 37h23L53 53c1 2 0 4-3 4H14c-3 0-4-2-3-4z", FIRE, shade("M40 36h16v24H44z", 0.2), glow(disc(26, 49, 3) + disc(35, 44, 2) + disc(38, 52, 2.5), 0.6)),
    solid("M24 5h16v5H24z", CUT), { under: "", over: glow("M29 12h2.5v13L18 48l-2-1L29 24z", 0.75) },
  ],
  ranking: [
    solid("M21 34h22v26H21z", GOLD, etch("M32 41v13M28.5 44l3.5-3", 2.4, 0.8)), solid("M3 43h19v17H3z", STEEL), solid("M42 47h19v13H42z", "#a5713f"),
    solid("M17 8c-9-2-9 10 3 12M47 8c9-2 9 10-3 12", GOLD), solid("M18 5h28c0 12-4 18-11 20v4h5v4H24v-4h5v-4C22 23 18 17 18 5z", GOLD, glow("M21 6h5c0 7 2 12 5 16-6-3-9-8-10-16z", 0.6)), star(32, 13, 5, PAPER),
  ],
  age: [
    solid("M17 11c0 12 12 14 12 21s-12 9-12 21h30c0-12-12-14-12-21s12-9 12-21z", "#e3e2cf", paint("M20 19c4 4 9 6 12 10 3-4 8-6 12-10z", STRAW), paint("M17 53c1-8 9-8 15-14 6 6 14 6 15 14z", STRAW), glow("M20 11h4c0 8 5 12 8 18-5-4-12-8-12-18z", 0.7)), line("M32 30v12", 1.4),
    rod("M13 10V54M51 10V54", OAK, 2.6), solid("M9 4h46v7H9z", WOOD, etch("M9 8h46", 0.9)), solid("M9 53h46v7H9z", WOOD, etch("M9 56h46", 0.9)),
  ],

  sawmill: [
    solid(poly(...Array.from({ length: 28 }, (_, i) => polar(35, 27, i % 2 ? 19 : 24, (360 / 28) * i))), STEEL, etch(disc(35, 27, 13), 1.2)), solid(disc(35, 27, 5), BRICK), log(9, 39, 7.5, 47, 0), solid("M4 47h56v7H4z", WOOD, etch("M9 50.5h46", 1)), rod("M13 55v5M51 55v5", OAK, 4),
  ],
  foundry: [
    smoke(26, 12, 1.1), solid("M11 57l6-42h30l6 42z", "#b24a35", shade("M36 13h20v46H40z", 0.24), etch("M18 23h11M36 23h9M24 30h13M15 37h8M42 37h8", 1.3, 0.55)), solid("M13 11h38v8H13z", STONE), solid("M20 57V46a12 12 0 0 1 24 0v11z", "#33241b"), flame(32, 58, 23), solid("M12 56h40v5H12z", STONE),
  ],

  // Técnicas do Moinho
  food_1: [ // Irrigação
    solid("M4 36L32 26l28 10-28 24z", "#8a6a40"), solid("M27 27l8 1c-2 6 6 9 1 15-3 4-2 9 1 13l-5 4-6-5c-1-6 0-9 3-13 3-5-4-9-2-15z", "#6a9db0", glow("M29 28h2c-1 6 5 9 1 15-3 4-3 8-2 12h-2c-1-5 0-9 2-12 3-6-2-9-1-15z", 0.5)),
    sprout(13, 42, 13), sprout(21, 48, 12), sprout(44, 47, 13), sprout(52, 40, 12), solid("M20 12h24v16H20z", WOOD, etch("M28 12v16M36 12v16", 1)), rod("M18 29V8M46 29V8M16 9H48", OAK, 3),
  ],
  food_2: [ // Arado de Ferro
    solid("M3 52c14-5 44-6 58 0-6 9-52 9-58 0z", "#8a6a40", etch("M10 53c12-3 32-3 44 0M16 57c10-2 22-2 32 0", 1.2)), rod("M5 14C16 18 22 32 27 40M4 24C14 26 18 34 24 40", WOOD, 3.4), rod("M20 36C32 34 46 34 58 26", WOOD, 4.4),
    solid("M24 36l16-1c0 10-6 18-18 20-3-6-2-14 2-19z", STEEL, shade("M34 34h8c0 10-4 17-10 19 3-6 3-12 2-19z", 0.35)), wheel(50, 45, 7),
  ],
  food_3: [ // Rotação de Culturas
    ...[["M31 31H6C7 18 17 8 31 6z", STRAW], ["M33 31h25C57 18 47 8 33 6z", "#7f9449"], ["M31 33H6c1 13 11 23 25 25z", "#8a6a40"], ["M33 33h25c-1 13-11 23-25 25z", LEAF]].map(([d, color]) => solid(d, color, etch("M4 14h26M4 20h26M4 26h26M36 6v26M42 6v26M48 6v26M54 6v26M10 34v26M16 34v26M22 34v26M28 34v26M34 38h26M34 44h26M34 50h26", 1, 0.45))),
    solid("M32 18a14 14 0 0 1 13 9l4-1-5 10-9-6 4-1a8 8 0 0 0-14-2l-5-3a14 14 0 0 1 12-6z", PAPER), solid("M32 46a14 14 0 0 1-13-9l-4 1 5-10 9 6-4 1a8 8 0 0 0 14 2l5 3a14 14 0 0 1-12 6z", PAPER),
  ],
  food_4: [ // Semeadeira
    ground("#8a6a40", 56), rod("M44 32L60 22", OAK, 3), solid("M8 18h36l-5 18H14z", WOOD, etch("M10 24h32M11 30h30", 1)), solid("M10 18c4-6 28-6 32 0z", STRAW), rod("M18 36v14M26 36v16M34 36v14", IRON, 2), wheel(12, 47, 9), wheel(41, 47, 9),
    ...[[22, 57], [27, 59], [32, 57]].map(([x, y]) => solid(disc(x, y, 1.3), STRAW)),
  ],
  food_5: [ // Adubo Químico
    solid("M14 14c4 3 24 3 28 0l5 42c-6 4-32 4-38 0z", PAPER, shade("M34 12h14v48H37z", 0.24), etch("M14 50l3-30M42 50l-2-28", 0.9, 0.5)), solid("M13 8c5 3 25 3 30 0l-1 8c-5 2-23 2-28 0z", STRAW), solid(disc(28, 36, 10), "#f3e8c8"), sprout(28, 43, 13),
    solid("M42 58c2-8 7-11 11-11s8 6 9 11z", "#7a5a38", glow(disc(50, 53, 1) + disc(54, 51, 1) + disc(56, 55, 1), 0.9)),
  ],

  // Fé, pesquisada no Templo
  faith: [
    ...Array.from({ length: 12 }, (_, i) => solid(poly(polar(32, 32, 16, 30 * i - 9), polar(32, 32, i % 2 ? 24 : 30, 30 * i), polar(32, 32, 16, 30 * i + 9)), i % 2 ? "#dbb155" : GOLD)), solid(disc(32, 32, 15), GOLD), solid(disc(32, 32, 10.5), "#ecd089", etch("M27 30c1.5-1 3-1 4 0M34 30c1-1 2.5-1 4 0M28 36c2.5 2 6 2 8.5 0", 1.4)),
  ],
  faith_1: [ // Culto aos Deuses
    steps(12, 55, 40), solid("M22 52l3-14h14l3 14z", STONE, etch("M28 38v14M36 38v14", 1)), solid("M12 30h40c-2 6-10 9-20 9s-18-3-20-9z", GOLD, etch("M16 34c8 3 24 3 32 0", 1)), flame(31, 32, 27),
  ],
  faith_2: [ // Sacerdócio
    rod("M53 61V14", GOLD, 2.8), solid(disc(53, 9, 5.5) + disc(53, 9, 2), GOLD), shoulders("#e4d8bb", etch("M14 52l-3 9M50 52l3 9", 1)), solid("M25 45l7 5 7-5 3 17H22z", "#66456f", etch("M32 50v12", 1)), face(SKIN, "#d9d2c0"), solid("M19 26C18 12 25 5 32 3c7 2 14 9 13 23-8-3-18-3-26 0z", "#66456f", stripe("M32 4v20", GOLD, 3), stripe("M18 24c9-3 19-3 28 0", GOLD, 3)),
  ],
  faith_3: [ // Peregrinação
    solid("M3 56c8-14 20-24 32-28 8 1 20 8 26 18-8 14-46 20-58 10z", LEAF), solid("M20 60c-2-9 12-10 10-17-1-4 4-7 9-12l5 1c-4 5-7 8-5 12 3 7-7 9-4 16z", "#cdb27c"), house(36, 32, 10, 9, 8, 6, PAPER, TILE, door(41, 32, 4, 6)), line("M41 17v-9M38 11h6", 2),
    rod("M11 58V26", WOOD, 2.4), solid(disc(15, 33, 3.6), SKIN), solid("M9 32c1-4 11-4 13 0z", STRAW), solid("M9 52c0-9 2-15 6-15s6 6 6 15z", "#66456f"),
  ],
  faith_4: [heater("#66456f", GOLD).flat(), star(32, 30, 15, GOLD, 8, 0.5), solid(disc(32, 30, 4), PAPER)], // Guerra Santa
  faith_5: [ // Missões
    ground(LEAF), house(20, 53, 19, 18, 14, 11, PAPER, TILE, door(29.5, 53, 7, 11), etch(disc(29.5, 34, 2.6), 1.2), paint(disc(29.5, 34, 2.4), NAVY)), solid("M10 53V24h10v29z", PAPER, paint("M13 30h4v7h-4z", INK)), solid("M8 25l7-11 7 11z", TILE), line("M15 14V4M11.5 7.5h7", 2.2),
  ],

  // Comando, pesquisado no Castelo
  command: [
    rod("M14 61V6", OAK, 2.8), solid("M15 7c9-4 15 4 27 0l-5 9 6 9c-12 4-19-4-28 0z", BRICK, shade("M28 4h16v24H30z", 0.18)), star(25, 16, 5.5), ...[24, 53, 38.5].map((x, i) => [solid(`M${x - 8.5} 61c0-14 17-14 17 0z`, i === 2 ? BRICK : NAVY), solid(disc(x, 43, 5.2), SKIN), solid(`M${x - 6.5} 43c0-10 13-10 13 0z`, IRON)]).flat(),
  ],
  command_1: [ // Estandartes de Guerra
    rod("M10 61V5M54 61V5", OAK, 2.8), solid("M8 9h22v33l-10-7-10 7z", BRICK, shade("M21 8h10v36H21z", 0.2), stripe("M10 13h20", GOLD, 2)), solid("M34 9h22v33l-11-7-11 7z", NAVY, shade("M46 8h12v36H46z", 0.2), stripe("M34 13h22", GOLD, 2)), star(20, 24, 6), solid(disc(45, 24, 5.5), GOLD, shade(disc(47, 23, 4.5), 0.5)), solid(disc(10, 5, 2.6), GOLD), solid(disc(54, 5, 2.6), GOLD),
  ],
  command_2: [ // Cadeia de Comando
    rod("M32 24v18M12 42V33H52v9", OAK, 2.2), solid("M20 27c-1-12 3-18 12-18s13 6 12 18l-6-2-1-5H27l-1 5z", GOLD, etch("M21 20c7-4 15-4 22 0", 1)), solid("M16 13C18 2 46 2 48 13c-9-5-23-5-32 0z", BRICK, etch("M24 5l1.5 4M32 4v5M40 5l-1.5 4", 1)),
    ...[12, 32, 52].map((x) => [solid(`M${x - 8.5} 42c3 0 6-1 8.5-2.5 2.5 1.5 5.5 2.5 8.5 2.5 0 9-2 14-8.5 18-6.5-4-8.5-9-8.5-18z`, x === 32 ? NAVY : BRICK), solid(disc(x, 49, 2.4), GOLD)]).flat(),
  ],
  command_3: [ // Estado-Maior
    rod("M12 44v15M52 44v15", OAK, 4), solid("M4 34L14 22h36l10 12v8H4z", WOOD), solid("M9 34l8-10h30l8 10z", PAPER, paint("M20 33c-2-4 4-7 9-6s3 6-2 6z", "#8a9a5c"), etch("M34 32l3-3 3 2 6-4", 1.2), stripe("M24 30l8-3 9 4", BRICK, 1.4)), line("M4 36h56", 1),
    ...flag(20, 29, 17, BRICK, 10), ...flag(40, 28, 20, NAVY, 10),
  ],
  command_4: [ // Telégrafo de Campanha
    solid("M4 46h56v11H4z", WOOD, etch("M4 51h56", 1)), solid("M12 40h8v7h-8zM42 40h8v7h-8z", GOLD), rod("M9 40L52 32", GOLD, 4), solid("M46 24h11c2 0 2 6 0 6H46c-2 0-2-6 0-6z", INK), rod("M51 30v4", IRON, 2.6), solid(disc(29, 41, 6.5, 5.5), "#a5562f", etch("M24 39h10M24 42h10", 1)),
    solid("M6 7h34v18H22l-7 7 1-7H6z", PAPER, stripe("M11 13h2M17 13h7M28 13h2M34 13h1M11 19h7M22 19h2M28 19h6", INK, 2.6)),
  ],

  // Melhorias de tropas, pesquisadas nas construções militares
  inf_1: [ // Escudos Reforçados
    solid(disc(32, 32, 28), IRON, etch(disc(32, 32, 23.5), 1)), solid(disc(32, 32, 20.5), BRICK, etch("M32 11v42M11 32h42", 1, 0.4), shade("M32 32L54 14v40H20z", 0.2)),
    solid("M29 12h6v14.5h17v6H35V52h-6V32.5H12v-6h17z", STEEL), solid(disc(32, 30, 7), GOLD, glow(disc(29.5, 27.5, 2.6), 0.6)), ...[45, 135, 225, 315].map((a) => solid(disc(...polar(32, 32, 24.5, a), 1.7), GOLD)),
  ],
  inf_2: [turned("translate(0 1.1) scale(0.986)", turned("translate(0 -3)", sword()), flame(21, 60, 26), flame(44, 60, 23), flame(32, 61, 18))], // Lâminas Temperadas
  inf_3: [ // Cota de Malha
    solid("M22 8L8 15 3 32l10 4 3-7v28c9 3 23 3 32 0V29l3 7 10-4-5-17L42 8c-3 6-17 6-20 0z", IRON,
      `<g stroke="${CREAM}" stroke-width="1.1" stroke-opacity="0.75">${Array.from({ length: 12 }, (_, r) => `<path d="M${r % 2 ? 1 : 3.5} ${12 + r * 4}${"a2.5 2.6 0 0 0 5 0".repeat(12)}"/>`).join("")}</g>`, shade("M40 6h24v54H40z", 0.24)),
    solid("M21 7c3 8 19 8 22 0l3 2c-3 11-25 11-28 0z", OAK), solid("M15 41h34v5H15z", OAK), solid("M28 40h8v7h-8z", GOLD),
  ],
  inf_4: [ // Baioneta
    turned("rotate(45 32 32)", solid("M29 26h6l1.5 14 2 22c0 3-10 3-10 0l-1-20z", WOOD, etch("M30 48l6 2", 1)), rod("M31.5 38V14", IRON, 3), solid("M32 -9l3.2 6V14h-5V-3z", STEEL, shade("M32.5 -10h5v26h-5z", 0.36)), solid("M28.5 13h7v5h-7z", IRON), solid("M28 27h8v3.5h-8z", GOLD), rod("M35.5 44c4 0 4 6 .500 6", IRON, 1.6)),
  ],
  inf_5: [ // Fuzil de Repetição
    turned("rotate(-32 32 30)", rod("M34 25H64", IRON, 3), solid("M0 27l14-3h34v6H24l-6 3-4 7H1z", WOOD, glow("M0 27l14-3h34v2H14L1 29z", 0.3)), solid("M20 21h16v7H20z", IRON), rod("M26 31c0 5 6 5 6 0", IRON, 1.6), rod("M22 21l-4-4", IRON, 2)),
    ...[33, 42, 51].map((x) => [solid(`M${x} 60V47h6v13z`, GOLD), solid(`M${x} 47c0-4 1-6 3-8 2 2 3 4 3 8z`, "#a5562f")]).flat(),
  ],
  arc_1: [ // Flechas Emplumadas
    ...[-26, 26, 0].map((a) => turned(`rotate(${a} 32 36)`, rod("M32 56V12", CUT, 2.4), solid("M32 1l5 12-5-2-5 2z", STEEL, shade("M32 0h8v14h-8z", 0.4)), solid("M31 42l-6 5v14l6-5z", BRICK, etch("M25 51l6-4M25 56l6-4", 0.9)), solid("M33 42l6 5v14l-6-5z", "#7c2f22", etch("M39 51l-6-4M39 56l-6-4", 0.9)))),
  ],
  arc_2: [ // Gibão Acolchoado
    solid("M22 7L9 13 4 32l9 3 3-6v27c8 3 24 3 32 0V29l3 6 9-3-5-19L42 7c-3 6-17 6-20 0z", LEAF, etch("M-4 30L30 64M6 26L42 62M10 18L52 60M20 14L58 52M30 10L62 42M68 30L34 64M58 26L22 62M54 18L12 60M44 14L6 52M34 10L2 42", 1.1, 0.45), shade("M40 6h24v54H40z", 0.22)),
    solid("M21 6c3 9 19 9 22 0l2 2c-3 11-23 11-26 0z", OAK), rod("M32 15V57", OAK, 2), ...[22, 31, 40, 49].map((y) => solid(disc(32, y, 1.9), GOLD)),
  ],
  arc_3: [ // Pontas Perfurantes
    solid("M8 34l22-4 26 4-3 9-22-3-21 4z", IRON, etch("M14 34l-2 9M46 33l-2 8", 1)), rod("M32 61V26", CUT, 4), solid("M32 2l9 22-6-1v8h-6v-8l-6 1z", STEEL, shade("M32 0h11v34H32z", 0.4), glow("M32 2l-9 22 2-.500L32 8z", 0.6)), line("M20 27l-6-6M44 27l6-6M18 48l-5 5M46 48l5 5", 2), solid("M28 41h8v4h-8zM28 48h8v4h-8z", BRICK),
  ],
  arc_4: [ // Cano Raiado
    solid(disc(32, 32, 28), IRON, etch(disc(32, 32, 24), 1)), solid(disc(32, 32, 19), "#2f2620", ...[0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a} 32 32)">${paint("M32 13c6 1 10 7 5 14-1-5-3-7-8-9z", "#8f7a55")}${etch("M32 13c6 1 10 7 5 14", 1.2)}</g>`), paint(disc(32, 32, 6.5), "#120b07")),
  ],
  arc_5: [ // Uniforme de Campanha
    solid("M22 7L9 13 3 41l9 3 4-13v26h32V31l4 13 9-3-6-28L42 7l-10 5z", "#777a4c", etch("M14 22l3 10M50 22l-3 10", 1), shade("M40 6h24v54H40z", 0.24)), solid("M22 6l10 8-7 8-6-14zM42 6L32 14l7 8 6-14z", "#8b8d5b"), line("M32 16V57", 1.1),
    solid("M19 26h9v9h-9zM36 26h9v9h-9z", "#8b8d5b", etch("M19 29h9M36 29h9", 1)), solid("M16 42h32v5.5H16z", OAK), solid("M29 41h7v7.5h-7z", GOLD), ...[23, 30, 37].map((y) => solid(disc(32, y, 1.3), GOLD)),
  ],
  cav_1: [ // Sela com Arção
    rod("M22 36L18 52M43 36L46 50", OAK, 2.6), solid("M13 52c0-6 11-6 11 0v7H13z", "#cfc4ab", paint("M15.5 56v-3c0-4 6-4 6 0v3z", "#efe1c0"), etch("M15.5 56v-3c0-4 6-4 6 0v3z", 1.1)), solid("M41 50c0-6 11-6 11 0v7H41z", "#cfc4ab", paint("M43.5 54v-3c0-4 6-4 6 0v3z", "#efe1c0"), etch("M43.5 54v-3c0-4 6-4 6 0v3z", 1.1)),
    solid("M9 27h46l4 18c-8-3-14-2-20-2s-22-2-34 3z", BRICK, stripe("M7 41c12-4 28-1 34-1 6 0 12-1 18 2", GOLD, 2)), solid("M6 13c3-6 9-5 10 1 2 9 21 9 27 2-1-10 9-14 13-7 1 6-3 9-4 14-2 10-10 14-22 14S11 32 9 24C8 20 5 18 6 13z", WOOD, glow("M6 13c3-6 9-5 10 1 2 9 21 9 27 2l1 3c-7 8-29 9-32-2-1-5-3-6-6-4z", 0.3), etch("M14 26c8 6 24 6 32-2", 1.1)), solid(disc(50, 9, 3), GOLD),
  ],
  cav_2: [ // Barda de Escamas
    solid("M8 8h48c0 22-6 40-24 52C14 48 8 30 8 8z", IRON, ...[14, 21, 28, 35, 42, 49, 56].map((y, i) => `<path d="M${i % 2 ? 0 : 4} ${y}${"v3c0 6 8 6 8 0v-3".repeat(8)}" fill="${i % 2 ? STEEL : "#99a4a9"}" stroke-width="1"/>`).reverse(), shade("M34 6h26v56H34z", 0.2)), solid("M6 5h52v7H6z", GOLD, etch("M10 8.5h44", 1)), solid(disc(32, 8.5, 3), BRICK),
  ],
  cav_3: [ // Lança de Justa
    turned("rotate(45 32 32)", solid("M32 -8l5 48H27z", PAPER, ...[0, 1, 2, 3].map((i) => paint(`M24 ${-2 + 12 * i}l16 6v6l-16-6z`, BRICK)), shade("M32 -10h8v52h-8z", 0.24)), solid("M32 -10l1.8 9h-3.6z", STEEL), rod("M32 48V70", WOOD, 5), solid("M20 41c3-5 21-5 24 0l-6 9H26z", GOLD, etch("M27 39l2 10M37 39l-2 10", 1))),
  ],
  cav_4: [ // Couraça de Aço
    solid("M18 6L8 14l5 14-4 14c4 8 42 8 46 0l-4-14 5-14L46 6c-4 9-24 9-28 0z", STEEL, shade("M33 6h28v44H33z", 0.28), glow("M17 12c-2 9 2 16 1 28h5c1-12-3-19-1-26z", 0.55), etch("M32 14v32M14 28c8 5 13 5 18 0 5 5 10 5 18 0M20 46c2-6 4-10 5-14M44 46c-2-6-4-10-5-14", 1.1)),
    solid("M9 42c6 7 40 7 46 0l3 14c-8 6-44 6-52 0z", IRON, etch("M8 49c8 6 40 6 48 0M21 47l-2 12M32 48v12M43 47l2 12", 1.1)), solid(disc(14, 13, 2.2), GOLD), solid(disc(50, 13, 2.2), GOLD), solid("M10 40c6 6 38 6 44 0v4c-6 6-38 6-44 0z", OAK),
  ],
  cav_5: [ // Carabina de Cavalaria
    solid("M17 60h-7c-5-14 3-27 16-27h12c13 0 21 13 16 27h-7c4-10-1-18-9-18H26c-8 0-13 8-9 18z", IRON, glow("M10 58c-4-12 4-23 16-23h12l-1 2H27C15 37 9 46 12 58z", 0.4)), ...[[13, 53], [15, 43], [24, 38], [40, 38], [49, 43], [51, 53]].map(([x, y]) => solid(disc(x, y, 1.2), INK)),
    turned("translate(0 3) rotate(-28 32 28)", rod("M30 20H58", IRON, 3), solid("M-1 26c6-6 14-8 24-8h24v5H28c-5 0-7 4-10 6-6 3-12 6-17 6z", WOOD), solid("M20 16h12v7H20z", GOLD), rod("M24 25c0 5 6 5 6 0", GOLD, 1.6), rod("M22 16c-1-3-4-3-5-1", IRON, 2)),
  ],
  sie_1: [turned("translate(-0.2 0) scale(0.99)", // Cordas de Torção
    solid("M5 5h11v54H5zM48 5h11v54H48z", WOOD, etch("M9 8v48M52 8v48", 1)), rod("M24 13C26 28 40 36 41 51M41 13C40 28 24 36 24 51M32 13V51", STRAW, 4.4), rod("M34 32L62 18", OAK, 4), rod("M22 28c6 5 14 5 21 0M22 36c6-4 14-4 21 0", STRAW, 2.6), solid("M3 5h58v9H3z", WOOD, etch("M6 9.5h52", 0.9)), solid("M3 50h58v9H3z", WOOD, etch("M6 54.5h52", 0.9)), ...[[10, 9.5], [54, 9.5], [10, 54.5], [54, 54.5]].map(([x, y]) => solid(disc(x, y, 2), IRON)),
  )],
  sie_2: [ // Contrapeso
    ground(), rod("M18 55L33 20 48 55M26 38H41", WOOD, 3.6), rod("M3 13L52 27", OAK, 4.4), solid("M40 28h20l-2 17H42z", WOOD, etch("M41 34h18M42 40h17", 1)), solid("M41 28c2-7 6-5 8-8 3-2 9 1 10 8z", STONE, etch("M47 27l2-4M53 27l1-3", 1)), line("M5 14L9 33", 1.2), solid(disc(9, 37, 5.4), STONE, etch("M7 35l3 2", 0.9)), solid(disc(33, 21, 3.4), GOLD), solid("M9 53h46v5H9z", OAK),
  ],
  sie_3: [ // Carreta Blindada
    wheel(20, 52, 8), wheel(48, 48, 7), solid("M4 48L14 20l28-6 18 28-14 6z", IRON, shade("M36 14l6 0 20 28-16 8z", 0.36), etch("M36 15l8 34M9 34l31-4 14 2M7 41l35-4 15 2M12 27l27-5 9 2", 1.1)), solid("M17 48V36h13l1 12z", INK), solid("M14 40l-13 3 0 5 14-1z", IRON), ...[[17, 24], [32, 20.5], [14, 31]].map(([x, y]) => solid(disc(x, y, 1.4), STEEL)), wheel(33, 54, 8),
  ],
  sie_4: [turned("translate(0 0) scale(0.97)", // Granada Explosiva
star(32, 33, 31, FIRE, 10, 0.66), star(32, 33, 23, "#f3c65f", 10, 0.7), turned("rotate(28 32 34)", solid("M20 56V29c0-10 6-18 12-24 6 6 12 14 12 24v27z", IRON, shade("M33 0h14v60H33z", 0.3), etch("M20 30h24", 1.2)), solid("M18 45h28v4H18zM18 51h28v5H18z", GOLD), solid("M27 11l5-7 5 7z", GOLD)),
  )],
  nav_1: [turned("translate(0 2.1)", // Casco Calafetado
    solid("M3 20c18 5 40 5 58 0-2 20-12 36-29 36S5 40 3 20z", WOOD, stripe("M2 29c18 6 42 6 60 0M4 38c17 5 39 5 56 0M9 46c14 4 32 4 46 0", "#2f2018", 3.4), shade("M36 18h28v42H30c6-10 8-28 6-42z", 0.22)), solid("M2 16c18 5 42 5 60 0v6c-18 5-42 5-60 0z", CUT), turned("rotate(35 44 18)", rod("M44 6v20", WOOD, 3.4), solid("M35 1h18v9H35z", CUT, etch("M39 1v9M49 1v9", 1))), solid("M18 24h5l-1 14h-3z", STEEL),
  )],
  nav_2: [ // Esporão de Bronze
    solid("M4 9c14 0 24 3 30 9 0 14-4 24-10 34L4 54z", WOOD, etch("M4 18c12 0 20 2 28 6M4 27c12 0 20 2 28 5M4 45c8 0 14 0 22-1", 1.1)), solid("M22 28l18 1 21 8-21 8-18 1c3-5 3-12 0-18z", GOLD, shade("M20 37h44v12H20z", 0.3), glow("M24 30l16 1 14 5H26z", 0.35), etch("M32 29v16M40 30v14", 1)), solid(disc(14, 20, 3.6), PAPER), solid(disc(14.6, 20, 1.3), INK), solid("M27 15c0-6 3-12 11-13 5 0 6 6 2 7-4-1-5 4-5 10z", WOOD), solid("M2 51c10-4 14 2 24 0s18-4 36-1c-4 10-50 12-60 1z", "#5d8291"),
  ],
  nav_3: [ // Casco Reforçado
    solid("M3 17c18 5 40 5 58 0-2 22-12 41-29 41S5 39 3 17z", WOOD, etch("M4 29c18 6 38 6 56 0M7 39c15 5 35 5 50 0", 1), stripe("M32 18v42M18 18c0 16 4 28 10 38M46 18c0 16-4 28-10 38", IRON, 5), etch("M29.5 18v40M34.5 18v40M15.5 18c0 16 4 28 10 38M20.5 18c0 16 4 28 9 36M43.5 18c0 16-4 28-9 36M48.5 18c0 16-4 28-10 38", 0.9)),
    solid("M1 12c18 5 44 5 62 0v9c-18 5-44 5-62 0z", IRON, glow("M1 12c18 5 44 5 62 0v2c-18 5-44 5-62 0z", 0.5)), ...[[9, 18.5], [20, 20], [32, 20.4], [44, 20], [55, 18.5]].map(([x, y]) => solid(disc(x, y, 1.7), GOLD)),
  ],
  nav_4: [ // Bateria de Canhões
    solid("M4 5h56v54H4z", WOOD, etch("M4 14h56M4 32h56M4 50h56M20 5v9M44 14v0M30 32v0M36 50v9", 1.1)), solid("M2 4h60v5H2z", GOLD),
    ...[[17, 23], [45, 23], [17, 44], [45, 44]].map(([x, y]) => [solid(`M${x - 11} ${y - 7}h20v14h-20z`, INK), solid(`M${x - 11} ${y - 10}h20v4h-20z`, BRICK), solid(`M${x - 5} ${y - 4}h7v9h-7z`, IRON), solid(disc(x + 1, y + 1, 5.6), IRON), solid(disc(x + 1.4, y + 1.2, 2.7), INK)]).flat(),
  ],
  nav_5: [ // Casco de Aço
    smoke(28, 11, 0.9), solid("M26 11h8v15h-8z", BRICK, stripe("M26 15h8", INK, 2.6)), solid("M14 34v-9h30v9z", PAPER, etch("M18 28h3v3h-3zM25 28h3v3h-3zM32 28h3v3h-3zM39 28h3v3h-3z", 1.1)), rod("M49 34V14", OAK, 2), rod("M8 32h9", IRON, 3),
    solid("M2 33h60c-2 8-6 14-10 18H11C6 47 3 41 2 33z", IRON, glow("M2 33h60l-.500 3H2.5z", 0.5), etch("M4 41h54M18 41v10M32 36v15M46 41v10", 1), ...[12, 25, 39, 52].map((x) => paint(disc(x, 38.5, 1.4), INK))), waves(49),
  ],
  air_1: [ // Tela Encerada
    solid("M8 9l34-3 4 40-35 4z", PAPER, etch("M14 8l4 43M21 8l4 43M28 7l4 43M35 6l4 43M8 16l36-3M8 23l37-3M9 30l37-3M9 37l37-3M10 44l37-3", 0.9, 0.45)), solid("M11 48l35-4c4 0 5 9 0 10l-34 4c-5 0-5-9-1-10z", "#d9c493", etch("M13 53l32-3.5", 0.9)), solid("M52 14c6 9 9 14 9 20a9.5 9.5 0 0 1-19 0c0-6 4-11 10-20z", "#dcb04e", glow("M51 20c-4 6-6 10-6 14 0 3 1 5 3 6-1-7 0-13 3-20z", 0.7)),
  ],
  air_2: [turned("translate(0 0.6) scale(0.978)", // Bombas Incendiárias
    flame(14, 61, 20), flame(51, 61, 22), turned("rotate(14 32 28)", solid("M22 2h20l-3 11H25z", IRON, etch("M29 2v11M35 2v11", 1)), solid("M26 11h12c7 5 9 12 9 19 0 10-7 17-15 24-8-7-15-14-15-24 0-7 2-14 9-19z", "#55534f", glow("M25 14c-4 4-5 10-5 16 0 5 2 9 5 13-1-11-1-20 3-29z", 0.4)), solid("M17 25h30l-.500 8h-29z", BRICK)), flame(33, 62, 12),
  )],

  // Técnicas da Serraria
  wood_1: [ // Machado de Bronze
    turned("translate(5 5) rotate(35 32 32) scale(0.92)", solid("M29 6h7l1 52c0 4-9 4-9 0z", WOOD, etch("M31 26l.500 30", 0.9)), solid("M37 10c-8-1-17 0-27-6-4 8-4 19 0 27 9-6 17-7 27-6z", "#c07f3a", glow("M10 4c-4 8-4 19 0 27l3-2c-3-8-3-16 0-23z", 0.6), etch("M17 9c-1 6-1 11 0 16", 1)), rod("M28 14l10 6M38 14l-10 6", STRAW, 1.8)),
  ],
  wood_2: [ // Serra de Ferro
    turned("rotate(-20 32 32)", solid("M18 22h47l-1 7L18 44z", STEEL, glow("M18 22h47v2.5H18z", 0.6), etch("M22 28h36", 0.9)), solid(poly([18, 41], ...Array.from({ length: 23 }, (_, i): Point => [18 + 2 * i, 41 - 0.66 * i + (i % 2 ? 5 : 0)]), [62, 24], [18, 36]), STEEL), solid("M4 20c7-4 16-2 17 2v22c-4 5-13 5-17 0-2-6 0-8 0-12s-2-8 0-12z", WOOD, etch("M8 23c-1 6 1 12-1 18", 0.9)), solid("M10 27h6v12h-6z", INK)),
  ],
  wood_3: [turned("translate(1.8 0) scale(0.974)", // Serra Hidráulica
    solid("M34 14h24v36H34z", STONE, etch("M34 22h12M46 30h12M34 38h12M46 44h12", 1, 0.6)), solid("M31 15l15-10 15 10z", OAK), solid(disc(24, 33, 21), "#4b3323"), ...Array.from({ length: 8 }, (_, i) => rod(`M24 33L${polar(24, 33, 19, 45 * i).map(n1).join(" ")}`, WOOD, 2)), rod(disc(24, 33, 18), WOOD, 4.4),
    ...Array.from({ length: 12 }, (_, i) => rod(`M${polar(24, 33, 17, 30 * i).map(n1).join(" ")}L${polar(24, 33, 24, 30 * i).map(n1).join(" ")}`, CUT, 2.4)), solid(disc(24, 33, 3.6), GOLD), waves(50),
  )],
  wood_4: [ground(LEAF, 54), pine(20, 55, 50), pine(41, 53, 33), sprout(53, 57, 15)], // Manejo Florestal
  wood_5: [ // Serra a Vapor
    smoke(12, 13, 0.9), solid("M11 12h8v16h-8z", IRON), solid("M4 27h28c4 0 5 4 5 9s-1 9-5 9H4z", BRICK, glow("M4 28h30v3H4z", 0.35), stripe("M11 27v18M27 27v18", GOLD, 2.4)), solid(poly(...Array.from({ length: 28 }, (_, i) => polar(46, 34, i % 2 ? 12.5 : 15.5, (360 / 28) * i))), STEEL, etch(disc(46, 34, 8), 1)), solid(disc(46, 34, 3), GOLD),
    rod("M20 36L46 34", IRON, 2), solid(disc(20, 36, 3), GOLD), solid("M3 44h58v7H3z", CUT, etch("M8 47.5h46", 0.9)), wheel(15, 55, 5.5, 1), wheel(48, 55, 5.5, 1),
  ],

  // Técnicas da Fundição
  metal_1: [turned("translate(0 0) scale(0.966)", // Fole de Couro
    solid("M4 13c8-4 26 2 40 15v7C30 48 12 54 4 50z", OAK, etch("M12 12c4 12 4 28 0 40M22 16c3 10 3 22 0 32M32 21c2 7 2 14 0 21", 1.6), glow("M5 14c12-1 26 6 38 15l-2 1C28 21 16 17 5 19z", 0.3)), solid("M2 7c14 0 32 9 43 20l-3 4C30 20 14 13 2 13z", WOOD), solid("M2 57c14 0 32-9 43-20l-3-4C30 44 14 51 2 51z", WOOD), solid("M43 27l10 2v6l-10 2z", IRON), flame(56, 42, 24),
  )],
  metal_2: [ // Galerias Escoradas
    solid("M3 58V26L16 8l18-4 18 7 9 17v30z", STONE, etch("M10 20l6 4M22 6l2 6M46 9l-2 5M56 24l-5 4M6 36h5M54 40h6M7 48h4", 1.2), shade("M40 4h24v56H50V20z", 0.24)), solid("M14 58V22h36v36z", INK), solid("M24 58l5-22h6l5 22z", "#4b3a2a", stripe("M27 58l3.5-22M37 58l-3.5-22", STEEL, 1.4), stripe("M27 44h10M26 50h12M25 56h14", WOOD, 2)),
    rod("M16 58V24M48 58V24", WOOD, 5), rod("M18 36l9-10M46 36l-9-10", WOOD, 3), rod("M10 21H54", WOOD, 5.4), line("M32 24v4", 1.2), solid("M29.5 28h5v6h-5z", "#f3c65f"),
  ],
  metal_3: [turned("translate(0 1.1)", // Alto-Forno
    ground(), smoke(28, 10, 1), solid("M17 53l5-42h18l5 42z", BRICK, shade("M33 8h14v48H36z", 0.28), etch("M21 18h8M31 24h8M20 30h8M31 38h9M19 42h6", 1.1, 0.6), stripe("M14 22h36M14 35h36", IRON, 3)), solid("M20 9h22v5H20z", IRON), rod("M45 28h10v24M8 52V26h11", IRON, 3.4), solid("M23 54v-6a8 8 0 0 1 16 0v6z", INK), flame(31, 55, 14), solid("M24 54h14l3 6H21z", FIRE, glow("M26 55h10l1 2H25z", 0.7)),
  )],
  metal_4: [turned("translate(0 1.1)", // Pólvora de Mina
    barrel(24, 58, 28, 38), solid(disc(24, 20, 14, 4), CUT, etch(disc(24, 20, 9, 2.2), 0.9)), rod("M25 20c0-10 11-2 14-9 2-4 5-4 8-3", STRAW, 1.8), star(51, 9, 9, FIRE, 8, 0.45), solid(disc(51, 9, 2.6), "#f8e39a"), solid(disc(24, 39, 6), PAPER, etch("M21 36l6 6M27 36l-6 6", 1.6)), solid("M42 58l3-8 6-3 7 4 3 7z", STONE, etch("M50 48l-2 6", 1)),
  )],
  metal_5: [turned("translate(0 1.6)", // Dinamite
    ...[13, 26, 39].map((x) => solid(`M${x} 20c0-3 13-3 13 0v36c0 3-13 3-13 0z`, BRICK, shade(`M${x + 8} 16h6v44h-6z`, 0.25), etch(`M${x} 21c0 3 13 3 13 0`, 1))), solid("M11 33h43v10H11z", PAPER, etch("M20 38h24", 1.6, 0.5)), rod("M11 28h43M11 48h43", STRAW, 2), rod("M32 19c0-10 8-4 12-10", STRAW, 1.8), star(48, 8, 8.5, FIRE, 8, 0.45), solid(disc(48, 8, 2.4), "#f8e39a"),
  )],

  // Eras
  classical: [
    solid("M10 54h44v6H10z", STONE), solid("M14 49h36v6H14z", PAPER), solid("M19 19h26l1 31H18z", PAPER, shade("M36 18h12v34H36z", 0.3), etch("M23 20v29M28 20v29M33 20v29M38 20v29M42 20v29", 1.2, 0.6)), solid("M16 14h32v6H16z", PAPER), solid("M10 6h44v6c0 11-13 11-13 2H23c0 9-13 9-13-2z", PAPER, etch("M20 13c0 5-6 5-6 1 0-2 3-3 4-1M44 13c0 5 6 5 6 1 0-2-3-3-4-1", 1.4)), solid("M8 3h48v5H8z", STONE),
  ],
  medieval: [heater(NAVY, IRON, paint("M10 6h22v24H10zM32 30h22v28H32z", BRICK), etch("M32 8v48M12 30h40", 1.2)).flat(), turned("translate(17 13) scale(0.47)", keep(16, 54, 26, 36, 12, STONE, 3, door(29, 54, 10, 15)))],
  modern: [turned("translate(0 1.1)",
    ground("#8a7a5c"), smoke(38, 10, 1), solid("M40 9h7l2 36H38z", BRICK, stripe("M38 14h12", PAPER, 2.4)), smoke(51, 18, 0.6), solid("M52 17h5l1 30h-7z", BRICK), solid("M5 54V33l12-9v9l12-9v9l12-9v9h15v21z", TILE, etch("M5 40h50", 1), shade("M41 24h16v32H41z", 0.24)), solid("M10 54v-9h6v9zM21 54v-9h6v9zM32 54v-9h6v9z", INK, paint("M10 45h6v3h-6zM21 45h6v3h-6zM32 45h6v3h-6z", "#eab04c")), solid("M46 54V43h7v11z", OAK),
  )],
  gunpowder: [
    solid(disc(27, 39, 21), "#55534f", glow("M13 38c0-9 6-15 13-16-7 5-10 11-10 20z", 0.55), shade(disc(38, 50, 18), 0.25)), turned("rotate(38 41 22)", solid("M34 14h14v10H34z", IRON, etch("M34 17.5h14", 1))), rod("M44 17c2-9 8-3 10-9", STRAW, 2), star(55, 9, 8, FIRE, 8, 0.45), solid(disc(55, 9, 2.3), "#f8e39a"),
  ],

  // Pesquisas
  mil_1: [ // Arte da Guerra
    scroll(etch("M17 19h9M17 24h7M38 47h8M36 42h10", 1.3, 0.5)).flat(), turned("translate(14 15) scale(0.54)", turned("rotate(-42 32 34)", sword()), turned("rotate(42 32 34)", sword())),
  ],
  mil_2: [turned("translate(0 1.6)", anvil(-1), turned("translate(-2 2) rotate(-38 34 18)", rod("M34 16V-6", WOOD, 3.6), solid("M24 12h21v13H24z", STEEL, glow("M24 12h21v3H24z", 0.5))), line("M12 26l-6-6M18 22l-3-8M6 29l-5-1", 2))], // Forja de Aço
  mil_3: [ // Logística Imperial
    wheel(20, 50, 7), solid("M4 40V26C4 14 12 9 22 9s17 5 17 17v14z", PAPER, etch("M12 11c-3 8-3 20-3 29M21 9v31M31 11c3 8 3 20 3 29", 1), shade("M30 8h12v34H30z", 0.2)), solid("M2 38h42v7H2z", WOOD, etch("M6 41.5h34", 0.9)), rod("M44 41H60", WOOD, 2.8), wheel(12, 51, 8.5), wheel(35, 51, 8.5), barrel(53, 60, 11, 17),
  ],
  mil_4: [ // Exércitos Permanentes
    ...[14, 50, 32].map((x, i) => [rod(`M${x + 10} 60V${i === 2 ? 16 : 22}`, WOOD, 2), solid(`M${x + 10} ${i === 2 ? 5 : 11}l2 8h-4z`, STEEL), solid(`M${x - 10} 62c0-19 20-19 20 0z`, i === 2 ? BRICK : NAVY, stripe(`M${x - 6} 47l12 16M${x + 6} 47l-12 16`, PAPER, 1.8)), solid(`M${x - 6} ${i === 2 ? 30 : 34}h12v6c0 8-12 8-12 0z`, SKIN, etch(`M${x} ${i === 2 ? 34 : 38}v3`, 1)), solid(`M${x - 7} ${i === 2 ? 32 : 36}l1-14h12l1 14c-4-2-10-2-14 0z`, INK, stripe(`M${x - 6} ${i === 2 ? 28 : 32}h12`, GOLD, 1.8))]).flat(),
  ],
  mil_5: [ // Serviço Militar
    solid("M6 6h36v52H6z", PAPER, etch("M12 22h24M12 27h24M12 32h18", 1.4, 0.6), shade("M34 4h10v56H34z", 0.12)), turned("translate(15 6) scale(0.28)", heater(BRICK, GOLD)), ...seal(17, 44, 6), turned("rotate(28 48 34)", solid("M44 3c8 4 8 24 5 36h-4c-4-12-4-26-1-36z", PAPER, etch("M46.5 8v30M42 18l4 4M51 18l-4 4M42 26l4 4M51 26l-4 4", 0.9)), rod("M47 39v14", INK, 1.6)),
  ],
  civ_1: [ // Cidades-Estado
    solid("M2 54C10 34 20 26 32 26s22 8 30 28c-14 6-46 6-60 0z", "#a08a5e", etch("M14 42l5-3M44 40l6 4M20 34l4-1", 1.1)), house(23, 27, 12, 8, 9, 6, PAPER, TILE, door(29, 27, 4, 5)), house(8, 45, 12, 9, 7, 6, PAPER, TILE, door(14, 45, 4, 6)), house(39, 44, 12, 9, 7, 6, PAPER, TILE, door(45, 44, 4, 6)), solid("M4 57V46h4v3h4v-3h4v3h5v-3h4v3h5v-3h4v3h5v-3h4v3h5v-3h4v3h4v-3h4v11z", STONE, etch("M8 53h6M22 53h6M36 53h6M50 53h6", 1)), solid("M26 58V48c0-7 12-7 12 0v10z", STONE, door(32, 58, 7, 9)),
  ],
  civ_2: [ // Império
    solid("M27 60C12 56 3 44 5 26c1 1 3 3 4 5 0-7 2-13 7-18 1 3 1 6 0 9 3-3 6-5 9-5-1 4-3 7-6 9 3-1 6-1 9 1-3 3-6 5-9 5 3 1 5 3 7 5-3 1-6 1-8 0 2 7 6 13 12 17z", LEAF, etch("M10 30c2 12 8 21 17 28", 1.1), glow("M5 26c-1 12 3 22 10 28-4-8-6-16-6-23z", 0.4)),
    solid("M37 60C52 56 61 44 59 26c-1 1-3 3-4 5 0-7-2-13-7-18-1 3-1 6 0 9-3-3-6-5-9-5 1 4 3 7 6 9-3-1-6-1-9 1 3 3 6 5 9 5-3 1-5 3-7 5 3 1 6 1 8 0-2 7-6 13-12 17z", "#55663a", etch("M54 30c-2 12-8 21-17 28", 1.1)), solid("M24 54h16v7H24z", BRICK, etch("M29 54v7M35 54v7", 1)), star(32, 38, 9), solid("M22 20L20 7l6.5 4L32 4l5.5 7L44 7l-2 13z", GOLD, stripe("M21 17.5h22", BRICK, 2)),
  ],
  civ_3: [ // Feudalismo
    solid("M3 50c8-10 18-14 30-14s22 5 28 14c-10 10-48 10-58 0z", LEAF, etch("M10 52c6-3 12-4 20-4M34 55c8-1 14-2 20-5", 1.2)), keep(20, 40, 14, 25, 9, STONE, 2, door(27, 40, 6, 8), paint("M25.5 23h3v6h-3z", INK)), flag(29, 13, 10, BRICK, 11), house(43, 50, 9, 6, 6, 5, PAPER, STRAW), house(6, 54, 10, 7, 6, 5, PAPER, STRAW),
  ],
  civ_4: [turned("translate(0 1.1) scale(0.97)", // Estado Centralizado: trono
    solid("M17 40V13c0-6 30-6 30 0v27z", GOLD), solid("M21 40V15c0-3 22-3 22 0v25z", BRICK, etch("M21 22l22 14M21 32l14-18M43 22L23 38M30 14l13 14", 0.9, 0.4)), solid("M23 9l-2-8 6 4 5-5 5 5 6-4-2 8z", GOLD), solid("M14 40h36v8H14z", BRICK), solid("M14 47h36v6H14z", GOLD), solid("M9 31h9v27H9zM46 31h9v27h-9z", WOOD), solid(disc(13.5, 30, 5), GOLD), solid(disc(50.5, 30, 5), GOLD), solid("M5 57h54v5H5z", STONE),
  )],
  civ_5: [ // Nacionalismo
    rod("M12 62V6", OAK, 3), solid(disc(12, 5, 3.4), GOLD), solid("M14 10c14-6 26 8 46 0l-3 17 3 16c-20 7-32-6-46 0z", NAVY, stripe("M14 11c14-6 26 8 46 0M14 43c14-6 26 7 46 0", GOLD, 5), shade("M26 6c6 2 8 6 8 18s-2 14-6 18h12c4-8 4-24 0-32z", 0.22), glow("M15 11c5-2 8-1 11 0v28c-4-1-7 0-11 1z", 0.18)), star(25, 25, 9.5),
  ],
  com_1: [ // Escambo
    solid("M14 14c0 6-10 10-10 22 0 10 5 16 9 20h8c4-4 9-10 9-20 0-12-10-16-10-22z", TILE, stripe("M2 32h32", PAPER, 3), etch("M4 37l4-3 4 3 4-3 4 3 4-3 4 3 4-3", 1.2)), solid("M11 9h12v5H11z", TILE), rod("M11 15c-7 0-8 8-5 12M23 15c7 0 8 8 5 12", TILE, 2),
    solid("M42 38c-7 5-8 19-2 21h16c6-2 5-16-2-21z", STRAW), solid("M41 37c-2-4-2-6 0-8l7 2 7-2c2 2 2 4 0 8z", STRAW), rod("M42 37.5h12", BRICK, 2.2), solid("M27 13l9-9v5h13V4l10 9-10 9v-5H36v5z", LEAF),
  ],
  com_2: [ // Moeda Cunhada
    solid(disc(32, 32, 28), "#a87527", etch(Array.from({ length: 36 }, (_, i) => `M${polar(32, 32, 25.5, 10 * i).map(n1).join(" ")}L${polar(32, 32, 28, 10 * i).map(n1).join(" ")}`).join(""), 1)), solid(disc(32, 32, 24), "#dbb155"),
    solid("M24 53v-8c-3 0-5-1-5-3v-4l-4-2 4-7c0-11 7-18 16-17 11 1 14 11 10 20-2 5-2 8 1 13-6 9-15 11-22 8z", GOLD, shade("M32 12h16v44H34c4-8 0-14 2-22 1-6-1-12-4-14z", 0.22), etch("M20 28c4-1 5-2 6-4M25 41h-5", 1.2)), solid("M19 23c5-6 16-9 27-3l-2 5c-8-4-18-3-25 2z", LEAF, etch("M27 18l2 5M34 16l1 6M41 18l-1 5", 0.9)),
  ],
  com_3: [ // Guildas
    heater(PAPER, GOLD, paint("M32 0h30v62H32z", BRICK), etch("M32 8v48", 1.2)).flat(), turned("translate(13 9) scale(0.6) rotate(38 32 32)", rod("M32 20V62", WOOD, 5), solid("M18 8h28v15H18z", IRON, glow("M18 8h28v4H18z", 0.5))), turned("translate(13 9) scale(0.6) rotate(-38 32 32)", solid("M28 30h8V4l-4-6-4 6z", STEEL, shade("M32 -4h6v36h-6z", 0.35)), solid("M26 30h12v32H26z", OAK), solid("M25 28h14v5H25z", GOLD)),
  ],
  com_4: [ // Mercantilismo
    rod("M31 47V5", OAK, 2.6), solid("M12 10h30c5 9 5 17 1 26H13c4-9 4-17-1-26z", PAPER, shade("M30 8h18v30H30z", 0.18), etch("M24 10c4 9 4 17 0 26", 0.9, 0.5)), ...coin(29, 23, 7), solid("M31 5c5-3 8 1 13-1l-3 4 1 2H31z", BRICK), solid("M46 43c0-10 3-17 11-22 2 8 1 16-2 22z", PAPER), solid("M4 38h9v5h36l12-6c-1 10-6 16-12 18H14C8 52 5 46 4 38z", WOOD, etch("M8 47h47M13 43v0", 1.1), stripe("M5 42h8", GOLD, 2)), waves(53),
  ],
  com_5: [gear(24, 38, 23, IRON, 10), gear(48, 17, 14, GOLD, 8, PAPER)].flat(), // Industrialização
  sci_1: [ // Escrita
    solid("M6 22l34-6 6 38-34 6z", PAPER, etch("M14 30l20-3.5M15 36l20-3.5M16 42l12-2M17 48l8-1.5", 1.6, 0.7)), solid("M42 48h16l-2 12H44z", NAVY, glow("M44 50h3l-1 9h-2z", 0.5)), solid("M44 43h12v5H44z", INK), turned("translate(-1 4) rotate(32 40 28)", solid("M39 -6c8 8 8 24 3 36h-5c-6-12-5-27 2-36z", PAPER, etch("M39.5 0v30M34 12l5 5M34 20l5 5M45 12l-5 5M45 20l-5 5", 1), shade("M40 -6h10v38H40z", 0.2)), solid("M37 30h5l-2.5 13z", OAK)),
  ],
  sci_2: [ // Matemática
    solid("M5 58V22l36 36z", CUT, etch("M5 28h4M5 34h6M5 40h4M5 46h6M11 58v-4M17 58v-6M23 58v-4M29 58v-6", 1.2)), solid("M13 50V41l9 9z", PAPER), solid(disc(40, 9, 5), GOLD), rod("M38 13L27 50M42 13L55 48", IRON, 4), solid("M25 48l5 1-5 10z", STEEL), solid("M53 48l4-1 3 11z", STEEL), rod("M32 32c5 3 11 3 17-1", GOLD, 2.2), solid(disc(40, 9, 2), INK),
  ],
  sci_3: [ // Cartografia
    solid("M3 15l18-7v42L3 57z", PAPER), solid("M21 8l22 7v42l-22-7z", "#d8c69b"), solid("M43 15l18-7v42l-18 7z", PAPER), solid("M8 26c6-8 12-4 20-6 7-2 12 2 11 8-1 8-9 5-14 9S10 38 8 26z", "#8a9a5c"), solid("M47 40c3-6 8-7 11-6v10c-4 3-9 2-11-4z", "#8a9a5c"), { under: "", over: `<path d="M14 47c8-6 14 3 22-4 5-4 8-12 14-18" stroke="${BRICK}" stroke-width="2.4" stroke-dasharray="4 4"/>` },
    line("M48 18l6 6M54 18l-6 6", 3), solid(disc(13, 48, 3.2), BRICK),
  ],
  sci_4: [turned("translate(0 2.5) scale(0.963)", // Método Científico
    solid("M10 54h42c4 0 4 7 0 7H10c-4 0-4-7 0-7z", IRON), rod("M40 18c16 6 18 28 4 38", IRON, 5.4), solid("M12 42h26v5H12z", IRON), solid("M17 38h13v4H17z", "#cfe0dc"), turned("rotate(28 30 24)", solid("M24 6h14v24H24z", GOLD, etch("M24 11h14M24 25h14", 1)), solid("M26 -3h10v9H26z", INK), solid("M27 30h8l-1.5 9h-5z", IRON)), solid(disc(47, 30, 4.4), GOLD, etch(disc(47, 30, 2), 1)),
  )],
  sci_5: [ // Eletricidade
    solid("M32 3c14 0 21 10 21 20 0 11-9 14-11 24H22C20 37 11 34 11 23 11 13 18 3 32 3z", "#f1d98a", glow("M17 23c0-8 5-14 12-16-5 5-7 11-7 18 0 5 2 9 4 12-5-3-9-7-9-14z", 0.8)), line("M27 47c0-10-4-14-4-20 3 3 5 3 6-1 1 4 5 4 6 0 1 4 3 4 6 1 0 6-4 10-4 20", 1.5), solid("M23 46h18v10c0 3-4 6-9 6s-9-3-9-6z", GOLD, etch("M23 50h18M23 54h18", 1.4)), line("M5 8l4 3M59 8l-4 3M3 26h4M57 26h4", 2.2),
  ],

  // Leis e impostos, do Parlamento
  law_despotism: [ // coroa de ferro sobre um punho
    solid("M21 61V48l-6-9V29c0-5 7-5 8 0 0-6 9-6 9-1 0-5 9-5 9 1 0-4 8-4 8 1v12l-6 8v11z", SKIN, shade("M36 24h16v40H36z", 0.24), etch("M23 29v9M32 28v10M41 29v9M15 38c5 4 12 4 17 1", 1.4)), solid("M17 53h30v8H17z", BRICK, stripe("M17 55h30", GOLD, 1.6)), solid("M12 21L9 5l12 7L32 2l11 10 12-7-3 16c-10-4-30-4-40 0z", IRON, etch("M13 18c10-4 28-4 38 0", 1)),
  ],
  law_democracy: [ // urna com cédula
    solid("M21 3h24v26H21z", PAPER, etch("M34 10h7M34 15h7M34 20h7", 1.4, 0.6), stripe("M24 13l4 5 6-9", LEAF, 3)), solid("M6 27h42l10-6-9-3H14z", CUT), solid("M17 24.5h31l3-1.8H20z", INK), solid("M22 3h23v21H22z", PAPER, etch("M35 9h7M35 14h7M35 19h7", 1.4, 0.6), stripe("M25 12l3.5 4.5L34 8", LEAF, 3)), solid("M6 27h42v31H6z", WOOD, etch("M11 32h32v21H11z", 1)), solid("M48 27l10-6v30l-10 7z", OAK, shade("M46 18h14v42H46z", 0.3)), star(27, 42, 8),
  ],
  law_monarchy: [ // coroa
    solid("M14 22c2-14 34-14 36 0l-4 22H18z", BRICK, shade("M36 8h18v38H36z", 0.25)), solid("M8 46L4 19l11 8c3-10 10-15 17-17 7 2 14 7 17 17l11-8-4 27z", GOLD, paint("M17 41c-1-8 2-14 11-18v18zM36 41V23c9 4 12 10 11 18z", BRICK), etch("M17 41c-1-8 2-14 11-18v18zM36 41V23c9 4 12 10 11 18z", 1.2), glow("M4 19l5 4 4 22H8z", 0.5)),
    solid("M8 44h48v11H8z", GOLD, etch("M8 47h48M8 52h48", 0.9)), ...[[20, BRICK], [32, NAVY], [44, BRICK]].map(([x, c]) => solid(disc(x as number, 49.5, 3), c as string)), ...[[4, 17], [60, 17]].map(([x, y]) => solid(disc(x, y, 3), PAPER)), solid(disc(32, 8, 4.4), GOLD),
  ],
  law_republic: [ // fasces
    solid("M39 9c12-6 20 2 20 13s-8 18-20 13z", STEEL, glow("M55 13c3 6 3 12 0 18l2 1c5-7 4-14 0-20z", 0.7)), ...[20, 26, 32, 38].map((x, i) => solid(`M${x - 3} 3h6v57h-6z`, i % 2 ? CUT : WOOD)), ...[13, 30, 47].map((y) => solid(`M15 ${y}h28v6H15z`, BRICK, etch(`M20 ${y}l4 6M28 ${y}l4 6M36 ${y}l4 6`, 0.9))),
  ],
  law_theocracy: [ // sol sobre um altar
    ...Array.from({ length: 9 }, (_, i) => solid(poly(polar(32, 24, 12, 30 * i - 129), polar(32, 24, i % 2 ? 19 : 23, 30 * i - 120), polar(32, 24, 12, 30 * i - 111)), "#dbb155")), solid(disc(32, 24, 11.5), "#ecd089", etch(disc(32, 24, 7.5), 1)), solid("M12 39h40v6H12z", PAPER), solid("M17 45h30v10H17z", STONE, etch("M23 45v10M41 45v10", 1), paint("M27 45h10v8l-5-3-5 3z", "#66456f")), solid("M8 55h48v6H8z", STONE),
  ],
  law_charter: [scroll(etch("M18 18h26M18 23h26M18 28h26M18 33h26M18 38h14", 1.6, 0.6), stripe("M18 18h6", BRICK, 3)).flat(), ...seal(43, 43, 8)], // carta com lacre
  law_protection: [heater(NAVY, IRON).flat(), gear(32, 30, 16, GOLD, 8)].flat(), // escudo com engrenagem
  law_free_trade: [ // navio e moeda
    rod("M27 46V5", OAK, 2.4), solid("M29 8c13 4 18 16 17 32H29z", PAPER, etch("M33 18h9M33 28h12", 0.9, 0.5)), solid("M25 12C15 17 10 28 9 40h16z", PAPER, shade("M9 38C10 28 14 18 25 12v28z", 0.18)), solid("M4 42h50c-2 9-7 14-13 14H16C9 56 5 50 4 42z", WOOD, etch("M7 47h44", 1.1)), waves(53), ...coin(50, 17, 11),
  ],
  law_communism: [ // engrenagem e espiga
    gear(27, 35, 25, BRICK, 10).flat(), rod("M50 61V28", STRAW, 2.2), ear(50, 38, 0, 4, 10),
  ],
  law_capitalism: [ // cartola e gráfico
    ...[[6, 14, 0], [20, 22, 1], [34, 30, 2], [48, 41, 3]].map(([x, h]) => solid(`M${x} 59v${-h}h10v${h}z`, LEAF, shade(`M${x + 6} 60v${-h - 2}h5v${h + 4}z`, 0.3))), solid("M2 57h60v4H2z", WOOD), rod("M5 36L20 26 32 28 52 8", BRICK, 3.4), solid("M44 3l15-1-2 15z", BRICK), ...coin(13, 13, 9),
  ],
  tax_1: [ // Tributo: saca de grãos
    solid("M18 22C6 34 4 58 16 60c10 2 22 2 32 0 12-2 10-26-2-38-8 3-20 3-28 0z", STRAW, shade("M40 20h22v44H38c8-10 8-28 2-44z", 0.24), etch("M22 26c-6 8-9 16-9 26M42 26c5 7 8 14 8 22", 1, 0.5)), solid("M17 20C13 13 13 8 17 4c5 3 9 4 15 2 6 2 10 1 15-2 4 4 4 9 0 16-8 3-22 3-30 0z", STRAW, etch("M24 8l2 11M32 8v12M40 8l-2 11", 1)), rod("M17 21c8 3 22 3 30 0", BRICK, 3.4), ...coin(32, 42, 10),
  ],
  tax_2: [ // Censo: lista de gente
    solid("M9 7h46v54H9z", WOOD), solid("M13 11h38v46H13z", PAPER), solid("M22 3h20v9H22z", GOLD), ...[[22, BRICK], [39, NAVY]].map(([y, c]) => [solid(`M16 ${(y as number) + 13}c0-9 13-9 13 0z`, c as string), solid(disc(22.5, y as number, 4.2), SKIN)]).flat(), line("M34 21h12M34 26h12M34 31h8M34 39h12M34 44h12M34 49h8", 1.8),
  ],
  tax_3: [ // Dízimo: uma parte em dez
    solid(disc(30, 35, 25), "#a87527"), solid(disc(30, 33, 25), GOLD, etch(disc(30, 33, 19), 1), ...Array.from({ length: 10 }, (_, i) => etch(`M30 33L${polar(30, 33, 25, 36 * i).map(n1).join(" ")}`, 1, 0.5)), paint(poly([30, 33], polar(30, 33, 34, 36), polar(30, 33, 34, 0)), "#5b3a1d")), turned("translate(6 -5)", solid(`M30 33L30 8A25 25 0 0 1 ${polar(30, 33, 25, 36).map(n1).join(" ")}z`, BRICK, glow("M30 33V8l3 0 0 22z", 0.35))),
  ],
  tax_4: [ // Alfândegas: portão com moeda
    ground(), keep(5, 56, 12, 40, 5, STONE, 2, paint("M9 28h3v7H9z", INK)), keep(43, 56, 12, 40, 5, STONE, 2, paint("M48 28h3v7h-3z", INK)), rod("M20 46H45", PAPER, 5), ...[22, 30, 38].map((x) => ({ under: "", over: paint(`M${x} 43.7h4.5l-2 4.6h-4.5z`, BRICK) })), ...coin(32, 21, 11.5), line("M22 7l2 4M42 7l-2 4M32 3v4", 2),
  ],
  tax_5: [ // Imposto de Renda: formulário e porcentagem
    solid("M8 4h33l14 14v42H8z", PAPER, etch("M14 13h20M14 19h14", 1.8, 0.6), etch("M13 27h37v27H13z", 1)), solid("M41 4l14 14H41z", STONE), rod("M23 50L41 31", INK, 2.4), solid(disc(22, 34, 5.4) , BRICK, paint(disc(22, 34, 2), PAPER)), solid(disc(42, 47, 5.4), BRICK, paint(disc(42, 47, 2), PAPER)),
  ],

  // Mais unidades
  emperor: [
    shoulders(BRICK, etch("M12 52l-2 10M52 52l2 10", 1)), solid("M14 47c9-5 27-5 36 0l-4 7c-8-4-20-4-28 0z", PAPER, ...[[19, 48], [26, 46.5], [38, 46.5], [45, 48]].map(([x, y]) => paint(disc(x, y, 1.2), INK))), solid(disc(32, 54, 4), GOLD), face(SKIN, "#5a3d28"),
    solid("M20 25L14 7l10 7 8-12 8 12 10-7-6 18c-7-3-17-3-24 0z", GOLD, glow("M14 7l6 5 3 13h-3z", 0.5)), solid("M19 21c8-3 18-3 26 0v6c-8-3-18-3-26 0z", GOLD), ...[[25, 22.5, NAVY], [32, 21.8, BRICK], [39, 22.5, NAVY]].map(([x, y, c]) => solid(disc(x as number, y as number, 2), c as string)),
  ],
  supply_wagon: [
    wheel(18, 49, 7), wheel(44, 49, 7), solid("M7 40l-3-16C6 13 13 8 26 8s22 4 24 15l-2 17z", PAPER, etch("M15 11c-3 9-2 20-1 29M26 8v32M38 9c3 10 3 21 1 31", 1.1), shade("M36 6h20v36H36z", 0.22)), solid("M5 39h44v8H5z", WOOD, etch("M9 43h36M20 39v8M34 39v8", 0.9)), rod("M49 44L62 48", WOOD, 2.8), wheel(13, 52, 8.5), wheel(39, 52, 8.5),
  ],
  trade_wagon: [
    wheel(19, 50, 7), solid("M6 40V24h42v16z", OAK), solid("M10 40v-9c0-5 10-5 10 0v9z", STRAW, etch("M11 31h8", 1.4)), solid("M23 40v-9h11v9z", CUT, etch("M23 31l11 9M34 31l-11 9", 0.9)), solid("M37 40c-2-6 0-8 2-9l-1-3h7l-1 3c3 1 4 4 2 9z", TILE), rod("M7 41V20M48 41V20", WOOD, 2.2),
    solid("M12 7h30l10 15H3z", PAPER, ...[0, 1, 2].map((i) => paint(poly([15 + 10 * i, 7], [20 + 10 * i, 7], [18.5 + 16 * i - 4, 22], [10.5 + 16 * i - 3, 22]), BRICK)), shade("M36 6h20v18H40z", 0.18)), solid("M4 40h46v6H4z", WOOD, etch("M9 43h36", 0.9)), rod("M50 43L62 47", WOOD, 2.8), wheel(14, 52, 8.5), wheel(39, 52, 8.5),
  ],
  merchant: [
    shoulders("#66456f", stripe("M14 47c8 5 28 5 36 0", GOLD, 3)), solid("M26 46l6 5 6-5 1 16H25z", PAPER), face(SKIN, "#4a3324"), solid("M16 25c-3-12 4-20 16-21 12 1 19 9 16 21-9-5-23-5-32 0z", BRICK, shade("M36 2h16v26H38z", 0.2), etch("M17 19c8-6 18-9 28-9M20 23c8-5 16-7 27-6", 1.2)), solid("M31 11c0-6 3-9 7-10 1 5-1 9-4 12z", PAPER), solid(disc(32, 13, 3), GOLD), ...coin(51, 50, 9.5),
  ],
  // Lugares do mapa
  free_city: [ground(LEAF), house(6, 41, 12, 9, 8, 6, PAPER, STRAW, door(12, 41, 4, 6)), house(38, 43, 13, 10, 8, 7, PAPER, STRAW, door(44.5, 43, 5, 6)), ...flag(28, 42, 36, GOLD, 13), house(19, 55, 15, 12, 10, 8, PAPER, STRAW, door(26.5, 55, 6, 8))],
  trading_post: [
    ground(), house(8, 52, 23, 17, 14, 11, PAPER, TILE, door(17, 52, 7, 11), etch("M24 41h5v5h-5z", 1.1), paint("M24 41h5v5h-5z", INK)), rod("M27 25h13M38 25v3", OAK, 1.8), ...coin(39, 32, 4.4), solid("M39 57V46h12v11z", CUT, etch("M39 46l12 11M51 46L39 57", 1)), barrel(55, 57, 8, 12),
  ],
  wild_horses: [horse("#7a5030", "#2f2018", false), solid("M3 58c6-5 8-3 11-8 1 4 4 3 6-1 1 4 4 5 6 1 2 5 8 5 10 8z", LEAF)],
  bison: [
    solid("M34 34l22-6c5 5 5 12 4 18l-3 13h-5l-2-12-8 1-2 11h-6z", "#5e4029", etch("M56 30c4 2 6 6 6 12", 1.4)), solid("M8 32C8 16 18 8 28 9c10 0 16 8 24 17 2 10-4 20-14 22l-2 11h-7l-2-10c-6 2-13 0-16-5z", "#4a301f", etch("M20 14l-2 6M28 13l-1 7M36 17l-2 6M18 26l-2 6M27 26l-2 7M36 28l-2 7M22 38l-2 6M30 40l-2 6", 1.3, 0.8), glow("M12 24c3-10 10-14 17-14 8 0 13 6 18 12-9-6-23-9-35 2z", 0.2)),
    solid("M4 36c0-8 5-12 11-12s10 5 9 13c0 9-3 16-9 21-4-2-7-6-8-11-3-2-4-6-3-11z", "#38241a", etch("M12 48l-1 6M16 50l-1 6", 1)), solid("M6 31C1 30 1 23 4 19c1 4 4 6 8 7z", PAPER), solid("M20 27c5 0 6-5 4-9-1 4-4 5-7 6z", PAPER), { under: "", over: paint(disc(10, 36, 1.6), PAPER) + paint(disc(9, 46, 1.3), "#8b6a50") },
  ],
  gold_mine: [
    solid("M2 57L13 30l9-5 9-15 11 8 5 14 9 6 7 19z", STONE, shade("M31 10l4 16-4 10 10 8 4 14h20L44 24z", 0.28), glow("M13 30l9-5 9-15 1 14-9 7-6 10z", 0.3), etch("M31 10l4 16-4 10M47 32l-5 7", 1)),
    ...[[18, 38, 6], [37, 24, 5], [31, 45, 7.5], [47, 47, 5.5]].map(([x, y, r]) => solid(poly([x - r, y + r * 0.3], [x - r * 0.4, y - r * 0.8], [x + r * 0.6, y - r * 0.7], [x + r, y + r * 0.2], [x + r * 0.2, y + r * 0.8]), "#dfb04a", shade(poly([x, y - r], [x + r * 1.2, y - r], [x + r, y + r], [x + r * 0.2, y + r], [x + r * 0.2, y]), 0.25), glow(poly([x - r, y + r * 0.3], [x - r * 0.4, y - r * 0.8], [x, y - r * 0.2]), 0.6))),
    ...[[12, 57, 4], [21, 59, 3.5], [40, 59, 4]].map(([x, y, r]) => solid(disc(x, y, r, r * 0.8), "#dfb04a")),
  ],
  strategic_minerals: [turned("translate(0 0) scale(0.97)",
    ...([[22, 56, 14, 36, -16, "#4c8a7b"], [44, 56, 12, 34, 18, "#a3663d"], [33, 57, 15, 52, 2, "#5877a3"], [13, 58, 9, 20, -30, "#5877a3"], [53, 58, 9, 19, 32, "#4c8a7b"]] as const).map(([x, y, w, h, a, c]) => turned(`rotate(${a} ${x} ${y})`, solid(poly([x - w / 2, y], [x - w / 2, y - h * 0.72], [x, y - h], [x + w / 2, y - h * 0.72], [x + w / 2, y]), c, shade(poly([x + w * 0.12, y], [x + w * 0.12, y - h * 0.66], [x, y - h], [x + w, y - h], [x + w, y]), 0.32), glow(poly([x - w / 2, y], [x - w / 2, y - h * 0.72], [x - w * 0.2, y - h * 0.62], [x - w * 0.2, y]), 0.4), etch(`M${x - w / 2} ${y - h * 0.72}L${x + w * 0.12} ${y - h * 0.64}L${x + w / 2} ${y - h * 0.72}M${x + w * 0.12} ${y - h * 0.64}V${y}`, 0.9)))),
    solid("M4 60c4-6 10-7 15-5 6-4 14-3 18 0 7-3 17-2 23 5z", STONE),
  )],
  ruins: [
    ground(LEAF), solid("M8 50h48v6H8z", STONE), ...column(16, 17, 50, 9), ...column(48, 15, 50, 9), solid("M10 11h13v6H10z", PAPER), solid("M41 9h15v6H41z", PAPER), solid("M27.5 50V32l4-3 2 4 4-2v19z", PAPER, shade("M33 28h6v24h-6z", 0.32), etch("M31 34v14", 0.8)), solid("M8 6l22-1 1 6H8z", STONE), solid("M22 57l3-6 9 1 2 5z", PAPER, etch("M27 52l-1 4", 0.9)), solid("M14 24c4 3 2 8 6 11 1 5-2 8-1 14-4-4-1-9-4-13-2-5 0-8-1-12z", LEAF),
  ],
  noble_timber: [pine(48, 51, 34), pine(17, 52, 38), ...pine(33, 58, 57), log(41, 58, 4.6, 14, 0.2)].flat(),
  salt_flats: [
    solid("M2 52c14-7 46-7 60 0-10 9-50 9-60 0z", "#8fa9b0"), solid("M5 51L20 24l15 27c-8 4-22 4-30 0z", "#f3ecd9", shade("M20 24l15 28H19l3-12z", 0.24), etch("M17 34l-3 6M24 40l3 6", 0.9, 0.5)), solid("M24 54L42 15l19 38c-10 5-27 5-37 1z", "#fbf6e8", shade("M42 15l20 40H40l5-18z", 0.24), etch("M39 27l-4 8M46 34l4 8M37 42l-3 6", 0.9, 0.5)), turned("rotate(24 20 30)", rod("M22 34V8", WOOD, 2.6), solid("M17 31h10v9c0 3-10 3-10 0z", IRON)),
  ],
  galley: [
    rod("M33 42V5", OAK, 2.6), solid("M12 9h38c5 9 5 17 0 26H12c5-9 5-17 0-26z", PAPER, paint("M21 8h8c5 9 5 18 0 28h-8c5-9 5-18 0-28zM38 8h7c5 9 5 18 0 28h-7c5-9 5-18 0-28z", BRICK), shade("M42 8h14v28H42z", 0.16)), rod("M11 9H51", OAK, 2.4), rod("M16 48l-6 13M25 49l-6 12M34 49l-6 12M43 48l-6 13", CUT, 1.8),
    solid("M3 38c5 3 8 4 12 4h28c8 0 12-4 14-14l5-3c1 16-6 28-17 28H15C8 53 4 46 3 38z", WOOD, stripe("M4 44c16 3 40 3 54-3", GOLD, 2), shade("M10 49h52v8H10z", 0.24)), ...[17, 26, 35, 44].map((x) => solid(disc(x, 42, 3.4), BRICK)), solid("M62 44l1 6-8-2z", GOLD),
  ],
  warship: [
    rod("M22 42V5M42 42V8", OAK, 2.4), solid("M11 7h19c4 8 4 17 0 25H12c3-9 3-17-1-25z", PAPER, etch("M11 19h22", 0.9), shade("M26 6h8v28h-8z", 0.2)), solid("M35 11h16c4 7 4 14 1 21H36c3-7 3-14-1-21z", PAPER, etch("M36 21h18", 0.9), shade("M48 10h8v24h-8z", 0.2)), ...flag(22, 7, 4, BRICK, 9),
    solid("M3 28h12v9h33l13-6c0 13-5 22-13 25H15C7 52 3 42 3 28z", WOOD, stripe("M4 38c16 3 38 3 56-3", GOLD, 2.2), shade("M10 48h50v10H10z", 0.26), etch("M7 32h3v3H7z", 1.2)), ...[17, 28, 39].map((x) => [solid(`M${x - 3.5} 41h7v6h-7z`, INK), solid(disc(x, 44, 2.2), IRON)]).flat(), waves(53),
  ],
  airship: [
    solid("M6 13l12 6v10L6 36c-3-7-3-16 0-23z", BRICK), solid("M10 25C14 11 27 6 39 6s22 8 22 18-10 18-22 18S14 38 10 25z", PAPER, paint("M27 0c-5 14-5 32 0 46h8c-4-14-4-32 0-46zM45 0c4 14 4 32 0 46h7c5-14 5-32 0-46z", BRICK), shade("M8 28c16 8 38 8 54-3v20H8z", 0.24), glow("M20 16c8-7 24-9 34-2-10-3-24-2-34 2z", 0.6), etch("M10 24c16-3 34-3 51 0", 0.9)),
    line("M29 41l2 9M47 41l-2 9", 1.4), solid("M25 49h28l-4 10H29z", WOOD, etch("M27 53h24", 1), paint("M32 50.5h4v2.5h-4zM40 50.5h4v2.5h-4z", CREAM)), rod("M21 50v8", IRON, 2),
  ],

  // Unidades próprias das civilizações
  legionary: [
    turned("translate(23 2) rotate(8 32 32)", solid("M29 6l3-5 3 5v32h-6z", STEEL, shade("M32 0h4v40h-4z", 0.36)), solid("M25 37h14v4.5H25z", GOLD), rod("M32 43v9", PAPER, 3.6), solid(disc(32, 56, 3.4), GOLD)), solid("M9 5c10-3 21-3 31 0 3 18 3 36 0 54-10 3-21 3-31 0-3-18-3-36 0-54z", BRICK, shade("M28 0h16v64H28z", 0.22), stripe("M12 8l10 16M37 8L27 24M12 56l10-16M37 56L27 40M24.5 5v18M24.5 41v18", GOLD, 2.4), etch("M12 8h25v48H12z", 1.2)), solid("M18 25h13v14H18z", GOLD), solid(disc(24.5, 32, 4), IRON),
  ],
  hoplite: [
    rod("M54 61V14", WOOD, 2.6), solid("M54 1l4.5 10-4.5 6-4.5-6z", GOLD, shade("M54 0h8v18h-8z", 0.36)), solid(disc(27, 35, 24.5), GOLD, etch(disc(27, 35, 21.5), 0.9)), solid(disc(27, 35, 18.5), NAVY, shade("M27 35L48 20v36H14z", 0.2)), solid("M27 20l12 29h-6L27 33l-6 16h-6z", PAPER),
  ],
  immortal: [
    rod("M53 61V14", WOOD, 2.6), solid("M53 2l4 9-4 6-4-6z", STEEL), solid(disc(53, 59, 3.4), GOLD), solid("M25 4c13 0 18 13 9 26 9 13 4 29-9 29S7 43 16 30C7 17 12 4 25 4z", "#66456f", etch("M25 7v46M14 14c7 5 15 5 22 0M14 48c7-5 15-5 22 0", 1.1), stripe("M25 8c9 0 13 11 5 22 8 11 4 25-5 25s-13-14-5-25c-8-11-4-22 5-22z", GOLD, 1.8)), solid(disc(25, 30, 6), GOLD, glow(disc(23, 28, 2.2), 0.6)),
  ],
  chu_ko_nu: [
    crossbowLimb(12), line("M4 19L32 34 60 19", 1.2), solid("M27 8h10v52H27z", WOOD, etch("M32 40v18", 1)), solid("M22 20h20v19H22z", BRICK, etch("M22 26h20M22 32h20", 1), stripe("M24 22.5h16", GOLD, 1.8)), rod("M42 44L58 52", OAK, 3.6), rod("M32 12V4", CUT, 2), solid("M32 1l3.5 7h-7z", STEEL), solid("M24 52h16v8H24z", OAK),
  ],
  war_chariot: [turned("translate(0 1.1) scale(0.99)",
    rod("M36 40L61 36", WOOD, 3), solid("M10 18c8 4 20 4 30-4l6-3c0 14-2 22-8 31H12C9 34 8 26 10 18z", GOLD, shade("M30 10h18v34H30z", 0.24), etch("M13 24c9 3 19 2 29-4", 1.2), stripe("M12 38h28", BRICK, 3)), rod("M10 18c8 4 20 4 30-4l6-3", OAK, 2.2), rod("M17 30L9 4", WOOD, 2), solid("M8 0l3.5 6L8 9 5 6z", STEEL), wheel(24, 46, 14.5, 0.95),
  )],
  berserker: [turned("translate(0 -1.4)",
    turned("translate(-6 2) rotate(8 48 32)", rod("M51 61V8", WOOD, 2.8), solid("M51 10c4-1 8-4 10-7 3 7 3 15 0 22-2-3-6-6-10-7z", STEEL)), shoulders("#7a5a3c", etch("M10 54l3-4 3 4 3-4 3 4M42 54l3-4 3 4 3-4 3 4", 1.3)), face(SKIN, "#a8572c"), solid("M19 27C18 13 24 7 32 7s14 6 13 20c-4-2-8-3-13-3s-9 1-13 3z", IRON, stripe("M32 6v20", GOLD, 3.4), etch("M18 22c9-4 19-4 28 0", 1.3)), solid("M29.5 23h5l-1 10h-3z", IRON),
  )],
  numidian: [horse("#8d6644", "#33231a", false), rod("M5 53L46 7", WOOD, 2), solid("M51 1l-2 9-6-5z", STEEL), rod("M14 58L55 17", WOOD, 2), solid("M60 11l-3 9-5-5z", STEEL)],
  war_elephant: [elephant(), solid("M8 24c8-3 18-3 26 0v5c-8 5-18 5-26 0z", BRICK, stripe("M8 28c8 4 18 4 26 0", GOLD, 1.8)), solid("M10 22V9h3v3h3.5V9H20v3h3.5V9H27v3h3V9h3v13c-7 2-16 2-23 0z", WOOD, etch("M10 17h23", 1)), rod("M29 11L41 3", OAK, 1.6)].flat(),
  samurai: [
    shoulders(NAVY, etch("M8 52h14M42 52h14M10 57h12M42 57h12", 1.6)), solid("M10 38l8-14h28l8 14-9 5-3-10H22l-3 10z", BRICK, etch("M14 33h7M12 37h8M43 33h7M44 37h8", 1.2)), face(), solid("M21 37c7 3 15 3 22 0v5c-2 6-6 8-11 8s-9-2-11-8z", "#3a2a22", etch("M26 43h12", 1.2, 0.9), glow("M28 41h8v1.2h-8z", 0.4)),
    solid("M16 27C14 14 22 8 32 8s18 6 16 19c-9-4-23-4-32 0z", NAVY, etch("M24 10l-3 14M32 8v15M40 10l3 14", 1)), solid("M15 27c9-5 25-5 34 0l1 4c-10-4-26-4-36 0z", IRON), solid("M32 20C24 19 16 12 15 1c5 7 11 10 17 11 6-1 12-4 17-11-1 11-9 18-17 19z", GOLD), solid(disc(32, 17, 3.4), BRICK),
  ],
  mangudai: [turned("translate(-1.1 0)", horse("#b08650", "#4a3322"), rod("M42 4C60 10 63 22 57 31 63 40 60 52 42 58", BRICK, 2.6), line("M42 4V58", 1.1), rod("M24 31H56", CUT, 1.8), solid("M55 26.5L64 31l-9 4.5 2-4.5z", STEEL))],
  holkan: [turned("translate(0 0) scale(0.952)",
    ...[[8, 42, -20, LEAF], [18, 47, -10, "#4c8a7b"], [46, 47, 10, "#4c8a7b"], [56, 42, 20, LEAF], [32, 49, 0, LEAF]].map(([x, y, a, c]) => turned(`rotate(${-(a as number)} ${x} ${y})`, solid(`M${x} ${y}c5 4 5 11 0 17-5-6-5-13 0-17z`, c as string, etch(`M${x} ${y}v15`, 0.9)))), solid(disc(32, 27, 24.5), GOLD, etch(Array.from({ length: 16 }, (_, i) => `M${polar(32, 27, 20, 22.5 * i).map(n1).join(" ")}L${polar(32, 27, 24.5, 22.5 * i).map(n1).join(" ")}`).join(""), 1.1)), solid(disc(32, 27, 19), "#4c8a7b"), ...[0, 90, 180, 270].map((a) => solid(poly(polar(32, 27, 17, a), polar(32, 27, 10, a + 45), polar(32, 27, 5, a), polar(32, 27, 10, a - 45)), BRICK)), solid(disc(32, 27, 6), PAPER, etch(disc(32, 27, 3), 1)),
  )],
  mandekalu: [horse("#80552f", "#2f2018"), solid("M26 47c2-6 4-9 7-12 6 3 12 3 17 0l5 23H24z", GOLD, etch("M20 40l34 22M28 34l30 20M54 36L26 58M44 34L22 52M58 44L38 62", 1.2, 0.6), stripe("M30 37c8 4 14 3 21-1", BRICK, 3)), rod("M58 61V15", WOOD, 2.2), solid("M58 3l3.5 8-3.5 6-3.5-6z", STEEL)],
  janissary: [
    shoulders("#71823f", stripe("M32 45v18", GOLD, 2.4)), solid("M24 45l8 6 8-6v5l-8 6-8-6z", BRICK), face(), solid("M22 36.5c4-2 7-2 10 0 3-2 6-2 10 0 0 3-6 4-10 1.5-4 2.5-10 1.5-10-1.5z", "#3b2518"), solid("M20 23L18 5c0-4 24-5 30 0 6 4 8 14 8 30l-9 5c0-6 0-12-4-17z", PAPER, shade("M42 4h16v38H44z", 0.2), etch("M46 9c5 6 6 14 6 26", 1)), solid("M19 19h25v7H19z", GOLD, etch("M19 22.5h25", 0.9)), solid("M27 19V6h7v13z", BRICK, glow("M28 7h2v11h-2z", 0.4)),
  ],
  longbowman: [
    solid("M20 2C46 9 52 22 52 32S46 55 20 62l-1-3C40 50 45 42 45 32S40 14 19 5z", WOOD, glow("M20 2C44 8 51 20 51 31 46 18 38 10 20 4z", 0.45)), line("M21 4V60", 1.2), solid("M44 27h9v10h-9z", BRICK, etch("M44 30h9M44 34h9", 0.9)), rod("M4 32H56", CUT, 2.2), solid("M53 26l10 6-10 6 2.5-6z", STEEL, shade("M50 32h14v7H50z", 0.4)), solid("M2 25h9l7 7H8z", PAPER, etch("M6 26l5 5M10 26l5 5", 0.8)), solid("M2 39h9l7-7H8z", PAPER, shade("M0 32h20v9H0z", 0.25), etch("M6 38l5-5M10 38l5-5", 0.8)),
  ],
  ballista_elephant: [turned("translate(0 3.2) scale(0.998)", ...[elephant(), solid("M8 24c8-3 18-3 26 0v5c-8 5-18 5-26 0z", BRICK, stripe("M8 28c8 4 18 4 26 0", GOLD, 1.8)), rod("M14 23l6-9 6 9", WOOD, 2.6), rod("M4 17L40 8", OAK, 3.4), rod("M24 -1C34 2 37 11 32 21", WOOD, 2.8), line("M24 0L10 15.5 32 21", 1.1), rod("M12 15L46 6.5", CUT, 1.8), solid("M44 2.5l10 2-8 6z", STEEL)].flat())],
  gendarme: [
    solid("M34 9c0-7 8-10 20-7-3 2-3 5-1 8 2 4 1 7-2 11-4-6-10-8-17-9z", NAVY, etch("M38 9c5-3 9-3 14-1", 1)), solid("M7 61c2-10 9-15 25-15s23 5 25 15z", IRON, etch("M18 50l-2 11M46 50l2 11", 1.2), shade("M40 44h20v20H42z", 0.26)), solid("M14 46c0-16 1-26 5-31C23 9 27 7 32 7s9 2 13 8c4 5 5 15 5 31-9 6-27 6-36 0z", STEEL, shade("M33 6h20v46H33z", 0.3), glow("M19 17c3-5 6-7 9-8-4 9-5 19-5 36h-5c0-12-1-20 1-28z", 0.5)),
    solid("M12 25c12-4 28-4 40 0l-6 16-14 10-14-10z", STEEL, shade("M32 20h22v32H32z", 0.3), etch("M32 23v27", 1.2)), { under: "", over: paint("M17 28l12-1.5v3.5l-11 1zM47 28l-12-1.5v3.5l11 1z", INK) + etch("M22 36l6 2M22 40l6 2.5M42 36l-6 2M42 40l-6 2.5", 1.5, 0.9) }, solid(disc(13, 26, 2.4), GOLD), solid(disc(51, 26, 2.4), GOLD),
  ],
  landsknecht: [turned("translate(0 0.3) scale(0.944)",
    turned("rotate(32 32 32)", solid("M32 -5l4 6v38h-8V1z", STEEL, shade("M32 -6h6v48h-6z", 0.36), etch("M32 4v30", 0.9)), solid("M28 32l-6-5 6 1zM36 32l6-5-6 1z", STEEL), solid("M12 39c3-3 7 1 12 0h16c5 1 9-3 12 0-2 5-8 5-12 5H24c-4 0-10 0-12-5z", GOLD), rod("M32 46V62", BRICK, 4), line("M30 49l4 2M30 53l4 2M30 57l4 2", 1), solid(disc(32, 66, 3.8), GOLD)),
  )],
  strelets: [turned("translate(1.1 0.1) scale(0.97)",
    rod("M55 62V6", WOOD, 2.6), solid("M54 6c9-6 10 12 3 26l-3-7c2-6 2-12 0-19z", STEEL, glow("M58 5c5 3 5 14 0 25 2-9 3-17 0-25z", 0.7)), turned("translate(-5 0)", shoulders(BRICK, stripe("M22 50h20M22 55h20M22 60h20", GOLD, 1.8)), face(SKIN, "#5b3a22"), solid("M20 21C20 10 25 3 33 1c8 3 12 10 12 20z", BRICK, shade("M34 0h14v24H36z", 0.22), etch("M27 7l-2 13M33 2v18M39 6l2 14", 0.9, 0.5)), solid("M17 20h30c3 0 3 8 0 8H17c-3 0-3-8 0-8z", OAK, etch("M20 22l2 4M26 22l2 4M32 22l2 4M38 22l2 4M44 22l1 4", 1.1))),
  )],
  independence_dragoon: [
    shoulders("#e4d8bb", stripe("M32 46v18", GOLD, 2.4)), solid("M20 45l12 7 12-7 2 5-14 8-14-8z", LEAF), solid("M44 14c10 2 14 14 14 28 0 6 1 9 4 13-9 0-15-7-15-16 0-10-1-17-5-22z", "#2f221b", etch("M50 20c4 8 4 18 7 28", 1, 0.7)), face(), solid("M15 27C15 14 21 9 32 9s17 5 17 18c-10-4-24-4-34 0z", GOLD, glow("M20 24c0-7 3-11 8-13-2 4-3 8-3 13z", 0.5)), solid("M13 27c10-5 28-5 38 0l2 5c-12-4-30-4-42 0z", "#a87527"), solid("M24 10c1-8 14-10 24-2 3 3 3 8 0 12-4-7-13-11-24-10z", "#2f221b", etch("M30 5l2 5M37 4l1 7M44 7l-1 6", 1, 0.7)), solid(disc(32, 19, 4.4), LEAF), solid(disc(32, 19, 1.8), GOLD),
  ],
  andean_slinger: [
    rod("M10 60C2 34 10 13 32 10 50 9 60 20 57 38", STRAW, 2.4), solid("M25 6c6-5 18-4 21 2 1 6-3 11-11 11S23 13 25 6z", BRICK, etch("M29 8l12 8M36 5l8 7", 1)), solid(disc(35, 9.5, 5.4), STONE, etch("M33 7l2 3", 0.9)), solid("M20 27h26v32H20z", GOLD, ...[0, 1, 2].map((c) => [0, 1, 2].map((r) => paint(`M${21.5 + 8 * c} ${29 + 10 * r}h7v8.5h-7z`, [BRICK, PAPER, NAVY][(c + r) % 3]) + etch(`M${23.5 + 8 * c} ${31 + 10 * r}h3v4.5h-3z`, 1)).join("")), shade("M38 26h10v34H38z", 0.16)), solid("M19 24h28v4H19z", OAK), rod("M20 59v3M26 59v3M33 59v3M40 59v3M46 59v3", BRICK, 1.4),
  ],
  eagle_warrior: [turned("translate(0 2) scale(0.955)",
    ...[[-52, "#4c8a7b"], [-34, BRICK], [-16, "#4c8a7b"], [2, LEAF]].map(([a, c]) => turned(`rotate(${a} 26 30)`, solid("M26 26c-5-7-5-18 0-27 5 9 5 20 0 27z", c as string, etch("M26 2v24", 0.9)))), shoulders("#7a5232", etch("M12 52l4 5 4-5 4 5M40 57l4-5 4 5 4-5", 1.3)), solid("M24 30h19v8c0 7-4 11-10 11s-9-4-9-11z", SKIN, paint("M29 34h4v1.8h-4zM38 34h4v1.8h-4z", INK), stripe("M27 40h15", BRICK, 2), etch("M36 35l1 4h-3M33 45h5", 1.1)),
    solid("M13 48c-4-18 2-37 21-38 13-1 21 5 26 15-6-2-9-2-13 0l-5 6-15 1c-3 5-3 10-4 16z", "#8a5f38", etch("M17 24l5 2M15 31l5 2M15 38l5 2M22 18l4 3", 1.3), glow("M18 24c3-8 9-12 17-12 6 0 10 1 14 4-12-3-23 0-31 8z", 0.25)), solid("M42 15c10-2 17 3 19 15-5-4-10-4-17-2-3-3-4-8-2-13z", GOLD, etch("M44 23c6-2 11-1 16 4", 1.2)), solid(disc(37, 19, 3.6), PAPER), solid(disc(37.8, 19, 1.4), INK),
  )],
  mohawk_warrior: [turned("translate(0 -1) scale(0.903)",
    solid("M12 59c-4-2-4-6-2-9L34 20c3-4 1-8 4-12l9 7c-1 5-5 6-7 10L18 57c-2 3-4 3-6 2z", WOOD, etch("M14 52L38 22", 1, 0.6), glow("M10 50L34 20l1.5 1L12 52z", 0.4)), solid(disc(45, 15, 11), WOOD, glow(disc(41, 11, 4), 0.35), etch("M38 21c5 3 11 1 14-4", 1.1)), solid("M51 24l10 8-13-4z", STEEL), rod("M18 41l8 7M22 36l8 7", BRICK, 2.4), ...[[6, 52, 24], [12, 60, 4], [17, 55, -20]].map(([x, y, a], i) => turned(`rotate(${a} ${x} ${y})`, solid(`M${x} ${y - 4}c4 4 4 10 0 15-4-5-4-11 0-15z`, i === 1 ? BRICK : PAPER, etch(`M${x} ${y - 3}v12`, 0.9)))),
  )],
  harpooner: [
    rod("M35 29c6 10-4 18-12 12s-14 6-8 14", STRAW, 1.8), rod("M7 57L47 17", WOOD, 3.4), solid("M43 14L61 3 50 21l-2-1 5 8-10-4-3-3-4-10 8 5z", PAPER, shade("M61 3L50 21l3 7-10-5z", 0.3)), rod("M41 19l5 5M38 22l5 5", STRAW, 2), solid(disc(47, 46, 11.5), BRICK, glow(disc(43, 41, 3.6), 0.45), etch("M36 43c7 4 15 4 22 0M38 53c6 2 12 2 18 0", 1.1)), solid("M44 33h6v4h-6z", WOOD), rod("M46 34c-3-5-8-6-11-5", STRAW, 1.6),
  ],
  impi: [
    rod("M55 61V20", WOOD, 2.6), solid("M55 2c6 8 6 14 0 22-6-8-6-14 0-22z", STEEL, shade("M55 0h8v26h-8z", 0.36)), rod("M26 62V2", WOOD, 2.4), solid("M26 5c12 7 17 17 17 27s-5 20-17 27C14 52 9 42 9 32S14 12 26 5z", PAPER, paint("M12 20c6-5 11-2 9 4s-9 6-12 3zM40 24c-6-3-10 1-9 6s8 7 12 4zM16 42c5-4 10-1 8 5s-6 4-9 0zM33 44c4-2 6 1 4 5s-6 5-7 1z", "#3f2a1e"), shade("M30 0h16v62H30c6-14 6-44 0-62z", 0.18)), { under: "", over: `<path d="M26 7V57" stroke-width="3.6"/><path d="M26 7V57" stroke="${WOOD}" stroke-width="2"/>` + etch("M21 14h10M20 20h12M20 26h12M20 32h12M20 38h12M20 44h12M21 50h10", 1.8, 0.95) },
  ],
  shotel_warrior: [
    solid("M20 40C14 20 26 3 44 4c13 2 18 14 14 30-3-10-8-16-16-16-10 0-15 9-14 21z", STEEL, glow("M22 38C17 20 28 6 44 6 31 9 22 21 25 38z", 0.6), shade("M57 34c-3-10-8-16-15-16-10 0-15 9-14 21h-3c-1-14 6-24 17-24 9 0 14 8 18 16z", 0.36)), turned("rotate(14 22 46)", solid("M12 38h21v5.5H12z", GOLD), rod("M22.5 45V56", OAK, 4.6), line("M20 48l5 2M20 52l5 2", 1), solid(disc(22.5, 59, 3.8), GOLD)),
  ],
  camel_rider: [
    solid("M17 59V44h7v15zM39 59V44h7v15z", "#93683a"), solid("M8 59l1-19c-1-8 3-13 9-14 2-9 6-14 11-14s8 6 10 14c5 1 7-2 7-7V13c0-7 4-9 9-9 5-1 7 2 8 6 0 3-3 4-8 4l-1 13c0 9-4 14-10 16l1 16h-6l-2-14H18l-3 14z", "#b98d55", shade("M12 40c10 5 24 5 34 0l6-10v16l-6 16H8z", 0.22), etch("M9 34c-3 3-4 8-3 12M53 13l-6 0", 1.2)), { under: "", over: paint(disc(54.5, 8, 1.3), INK) },
    solid("M18 27c5-3 18-3 23 0l1 13c-6 3-19 3-25 0z", BRICK, stripe("M17 37c6 3 19 3 25 0M18 30c6-3 17-3 23 0", GOLD, 1.8)), solid("M21 27c0-6 3-8 4-14 4 3 6 3 9 0 1 6 3 8 4 14-5-2-12-2-17 0z", WOOD), rod("M56 14c-3 8-10 13-19 12", OAK, 1.4),
  ],
  bhayangkara: [turned("translate(0 1.1) scale(0.986)", // cris
    solid("M27 42c-2-5 4-6 4-11s-4-7 1-12 7-4 7-9 3-7 11-10c2 7 1 11-3 14s-3 5-2 9-3 6-5 10-4 7-9 11z", STEEL, shade("M50 0c-7 6-6 9-9 14-3 4-3 7-3 10s-5 6-5 11-3 5-5 8h5c6-4 6-8 9-11 5-5 2-8 4-13 4-5 6-9 6-19z", 0.32), etch("M48 4c-6 5-5 9-8 13s-4 5-3 9-5 6-5 11", 0.9)), turned("rotate(36 26 44)", solid("M11 40c6 3 14-1 28 1-1 5-6 6-10 6H18c-4 0-7-3-7-7z", GOLD), solid("M21 47h9c0 5 5 9 1 14-3 4-10 3-11-2-1-4 2-7 1-12z", WOOD, etch("M23 52h6M24 56h6", 1))),
  )],

  // Edificações principais e grandes obras
  palace: [
    ground(LEAF, 55), solid("M4 53V32h14v21zM46 53V32h14v21z", PAPER, paint("M8 38h4v7H8zM52 38h4v7h-4z", INK), shade("M55 30h8v26h-8z", 0.24)), solid("M2 33l9-8 9 8zM44 33l9-8 9 8z", TILE), solid("M15 55V26h34v29z", PAPER, shade("M39 24h12v34H39z", 0.18), paint("M19 32h4v7h-4zM41 32h4v7h-4zM19 44h4v7h-4zM41 44h4v7h-4z", INK), door(32, 55, 9, 14), etch("M26 36h12v3H26z", 1)), solid("M12 27l20-13 20 13z", TILE, etch("M22 21l20 0M17 24.5h30", 0.9, 0.5)), solid("M24 15L22 3l5.5 4L32 1l4.5 6L42 3l-2 12z", GOLD),
  ],
  forum: [
    steps(5, 54, 54), solid("M9 36h46v18H9z", "#4a3324"), ...[13, 22.5, 41.5, 51].map((x) => column(x, 36, 51, 5)).flat(), solid("M5 30h54v6H5z", PAPER, etch("M8 33h48", 0.9)), solid("M4 30l7-8h42l7 8z", TILE, etch("M16 22l-4 8M24 22l-2 8M40 22l2 8M48 22l4 8", 0.9, 0.6)), solid("M26 42h12v12H26z", BRICK), ...coin(32, 18, 14),
  ],
  grand_library: [
    steps(4, 55, 56), solid("M7 32h50v23H7z", PAPER, shade("M42 30h18v28H42z", 0.18)), solid("M12 27C12 13 21 7 32 7s20 6 20 20z", NAVY, etch("M32 7v20M23 9c-4 5-5 11-5 18M41 9c4 5 5 11 5 18", 1, 0.6), glow("M15 24c1-7 5-12 11-14-4 4-6 8-6 14z", 0.35)), solid("M29 2h6v6h-6z", GOLD), solid("M5 27h54v6H5z", STONE), ...[[10, 0], [44, 0]].map(([x]) => solid(`M${x} 37h10v16h-10z`, OAK, ...[BRICK, GOLD, NAVY, LEAF].map((c, i) => paint(`M${x + 0.8 + 2.3 * i} 38.5h2v6h-2zM${x + 0.8 + 2.3 * i} 46h2v6h-2z`, i % 2 ? c : c)), etch(`M${x} 45h10`, 1.2))),
    solid("M32 40c-3-2-6-2-9-1v13c3-1 6-1 9 1z", CREAM, etch("M25 42.5h4M25 46h4", 1.1)), solid("M32 40c3-2 6-2 9-1v13c-3-1-6-1-9 1z", "#dcc896", etch("M35 42.5h4M35 46h4", 1.1)),
  ],
  supreme_temple: [
    line("M32 3v6M20 6l3 5M44 6l-3 5", 2.6), solid("M2 55h60v6H2z", STONE), solid("M6 49h52v6H6z", STONE), solid("M12 28h40v21H12z", "#4a3324", paint("M27 34h10v15H27z", "#e3a94a")), ...[15.5, 24, 40, 48.5].map((x) => column(x, 28, 49, 5.6)).flat(), solid("M8 23h48v6H8z", PAPER, etch("M12 26h40", 0.9)), solid("M6 23L32 7l26 16z", "#66456f"), solid(disc(32, 17, 4.2), GOLD, glow(disc(31, 16, 1.6), 0.7)), 
  ],
  academy: [
    ground(LEAF, 56), solid("M5 56V36h54v20z", TILE, paint("M9 41h4v9H9zM17 41h4v9h-4zM43 41h4v9h-4zM51 41h4v9h-4z", INK), shade("M44 34h18v24H44z", 0.2)), solid("M24 56V33h16v23z", PAPER, door(32, 56, 7, 12)), solid("M18 21v11c5 5 23 5 28 0V21z", "#2f425b"), solid("M2 19L32 5l30 14-30 14z", NAVY, glow("M2 19L32 5l4 2L7 21z", 0.3), etch("M32 19l22 5", 1)), rod("M54 23v13", GOLD, 1.8), solid("M51.5 35h5l1.5 9h-8z", GOLD), solid(disc(32, 19, 1.8), GOLD),
  ],
  parliament: [
    steps(4, 55, 56), solid("M7 34h50v21H7z", "#4a3324"), ...[11, 20, 29, 35, 44, 53].map((x) => column(x, 34, 52, 4.6)).flat(), solid("M4 28h56v6H4z", PAPER, etch("M8 31h48", 0.9)), solid("M17 28v-5h30v5z", PAPER, etch("M22 23v5M27 23v5M32 23v5M37 23v5M42 23v5", 1.2)), solid("M18 23c0-8 6-12 14-12s14 4 14 12z", NAVY, etch("M32 11v12M26 12c-3 3-3 7-3 11M38 12c3 3 3 7 3 11", 1, 0.6)), ...flag(32, 12, 10, BRICK, 11),
  ],
  airfield: [
    solid("M32 3c15 0 23 8 23 18S43 40 37 43H27C21 40 9 31 9 21S17 3 32 3z", PAPER, paint("M32 0C24 8 22 30 28 46h8C42 30 40 8 32 0zM14 4C8 12 8 26 22 44l4 2C18 30 16 14 22 2zM50 4c6 8 6 22-8 40l-4 2c8-16 10-32 4-44z", BRICK), shade("M36 2h22v44H36c8-14 8-30 0-44z", 0.22), glow("M15 20c0-8 5-13 11-15-4 5-6 10-6 18z", 0.5)), line("M27 43l1 8M37 43l-1 8M32 43v7", 1.3), solid("M24 50h16l-2 10H26z", WOOD, etch("M25 53.5h14M25.5 57h13", 1)), solid("M23 48h18v3.5H23z", OAK),
  ],
  wonder: [
    solid("M2 53c14-5 46-6 60-1-8 9-52 10-60 1z", "#c2a266"), solid("M36 7l25 44-14 5z", "#b28a48", shade("M30 0h34v60H34z", 0.24), etch("M39 17l7 9M41 26l11 12M43 36l15 12", 1, 0.7)), solid("M36 7l11 49L3 51z", "#dcb766", etch("M29 16l10 2M23 24l17 3M17 32l25 4M11 41l33 4M33 18l-1 7M27 25l-1 8M35 27l0 8M22 33l-2 9M32 35l-1 8M40 37v7M15 42l-2 9M27 43l-1 10M37 45v10", 1, 0.65), glow("M36 7L3 51l8 1L36 14z", 0.35)), solid("M36 7l3.5 9-7-1.3z", GOLD), line("M24 5l3 4M36 0v3M48 5l-3 4", 2.2),
  ],
};

const urls = new Map<string, string>();

/** URL do ícone; ids desconhecidos usam o martelo de construção. */
export function iconUrl(id: string): string {
  const key = id in DRAWINGS ? id : "build";
  let url = urls.get(key);
  if (!url) {
    const parts = DRAWINGS[key].flat();
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="${INK}" stroke-linejoin="round" stroke-linecap="round">` +
      `<linearGradient id="v" x2="0.7" y2="1"><stop stop-color="${CREAM}" stop-opacity="0.5"/><stop offset="0.5" stop-color="${CREAM}" stop-opacity="0"/>` +
      `<stop offset="0.6" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.3"/></linearGradient>` +
      `<g transform="translate(1 1) scale(0.96875)">${parts.map((p) => p.under).join("")}${parts.map((p) => p.over).join("")}</g></svg>`;
    urls.set(key, (url = `data:image/svg+xml,${encodeURIComponent(svg)}`));
  }
  return url;
}
