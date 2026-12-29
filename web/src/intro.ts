// Abertura: a cartela da patrocinadora, escura, e a da produtora, branca. Cobre também o tempo de carregar o jogo.

import { h } from "./dom";
import producer from "./united-gamers.svg";
import sponsor from "./venosyd.svg";

/** Segundos de cada cartela na tela, contados da hora em que a logo começa a surgir. */
const HOLD = { sponsor: 3.5, producer: 4 };
/** Segundos da passagem de uma cartela para a seguinte, e quando alguém pula. */
const FADE = { normal: 1, skipped: 0.35 };

/**
 * Mostra as duas cartelas, uma depois da outra. Um clique ou uma tecla adianta a que está na tela;
 * a última só sai depois de `ready()`.
 */
export function showIntro() {
  const screen = (name: string, text: string, src: string, alt: string) => {
    const image = h("img", { src, alt });
    return { image, card: h(`div.intro.${name}`, {}, h("p", {}, h("span", {}, text), " ", image)) };
  };
  const first = screen("sponsor", "patrocinado por", sponsor, "Venosyd");
  const last = screen("producer", "produzido por", producer, "United Gamers of America");
  // A escura fica por cima: ao sumir, revela a branca, que já está pronta embaixo.
  document.body.append(last.card, first.card);
  const abort = new AbortController();
  let [ready, done] = [false, false];
  let fade = FADE.normal;
  let timer = 0;
  /** Entre as duas cartelas: um clique duplo não pode pular também a segunda. */
  let changing = false;

  function hide(card: HTMLElement): void {
    card.style.transition = `opacity ${fade}s`;
    card.classList.add("leaving");
    setTimeout(() => card.remove(), fade * 1000);
  }
  function leave(): void {
    if (!ready || !done) return;
    abort.abort();
    hide(last.card);
  }
  const finish = () => {
    done = true;
    leave();
  };
  /** O que vem depois da cartela que está na tela. */
  let next = () => {
    next = finish;
    changing = true;
    hide(first.card);
    // A logo da produtora só surge quando a tela já está branca.
    timer = window.setTimeout(() => {
      changing = false;
      last.card.classList.add("shown");
      timer = window.setTimeout(finish, HOLD.producer * 1000);
    }, fade * 1000);
  };
  const advance = (seconds: number) => {
    if (changing) return;
    clearTimeout(timer);
    fade = seconds;
    next();
  };
  const skip = () => advance(FADE.skipped);
  addEventListener("pointerdown", skip, { signal: abort.signal });
  addEventListener("keydown", (e) => {
    if (e.code === "F11") return; // Tela cheia, sem pular nada.
    // A tecla que pula a abertura não pode também ser um atalho do jogo.
    e.stopImmediatePropagation();
    if (!e.repeat) skip();
  }, { signal: abort.signal, capture: true });

  // Sem esperar a fonte e as logos, o texto trocaria de letra no meio e a logo surgiria de repente.
  const loaded = [document.fonts.load('700 1em "Playfair Display SC"'), first.image.decode(), last.image.decode()];
  void Promise.allSettled(loaded).then(() => {
    first.card.classList.add("shown");
    if (next !== finish) timer = window.setTimeout(() => advance(FADE.normal), HOLD.sponsor * 1000);
  });

  return {
    /** O jogo está montado por baixo das cartelas. */
    ready(): void {
      ready = true;
      leave();
    },
    remove(): void {
      abort.abort();
      clearTimeout(timer);
      first.card.remove();
      last.card.remove();
    },
  };
}
