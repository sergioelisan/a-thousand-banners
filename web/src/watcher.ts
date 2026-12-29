// O painel de "Ver a IA jogando": os comentários, o império à mostra, a velocidade e a câmera que acompanha a partida.

import { button, h, onPress, setText } from "./dom";
import type { Game } from "./game";
import { createNarrator, nextComment, readingTime, type Comment } from "./narrator";
import { touchScreen } from "./touch";

const SPEEDS = [0, 1, 2, 4, 8];
/** Ticks entre duas leituras da partida pelo narrador. */
const OBSERVE_TICKS = 10;
/** Segundos de tela que um comentário miúdo pode esperar a vez. */
const PATIENCE = 25;
/** Segundos que o comentário na tela tem garantidos, mesmo que aconteça algo decisivo. */
const LEAST = 4;

export function createWatcher(game: Game, ui: HTMLElement) {
  const click = (action: () => void) => () => {
    game.playSound("click");
    action();
  };
  const heading = h("small");
  const fold = h("button.fold", { type: "button" });
  const sides = h("div.sides");
  const title = h("strong");
  const text = h("p");
  const page = (step: number, label: string, name: string) => {
    const element = button(label, click(() => {
      const run = game.watching!;
      show(Math.max(0, Math.min(run.comments.length - 1, run.shown + step)));
    }));
    element.ariaLabel = element.title = name;
    return element;
  };
  const [previous, following] = [page(-1, "‹", "Comentário anterior"), page(1, "›", "Próximo comentário")];
  const locate = button("Ver no mapa", click(() => goTo(comment())));
  const follow = button("Acompanhar", click(() => {
    const run = game.watching!;
    run.follow = !run.follow;
    if (run.follow) {
      game.selectedUnits = [];
      game.selectedBuilding = game.selectedSite = null;
      aim(comment());
    }
  }));
  follow.title = "A câmera vai sozinha aonde o comentário aponta. Mover o mapa ou selecionar algo desliga.";
  const speeds = SPEEDS.map((speed) => {
    const element = button(speed ? `${speed}×` : "Parar", click(() => (game.watching!.speed = speed)));
    element.title = speed ? speed === 1 ? "Velocidade normal" : `${speed} vezes mais rápido` : "Para a partida, com o mapa livre para olhar (Espaço)";
    return element;
  });
  const again = button("Ver outra partida", click(() => game.startWatching()), { primary: true });
  const leave = button("Voltar às lições", click(() => game.returnToMenu()));
  const panel = h("aside.lesson.watch.paper", { hidden: true }, h("header", {}, heading, fold), sides,
    h("div.comment", { role: "status" }, title, text),
    h("div.buttons.browse", {}, previous, following, locate, follow),
    h("div.buttons.speeds", {}, ...speeds),
    h("div.buttons.after", {}, again, leave));
  ui.append(panel);

  /** No celular o painel cobre boa parte do mapa: dá para deixar só o título. */
  let folded = false;
  onPress(fold, click(() => (folded = !folded)));

  let world = -1;
  let narrator = createNarrator(game.data);
  let queue: Comment[] = [];
  let observed = -Infinity;
  /** Segundos de tela do comentário atual. */
  let age = 0;
  let target: { x: number; z: number } | null = null;
  /** Onde o painel deixou a câmera: em outro lugar, foi o jogador que a moveu. */
  let left: { x: number; z: number } | null = null;

  const comment = (): Comment | undefined => game.watching?.comments[game.watching.shown];

  function aim(c: Comment | undefined): void {
    if (!c) return;
    if (c.owner !== null) game.viewEmpire(c.owner);
    if (c.spot) target = { x: c.spot[0] + 0.5, z: c.spot[1] + 0.5 };
    left = { x: game.camera.x, z: game.camera.z };
  }

  /** Leva a câmera na hora; quem pediu para ver um lugar quer ficar nele. */
  function goTo(c: Comment | undefined): void {
    if (!c?.spot) return;
    if (c.owner !== null) game.viewEmpire(c.owner);
    target = null;
    [game.camera.x, game.camera.z] = [c.spot[0] + 0.5, c.spot[1] + 0.5];
    left = { ...game.camera };
  }

  function show(index: number): void {
    game.watching!.shown = index;
    age = 0;
    panel.classList.remove("fresh");
    void panel.offsetWidth; // Recomeça a animação que chama atenção para o comentário novo.
    panel.classList.add("fresh");
    if (game.watching!.follow) aim(comment());
  }

  function narrate(dt: number): void {
    const run = game.watching!;
    const { snap } = game;
    if (snap.tick - observed >= OBSERVE_TICKS || snap.tick < observed) {
      observed = snap.tick;
      queue.push(...narrator.observe(snap));
    }
    age += dt;
    const current = comment();
    // Quem voltou a um comentário antigo está lendo: os novos esperam ele chegar ao fim da lista.
    const reading = run.shown < run.comments.length - 1;
    const urgent = queue.some((c) => c.weight >= 3 && c.weight > (current?.weight ?? 0));
    const due = !current || age >= readingTime(current) * (reading ? 2 : 1) || (urgent && !reading && age >= LEAST);
    if (!due || !run.speed) return;
    const next = nextComment(queue, snap.tick, PATIENCE * 20 * Math.max(1, run.speed));
    if (!next) return;
    run.comments.push(next);
    show(run.comments.length - 1);
    // A guerra acabou: o resto se olha com calma.
    if (snap.winner !== null && run.speed > 1) run.speed = 1;
  }

  function steer(dt: number): void {
    const run = game.watching!;
    const { camera } = game;
    const moved = left !== null && Math.hypot(camera.x - left.x, camera.z - left.z) > 0.01;
    const picked = game.selectedUnits.length > 0 || game.selectedBuilding !== null || game.site !== undefined;
    if (moved || picked) run.follow = false;
    if (!run.follow) target = null;
    if (target) {
      const step = 1 - Math.exp(-dt * 3.5);
      camera.x += (target.x - camera.x) * step;
      camera.z += (target.z - camera.z) * step;
      if (Math.hypot(target.x - camera.x, target.z - camera.z) < 0.05) target = null;
    }
    left = run.follow ? { x: camera.x, z: camera.z } : null;
  }

  let sidesKey = "";
  function draw(): void {
    const run = game.watching!;
    const { snap } = game;
    const seconds = Math.floor(snap.tick / 20);
    setText(heading, `Ver a IA jogando, ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
    setText(fold, folded ? "+" : "−");
    fold.ariaLabel = fold.title = folded ? "Mostrar o painel" : "Recolher o painel";
    panel.classList.toggle("folded", folded);
    const key = JSON.stringify([world, game.localPlayer, snap.players.map((p) => [p.age, p.defeatedBy])]);
    if (key !== sidesKey) {
      sidesKey = key;
      sides.replaceChildren(...snap.players.map((p) => {
        const era = game.data.ages[p.age].name.replace(/^(Era|Idade) (da )?/, "");
        const element = button(game.empireName(p), click(() => {
          if (p.id !== game.localPlayer) game.viewEmpire(p.id);
          else game.focusEmpire(p.id);
        }), { note: p.defeatedBy !== null ? "derrotado" : era, active: p.id === game.localPlayer });
        element.title = `Ver os recursos, as pesquisas e as cidades deste império${touchScreen ? "" : " (Tab)"}. De novo: ir à capital.`;
        element.style.setProperty("--side", `rgb(${game.playerNation(p.id)?.primaryColorRgb.join(" ")})`);
        return element;
      }));
    }
    const c = comment();
    setText(title, c?.title ?? "");
    setText(text, c?.text ?? "");
    previous.ariaDisabled = String(run.shown <= 0);
    following.ariaDisabled = String(run.shown >= run.comments.length - 1);
    locate.hidden = !c?.spot || run.follow;
    follow.classList.toggle("active", run.follow);
    speeds.forEach((element, i) => element.classList.toggle("active", run.speed === SPEEDS[i]));
    // No fim, o que fazer em seguida toma o lugar da velocidade.
    again.parentElement!.hidden = snap.winner === null;
    speeds[0].parentElement!.hidden = snap.winner !== null;
  }

  return {
    update(dt: number): void {
      const active = game.watching !== null && (game.mode === "playing" || game.mode === "paused");
      panel.hidden = !active;
      if (!active) return;
      if (world !== game.worldId) {
        world = game.worldId;
        narrator = createNarrator(game.data);
        [queue, observed, age, target, left] = [[], -Infinity, 0, null, null];
      }
      if (game.mode === "playing") {
        narrate(dt);
        steer(dt);
      }
      draw();
    },
  };
}
