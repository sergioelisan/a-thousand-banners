// A biblioteca de jogos salvos, no menu principal e na pausa.

import { button, h } from "./dom";
import type { Game } from "./game";
import { MAX_NAME, playTime, savedWhen, type SaveInfo } from "./saves";
import { touchScreen } from "./touch";

/** O que o jogador está fazendo com um dos jogos salvos: um por vez. */
type Doing = { id: string } & (
  | { kind: "rename"; text: string }
  | { kind: "delete" }
  /** `risk` diz o que se perde ao carregar. */
  | { kind: "load"; risk: string }
);

/** Junta os itens; a linha só quebra entre um e outro. */
const inline = (items: (string | false | null | undefined)[]) =>
  items.filter((item) => typeof item === "string" && item).map((item) => String(item).replaceAll(" ", "\u00a0")).join(" · ");

export function createSavesPage(game: Game) {
  let doing: Doing | null = null;

  const act = (label: string, action: () => unknown, options: Parameters<typeof button>[2] = {}) => button(label, () => {
    game.playSound("click");
    void action();
  }, options);
  const turn = (next: Doing | null) => {
    doing = next;
    game.uiVersion++;
  };

  async function load(save: SaveInfo): Promise<void> {
    const risk = await game.loadRisk(save);
    if (risk) return turn({ id: save.id, kind: "load", risk });
    doing = null;
    await game.load(save.id);
  }

  function rename(save: SaveInfo, state: Extract<Doing, { kind: "rename" }>): HTMLElement {
    const confirm = () => {
      turn(null);
      void game.renameSave(save.id, state.text);
    };
    const input = h("input", {
      value: state.text, maxLength: MAX_NAME, spellcheck: false, ariaLabel: "Nome do jogo salvo", enterKeyHint: "done",
      oninput: () => void (state.text = input.value),
      onkeydown: (e) => {
        if (e.key === "Enter") confirm();
        else if (e.key === "Escape") turn(null);
        else return;
        e.preventDefault();
        e.stopPropagation();
      },
    });
    // O menu devolve o foco ao botão clicado logo depois de se redesenhar.
    requestAnimationFrame(() => {
      if (document.activeElement === input) return;
      input.focus();
      input.select();
    });
    return h("div.ask", {}, input, h("div.buttons", {}, act("Cancelar", () => turn(null)), act("Guardar nome", confirm, { primary: true })));
  }

  const ask = (text: string, label: string, action: () => unknown) =>
    h("div.ask", {}, h("p", {}, text), h("div.buttons", {}, act("Cancelar", () => turn(null)), act(label, action, { primary: true })));

  function row(save: SaveInfo): HTMLElement {
    const broken = game.brokenSaves.has(save.id);
    const state = doing?.id === save.id ? doing : null;
    const { rivals } = save;
    const facts = [
      game.nation(save.nation)?.name, game.data.ages[save.age]?.name, `${playTime(save.tick)} de jogo`,
    ];
    const against = rivals.length === 1 ? `rival: ${rivals[0]}` : `contra ${rivals.length} impérios`;
    const size = game.data.mapSizes.find((s) => s.tiles === save.map?.side)?.label.toLowerCase();
    const place = [
      game.savePlace(save), size && !save.campaign && save.map?.kind !== "World" && `mapa ${size}`, against,
      save.campaign && `turno ${save.campaign.turn} da campanha`,
    ];
    return h("li", {},
      save.picture ? h("img", { src: save.picture, alt: "" }) : h("div.blank", {}, broken ? "?" : (game.nation(save.nation)?.name[0] ?? "?")),
      h("div.details", {},
        h("h2", {}, save.name),
        !broken && h("p", {}, inline(facts)),
        !broken && h("p", {}, inline(place)),
        broken && h("p.broken", {}, "Não abre nesta versão: foi salvo em outra versão do jogo, ou o arquivo está danificado."),
        h("p.when", {}, save.savedAt ? `Salvo ${savedWhen(save.savedAt).replace(/^(?=\d)/, "em ")}` : "Salvo numa versão anterior",
          game.mode === "paused" && save.id === game.saveSlot && h("strong", {}, " · esta partida")),
      ),
      state?.kind === "rename" ? rename(save, state)
        : state?.kind === "delete" ? ask(`Apagar “${save.name}”? Não dá para desfazer.`, "Apagar", () => {
          turn(null);
          return game.deleteSave(save.id);
        })
        : state?.kind === "load" ? ask(state.risk, "Carregar mesmo assim", () => {
          doing = null;
          return game.load(save.id);
        })
        : h("div.buttons", {},
          act("Apagar", () => turn({ id: save.id, kind: "delete" })),
          !broken && act("Renomear", () => turn({ id: save.id, kind: "rename", text: save.name })),
          !broken && act("Carregar", () => load(save), { primary: true })),
    );
  }

  return {
    /** Esquece a pergunta ou o nome em edição; `false` se não havia nada. */
    reset(): boolean {
      const open = doing !== null;
      doing = null;
      return open;
    },
    render(): HTMLElement {
      const { saves } = game;
      const canSave = game.mode === "paused" && !game.lesson && !game.watching;
      return h("div.card.paper.saves", {},
        h("header", {}, h("h1", {}, "Jogos Salvos")),
        saves.length
          ? h("ul", {}, ...saves.map(row))
          : h("p.note.empty", {}, `Nenhum jogo salvo ainda. Durante a partida, ${touchScreen ? "abra o Menu e toque em Salvar partida" : "aperte F5 ou clique em Salvar"}, e ela aparece aqui.`),
        h("footer", {},
          act("Voltar", () => game.openPage("main"), { hotkey: "Esc" }),
          canSave && act("Salvar num jogo novo", () => game.save(true))),
      );
    },
  };
}
