// O mapa-múndi da Conquista do Mundo: o tabuleiro em 3D (`board.ts`) e, embaixo dele, a HUD com as ordens das peças.
// Donos, vizinhos, peças e regras vêm da simulação.

import { createBoard, type BoardState } from "./board";
import { h, type button } from "./dom";
import type { Game } from "./game";
import { ofSector } from "./gazette";
import type { Keys } from "./input";
import { createNewspaper } from "./newspaper";
import { hint } from "./touch";
import type { ByteRgb, Campaign, Sector } from "./types";

type Act = (label: string, action: () => unknown, options?: Parameters<typeof button>[2]) => HTMLButtonElement;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const pieces = (n: number) => count(n, "peça", "peças");
const troops = (n: number) => `+${n} ${n === 1 ? "tropa" : "tropas"} de infantaria`;

export function createWorldMap(game: Game, act: Act, keys: Keys) {
  const newspaper = createNewspaper(game, act);
  const sectorOf = (id: string) => game.campaign!.sectors.find((s) => s.id === id)!;
  const nameOf = (nation: string) => game.nation(nation)?.name ?? nation;
  const colorOf = (nation: string): ByteRgb => game.nation(nation)?.primaryColorRgb ?? [214, 196, 154];
  const mine = (s: Sector) => s.owner === game.campaign!.nation;
  /** Quem um invasor enfrenta ali. */
  const holder = (s: Sector) => (s.owner ? nameOf(s.owner) : s.people ?? "Ninguém");
  /** "da Gália". */
  const originOf = (id: string) => ofSector(sectorOf(id));
  const myTurn = (c: Campaign) => !c.threat && !c.lost;

  const board = createBoard(game, keys, {
    canDrag: (id) => Boolean(game.campaign && myTurn(game.campaign) && mine(sectorOf(id)) && sectorOf(id).ready > 0),
    drop(from, to) {
      if (sectorOf(from).neighbors.includes(to)) game.planOrder(from, to);
      else game.showToast("As peças só vão a um setor vizinho, por terra ou pelas rotas tracejadas.");
    },
    pick(id) {
      if (!id) return void (game.sector && game.chooseSector(null));
      game.playSound("click");
      const c = game.campaign!;
      const from = game.sector && sectorOf(game.sector);
      const reachable = from && id !== from.id && myTurn(c) && mine(from) && from.ready > 0 && from.neighbors.includes(id);
      // Com peças a pôr no mapa, tocar num setor próprio o escolhe, em vez de marchar até ele.
      if (reachable && !(mine(sectorOf(id)) && c.reserve)) game.planOrder(from.id, id);
      else game.chooseSector(game.sector === id && !game.boardOrder ? null : id);
    },
  });

  function boardState(c: Campaign): BoardState {
    const { boardOrder: order } = game;
    const from = order ? sectorOf(order.from) : game.sector ? sectorOf(game.sector) : null;
    if (!from) return { chosen: null, targets: myTurn(c) ? c.sectors.filter((s) => s.invadable).map((s) => s.id) : [], marches: [], arrow: null };
    const near = !order && myTurn(c) && mine(from) && from.ready > 0 ? from.neighbors.map(sectorOf) : [];
    return {
      chosen: from.id,
      targets: order ? (mine(sectorOf(order.to)) ? [] : [order.to]) : near.filter((s) => !mine(s)).map((s) => s.id),
      marches: order ? (mine(sectorOf(order.to)) ? [order.to] : []) : near.filter(mine).map((s) => s.id),
      arrow: order && { from: order.from, to: order.to, attack: !mine(sectorOf(order.to)) },
    };
  }

  function stepper(value: number, most: number): HTMLElement {
    const by = (step: number) => act(step < 0 ? "−" : "+", () => game.resizeOrder(value + step), { disabled: value + step < 1 || value + step > most });
    return h("div.pieces-stepper", {}, by(-1), h("strong", {}, pieces(value)), by(1));
  }

  /** A ordem montada: de onde, para onde e com quantas peças. */
  function orderCard(c: Campaign, { from, to, pieces: chosen }: NonNullable<Game["boardOrder"]>): HTMLElement {
    const [origin, target] = [sectorOf(from), sectorOf(to)];
    const attack = !mine(target);
    const most = attack ? Math.min(origin.ready, c.maxAttack) : origin.ready;
    const extra = chosen - 1;
    const against = target.owner ? Math.min(target.pieces, c.maxAttack) - 1 : 0;
    return h("section.order", {},
      h("h2", {}, `${origin.name} → ${target.name}`),
      attack
        ? h("p", {}, `Contra ${holder(target)}, com ${pieces(target.pieces)} na defesa${against ? ` (${troops(against)} para eles)` : ""}. `,
          extra ? `Suas peças a mais dão ${troops(extra)} no começo da batalha.` : "Cada peça a mais dá uma tropa no começo da batalha.",
          " Se perder, você fica sem uma peça.")
        : h("p", {}, "As peças que marcham só agem de novo no próximo turno."),
      h("div.row", {},
        stepper(chosen, most),
        attack ? act("Atacar", () => game.invade(to, from, chosen), { primary: true }) : act("Marchar", () => game.marchPieces(), { primary: true }),
        act("Cancelar", () => game.chooseSector(from)),
        !attack && act(`Ver ${target.name}`, () => game.chooseSector(to))),
    );
  }

  /** O setor escolhido e o que se pode fazer com ele. */
  function details(c: Campaign, s: Sector): HTMLElement {
    const own = mine(s);
    const note = own
      ? !myTurn(c) ? null
        : s.ready > 0 ? hint("Clique num vizinho aceso ou arraste a peça até ele: vermelho ataca, dourado marcha.")
        : s.pieces === 1 ? "A única peça daqui é a guarnição, que não sai do setor."
        : "As peças daqui já agiram neste turno."
      : c.lost ? null
      : c.threat ? "Responda antes ao ataque ao seu território."
      : s.invadable ? null
      : s.neighbors.some((id) => mine(sectorOf(id))) ? "Nenhum vizinho seu tem peça pronta para atacar daqui. Ponha ou leve mais uma até a fronteira."
      : "Longe demais: só se ataca um setor vizinho a um dos seus, por terra ou pelas rotas tracejadas.";
    return h("section.sector-card", {},
      h("div.heading", {}, h("h2", {}, s.name), act("Fechar", () => game.chooseSector(null))),
      h("dl", {},
        h("dt", {}, s.owner ? "Domínio" : "Sem dono"),
        h("dd", {}, s.owner ? (own ? "Seu império" : nameOf(s.owner)) : `${s.people}, sob ${s.leader}`),
        h("dt", {}, "Peças"), h("dd", {}, own && myTurn(c) ? `${s.pieces}, ${s.ready ? count(s.ready, "pronta", "prontas") : "nenhuma pronta"} para agir` : String(s.pieces)),
        h("dt", {}, own ? "Rende" : "Renderia"), h("dd", {}, s.bonus),
        h("dt", {}, "Terreno"), h("dd", {}, s.map)),
      note && h("p.note", {}, note),
      h("div.row", {},
        own && myTurn(c) && c.reserve > 0 && act("Pôr uma peça aqui", () => game.placePiece(s.id), { primary: true, note: `${c.reserve} na reserva` }),
        ...s.origins.map((from) => act(`Atacar a partir ${originOf(from)}`, () => game.planOrder(from, s.id), { primary: true, note: count(sectorOf(from).ready, "peça pronta", "peças prontas") }))),
    );
  }

  function orders(c: Campaign): HTMLElement {
    const targets = c.sectors.filter((s) => s.invadable).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    return h("section", {},
      h("h2", {}, c.reserve ? `${c.reserve === 1 ? "Uma peça nova" : `${c.reserve} peças novas`} na reserva` : "Sua vez"),
      h("p", {}, hint(c.reserve
        ? "Clique num setor seu para pôr a peça nele. Ela serve de guarnição ou abre uma frente de ataque."
        : targets.length ? "Clique num setor seu e depois num vizinho, ou arraste a peça até ele. Cada peça age uma vez por turno."
        : "Nenhuma peça pode atacar agora. Leve peças até a fronteira ou encerre o turno.")),
      targets.length > 0 && h("div.targets", {}, h("span", {}, "Ao alcance:"), ...targets.map((s) => {
        const element = act(s.name, () => {
          board.focus(s.id);
          game.chooseSector(s.id);
        }, { note: `${holder(s)}, ${pieces(s.pieces)}` });
        element.style.setProperty("--nation", s.owner ? `rgb(${colorOf(s.owner).join(" ")})` : "rgb(214 196 154)");
        return element;
      })),
    );
  }

  function threat({ attacker, sector, from, pieces: sent, holds }: NonNullable<Campaign["threat"]>): HTMLElement {
    const s = sectorOf(sector);
    return h("section.threat", {},
      h("h2", {}, `${s.name} sob ataque!`),
      h("p", {}, h("strong", {}, nameOf(attacker)), ` ataca com ${pieces(sent)}${from ? `, a partir ${originOf(from)}` : ""}. Você tem ${pieces(s.pieces)} na defesa.`),
      h("div.row", {},
        act("Defender em batalha", () => game.defend(), { primary: true, note: "Vença a partida para manter o setor" }),
        act("Deixar com a guarnição", () => game.trustGarrison(), { note: `${holds}% de chance de resistir` })),
    );
  }

  function ending(c: Campaign): HTMLElement | null {
    if (c.lost) {
      return h("section.threat", {},
        h("h2", {}, "Campanha perdida"),
        h("p", {}, c.owned ? `${nameOf(c.winner!)} chegou primeiro a ${c.goal} setores.` : `Seu último setor caiu diante de ${nameOf(c.winner!)}.`),
        h("div.row", {}, act("Começar outra campanha", () => game.openWorldMap(), { primary: true })));
    }
    if (c.winner === null) return null;
    return h("section", {},
      h("h2", {}, "O mundo é seu!"),
      h("p.note", {}, c.owned === c.sectors.length ? "Todos os setores do mapa são do seu império."
        : "Você venceu a campanha. Se quiser, siga até tomar todos os setores."));
  }

  function empires(c: Campaign): HTMLElement {
    const sums = new Map<string, [number, number]>();
    for (const { owner, pieces: n } of c.sectors) if (owner) {
      const [sectors, total] = sums.get(owner) ?? [0, 0];
      sums.set(owner, [sectors + 1, total + n]);
    }
    const free = c.sectors.filter((s) => !s.owner).length;
    const { resources: r, infantry, cavalry, citizens } = c.bonuses;
    const parts = [[r.food, "de alimento"], [r.wood, "de madeira"], [r.metal, "de ferro"], [r.wealth, "de riqueza"],
      [infantry, "de infantaria"], [cavalry, "de cavalaria"], [citizens, citizens === 1 ? "cidadão" : "cidadãos"]] as const;
    return h("aside.paper", {},
      h("h2", {}, "Impérios"),
      h("p.note", {}, `Setores e peças de cada um.${free ? ` ${free} ${free === 1 ? "setor não tem" : "setores não têm"} dono.` : ""}`),
      h("ol.empires", {}, ...[...sums].sort((a, b) => b[1][0] - a[1][0] || nameOf(a[0]).localeCompare(nameOf(b[0]), "pt-BR")).map(([nation, [sectors, total]]) => {
        const line = h("li", {}, h("i"), h("span", {}, nameOf(nation)), h("b", {}, `${sectors} / ${total}`));
        line.querySelector("i")!.style.background = `rgb(${colorOf(nation).join(" ")})`;
        if (nation === c.nation) line.classList.add("mine");
        return line;
      })),
      h("p.note", {}, `Seus setores dão, no começo de cada batalha: ${parts.filter(([n]) => n > 0).map(([n, what]) => `${n} ${what}`).join(", ") || "nada"}.`),
      act("Fechar", () => game.showEmpires(false)),
    );
  }

  function status(c: Campaign): HTMLElement {
    return h("section.realm", {},
      h("h1", {}, nameOf(c.nation)),
      h("p", {}, `Turno ${c.turn}`),
      h("p", {}, h("b", {}, `${c.owned} de ${c.goal}`), " setores para vencer"),
      h("p", {}, h("b", {}, pieces(c.pieces)), ` de ${c.limit}`),
      h("p", {}, c.pieces >= c.limit ? "Conquiste setores para ter mais" : `+${c.recruits} no próximo turno`),
    );
  }

  let hud: HTMLElement | null = null;
  return {
    render(): HTMLElement {
      const c = game.campaign!;
      const chosen = c.sectors.find((s) => s.id === game.sector);
      const reading = game.newspaper && newspaper.open(c);
      const idle = c.sectors.reduce((sum, s) => sum + s.ready, 0);
      const waiting = [c.reserve > 0 && `${c.reserve} na reserva`, idle > 0 && count(idle, "peça pronta", "peças prontas")].filter(Boolean).join(", ");
      hud = h("div.war-hud", {},
        h("div.atlas-frame", {}, board.minimap),
        status(c),
        h("div.paper.briefing", {},
          (!chosen || c.lost) && ending(c),
          c.threat && !chosen ? threat(c.threat) : game.boardOrder && !c.lost ? orderCard(c, game.boardOrder) : chosen ? details(c, chosen) : !c.lost && orders(c)),
        newspaper.folded(c),
        h("div.commands", {},
          myTurn(c) && act("Encerrar turno", () => game.passTurn(), { primary: true, note: waiting || "Todas as peças agiram" }),
          h("div.pair", {},
            act("Impérios", () => game.showEmpires(!game.empires), { active: game.empires }),
            act("Menu", () => game.setMode("menu")))),
      );
      hud.classList.toggle("with-news", hud.querySelector(".gazette") !== null);
      const table = h("div.campaign", { inert: Boolean(reading) }, board.canvas, game.empires && empires(c), hud);
      board.show(c, boardState(c), game.marched);
      if (c.threat && c.threat.sector !== seen) board.focus(c.threat.sector);
      seen = c.threat?.sector ?? null;
      return h("div.world-table", {}, table, reading);
    },
    update(dt: number, now: number): void {
      if (game.mode === "campaign") board.update(dt, now, game.newspaper, hud?.offsetHeight ?? 0);
    },
    close: board.close,
  };
}
/** O setor do último ataque que a câmera já mostrou. */
let seen: string | null = null;
