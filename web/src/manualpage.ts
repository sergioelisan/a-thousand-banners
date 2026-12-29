// A tela do manual: o índice e um capítulo por vez, no menu principal e na pausa.

import { button, h } from "./dom";
import type { Game } from "./game";
import { iconUrl } from "./icons";
import { manual, type Block, type Chapter, type Entry } from "./manual";
import { touchScreen } from "./touch";

/** Capturas do próprio jogo. */
const IMAGES = import.meta.glob<string>("./manual/*.webp", { eager: true, import: "default", query: "?url" });
const imageUrl = (name: string) => IMAGES[`./manual/${name}.webp`];

const entry = ({ icon, image, name, meta, text }: Entry) =>
  h(image ? "li.pictured" : "li", {},
    h("img", { src: image ? imageUrl(image) : iconUrl(icon!), alt: "" }),
    h("div", {}, h("h3", {}, name), meta && h("small", {}, meta), h("p", {}, text)));

function render(block: Block): HTMLElement {
  if (typeof block === "string") return h("p", {}, block);
  if ("title" in block) return h("h2", {}, block.title);
  if ("tip" in block) return h("p.advice", {}, h("strong", {}, "Dica: "), block.tip);
  if ("list" in block) return h("ul", {}, ...block.list.map((item) => h("li", {}, item)));
  if ("steps" in block) return h("ol", {}, ...block.steps.map((item) => h("li", {}, item)));
  if ("entries" in block) return h("ul.entries", {}, ...block.entries.map(entry));
  if ("image" in block) return h("figure", {}, h("img", { src: imageUrl(block.image), alt: "" }), h("figcaption", {}, block.caption));
  const [head, ...rows] = block.table;
  return h("div.sheet", {}, h("table", {},
    h("thead", {}, h("tr", {}, ...head.map((cell) => h("th", {}, cell)))),
    h("tbody", {}, ...rows.map((row) => h("tr", {}, ...row.map((cell, i) => h(i ? "td" : "th", {}, cell)))))));
}

/** `leave` sai do manual para a tela de onde ele foi aberto. */
export function manualPage(game: Game, leave: () => void): HTMLElement {
  const chapters = manual(game.data, touchScreen);
  const at = chapters.findIndex((c) => c.id === game.manualChapter);
  const act = (label: string, action: () => void, options: Parameters<typeof button>[2] = {}) => button(label, () => {
    game.playSound("click");
    action();
  }, options);
  const open = (chapter: Chapter | undefined) => () => game.openManual(chapter?.id ?? null);
  if (at < 0) {
    return h("div.card.paper.manual.index", {},
      h("header", {}, h("h1", {}, "Manual"), h("p", {}, "Como o jogo funciona, assunto por assunto.")),
      h("nav", {}, ...chapters.map((c) => act(c.name, open(c), { icon: iconUrl(c.icon), note: c.summary }))),
      h("footer", {}, act("Voltar", leave, { hotkey: "Esc" })),
    );
  }
  const [previous, chapter, next] = [chapters[at - 1], chapters[at], chapters[at + 1]];
  return h("div.card.paper.manual", {},
    h("h1", {}, chapter.name),
    ...chapter.blocks.map(render),
    h("footer", {},
      Object.assign(act("‹", open(previous), { disabled: !previous }), { ariaLabel: previous ? `Anterior: ${previous.name}` : "Anterior" }),
      act("Índice", open(undefined), { hotkey: "Esc" }),
      Object.assign(act(next ? `${next.name} ›` : "Fim", open(next), { disabled: !next, primary: Boolean(next) }), { ariaLabel: next ? `Próximo: ${next.name}` : "Fim" }),
    ),
  );
}
