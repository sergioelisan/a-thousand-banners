// O jornal do Mapa-múndi: a folha impressa que conta o último turno, com uma gravura do setor da manchete.
// Os textos vêm de `gazette.ts`.

import { h, type button } from "./dom";
import type { Game } from "./game";
import { captionOf, editionOf, type Edition, type Story } from "./gazette";
import type { Campaign } from "./types";
import { draw } from "./worldchart";
import drawing from "./worldmap.json";

const NAME = "O Arauto dos Impérios";
const shapes = drawing.sectors as unknown as Record<string, { at: [number, number]; path: string }>;
/** Tamanho do trecho de mapa da gravura, nas unidades do desenho. */
const [WIDE, HIGH] = [250, 165];

/** O setor da manchete e os vizinhos, só em tinta preta: o mar em linhas, a terra em papel e o setor riscado. */
function engraving(c: Campaign, sector: string): SVGElement {
  const [cx, cy] = shapes[sector].at;
  const x = Math.min(Math.max(cx - WIDE / 2, 0), drawing.width - WIDE);
  const y = Math.min(Math.max(cy - HIGH / 2, 0), drawing.height - HIGH);
  const svg = draw("svg", { viewBox: `${x} ${y} ${WIDE} ${HIGH}`, "aria-hidden": "true" });
  const defs = draw("defs", {});
  defs.innerHTML = `
    <pattern id="news-sea" width="4" height="1.9" patternUnits="userSpaceOnUse"><path d="M0 1H4" stroke="#1d1813" stroke-width="0.35"/></pattern>
    <pattern id="news-war" width="2.3" height="2.3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M0 1.1H2.3M1.1 0V2.3" stroke="#1d1813" stroke-width="0.55"/>
    </pattern>`;
  const land = c.sectors.map((s) => shapes[s.id].path).join("");
  svg.append(defs, draw("rect", { x, y, width: WIDE, height: HIGH, fill: "url(#news-sea)" }),
    draw("path", { d: land, class: "land" }), draw("path", { d: shapes[sector].path, class: "war" }));
  for (const { id, name } of c.sectors) {
    const [nx, ny] = shapes[id].at;
    if (id !== sector && (nx < x + 26 || nx > x + WIDE - 26 || ny < y + 14 || ny > y + HIGH - 14)) continue;
    const words = name.replace(" e ", " e\u00a0").split(" ");
    const label = draw("text", { class: id === sector ? "here" : "", y: ny + 3 - (words.length - 1) * 4.5 });
    words.forEach((word, i) => label.append(draw("tspan", { x: nx, dy: i ? 9 : 0 }, word)));
    svg.append(label);
  }
  return svg;
}

export function createNewspaper(game: Game, act: (label: string, action: () => unknown, options?: Parameters<typeof button>[2]) => HTMLButtonElement) {
  const editionFor = (c: Campaign) => editionOf(c, (nation) => game.nation(nation)?.name ?? nation);

  const story = ({ kicker, headline, deck, text }: Story) =>
    h("article", {}, h("small", {}, kicker), h("h3", {}, headline), h("p.deck", {}, deck), h("p", {}, text));

  function front(c: Campaign, { number, lead, stories, telegrams, repelled, advert }: Edition): HTMLElement {
    const sector = c.sectors.find((s) => s.id === lead.sector);
    const picture = sector && h("figure", {}, h("figcaption", {}, captionOf(sector)));
    picture?.prepend(engraving(c, sector!.id));
    return h("div.sheet-front", {},
      h("header", {},
        h("h1", {}, NAME),
        h("p", {}, h("span", {}, `Nº ${number}`), h("span", {}, "Notícias de todas as frentes, pelo telégrafo"), h("span", {}, "Preço: 1 vintém")),
      ),
      h("article.lead", {},
        h("small", {}, lead.kicker), h("h2", {}, lead.headline), h("p.deck", {}, lead.deck),
      ),
      h("div.column", {}, picture, h("section.advert", {}, h("strong", {}, advert.title), h("p", {}, advert.text))),
      h("div.column", {},
        h("p.opening", {}, lead.text),
        h("section.telegrams", {},
          h("h3", {}, "Telegramas"),
          h("ul", {},
            ...telegrams.map((t) => h("li", {}, h("strong", {}, `${t.place}. `), t.text)),
            repelled > 0 && h("li", {}, h("strong", {}, "Outras frentes. "),
              repelled === 1 ? "Um ataque foi repelido, sem mudar o mapa." : `${repelled} ataques foram repelidos, sem mudar o mapa.`),
            !telegrams.length && !repelled && h("li", {}, "O telégrafo está em silêncio."),
          ),
        ),
      ),
      stories.length > 0 && h(stories.length % 2 ? "section.stories" : "section.stories.even", {}, ...stories.map(story)),
    );
  }

  return {
    /** O jornal aberto por cima do mapa; nulo se não há edição. */
    open(c: Campaign): HTMLElement | null {
      const edition = editionFor(c);
      if (!edition) return null;
      const close = act("Voltar ao mapa", () => game.readNewspaper(false), { primary: true, hotkey: "Esc" });
      const paper = h("div.newspaper", { tabIndex: -1 }, front(c, edition));
      paper.setAttribute("role", "dialog");
      paper.setAttribute("aria-label", `${NAME}, número ${edition.number}`);
      const desk = h("div.reading-desk", {}, paper, close);
      desk.addEventListener("click", (e) => e.target === desk && game.readNewspaper(false));
      // O menu devolve o foco ao botão de mesma posição, que agora está atrás do jornal.
      queueMicrotask(() => close.focus({ preventScroll: true }));
      return desk;
    },
    /** O jornal dobrado, no painel ao lado do mapa. */
    folded(c: Campaign): HTMLElement | null {
      const edition = editionFor(c);
      if (!edition) return null;
      const element = act(edition.lead.headline, () => game.readNewspaper(true), { note: "Ler o jornal" });
      element.classList.add("gazette");
      element.prepend(h("span.masthead", {}, NAME));
      return h("section", {}, element);
    },
  };
}
