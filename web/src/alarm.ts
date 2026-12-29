// O alerta de ataque: um aviso no alto da tela, com som, quando o jogador é atacado onde não está olhando.

import { createLookout, type Attack } from "./attacks";
import { h, onPress, setText } from "./dom";
import { FOG, NATIVE, type Game } from "./game";
import { hint } from "./touch";

/** Ticks que o aviso fica na tela. A marca do minimapa dura a luta inteira. */
const NOTICE = 7 * 20;
/** Uma cidade a mais tiles que isto já não diz onde a luta é. */
const NEARBY = 40;

export function createAlarm(game: Game, ui: HTMLElement) {
  const lookout = createLookout();
  const title = h("strong");
  const detail = h("small");
  // Divide o lugar dos outros avisos, que descem enquanto ele está à vista.
  const notice = h("button.toast.alarm", { type: "button", hidden: true, title: "Ir até o ataque (Espaço)" }, title, detail);
  let shown: { attack: Attack; since: number } | null = null;
  onPress(notice, () => {
    if (!shown) return;
    game.lookAt(shown.attack);
    game.playSound("click");
  });
  const footer = ui.querySelector<HTMLElement>(".hud-bottom")!;
  const header = ui.querySelector<HTMLElement>(".hud-top")!;
  ui.append(notice);

  /** Se o ponto está na parte da tela que as barras de cima e de baixo não cobrem. */
  function onScreen(x: number, y: number): boolean {
    const { x: cx, z: cz, viewHeight } = game.camera;
    // Um tile tem √2 de largura por √2/2 de altura na projeção da câmera.
    const right = (x - cx - (y - cz)) / Math.SQRT2;
    const down = (x - cx + (y - cz)) / (2 * Math.SQRT2);
    const pixel = viewHeight / Math.max(1, innerHeight);
    return Math.abs(right) < (innerWidth / 2) * pixel &&
      down > (header.offsetHeight - innerHeight / 2) * pixel && down < (innerHeight / 2 - footer.offsetHeight) * pixel;
  }

  function place({ x, y, by, prey }: Attack): string {
    const away = (tile: [number, number]) => Math.hypot(tile[0] - x, tile[1] - y);
    const known = game.snap.cities.filter((c) => c.owner === game.localPlayer || game.fogAt(c.tile) !== FOG.unexplored);
    const [near] = known.sort((a, b) => away(a.tile) - away(b.tile));
    const foe = by === null ? null : by === NATIVE ? "uma cidade independente" : game.empireName(game.player(by));
    return [
      foe && `Quem ataca: ${foe}.`,
      prey !== "city" && near && away(near.tile) <= NEARBY && `Perto de ${near.name}.`,
    ].filter(Boolean).join(" ");
  }

  function describe(attack: Attack): [string, string] {
    const { prey, city } = attack;
    const name = game.snap.cities.find((c) => c.id === city)?.name;
    const others = game.attacks.filter((a) => a.hidden && a !== attack).length;
    return [
      prey === "city" ? `${name ?? "Uma cidade sua"} está sendo atacada!`
        : prey === "building" ? "Suas construções estão sendo atacadas!" : "Suas unidades estão sendo atacadas!",
      [place(attack), others ? `Mais ${others === 1 ? "1 ataque" : `${others} ataques`} em outro lugar.` : hint("Clique para ver.")].filter(Boolean).join(" "),
    ];
  }

  return {
    update(): void {
      const { snap, mode } = game;
      // Quem assiste, já caiu ou já viu o fim da guerra não tem o que defender.
      const over = game.watching !== null || game.fallen || snap.winner !== null;
      if (over || (mode !== "playing" && mode !== "paused")) {
        game.attacks = [];
        shown = null;
        notice.hidden = true;
        return;
      }
      const news = lookout.update({
        snap, me: game.localPlayer, world: game.worldId, onScreen, visible: (x, y) => game.isVisible(x, y),
      });
      game.attacks = lookout.attacks;
      // De vários ao mesmo tempo, o aviso é do mais grave.
      const worst = news.find((a) => a.prey === "city") ?? news.find((a) => a.prey === "building") ?? news[0];
      if (worst) {
        shown = { attack: worst, since: snap.tick };
        game.playSound("alarm");
      }
      if (shown && (!shown.attack.hidden || snap.tick - shown.since > NOTICE || !game.attacks.includes(shown.attack))) shown = null;
      notice.hidden = !shown || mode !== "playing";
      if (!shown || notice.hidden) return;
      const [what, where] = describe(shown.attack);
      setText(title, what);
      setText(detail, where);
    },
  };
}
