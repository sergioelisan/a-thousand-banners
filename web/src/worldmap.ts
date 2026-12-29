// O mapa-múndi da Conquista do Mundo: os setores, a vez do jogador e o que as outras civilizações fizeram.
// O desenho vem de `worldmap.json` (packaging/worldmap.mjs); donos, vizinhos e regras, da simulação.

import { h, type button } from "./dom";
import type { Game } from "./game";
import { hint } from "./touch";
import type { ByteRgb, Campaign, CampaignEvent, Sector } from "./types";
import { createChartArt, draw, VIEW, type ChartArt } from "./worldchart";
import drawing from "./worldmap.json";

const shapes = drawing.sectors as unknown as Record<string, { at: [number, number]; path: string }>;
const landBorders = new Set(drawing.borders);
/** Papel do mapa, para clarear as cores. */
const PAPER: ByteRgb = [236, 220, 184];
const INK: ByteRgb = [60, 38, 20];
/** Setores sem dono ficam no papel, riscados: a aquarela é só dos impérios. */
const FREE = "rgb(214 196 154)";

const mix = (a: ByteRgb, b: ByteRgb, t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(" ")})`;

/** Rotas marítimas entre setores que não se tocam em terra. A do Pacífico sai por um lado do mapa e volta pelo outro. */
function seaRoutes(sectors: Sector[]): string {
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

type Act = (label: string, action: () => unknown, options?: Parameters<typeof button>[2]) => HTMLButtonElement;

export function createWorldMap(game: Game, act: Act) {
  /** Até onde o mapa foi rolado, nas telas em que ele não cabe inteiro, e a campanha a que isso se refere. */
  let scroll = { nation: "", left: 0, top: 0 };
  /** Os enfeites da carta, que não mudam: são os mesmos elementos a cada vez que o mapa é refeito. */
  let art: ChartArt | null = null;

  const nameOf = (nation: string) => game.nation(nation)?.name ?? nation;
  const colorOf = (nation: string): ByteRgb => game.nation(nation)?.primaryColorRgb ?? PAPER;
  /** A faixa de aquarela carregada junto da fronteira; nas cores muito claras, mais escura que elas. */
  const washOf = (nation: string) => {
    const color = colorOf(nation);
    return Math.min(...color) > 200 ? mix(color, INK, 0.45) : mix(color, PAPER, 0.05);
  };
  /** Quem um invasor enfrenta ali. */
  const holder = (s: Sector) => (s.owner ? nameOf(s.owner) : s.people ?? "Ninguém");

  function chart(c: Campaign): HTMLElement {
    const svg = draw("svg", { viewBox: VIEW.join(" "), role: "group", "aria-label": "Mapa-múndi" });
    art ??= createChartArt();
    svg.append(...art.under, draw("path", { class: "routes", d: seaRoutes(c.sectors) }));
    const chosen = game.sector;
    const drawn = c.sectors.map((s) => {
      const state = s.owner === c.nation ? "mine" : s.invadable ? "invadable" : s.owner ? "taken" : "free";
      const shape = draw("path", {
        d: shapes[s.id].path, class: `sector ${state}${c.threat?.sector === s.id ? " threatened" : ""}${chosen === s.id ? " chosen" : ""}`,
        fill: s.owner ? mix(colorOf(s.owner), PAPER, 0.42) : "url(#chart-free)",
      });
      shape.append(draw("title", {}, `${s.name}: ${s.owner ? nameOf(s.owner) : `sem dono (${s.people})`}`));
      shape.addEventListener("click", () => {
        game.playSound("click");
        game.chooseSector(chosen === s.id ? null : s.id);
      });
      // O traço é cortado pelo próprio contorno: só a metade de dentro aparece.
      const wash = s.owner && draw("path", { d: shapes[s.id].path, class: "wash", stroke: washOf(s.owner), "clip-path": `url(#sector-${s.id})` });
      return { shape, state, wash };
    });
    // As fronteiras em destaque ficam por cima das vizinhas.
    const layer = ({ state, shape }: (typeof drawn)[number]) =>
      shape.classList.contains("chosen") ? 4 : shape.classList.contains("threatened") ? 3 : ["free", "taken", "mine", "invadable"].indexOf(state) / 2;
    const outlines = draw("defs", {});
    for (const s of c.sectors) {
      const clip = draw("clipPath", { id: `sector-${s.id}` });
      clip.append(draw("path", { d: shapes[s.id].path }));
      outlines.append(clip);
    }
    svg.append(outlines, ...drawn.sort((a, b) => layer(a) - layer(b)).flatMap((d) => (d.wash ? [d.shape, d.wash] : [d.shape])), art.relief);
    for (const s of c.sectors) {
      const [x, y] = shapes[s.id].at;
      const words = s.name.replace(" e ", " e\u00a0").split(" ");
      const label = draw("text", { class: "name", x, y: y + 3 - (words.length - 1) * 4.5 });
      words.forEach((word, i) => label.append(draw("tspan", { x, dy: i ? 9 : 0 }, word)));
      svg.append(label);
    }
    svg.append(...art.over);
    const frame = h("div.chart", { tabIndex: -1 });
    frame.append(svg);
    if (scroll.nation !== c.nation) scroll = { nation: c.nation, left: -1, top: 0 };
    // Só depois de entrar na página o quadro tem tamanho; na primeira vez, ele se abre no setor de origem.
    queueMicrotask(() => {
      const home = shapes[c.sectors.find((s) => s.home === c.nation)?.id ?? ""]?.at;
      if (scroll.left < 0 && home) {
        const scale = svg.clientWidth / VIEW[2];
        scroll.left = Math.max(0, (home[0] - VIEW[0]) * scale - frame.clientWidth / 2);
        scroll.top = Math.max(0, (home[1] - VIEW[1]) * scale - frame.clientHeight / 2);
      }
      frame.scrollTo(scroll.left, scroll.top);
      frame.addEventListener("scroll", () => Object.assign(scroll, { left: frame.scrollLeft, top: frame.scrollTop }));
    });
    return frame;
  }

  /** O setor escolhido e o que se pode fazer com ele. */
  function details(c: Campaign, s: Sector): HTMLElement {
    const mine = s.owner === c.nation;
    const reason = mine ? "Este setor é seu." : c.lost ? "" : c.threat ? "Responda antes ao ataque ao seu território."
      : "Longe demais: só se invade um setor vizinho a um dos seus, por terra ou pelas rotas tracejadas.";
    return h("section.sector-card", {},
      h("h2", {}, s.name),
      h("dl", {},
        h("dt", {}, s.owner ? "Domínio" : "Sem dono"),
        h("dd", {}, s.owner ? (mine ? "Seu império" : nameOf(s.owner)) : `${s.people}, sob ${s.leader}`),
        h("dt", {}, "Terreno"), h("dd", {}, s.map),
        h("dt", {}, mine ? "Rende" : "Renderia"), h("dd", {}, s.bonus)),
      s.invadable ? act("Invadir", () => game.invade(s.id), { primary: true }) : reason && h("p.note", {}, reason),
      act("Voltar à lista", () => game.chooseSector(null)),
    );
  }

  function orders(c: Campaign): HTMLElement {
    const targets = c.sectors.filter((s) => s.invadable).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    return h("section", {},
      h("h2", {}, "Sua vez"),
      h("p.note", {}, hint("Escolha um setor vizinho para invadir. Clique nele no mapa ou na lista.")),
      h("div.targets", {}, ...targets.map((s) => {
        const element = act(s.name, () => game.chooseSector(s.id), { note: holder(s) });
        element.style.setProperty("--nation", s.owner ? `rgb(${colorOf(s.owner).join(" ")})` : FREE);
        return element;
      })),
      act("Passar a vez", () => game.passTurn(), { note: "Sem invadir ninguém" }),
    );
  }

  function threat(c: Campaign, { attacker, sector, holds }: NonNullable<Campaign["threat"]>): HTMLElement {
    const name = c.sectors.find((s) => s.id === sector)?.name;
    return h("section.threat", {},
      h("h2", {}, "Seu território está sob ataque!"),
      h("p", {}, "Setor: ", h("strong", {}, name ?? sector), ". Invasor: ", h("strong", {}, nameOf(attacker)), "."),
      act("Defender em batalha", () => game.defend(), { primary: true, note: "Vença a partida para manter o setor" }),
      act("Deixar com a guarnição", () => game.trustGarrison(), { note: `${holds}% de chance de resistir` }),
    );
  }

  function ending(c: Campaign): HTMLElement | null {
    if (c.lost) {
      return h("section.threat", {},
        h("h2", {}, "Campanha perdida"),
        h("p", {}, c.owned ? `${nameOf(c.winner!)} chegou primeiro a ${c.goal} setores.` : `Seu último setor caiu diante de ${nameOf(c.winner!)}.`),
        act("Começar outra campanha", () => game.openWorldMap(), { primary: true }));
    }
    if (c.winner === null) return null;
    return h("section", {},
      h("h2", {}, "O mundo é seu!"),
      h("p.note", {}, c.owned === c.sectors.length ? "Todos os setores do mapa são do seu império."
        : "Você venceu a campanha. Se quiser, siga até tomar todos os setores."));
  }

  function chronicle(c: Campaign): HTMLElement | null {
    // Ataques que falham longe do jogador não mudam nada no mapa.
    const events = c.events.filter((e) => e.won || e.attacker === c.nation || e.defender === c.nation);
    if (!events.length) return null;
    const tell = ({ attacker, defender, won, fell }: CampaignEvent) =>
      (!won ? `resistiu ao ataque de ${nameOf(attacker)}` : defender ? `passou de ${nameOf(defender)} para ${nameOf(attacker)}` : `caiu diante de ${nameOf(attacker)}`) +
      (fell ? `. Fim do império: ${nameOf(defender!)}.` : "");
    return h("section", {},
      h("h2", {}, "O último turno"),
      h("ul.chronicle", {}, ...events.map((e) => {
        const line = h("li", {}, h("strong", {}, c.sectors.find((s) => s.id === e.sector)?.name ?? e.sector), ` ${tell(e)}`);
        if (e.attacker === c.nation || e.defender === c.nation) line.classList.add("mine");
        return line;
      })),
    );
  }

  function empires(c: Campaign): HTMLElement {
    const counts = new Map<string, number>();
    for (const { owner } of c.sectors) if (owner) counts.set(owner, (counts.get(owner) ?? 0) + 1);
    const free = c.sectors.filter((s) => !s.owner).length;
    return h("section", {},
      h("h2", {}, "Impérios"),
      h("ol.empires", {}, ...[...counts].sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), "pt-BR")).map(([nation, count]) => {
        const line = h("li", {}, h("i"), h("span", {}, nameOf(nation)), h("b", {}, String(count)));
        line.querySelector("i")!.style.background = `rgb(${colorOf(nation).join(" ")})`;
        if (nation === c.nation) line.classList.add("mine");
        return line;
      })),
      free > 0 && h("p.note", {}, `${free} ${free === 1 ? "setor sem dono" : "setores sem dono"}`),
    );
  }

  function reinforcements({ bonuses: { resources: r, infantry, cavalry, citizens } }: Campaign): HTMLElement {
    const parts = [[r.food, "de alimento"], [r.wood, "de madeira"], [r.metal, "de ferro"], [r.wealth, "de riqueza"],
      [infantry, "de infantaria"], [cavalry, "de cavalaria"], [citizens, citizens === 1 ? "cidadão" : "cidadãos"]] as const;
    return h("p.note", {}, `Seus setores dão, no começo de cada partida: ${parts.filter(([n]) => n > 0).map(([n, what]) => `${n} ${what}`).join(", ") || "nada"}.`);
  }

  return (): HTMLElement => {
    const c = game.campaign!;
    const chosen = c.sectors.find((s) => s.id === game.sector);
    return h("div.campaign", {},
      h("header", {},
        h("h1", {}, nameOf(c.nation)),
        h("p", {}, `Turno ${c.turn}. ${c.owned} de ${c.goal} setores para vencer.`),
        act("Menu principal", () => game.setMode("menu"), { hotkey: "Esc" }),
      ),
      chart(c),
      h("aside.paper", {},
        ending(c),
        c.threat && threat(c, c.threat),
        chosen ? details(c, chosen) : !c.threat && !c.lost && orders(c),
        chronicle(c),
        empires(c),
        reinforcements(c),
      ),
    );
  };
}
