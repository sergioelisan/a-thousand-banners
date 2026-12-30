// Música de fundo: escolhe a lista de faixas pelo clima da partida e faz a passagem suave entre elas.
// Origem e licença de cada gravação em CREDITS.md.

import { FOG, type Game } from "./game";
import { media } from "./media";
import { createMood } from "./mood";
import { arrange } from "./playlist";
import { ALL_TRACKS, SCENES, THEMES, TITLES, type Scene } from "./tracks";

const FILES = import.meta.glob<string>("./music/*.opus", { eager: true, query: "?url", import: "default" });

/** Início da chave com a última faixa sorteada de cada momento, para o jogo não abrir de novo com ela. */
const LAST_KEY = "roe-music-last";

/** Segundos para uma faixa entrar ou sair; mudo é quase imediato. */
const FADE = 4;
const MUTE_FADE = 0.4;
/** Na tela Músicas, a troca entre a música do jogo e a escolhida é mais rápida. */
const CHOSEN_FADE = 1;
const CHOSEN_VOLUME = 0.8;
/** Volume da música com o jogo pausado. */
const PAUSED = 0.4;
/** Com o manual aberto, para não atrapalhar a leitura. */
const READING = 0.12;

/** O que a tela Músicas mostra e comanda. */
export interface Jukebox {
  /** A faixa escolhida, tocando ou em pausa; nula enquanto toca a música do jogo. */
  readonly track: string | null;
  readonly playing: boolean;
  /** Em segundos; `duration` é 0 até a faixa carregar. */
  readonly position: number;
  readonly duration: number;
  /** Toca a faixa do começo ou, se já é a escolhida, pausa e continua. */
  toggle(track: string): void;
  seek(seconds: number): void;
}

/** Uma lista de faixas com o próprio volume. Fora de cena ela pausa, e depois continua de onde parou. */
function createDeck(
  tracks: string[], shuffled: boolean, playable: () => boolean, refused: () => void, context: AudioContext,
  /** Entre as faixas, as que são tema da civilização do jogador. */
  themes: () => string[] = () => [],
  /** Avisa a faixa que começa a carregar e a que não pôde ser carregada. */
  report: { chosen?(track: string): void; missing?(track: string): void } = {},
) {
  const audio = new Audio();
  audio.preload = "auto";
  // O iPhone ignora `volume`: ali quem faz a passagem suave e o ajuste das Opções é um GainNode.
  audio.volume = 0.5;
  let gain: GainNode | null = null;
  if (audio.volume !== 0.5) {
    gain = new GainNode(context, { gain: 0 });
    context.createMediaElementSource(audio).connect(gain).connect(context.destination);
  }
  const lastKey = `${LAST_KEY}-${tracks[0]}`;
  let queue: string[] = [];
  let track: string | null = null;
  let level = 0;
  let alive = true;

  /** O tema da civilização abre toda partida, mesmo que tenha sido a última música da anterior. */
  function order(): string[] {
    const own = themes();
    const last = track ?? localStorage.getItem(lastKey);
    return arrange(tracks, own, track === null && own.includes(last!) ? null : last);
  }

  /** Pelo blob, a faixa toca igual no navegador e no protocolo `app://` do Electron. */
  async function next(): Promise<void> {
    if (!queue.length) queue = shuffled ? order() : [...tracks];
    const chosen = queue.shift()!;
    track = chosen;
    report.chosen?.(chosen);
    if (shuffled) localStorage.setItem(lastKey, chosen);
    if (!FILES[`./music/${chosen}.opus`]) return;
    const { url, type } = media(FILES[`./music/${chosen}.opus`]);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      if (!alive || track !== chosen) return;
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.src = URL.createObjectURL(new Blob([blob], { type }));
    } catch (error) {
      console.warn(`música indisponível: ${chosen}`, error);
      if (alive && track === chosen) report.missing?.(chosen);
    }
  }
  audio.addEventListener("ended", () => void next());

  function clear(): void {
    audio.pause();
    if (audio.src) URL.revokeObjectURL(audio.src);
    audio.removeAttribute("src");
  }

  return {
    /** `master` é o volume escolhido nas Opções, de 0 a 1, e vale na hora. */
    fade(target: number, step: number, master: number): void {
      level = level < target ? Math.min(target, level + step) : Math.max(target, level - step);
      if (level > 0 || target > 0) {
        if (track === null) void next();
        // O ouvido percebe o volume em escala quadrática.
        const volume = level * level * master;
        if (gain) gain.gain.value = volume;
        else audio.volume = volume;
        if (audio.src && audio.paused && !audio.ended && playable()) audio.play().catch(refused);
      } else if (!audio.paused) audio.pause();
    },
    pause: () => audio.pause(),
    /** Partida nova: a lista é sorteada de novo e passa à próxima faixa, a não ser que ainda se ouça a atual. */
    restart(): void {
      if (!shuffled || track === null) return;
      queue = [];
      if (level > 0) return;
      clear();
      track = null;
      void next();
    },
    /** Passa já a esta faixa, do começo; depois dela, a lista segue. */
    choose(chosen: string): void {
      clear();
      queue = tracks.slice(tracks.indexOf(chosen));
      void next();
    },
    get position(): number { return audio.src ? audio.currentTime : 0; },
    get duration(): number { return audio.src && Number.isFinite(audio.duration) ? audio.duration : 0; },
    seek(seconds: number): void {
      if (audio.src) audio.currentTime = seconds;
    },
    /** Dentro de um toque: libera este elemento para tocar depois, sem outro toque. */
    unlock(): void {
      if (!audio.paused) return;
      audio.play().catch(() => {});
      audio.pause();
    },
    dispose(): void {
      alive = false;
      clear();
    },
  };
}

/** Uma faixa só, que recomeça sem emenda: um elemento de áudio deixaria um silêncio curto a cada volta. */
function createLoop(track: string, context: AudioContext) {
  const gain = new GainNode(context, { gain: 0 });
  gain.connect(context.destination);
  let buffer: AudioBuffer | null = null;
  let asked = false;
  let source: AudioBufferSourceNode | null = null;
  /** Onde a faixa parou, e quando o trecho atual começou, em segundos. */
  let offset = 0;
  let started = 0;
  let level = 0;

  async function load(): Promise<void> {
    asked = true;
    const file = FILES[`./music/${track}.opus`];
    if (!file) return;
    try {
      const response = await fetch(media(file).url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      buffer = await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn(`música indisponível: ${track}`, error);
    }
  }

  function pause(): void {
    if (!source) return;
    offset = (offset + context.currentTime - started) % source.buffer!.duration;
    source.stop();
    source.disconnect();
    source = null;
  }

  return {
    /** Como em `createDeck`. */
    fade(target: number, step: number, master: number): void {
      level = level < target ? Math.min(target, level + step) : Math.max(target, level - step);
      if (level <= 0 && target <= 0) return pause();
      if (!asked) void load();
      gain.gain.value = level * level * master;
      if (!buffer || source || context.state !== "running") return;
      source = new AudioBufferSourceNode(context, { buffer, loop: true });
      source.connect(gain);
      source.start(0, offset);
      started = context.currentTime;
    },
    pause,
    /** O menu continua de onde parou, e o contexto de áudio é liberado para todos os sons de uma vez. */
    restart(): void {},
    unlock(): void {},
    dispose(): void {
      pause();
      gain.disconnect();
    },
  };
}

export function createMusic(game: Game, signal: AbortSignal, context: AudioContext) {
  // O navegador só deixa tocar depois de um clique ou tecla.
  let blocked = false;
  const unblock = () => {
    blocked = false;
    // O tema do menu sai pelo contexto de áudio, que nasce parado no navegador.
    if (context.state === "suspended") void context.resume().catch(() => {});
  };
  addEventListener("pointerdown", unblock, { signal });
  addEventListener("keydown", unblock, { signal });
  addEventListener("touchend", () => {
    unblock();
    for (const deck of [...decks, player]) deck.unlock();
  }, { signal, once: true, capture: true });
  addEventListener("touchend", unblock, { signal, capture: true });
  // Com a aba escondida não há quadros para baixar o volume aos poucos.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) for (const deck of [...decks, player]) deck.pause();
  }, { signal });

  const decks = Object.entries(SCENES).map(([scene, { tracks, volume, shuffled = false }]) => ({
    scene, volume: Math.sqrt(volume),
    ...(tracks.length === 1 ? createLoop(tracks[0], context) : createDeck(
      tracks, shuffled, () => !blocked, () => void (blocked = true), context,
      () => game.watching ? [] : tracks.filter((t) => THEMES[t]?.includes(game.me.nation)),
    )),
  }));

  /** A faixa que toca na tela Músicas, e a última que o jogador apertou. */
  let picked: string | null = null;
  let pressed: string | null = null;
  let held = false;
  /** Faixas seguidas que não puderam ser carregadas. */
  let failures = 0;
  const step = (track: string) => ALL_TRACKS[(ALL_TRACKS.indexOf(track) + 1) % ALL_TRACKS.length];
  const player = createDeck(ALL_TRACKS, false, () => !blocked, () => void (blocked = true), context, undefined, {
    chosen(track) {
      picked = track;
      game.uiVersion++;
    },
    missing(track) {
      if (picked === null) return;
      // Sem internet, a sequência pula as que faltam; a que o jogador apertou para com um aviso.
      if (track !== pressed && ++failures < ALL_TRACKS.length) return player.choose(step(track));
      picked = null;
      game.uiVersion++;
      game.showToast(`Não foi possível carregar ${TITLES[track]}. Sem internet, só tocam as músicas já ouvidas neste aparelho.`);
    },
  });
  const audible = () => !game.muted && !game.musicMuted;

  const jukebox: Jukebox = {
    get track() { return picked; },
    get playing() { return picked !== null && !held && audible(); },
    get position() { return player.position; },
    get duration() { return player.duration; },
    toggle(track) {
      held = track === picked && jukebox.playing;
      if (track !== picked) {
        pressed = track;
        failures = 0;
        player.choose(track);
      }
      // Quem pede uma música quer ouvi-la: liga o som se estava desligado, com o aviso de sempre.
      if (!held && game.muted) game.toggleMute();
      if (!held && game.musicMuted) game.toggleMusic();
      game.uiVersion++;
    },
    seek: (seconds) => player.seek(seconds),
  };

  let mood = createMood();
  let world = game.worldId;
  let lastTick = game.snap.tick;

  function scene(): Scene {
    if (game.mode !== "playing" && game.mode !== "paused") return "menu";
    const { snap, localPlayer: me } = game;
    if (world !== game.worldId || snap.tick < lastTick) mood = createMood();
    if (world !== game.worldId) for (const deck of decks) deck.restart();
    world = game.worldId;
    lastTick = snap.tick;
    // Quem assiste não torce: há paz ou batalha, e a vitória no fim.
    if (game.watching) {
      const now = mood.update({ snap, me: 0, visible: () => true, buildingAttack: (kind) => game.buildingDef(kind)?.attack ?? 0 });
      return snap.winner !== null ? "winning" : now === "peace" ? "peace" : "battle";
    }
    return mood.update({
      snap, me,
      visible: (x, y) => {
        const [tx, ty] = game.tileAt(x, y);
        return game.fog[ty * game.map.width + tx] === FOG.visible;
      },
      buildingAttack: (kind) => game.buildingDef(kind)?.attack ?? 0,
    });
  }

  return {
    jukebox,
    update(dt: number): void {
      const current = scene();
      const listening = (game.mode === "menu" || game.mode === "paused") && game.menuPage === "music";
      if (!listening) picked = null;
      if (player.duration) {
        failures = 0;
        if (picked !== pressed) pressed = null;
      }
      const silent = !audible() || document.hidden;
      // Nas opções e na tela Músicas da pausa, a música toca como na partida, para o ajuste ser ouvido de verdade.
      const duck = game.reading ? READING : game.mode === "paused" && game.menuPage !== "options" && !listening ? PAUSED : 1;
      for (const deck of decks) {
        const target = silent || picked !== null || deck.scene !== current ? 0 : deck.volume * Math.sqrt(duck);
        deck.fade(target, dt / (silent ? MUTE_FADE : picked !== null ? CHOSEN_FADE : FADE), game.volumes.music / 100);
      }
      const chosen = silent || picked === null || held ? 0 : Math.sqrt(CHOSEN_VOLUME);
      player.fade(chosen, dt / (silent || held ? MUTE_FADE : CHOSEN_FADE), game.volumes.music / 100);
    },
    dispose: () => [...decks, player].forEach((deck) => deck.dispose()),
  };
}
