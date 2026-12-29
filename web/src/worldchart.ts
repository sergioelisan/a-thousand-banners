// O que faz do mapa-múndi uma carta do século XIX: mar gravado em volta das costas, grade de coordenadas, cordilheiras,
// moldura graduada, título ornamentado e rosa dos ventos. Tudo é enfeite: nada aqui recebe cliques nem muda com a campanha.

import drawing from "./worldmap.json";

const SVG = "http://www.w3.org/2000/svg";
const { width: W, height: H, chart } = drawing;
/** Largura da moldura em volta do desenho. */
export const MARGIN = 24;
export const VIEW = [-MARGIN, -MARGIN, W + 2 * MARGIN, H + 2 * MARGIN] as const;

const ROSE = { x: 122, y: H - 112, r: 62 };
const TITLE = { x: 692, y: H - 62 };

export function draw<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text) element.textContent = text;
  return element;
}

const group = (name: string, ...children: SVGElement[]) => {
  const g = draw("g", { class: name, "aria-hidden": "true" });
  g.append(...children);
  return g;
};
/** Ponto a `r` do centro, com o ângulo em graus a partir do norte. */
const polar = (degrees: number, r: number): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [Math.round(Math.sin(a) * r * 100) / 100, Math.round(-Math.cos(a) * r * 100) / 100];
};

function definitions(): SVGDefsElement {
  const defs = draw("defs", {});
  defs.innerHTML = `
    <clipPath id="chart-sea"><rect width="${W}" height="${H}"/></clipPath>
    <pattern id="chart-free" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
      <rect width="3" height="3" fill="#efe3c3"/><path d="M0 1.5H3" stroke="#8a6f4a" stroke-width="0.45" opacity="0.6"/>
    </pattern>
    <radialGradient id="chart-age" cx="50%" cy="48%" r="66%">
      <stop offset="0.5" stop-color="#7a4a16" stop-opacity="0"/><stop offset="1" stop-color="#5b330c" stop-opacity="0.34"/>
    </radialGradient>
    <linearGradient id="chart-fold">
      <stop offset="0" stop-color="#fff8e2" stop-opacity="0"/><stop offset="0.46" stop-color="#fff8e2" stop-opacity="0.22"/>
      <stop offset="0.54" stop-color="#4a2c10" stop-opacity="0.11"/><stop offset="1" stop-color="#4a2c10" stop-opacity="0"/>
    </linearGradient>`;
  return defs;
}

/** As linhas de água: contornos da costa que se repetem mar adentro, com a aguada mais forte junto da terra. */
function waterLines(): SVGElement {
  const land = Object.values(drawing.sectors).map((s) => s.path).join("");
  const bands: [number, string][] = [[25, "#d9d5b9"], [18.5, "#cfd1b9"], [13, "#c3ccb9"], [8, "#b5c5b8"], [4, "#a5bbb3"]];
  return group("water", ...bands.flatMap(([width, color]) => [
    draw("path", { d: land, stroke: "#6d7d74", "stroke-width": width + 0.7 }), draw("path", { d: land, stroke: color, "stroke-width": width }),
  ]));
}

function graticule(): SVGElement {
  const lines = chart.meridians.map(([, x]) => `M${x} 0V${H}`).join("") + chart.parallels.map(([, y]) => `M0 ${y}H${W}`).join("");
  return group("graticule",
    draw("path", { d: lines }),
    draw("path", { class: "circles", d: (chart.circles as [string, number, number][]).map(([, , y]) => `M0 ${y}H${W}`).join("") }),
    ...(chart.circles as [string, number, number][]).map(([name, x, y]) => draw("text", { x, y: y - 2 }, name)),
  );
}

/** Rumos que saem da rosa dos ventos, como nas cartas de navegação. */
function rhumbs(): SVGElement {
  const lines = Array.from({ length: 32 }, (_, i) => {
    const [[x0, y0], [x1, y1]] = [polar(i * 11.25, ROSE.r), polar(i * 11.25, 1300)];
    return `M${ROSE.x + x0} ${ROSE.y + y0}L${ROSE.x + x1} ${ROSE.y + y1}`;
  });
  return group("rhumbs", draw("path", { d: lines.join("") }));
}

function seaNames(): SVGElement {
  return group("seas", ...(chart.seas as [string, string, number, number][]).map(([first, second, x, y]) => {
    const name = draw("text", { x, y });
    name.append(draw("tspan", { x }, first), draw("tspan", { x, dy: 15 }, second));
    return name;
  }));
}

/** Morros em bico de pena, com a sombra riscada do lado leste. */
function mountains(): SVGElement {
  const hill = ([x, y]: number[]) => `M${x - 4} ${y + 2.5}L${x} ${y - 3.5}L${x + 4} ${y + 2.5}`;
  const shade = ([x, y]: number[]) => `M${x} ${y - 3.2}L${x + 0.6} ${y + 2.2}M${x + 1.2} ${y - 1.4}L${x + 1.9} ${y + 2.2}M${x + 2.4} ${y + 0.3}L${x + 3} ${y + 2.3}`;
  return group("mountains", draw("path", { d: chart.peaks.map(hill).join("") }), draw("path", { class: "shade", d: chart.peaks.map(shade).join("") }));
}

function compassRose(): SVGElement {
  const { r } = ROSE;
  const parts: SVGElement[] = [
    draw("circle", { r: r * 0.86, class: "disc" }), draw("circle", { r: r * 0.8 }), draw("circle", { r: r * 0.7 }), draw("circle", { r: r * 0.3 }),
    draw("path", { class: "line", d: Array.from({ length: 72 }, (_, i) => `M${polar(i * 5, r * 0.8)}L${polar(i * 5, r * (i % 2 ? 0.76 : 0.7))}`).join("") }),
  ];
  /** Uma ponta da estrela, metade clara e metade escura. */
  const point = (degrees: number, length: number, base: number, dark: string) => {
    const tip = polar(degrees, length);
    parts.push(draw("path", { class: "light", d: `M0 0L${polar(degrees - 45 / (length > r * 0.75 ? 1 : 2), base)}L${tip}Z` }),
      draw("path", { class: dark, d: `M0 0L${polar(degrees + 45 / (length > r * 0.75 ? 1 : 2), base)}L${tip}Z` }));
  };
  for (let i = 0; i < 8; i++) point(22.5 + i * 45, r * 0.56, r * 0.24, "dark");
  for (let i = 0; i < 4; i++) point(45 + i * 90, r * 0.72, r * 0.22, "green");
  for (let i = 0; i < 4; i++) point(i * 90, r * 0.94, r * 0.2, "red");
  parts.push(draw("circle", { r: r * 0.075, class: "hub" }), draw("circle", { r: r * 0.03, class: "dark" }));
  // Flor-de-lis no norte.
  parts.push(draw("path", {
    class: "lily", transform: `translate(0 ${-r * 0.94})`,
    d: "M0 0C-1 -4 -5 -6 -4 -11C-3 -15 -1 -17 0 -21C1 -17 3 -15 4 -11C5 -6 1 -4 0 0ZM-1.6 -4C-5 -3 -10 -6 -9.4 -10.4C-9 -13.4 -5.4 -13.4 -5.4 -10.6C-7.6 -11 -7 -7.4 -2.6 -6.4ZM1.6 -4C5 -3 10 -6 9.4 -10.4C9 -13.4 5.4 -13.4 5.4 -10.6C7.6 -11 7 -7.4 2.6 -6.4ZM-5 -3.4H5V-1.6H-5Z",
  }));
  for (const [letter, x, y] of [["L", r * 1.08, 5], ["S", 0, r * 1.18], ["O", -r * 1.08, 5]] as const) parts.push(draw("text", { x, y }, letter));
  const rose = group("rose", ...parts);
  rose.setAttribute("transform", `translate(${ROSE.x} ${ROSE.y})`);
  return rose;
}

function title(): SVGElement {
  const plaque = (w: number, h: number, c: number) =>
    `M${-w + c} ${-h}H${w - c}A${c} ${c} 0 0 0 ${w} ${-h + c}V${h - c}A${c} ${c} 0 0 0 ${w - c} ${h}H${-w + c}A${c} ${c} 0 0 0 ${-w} ${h - c}V${-h + c}A${c} ${c} 0 0 0 ${-w + c} ${-h}Z`;
  /** Voluta com que termina cada lado do filete. */
  const flourish = (side: number) =>
    `M${side * 8} 13C${side * 24} 6 ${side * 34} 20 ${side * 50} 13C${side * 58} 9 ${side * 62} 15 ${side * 56} 17C${side * 52} 18 ${side * 51} 14 ${side * 54} 14`;
  const cartouche = group("cartouche",
    draw("path", { class: "sheet", d: plaque(97, 40, 11) }), draw("path", { d: plaque(92, 35, 9) }), draw("path", { class: "hair", d: plaque(89, 32, 8) }),
    draw("text", { class: "heading", y: -7 }, "Mapa-múndi"),
    draw("text", { class: "subtitle", y: 5 }, "dos impérios e seus domínios"),
    draw("path", { d: flourish(1) + flourish(-1) }), draw("path", { class: "gem", d: "M0 9L4 13L0 17L-4 13Z" }),
    draw("text", { class: "imprint", y: 27 }, "United Gamers"),
  );
  cartouche.setAttribute("transform", `translate(${TITLE.x} ${TITLE.y})`);
  return cartouche;
}

/** Moldura com a escala de graus em trechos claros e escuros. */
function neatline(): SVGElement {
  const xs = [0, ...chart.meridians.map(([, x]) => x), W];
  const ys = [0, ...chart.parallels.map(([, y]) => y), H];
  const halves = (list: number[]) => list.flatMap((v, i) => (i ? [(list[i - 1] + v) / 2, v] : [v]));
  const bars = (list: number[], bar: (from: number, to: number) => string) =>
    halves(list).slice(1).map((v, i) => (i % 2 ? "" : bar(halves(list)[i], v))).join("");
  const degrees = (value: number, positive: string, negative: string) => `${Math.abs(value)}°${value > 0 ? positive : value < 0 ? negative : ""}`;
  return group("neatline",
    draw("path", { class: "mat", "fill-rule": "evenodd", d: `M${-MARGIN} ${-MARGIN}H${W + MARGIN}V${H + MARGIN}H${-MARGIN}ZM0 0V${H}H${W}V0Z` }),
    draw("rect", { width: W, height: H }), draw("rect", { x: -5, y: -5, width: W + 10, height: H + 10 }),
    draw("rect", { class: "heavy", x: -18, y: -18, width: W + 36, height: H + 36 }), draw("rect", { x: -21, y: -21, width: W + 42, height: H + 42 }),
    draw("path", { class: "bars", d: bars(xs, (a, b) => `M${a} -5H${b}V0H${a}ZM${a} ${H}H${b}V${H + 5}H${a}Z`) + bars(ys, (a, b) => `M-5 ${a}H0V${b}H-5ZM${W} ${a}H${W + 5}V${b}H${W}Z`) }),
    ...chart.meridians.flatMap(([lon, x]) => [-8, H + 14].map((y) => draw("text", { x, y }, degrees(lon > 180 ? lon - 360 : lon, "L", "O")))),
    ...chart.parallels.flatMap(([lat, y]) => [[-9, -90], [W + 9, 90]].map(([x, turn]) => draw("text", { transform: `translate(${x} ${y}) rotate(${turn})`, y: 2 }, degrees(lat, "N", "S")))),
  );
}

/** O papel escurecido nas bordas e as marcas de dobra. */
function age(): SVGElement {
  const [x, y, width, height] = VIEW;
  return group("age",
    ...[0.25, 0.5, 0.75].map((t) => draw("rect", { x: x + width * t - 9, y, width: 18, height, fill: "url(#chart-fold)" })),
    draw("rect", { width: 18, height: width, fill: "url(#chart-fold)", transform: `translate(${x} ${y + height / 2 + 9}) rotate(-90)` }),
    draw("rect", { x, y, width, height, fill: "url(#chart-age)" }),
  );
}

export interface ChartArt { under: SVGElement[]; relief: SVGElement; over: SVGElement[] }

/** `under` fica sob os setores, `relief`, entre eles e os nomes, e `over`, por cima de tudo. */
export function createChartArt(): ChartArt {
  const [x, y, width, height] = VIEW;
  const sea = group("sea", draw("rect", { x, y, width, height }), waterLines(), graticule(), rhumbs(), seaNames());
  sea.setAttribute("clip-path", "url(#chart-sea)");
  return { under: [definitions(), sea], relief: mountains(), over: [title(), compassRose(), neatline(), age()] };
}
