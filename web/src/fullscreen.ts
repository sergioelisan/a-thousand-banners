// Tela cheia: no aplicativo desktop, a da própria janela; no navegador, a que ele oferece à página.

import { windowed } from "./platform";
import { touchScreen } from "./touch";

/** O navegador inteiro em tela cheia, por F11 ou pelo menu dele, ou o jogo instalado que já abre assim. */
const browserFull = matchMedia("(display-mode: fullscreen)");
/** No APK e no jogo instalado no Android a tela já é toda do jogo; no iPhone, só vídeos podem ocupá-la. */
const pointless = touchScreen && (browserFull.matches || /; wv\)|iPhone|iPod/.test(navigator.userAgent));
const root = document.documentElement;
/** Chrome e Edge deixam a página receber o Esc em tela cheia; segurar a tecla ainda sai. */
const { keyboard } = navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } };

let on = false;
let changed = () => {};

function set(value: boolean): void {
  if (value === on) return;
  on = value;
  changed();
}

if (windowed) windowed.listen(set);
else {
  const read = () => set(document.fullscreenElement !== null || browserFull.matches);
  document.addEventListener("fullscreenchange", read);
  browserFull.addEventListener("change", read);
  read();
}

export const fullscreen = {
  /** Se dá para pôr e tirar a tela cheia por aqui. */
  available: windowed !== null || (!pointless && document.fullscreenEnabled === true),
  get on(): boolean {
    return on;
  },
  /** Quem a ligou foi o navegador: só ele a desliga. */
  get foreign(): boolean {
    return !windowed && on && !document.fullscreenElement;
  },
  async toggle(): Promise<void> {
    if (windowed) return windowed.set(!on);
    if (this.foreign) return;
    try {
      if (document.fullscreenElement) return await document.exitFullscreen();
      await root.requestFullscreen({ navigationUI: "hide" });
      // Sem isto, o Esc que volta um menu também sairia da tela cheia.
      await keyboard?.lock?.(["Escape"]);
    } catch (error) {
      console.warn("tela cheia recusada", error);
    }
  },
  onChange(listener: () => void): void {
    changed = listener;
  },
};
