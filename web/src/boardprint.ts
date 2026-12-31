// A carta do século XIX impressa no tabuleiro: os enfeites de `worldchart.ts`, os setores nas cores dos donos e os nomes,
// pintados em telas que `board.ts` usa como textura.

import { createChartArt, draw, MARGIN, VIEW } from "./worldchart";
import drawing from "./worldmap.json";

export const shapes = drawing.sectors as unknown as Record<string, { at: [number, number]; path: string }>;
/** Tamanho da carta com a moldura, nas unidades do desenho. */
export const [WIDE, HIGH] = [VIEW[2], VIEW[3]];

type Op = (g: CanvasRenderingContext2D) => void;

/** Lê um desenho SVG que está na página e devolve as pinceladas dele: assim o estilo vale também na tela. */
function strokesOf(root: SVGElement): Op[] {
  const ops: Op[] = [];
  const paint = (value: string) => (value === "none" || value.startsWith("url") ? null : value);
  function visit(element: Element, opacity: number): void {
    if (!(element instanceof SVGElement) || element instanceof SVGDefsElement) return;
    // Uma cópia: o estilo calculado se apaga quando o desenho sai da página.
    const { opacity: own, fill: inside, stroke: line, strokeWidth, strokeLinejoin, strokeDasharray, fontStyle, fontWeight, fontSize, fontFamily, letterSpacing, fillRule } = getComputedStyle(element);
    const alpha = opacity * Number(own);
    const [fill, stroke] = [paint(inside), paint(line)];
    if (element instanceof SVGGElement || (element instanceof SVGTextElement && element.children.length)) {
      for (const child of element.children) visit(child, alpha);
      return;
    }
    if (!(element instanceof SVGGraphicsElement) || (!fill && !stroke)) return;
    const matrix = element.getCTM()!;
    const pen = (g: CanvasRenderingContext2D) => {
      g.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      g.globalAlpha = alpha;
      g.lineWidth = parseFloat(strokeWidth);
      g.lineJoin = strokeLinejoin as CanvasLineJoin;
      g.setLineDash(strokeDasharray === "none" ? [] : strokeDasharray.split(",").map(parseFloat));
      if (fill) g.fillStyle = fill;
      if (stroke) g.strokeStyle = stroke;
    };
    if (element instanceof SVGTextContentElement) {
      const text = element.textContent ?? "";
      const { x, y } = element.getStartPositionOfChar(0);
      ops.push((g) => {
        pen(g);
        g.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
        if ("letterSpacing" in g) g.letterSpacing = letterSpacing === "normal" ? "0px" : letterSpacing;
        g.fillText(text, x, y);
      });
      return;
    }
    let path: Path2D;
    if (element instanceof SVGPathElement) path = new Path2D(element.getAttribute("d")!);
    else {
      path = new Path2D();
      const { x, y, width, height } = (element as SVGGraphicsElement).getBBox();
      if (element instanceof SVGCircleElement) path.arc(x + width / 2, y + height / 2, width / 2, 0, Math.PI * 2);
      else path.rect(x, y, width, height);
    }
    const rule = fillRule as CanvasFillRule;
    ops.push((g) => {
      pen(g);
      if (fill) g.fill(path, rule);
      if (stroke) g.stroke(path);
    });
  }
  visit(root, 1);
  return ops;
}

/** As pinceladas dos enfeites: as de baixo dos setores, com as rotas marítimas, e as de cima. */
async function chartStrokes(routes: string): Promise<{ under: Op[]; over: Op[] }> {
  // Sem as letras prontas, os nomes sairiam em outra fonte.
  await Promise.allSettled(["700 10px", "900 10px", "italic 400 10px"].map((font) => document.fonts.load(`${font} "Playfair Display SC"`)));
  const svg = draw("svg", { viewBox: VIEW.join(" "), width: WIDE, height: HIGH });
  const frame = document.createElement("div");
  frame.className = "chart printing";
  frame.append(svg);
  document.body.append(frame);
  const art = createChartArt();
  svg.append(...art.under, draw("path", { class: "routes", d: routes }), ...art.over);
  const strokes = (list: Element[]) => list.flatMap((e) => strokesOf(e as SVGElement));
  const all = [...svg.children];
  const result = { under: strokes(all.slice(0, art.under.length + 1)), over: strokes(all.slice(art.under.length + 1)) };
  frame.remove();
  return result;
}

export interface Print {
  /** Pinta a carta inteira em `canvas`: `fill` e `wash` são as cores de cada setor, e `fill` nulo o deixa riscado, sem dono. */
  paint(canvas: HTMLCanvasElement, colors: Map<string, { fill: string; wash: string } | null>): void;
}

export async function createPrint(routes: string): Promise<Print> {
  const { under, over } = await chartStrokes(routes);
  const land = new Map(Object.entries(shapes).map(([id, { path }]) => [id, new Path2D(path)]));
  const hatch = document.createElement("canvas");
  hatch.width = hatch.height = 12;
  const lines = hatch.getContext("2d")!;
  lines.fillStyle = "#efe3c3";
  lines.fillRect(0, 0, 12, 12);
  lines.strokeStyle = "rgb(138 111 74 / 0.5)";
  lines.lineWidth = 1.6;
  lines.beginPath();
  for (const x of [-12, 0, 12]) lines.moveTo(x - 2, 14), lines.lineTo(x + 14, -2);
  lines.stroke();

  return {
    paint(canvas, colors) {
      const g = canvas.getContext("2d")!;
      const scale = canvas.width / WIDE;
      const run = (ops: Op[]) => {
        for (const op of ops) {
          g.save();
          op(g);
          g.restore();
        }
      };
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.save();
      g.beginPath();
      g.rect(MARGIN, MARGIN, drawing.width, drawing.height);
      g.clip();
      run(under);
      g.translate(MARGIN, MARGIN);
      const free = g.createPattern(hatch, "repeat")!;
      free.setTransform(new DOMMatrix().scale(0.3));
      g.lineJoin = "round";
      for (const [id, path] of land) {
        const color = colors.get(id);
        g.fillStyle = color?.fill ?? free;
        g.fill(path);
        if (color) {
          // Aguada carregada junto da fronteira: só a metade de dentro do traço aparece.
          g.save();
          g.clip(path);
          g.globalAlpha = 0.6;
          g.strokeStyle = color.wash;
          g.lineWidth = 7;
          g.stroke(path);
          g.restore();
        }
        g.strokeStyle = "#4a3019";
        g.lineWidth = 1;
        g.stroke(path);
      }
      g.restore();
      run(over);
      // O papel escurecido nas bordas.
      const age = g.createRadialGradient(WIDE / 2, HIGH / 2, WIDE * 0.3, WIDE / 2, HIGH / 2, WIDE * 0.62);
      age.addColorStop(0, "rgb(91 51 12 / 0)");
      age.addColorStop(1, "rgb(91 51 12 / 0.3)");
      g.fillStyle = age;
      g.fillRect(0, 0, WIDE, HIGH);
    },
  };
}

/** Colunas da folha de nomes e tamanho de cada etiqueta, em unidades do desenho. */
export const LABELS = { columns: 4, wide: 64, high: 31 };

/** O nome de um setor nas linhas em que é impresso. */
export const linesOf = (name: string) => name.replace(" e ", " e\u00a0").replace(" dos ", " dos\u00a0").split(" ");

/** Todos os nomes numa folha só, um por etiqueta, na ordem de `names`. */
export function printNames(names: string[], width: number): HTMLCanvasElement {
  const { columns, wide, high } = LABELS;
  const canvas = document.createElement("canvas");
  const scale = width / (columns * wide);
  canvas.width = width;
  canvas.height = Math.ceil(Math.ceil(names.length / columns) * high * scale);
  const g = canvas.getContext("2d")!;
  g.scale(scale, scale);
  g.font = '700 8.6px "Playfair Display SC", Georgia, serif';
  g.textAlign = "center";
  g.lineJoin = "round";
  names.forEach((name, i) => {
    const words = linesOf(name);
    const [x, y] = [((i % columns) + 0.5) * wide, (Math.floor(i / columns) + 0.5) * high];
    words.forEach((word, k) => {
      const line = y + 3 + (k - (words.length - 1) / 2) * 9;
      g.strokeStyle = "rgb(248 238 214 / 0.85)";
      g.lineWidth = 2.2;
      g.strokeText(word, x, line);
      g.fillStyle = "#2a170b";
      g.fillText(word, x, line);
    });
  });
  return canvas;
}
