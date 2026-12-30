// A tela Músicas, em Opções: todas as músicas do jogo, para ouvir quando quiser.

import { button, h, setText } from "./dom";
import type { Game } from "./game";
import type { Jukebox } from "./music";
import { ALL_TRACKS, SCENES, THEMES, TITLES } from "./tracks";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function createMusicPage(game: Game, jukebox: Jukebox, volume: () => HTMLElement) {
  /** O andamento da faixa, que muda sem redesenhar a tela. */
  let progress: { slider: HTMLInputElement; time: HTMLElement } | null = null;

  const press = (label: string, action: () => void, options: Parameters<typeof button>[2] = {}) =>
    button(label, () => {
      game.playSound("click");
      action();
    }, options);

  /** Botão com o sinal de tocar ou de pausar. */
  function player(track: string): HTMLButtonElement {
    const current = track === jukebox.track;
    const playing = current && jukebox.playing;
    const element = press(TITLES[track], () => jukebox.toggle(track), { active: current });
    element.prepend(h(playing ? "span.sign.pause" : "span.sign", {}));
    element.ariaLabel = `${playing ? "Pausar" : "Tocar"} ${TITLES[track]}`;
    return element;
  }

  /** Na lista, o tema traz ao lado o nome das civilizações dele. */
  function listed(track: string): HTMLButtonElement {
    const element = player(track);
    const nations = THEMES[track]?.map((id) => game.nation(id)!.name).join(" e ");
    if (nations) element.append(h("small", {}, nations));
    return element;
  }

  function nowPlaying(track: string): HTMLElement {
    const slider = h("input", { type: "range", min: "0", max: "1", step: "any", value: "0", ariaLabel: "Andamento da música" });
    slider.oninput = () => jukebox.seek(slider.valueAsNumber);
    const time = h("output");
    progress = { slider, time };
    const skip = (label: string, sign: string, by: number) => Object.assign(press(sign, () =>
      jukebox.toggle(ALL_TRACKS[(ALL_TRACKS.indexOf(track) + by + ALL_TRACKS.length) % ALL_TRACKS.length])), { ariaLabel: label });
    return h("div.now", {},
      skip("Música anterior", "‹", -1), player(track), skip("Próxima música", "›", 1),
      h("div.volume", {}, slider, time));
  }

  /** Acompanha a faixa a cada quadro. */
  function update(): void {
    if (!progress?.slider.isConnected) return;
    const { slider, time } = progress;
    const { position, duration } = jukebox;
    slider.disabled = !duration;
    slider.max = String(duration || 1);
    slider.value = String(position);
    slider.style.setProperty("--level", `${duration ? (position / duration) * 100 : 0}%`);
    setText(time, duration ? `${clock(position)} / ${clock(duration)}` : "Carregando…");
  }

  return {
    update,
    render(): HTMLElement {
      progress = null;
      const { track } = jukebox;
      return h("div.card.paper.music", {},
        h("h1", {}, "Músicas"),
        h("p.note", {}, "Escolha uma, e as outras seguem na ordem da lista. Ao sair desta tela, volta a música do jogo."),
        volume(),
        h("div.scenes", {}, ...Object.values(SCENES).map(({ label, tracks }) =>
          h("fieldset.panel", {}, h("legend", {}, label), ...tracks.map(listed)))),
        h("p.note", {}, "Our Dawn é um tema original do jogo. Legionnaire é de Scott Buckley (www.scottbuckley.com.au); as outras, de Kevin MacLeod (incompetech.com). Essas estão sob a licença CC BY 4.0."),
        h("footer", {}, track && nowPlaying(track), press("Voltar", () => game.openPage("options"), { hotkey: "Esc" })),
      );
    },
  };
}
