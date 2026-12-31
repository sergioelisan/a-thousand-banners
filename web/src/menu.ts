// Menu principal e suas telas, sala do multiplayer e pausa. O mapa da campanha fica em `worldmap.ts`.

import changelogText from "../../CHANGELOG.md?raw";
import creditsText from "../../CREDITS.md?raw";
import { parseChangelog } from "./changelog";
import { CHART_COLORS, climateAt } from "./climate";
import { parseCredits } from "./credits";
import { button, h } from "./dom";
import { fullscreen } from "./fullscreen";
import { mapKey, NET_PORT, type Game, type MapTab, type SavedMap, type VolumeChannel } from "./game";
import type { Keys } from "./input";
import { install } from "./install";
import { LESSON_GROUPS } from "./lessons";
import logo from "./logo.png";
import { version } from "../package.json";
import bannersRain from "./menu-banners-rain.webm";
import bannersSun from "./menu-banners-sun.webm";
import battle from "./menu-battle.webm";
import city from "./menu-city.webm";
import fleet from "./menu-fleet.webm";
import march from "./menu-march.webm";
import { manualPage } from "./manualpage";
import { media } from "./media";
import type { Jukebox } from "./music";
import { createMusicPage } from "./musicpage";
import { net, quit, windowed } from "./platform";
import { createSavesPage } from "./savespage";
import { touchScreen } from "./touch";
import { createWorldMap } from "./worldmap";
import type { ByteRgb, Climate, Level, MapKind, MapPreview, MapSize } from "./types";
import studio from "./united-gamers.svg";

/** Quem assina os commits do repositório. Ao entrar alguém novo, acrescente o nome aqui, sem o e-mail: o jogo é público. */
const PROGRAMMERS = ["Sergio Lisan"];
const REPOSITORY = "github.com/sergioelisan/a-thousand-banners";

const COAST_COLOR: ByteRgb = [84, 74, 62];

/** Pontos de lado da prévia do mapa. */
const CHART_POINTS = 256;

/** Valor de "Aleatória" na lista de civilizações, e a cor de quem ainda não foi sorteado. */
const RANDOM = -1;
const UNKNOWN_COLOR: ByteRgb = [112, 102, 90];

/** As cenas na ordem em que passam, sempre a partir da primeira: as bandeiras dos povos e as gravadas no próprio jogo. */
const SCENES = [bannersRain, march, fleet, battle, bannersSun, city];
/** Segundos da passagem de uma cena a outra, como em `.backdrop video` no CSS. */
const BLEND = 1.2;
/** Nos últimos segundos, cada arquivo já se funde com o próprio começo, para poder repetir sem corte. */
const LOOP_BLEND = 1.2;
/** Velocidade das cenas com o manual aberto, para não distrair quem lê. */
const READING_SPEED = 0.5;

/** As cenas se alternam atrás do menu. A seguinte só é baixada com a atual em andamento e, se faltar, a atual se repete. */
function createBackdrop() {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const screen = () => h("video", { muted: true, loop: true, playsInline: true, preload: "auto", tabIndex: -1 });
  const root = h("div.backdrop", {}, screen(), screen());
  root.ariaHidden = "true";
  let [current, spare] = root.querySelectorAll("video");
  let scene = 0;
  let shown = false;
  let loading = false;
  let ready = false;
  let fading = false;
  /** Depois de uma falha, como a falta de internet, espera antes de tentar outra cena. */
  let retryAt = 0;

  /** Põe a próxima cena em `video`. Pelo blob, como na música, ela repete igual no navegador e no protocolo `app://` do Electron. */
  async function load(video: HTMLVideoElement): Promise<boolean> {
    const { url, type } = media(SCENES[scene]);
    scene = (scene + 1) % SCENES.length;
    loading = true;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = new Blob([await response.blob()], { type });
      if (video.src) URL.revokeObjectURL(video.src);
      video.src = URL.createObjectURL(blob);
      return true;
    } catch (error) {
      console.warn("vídeo do menu indisponível", error);
      return false;
    } finally {
      loading = false;
    }
  }

  const play = (video: HTMLVideoElement) => {
    if (shown && !still && video.src) video.play().catch(() => {});
  };

  async function prepare(): Promise<void> {
    if (loading || performance.now() < retryAt) return;
    ready = await load(spare);
    if (!ready) retryAt = performance.now() + 10_000;
  }

  /** Mostra a cena seguinte por cima da atual, que só sai quando a passagem termina. */
  async function change(): Promise<void> {
    fading = true;
    try {
      await spare.play();
    } catch {
      fading = false; // O navegador recusou ou o menu fechou: a atual continua.
      return;
    }
    if (!shown) spare.pause();
    [current, spare] = [spare, current];
    ready = false;
    current.className = "shown";
    spare.className = "leaving";
  }

  function follow(this: HTMLVideoElement): void {
    if (this !== current || !shown || still) return;
    if (fading) {
      if (spare.className !== "leaving" || current.currentTime < BLEND + 0.1) return;
      spare.pause();
      spare.className = "";
      fading = false;
    }
    if (!ready) void prepare();
    else if (current.currentTime > current.duration - LOOP_BLEND - BLEND - 0.3) void change();
  }
  for (const video of [current, spare]) video.addEventListener("timeupdate", follow);

  current.addEventListener("loadeddata", () => current.classList.add("shown"), { once: true });
  void (async () => {
    // Sem a primeira, tenta as outras uma vez.
    for (let i = 0; i < SCENES.length; i++) if (await load(current)) break;
    play(current);
  })();
  return {
    root,
    /** `calm` deixa as cenas em câmera lenta. */
    show(visible: boolean, calm: boolean): void {
      // O padrão vale para a cena que ainda vai ser carregada.
      for (const video of [current, spare]) video.playbackRate = video.defaultPlaybackRate = calm ? READING_SPEED : 1;
      shown = visible;
      root.hidden = !visible;
      for (const video of [current, spare]) {
        if (!visible) video.pause();
        else if (video.className) play(video);
      }
    },
  };
}

export function createMenu(game: Game, ui: HTMLElement, jukebox: Jukebox, keys: Keys) {
  const backdrop = createBackdrop();
  const root = h("div.menu");
  ui.append(backdrop.root, root);
  let page = "";
  install.onChange(() => game.uiVersion++);
  fullscreen.onChange(() => game.uiVersion++);
  let key = "";
  let chart: { key: string; canvas: HTMLCanvasElement } | null = null;

  const act = (label: string, action: () => unknown, options: Parameters<typeof button>[2] = {}) =>
    button(label, () => {
      game.playSound("click");
      void action();
    }, options);
  const change = (update: () => void) => () => {
    update();
    game.uiVersion++;
  };

  const campaign = createWorldMap(game, act, keys);
  const saves = createSavesPage(game);
  const songs = createMusicPage(game, jukebox, () => volume("Volume", "music"));
  game.closeQuestion = () => {
    if (!saves.reset()) return false;
    game.uiVersion++;
    return true;
  };

  const musicSwitch = () => act(`Música: ${game.musicMuted ? "desligada" : "ligada"}`, () => game.toggleMusic(), { hotkey: "N" });

  /** Linha com setas para percorrer as opções; `value` é o nome da atual ou a lista para escolher direto. */
  const stepper = (label: string, value: string | HTMLElement, step: (by: number) => void) =>
    h("div.stepper", {},
      h("span", {}, label),
      Object.assign(act("‹", change(() => step(-1))), { ariaLabel: `${label}: anterior` }),
      typeof value === "string" ? h("strong", {}, value) : value,
      Object.assign(act("›", change(() => step(1))), { ariaLabel: `${label}: próxima` }),
    );

  /** Agrupamento com moldura e o nome do que se escolhe nele. */
  const panel = (title: string, ...children: Parameters<typeof h>[2][]) =>
    h("fieldset.panel", {}, h("legend", {}, title), ...children);

  const colorOf = (index: number) => `rgb(${(game.data.nations[index]?.primaryColorRgb ?? UNKNOWN_COLOR).join(" ")})`;

  /** Lista de civilizações, com a cor da escolhida. `taken` são as dos outros lados, que não se podem repetir. */
  function nationList(label: string, options: number[], chosen: number, taken: number[], choose: (index: number) => void): HTMLElement {
    const list = h("select", {
      ariaLabel: label,
      onchange: () => {
        game.playSound("click");
        choose(Number(list.value));
        game.uiVersion++;
      },
    }, ...options.map((i) => h("option", { value: String(i), disabled: i !== RANDOM && taken.includes(i), selected: i === chosen },
      game.data.nations[i]?.name ?? "Aleatória")));
    list.style.setProperty("--nation", colorOf(chosen));
    return list;
  }
  const alphabetical = () => {
    const { nations } = game.data;
    return nations.map((_, i) => i).sort((a, b) => nations[a].name.localeCompare(nations[b].name, "pt-BR"));
  };
  /** Lista com setas, que pulam as civilizações dos outros lados. */
  function nationStepper(label: string, options: number[], chosen: number, taken: number[], choose: (index: number) => void): HTMLElement {
    return stepper(label, nationList(label, options, chosen, taken, choose), (by) => {
      let at = options.indexOf(chosen);
      do at = cycle(at, by, options.length); while (options[at] !== RANDOM && taken.includes(options[at]));
      choose(options[at]);
    });
  }
  const cycle = (index: number, by: number, count: number) => (index + by + count) % count;

  /** Prévia do mapa escolhido, em tons de carta antiga, com as capitais marcadas. */
  function mapChart(chosen: number[]): HTMLCanvasElement {
    const wanted = `${chosen}:${mapKey(game.setup)}`;
    // Gerar um mapa imenso demora: o menu é redesenhado a cada clique, mas a prévia só se o mapa mudar.
    if (chart?.key !== wanted) chart = { key: wanted, canvas: drawChart(chosen) };
    return chart.canvas;
  }

  function drawChart(chosen: number[]): HTMLCanvasElement {
    const preview = game.mapPreview(chosen.length);
    const climate = game.data.maps.find((m) => m.id === game.setup.map)?.climate ?? "Temperate";
    const { canvas, step } = drawTerrain(preview, CHART_POINTS, climate);
    preview.capitals.forEach(([x, y], i) => markCapital(canvas, x / step, y / step, canvas.width / 32, colorOf(chosen[i])));
    return canvas;
  }

  /** O terreno em tons de carta antiga, com até `points` pontos de largura; `step` são os tiles de cada um. */
  function drawTerrain(preview: MapPreview, points: number, climate: Climate): { canvas: HTMLCanvasElement; step: number } {
    // Nos mapas grandes, um ponto a cada tantos tiles: mais que isso não se vê neste tamanho.
    const step = Math.ceil(preview.width / points);
    const [width, height] = [Math.floor(preview.width / step), Math.floor(preview.height / step)];
    const tiles = Array.from({ length: width * height }, (_, i) =>
      preview.tiles[Math.floor(i / width) * step * preview.width + (i % width) * step]);
    const climates = preview.climates ? Uint8Array.from(preview.climates, Number) : null;
    const canvas = h("canvas", { width, height, role: "img", ariaLabel: "Prévia do mapa" });
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(width, height);
    const isWater = (i: number) => tiles[i] === "0";
    for (let i = 0; i < tiles.length; i++) {
      const x = i % width;
      const coast = isWater(i) && ((x > 0 && !isWater(i - 1)) || (x + 1 < width && !isWater(i + 1)) ||
        (i >= width && !isWater(i - width)) || (i + width < tiles.length && !isWater(i + width)));
      const colors = CHART_COLORS[climateAt({ climates, climate, width, height }, x, Math.floor(i / width))];
      image.data.set([...(coast ? COAST_COLOR : colors[Number(tiles[i])]), 255], i * 4);
    }
    context.putImageData(image, 0, 0);
    return { canvas, step };
  }

  function markCapital(canvas: HTMLCanvasElement, x: number, y: number, radius: number, color: string): void {
    const context = canvas.getContext("2d")!;
    context.beginPath();
    context.arc(x + 1, y + 1, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
    context.lineWidth = radius * 0.36;
    context.strokeStyle = "#fff6dc";
    context.stroke();
  }

  /** O trabalho demorado que a tela da Grande partida espera. */
  let working = false;
  /** Se esse trabalho é começar a partida. */
  let starting = false;
  /** Faz algo demorado só depois de a tela mostrar que ele começou, se ela ainda estiver aberta. */
  function later(work: () => void): void {
    if (working) return;
    working = true;
    requestAnimationFrame(() => setTimeout(() => {
      try {
        if (game.mode === "menu" && game.menuPage === "grand") work();
      } finally {
        working = starting = false;
        game.uiVersion++;
      }
    }, 30));
  }

  /** O globo, desenhado uma vez só: é sempre o mesmo. */
  let globe: { canvas: HTMLCanvasElement; capitals: [number, number][] } | null = null;

  /** O globo com a capital de cada civilização; escolhe-se a sua tocando nela. `chosen` pode ser `RANDOM`. */
  function globeChart(chosen: number, choose: (index: number) => void): HTMLCanvasElement {
    if (!globe) {
      // Leva uns segundos: a tela aparece antes, e o mapa entra nela depois. No tamanho escolhido, a partida o aproveita.
      later(() => {
        const preview = game.mapPreview(game.data.nations.length, game.grandMap());
        const { canvas, step } = drawTerrain(preview, 768, "Temperate");
        globe = { canvas, capitals: preview.capitals.map(([x, y]) => [x / step, y / step]) };
      });
      return h("canvas", { width: 2, height: 1, ariaLabel: "Desenhando o mundo" });
    }
    const { canvas: { width, height }, capitals } = globe;
    const canvas = h("canvas", { width, height, role: "img", ariaLabel: "Mapa do mundo, com a capital de cada civilização" });
    canvas.getContext("2d")!.drawImage(globe.canvas, 0, 0);
    capitals.forEach(([x, y], i) => markCapital(canvas, x, y, i === chosen ? 13 : 8, colorOf(i)));
    const nearest = (e: MouseEvent) => {
      const [x, y] = [(e.offsetX / canvas.clientWidth) * width, (e.offsetY / canvas.clientHeight) * height];
      const away = capitals.map(([cx, cy]) => Math.hypot(cx - x, cy - y));
      const index = away.indexOf(Math.min(...away));
      return away[index] <= 40 ? index : -1;
    };
    canvas.onpointermove = (e) => {
      const index = nearest(e);
      canvas.title = game.data.nations[index]?.name ?? "";
      canvas.style.cursor = index < 0 ? "" : "pointer";
    };
    canvas.onclick = (e) => {
      const index = nearest(e);
      if (index < 0) return;
      game.playSound("click");
      choose(index);
      game.uiVersion++;
    };
    return canvas;
  }

  const back = () => act("Voltar", () => game.openPage("main"), { hotkey: "Esc" });

  /** Versão do jogo e dia da publicação, a seção mais nova das novidades. */
  const edition = () => {
    const [latest] = parseChangelog(changelogText);
    return h("p.edition", {}, `Versão ${version} · ${latest?.published ? latest.date.split(",")[0] : "ainda não publicada"}`);
  };

  /** No computador, a logo fica no centro da tela e as opções em duas fileiras embaixo; no toque, numa coluna. */
  function mainMenu(): HTMLElement {
    const title = h("h1", {}, h("img", { src: logo, alt: "A Thousand Banners" }));
    const resume = game.hasAutosave && act("Continuar partida", () => game.resumeAutosave(), { primary: true });
    const match = act("Nova Partida", () => game.openPage("match"));
    const library = act("Jogos Salvos", () => game.openPage("saves"));
    const lessons = act("Tutorial", () => game.openPage("tutorial"));
    const manual = act("Manual", () => game.openManual());
    const conquest = act("Conquista do Mundo", () => game.openConquest());
    const network = act("Jogar em Rede", () => game.openPage("net"));
    const options = act("Opções", () => game.openPage("options"));
    const about = act("Sobre", () => game.openPage("about"));
    const credits = act("Créditos", () => game.openPage("credits"));
    const setup = install.way && act("Instalar no aparelho", () => (install.way === "prompt" ? install.ask() : game.openPage("install")));
    const leave = quit && act("Sair", quit);
    if (touchScreen) {
      return h("div.title", {}, title,
        h("nav", {}, resume, match, library, h("div.pair", {}, lessons, manual), conquest, h("div.pair", {}, network, options), h("div.pair", {}, about, credits), setup, leave),
        edition());
    }
    return h("div.title.marquee", {}, title,
      h("nav", {},
        h("div.row", {}, resume, match, library, conquest, network),
        h("div.row.minor", {}, lessons, manual, options, about, credits, setup, leave)),
      edition());
  }

  function tutorial(): HTMLElement {
    const total = LESSON_GROUPS.reduce((sum, g) => sum + g.lessons.length, 0);
    const done = LESSON_GROUPS.flatMap((g) => g.lessons).filter((l) => game.lessonsDone.has(l.id)).length;
    const next = LESSON_GROUPS.flatMap((g) => g.lessons).find((l) => !game.lessonsDone.has(l.id));
    return h("div.card.paper.tutorial", {},
      h("header", {},
        h("h1", {}, "Tutorial"),
        h("p", {}, "Cada lição abre uma partida preparada. Faça na ordem ou escolha a que quiser."),
        done > 0 && h("p.note", {}, `${done} de ${total} concluídas`),
      ),
      h("section.show", {}, act("Ver a IA jogando", () => game.startWatching(), {
        note: "Duas IAs na dificuldade Difícil, com o mapa todo à vista e comentários do que elas fazem",
      })),
      ...LESSON_GROUPS.map(({ title, lessons }, group) => h("section", {},
        h("h2", {}, title),
        ...lessons.map((l) => {
          const element = act(l.name, () => game.startLesson(l.id), {
            note: l.summary, primary: l === next, badge: game.lessonsDone.has(l.id) ? "✓" : undefined,
          });
          if (game.lessonsDone.has(l.id)) element.ariaLabel = `${l.name}, concluída`;
          return element;
        }),
        group === LESSON_GROUPS.length - 1 && back(),
      )),
    );
  }

  /** O que cada lado escolheu, o jogador primeiro: o índice da civilização ou `RANDOM`. */
  const sides = (opponents: number) => {
    const { setup, drawn } = game;
    const rivals = Array.from({ length: opponents }, (_, i) => (drawn.enemies[i] ? RANDOM : setup.enemies[i]));
    return [drawn.player ? RANDOM : setup.player, ...rivals];
  };

  /** Escolha dos impérios, que nunca se repetem. `count` são as linhas com o número de oponentes, se ele puder mudar. */
  function empires(chosen: number[], count?: HTMLElement): HTMLElement[] {
    const options = [RANDOM, ...alphabetical()];
    const choose = (side: number) => (index: number) => {
      const { setup, drawn } = game;
      if (side === 0) {
        drawn.player = index === RANDOM;
        if (index !== RANDOM) setup.player = index;
      } else {
        drawn.enemies[side - 1] = index === RANDOM;
        if (index !== RANDOM) setup.enemies[side - 1] = index;
      }
    };
    const others = (side: number) => chosen.filter((_, i) => i !== side);
    const side = (label: string, i: number) => [
      nationStepper(label, options, chosen[i], others(i), choose(i)),
      h("p.note.bonus", {}, chosen[i] === RANDOM ? "Sorteada quando a partida começar." : `${game.data.nations[chosen[i]].summary}.`),
    ];
    // Com vários rivais, só as listas, para todos caberem na tela.
    const rivals = chosen.length === 2 ? side(count ? "Rival" : "Civilização", 1) : [h("div.rivals", {}, ...chosen.slice(1).map((nation, i) =>
      nationList(`Rival ${i + 1}`, options, nation, others(i + 1), choose(i + 1))))];
    return [panel("Seu império", ...side("Civilização", 0)), panel(count ? "Oponentes" : "Oponente", count, ...rivals)];
  }

  /** Quantos oponentes enfrentar, até o que o mapa comporta. */
  function opponents(): HTMLElement {
    const { opponents: chosen, maxOpponents: most, data, setup } = game;
    const size = data.mapSizes.find((s) => s.id === setup.size)!.label.toLowerCase();
    return h("div.opponents", {},
      stepper("Quantidade", `${chosen}`, (by) => void (setup.opponents = cycle(chosen - 1, by, most) + 1)),
      h("p.note", {}, `Até ${most} no mapa ${size}. ${chosen > 1 ? "Todos lutam contra todos." : ""}`),
    );
  }

  /** Na campanha só há um lado a escolher; a escolha não pode deixar os dois impérios iguais em Nova Partida. */
  function campaignEmpire(): HTMLElement {
    const { setup } = game;
    const choose = (index: number) => {
      if (index === setup.enemies[0]) setup.enemies[0] = setup.player;
      setup.player = index;
    };
    return nationStepper("Império", alphabetical(), setup.player, [], choose);
  }

  /** O último mapa escolhido em cada aba, para voltar a ele. */
  const lastMap: Record<"preset" | "random", MapKind> = { preset: "GreatPlain", random: "Plains" };

  function openTab(tab: MapTab): void {
    const { setup } = game;
    lastMap[game.presetMap ? "preset" : "random"] = setup.map;
    game.mapTab = tab;
    if (tab === "saved") {
      // Já mostra um da lista, e não um mapa que não está nela.
      const current = game.savedMaps.some((m) => mapKey(m) === mapKey(setup));
      if (!current && game.savedMaps.length) useMap(game.savedMaps[0]);
    } else {
      setup.map = lastMap[tab];
      // Um mapa salvo antigo pode ter deixado as ilhas redondas.
      setup.options.coasts = true;
    }
  }

  function useMap({ map, size, seed, options, opponents }: SavedMap): void {
    Object.assign(game.setup, { map, size, seed, options: { ...options }, opponents });
  }

  const LEVELS: Level[] = ["Low", "Normal", "High"];
  /** O que se diz de cada opção que não está no normal. */
  const RESOURCE_WORDS = {
    water: { Low: "pouca água", High: "muita água" }, wood: { Low: "pouca madeira", High: "muita madeira" },
    iron: { Low: "pouco ferro", High: "muito ferro" },
  };
  const describe = ({ size, seed, options: o }: SavedMap) => [
    game.data.mapSizes.find((s) => s.id === size)?.label, `semente ${seed}`,
    ...(["water", "wood", "iron"] as const).flatMap((k) => (o[k] === "Normal" ? [] : RESOURCE_WORDS[k][o[k]])),
    o.islands ? "ilhas" : o.ocean && "oceano em volta",
  ].filter(Boolean).join(", ");

  /** Opções avançadas dos mapas aleatórios. */
  function mapOptions(): HTMLElement {
    const { options } = game.setup;
    const level = (label: string, key: "water" | "wood" | "iron", names: [string, string, string]) => {
      const at = LEVELS.indexOf(options[key]);
      return stepper(label, names[at], (by) => void (options[key] = LEVELS[cycle(at, by, LEVELS.length)]));
    };
    const toggle = (label: string, key: "ocean" | "islands", note: string, disabled = false) =>
      act(`${label}: ${options[key] ? "sim" : "não"}`, change(() => (options[key] = !options[key])), { active: options[key], note, disabled });
    return h("div.options", {},
      level("Água", "water", ["Pouca", "Normal", "Muita"]),
      level("Madeira", "wood", ["Escassa", "Normal", "Abundante"]),
      level("Ferro", "iron", ["Escasso", "Normal", "Abundante"]),
      h("div.pair", {},
        toggle("Ilhas", "islands", "Cada império na sua"),
        toggle("Oceano em volta", "ocean", options.islands ? "As ilhas já têm" : "Cerca todo o mapa", options.islands)),
    );
  }

  function battlefield(chosen: number[]): HTMLElement {
    const { setup, data, mapTab: tab } = game;
    const saved: SavedMap = { ...setup, opponents: chosen.length - 1 };
    const isSaved = game.isSaved(saved);
    const tabs: [MapTab, string][] = [["preset", "Pré-definidos"], ["random", "Aleatórios"], ["saved", "Salvos"]];
    const chooseMap = (preset: boolean) => data.maps.filter((m) => Boolean(m.preset) === preset).map((m) =>
      act(m.label, change(() => (setup.map = m.id)), { active: m.id === setup.map }));
    const savedList = game.savedMaps.map((m) => h("div.saved", {},
      act(data.maps.find((d) => d.id === m.map)?.label ?? m.map, change(() => useMap(m)), { active: mapKey(m) === mapKey(setup), note: describe(m) }),
      Object.assign(act("×", () => game.toggleSavedMap(m)), { ariaLabel: `Tirar ${describe(m)} dos salvos`, title: "Tirar dos salvos" })));
    const summary = h("p.note", {}, data.maps.find((m) => m.id === setup.map)!.summary);
    return h("section.battlefield", {},
      h("h2", {}, "O campo de batalha"),
      panel("Tipo de mapa", h("div.tabs", {}, ...tabs.map(([id, label]) => act(label, change(() => openTab(id)), { active: id === tab })))),
      tab === "saved" && !savedList.length
        ? panel("Mapas salvos",
          h("p.note.empty", {}, "Nenhum mapa salvo ainda. Gostou de um mapa aleatório? Salve-o aqui, na aba Aleatórios, ou na pausa da partida."))
        : h("div.field", {},
          panel("Prévia",
            h("figure", {}, mapChart(chosen)),
            summary,
            tab === "preset" && h("p.note", {}, "Sempre o mesmo mapa: as capitais, as matas e as montanhas ficam nos mesmos lugares."),
            tab === "random" && h("div.pair", {},
              act("Sortear outro", change(() => (setup.seed = 1 + Math.floor(Math.random() * 99_999))), { note: `Semente ${setup.seed}` }),
              act(isSaved ? "Mapa salvo" : "Salvar mapa", () => game.toggleSavedMap(saved), { active: isSaved, note: isSaved ? "Tirar dos salvos" : "Para jogar de novo" })),
          ),
          h("div.choices", {},
            tab === "saved"
              ? panel("Mapas salvos", h("div.maps.many", {}, ...savedList))
              : panel(tab === "preset" ? "Mapa" : "Terreno", h("div.maps", {}, ...chooseMap(tab === "preset"))),
            tab !== "saved" && panel("Tamanho", h("div.sizes", {}, ...data.mapSizes.map((s) =>
              act(s.label, change(() => (setup.size = s.id)), { active: s.id === setup.size, note: `${s.tiles} × ${s.tiles}` })))),
            tab === "random" && panel("Recursos e mar",
              act(`Opções avançadas ${game.advanced ? "▴" : "▾"}`, change(() => (game.advanced = !game.advanced))),
              game.advanced && mapOptions()),
          ),
        ),
    );
  }

  function newMatch(): HTMLElement {
    const { setup, data } = game;
    game.settleRivals();
    const chosen = sides(game.opponents);
    return h("div.card.paper.playbill", {},
      h("header", {}, h("h1", {}, "Nova Partida")),
      h("section", {},
        h("h2", {}, "Os impérios"),
        ...empires(chosen, opponents()),
        panel("Dificuldade", h("div.tabs.levels", {}, ...data.difficulties.map((d) =>
          act(d.label, change(() => (setup.ai = d.id)), { active: d.id === setup.ai })))),
      ),
      battlefield(chosen),
      h("footer", {},
        back(),
        game.saves.length > 0 && act("Jogos salvos", () => game.openPage("saves"), { hotkey: "F9" }),
        act("Iniciar partida", () => game.startMatch(), { primary: true }),
      ),
    );
  }

  /** Os dois modos da Conquista do Mundo. */
  const conquest = () =>
    h("div.card.paper.modes", {},
      h("h1", {}, "Conquista do Mundo"),
      act("Mapa-múndi", () => game.openPage("worldmap"), {
        primary: true, note: `Campanha por turnos: tome os ${game.data.nations.length} impérios setor por setor, uma partida de cada vez`,
      }),
      act("Grande partida", () => game.openPage("grand"), {
        note: "Uma única partida num mapa enorme, com os continentes da Terra e todas as civilizações",
      }),
      back(),
    );

  /** Continuar a campanha do mapa-múndi ou preparar outra. */
  function worldMap(): HTMLElement {
    const c = game.campaign;
    const { conquest: chosen, data } = game;
    const { campaignGoals: goals } = data;
    const lengths = ["Curta", "Média", "Longa"];
    return h("div.card.paper", {},
      h("h1", {}, "Mapa-múndi"),
      h("p", {}, "Um mapa dividido em setores, e cada civilização começa com um. Mova suas peças no tabuleiro para guarnecer setores e invadir os vizinhos. Conquistar rende peças novas."),
      c && !c.lost && act("Continuar campanha", () => game.openCampaign(), {
        primary: true,
        note: `${game.nation(c.nation)?.name}, turno ${c.turn}, ${c.owned} de ${c.goal} setores`,
      }),
      h("h2", {}, c && !c.lost ? "Ou comece outra" : "Seu império"),
      campaignEmpire(),
      h("p.note", {}, `${data.nations[game.setup.player].summary}.`),
      panel("Dificuldade", h("div.tabs", {}, ...data.difficulties.filter((d) => d.id !== "Passive").map((d) =>
        act(d.label, change(() => (chosen.ai = d.id)), { active: d.id === chosen.ai })))),
      panel("Duração", h("div.tabs", {}, ...goals.map((goal, i) =>
        act(lengths[i], change(() => (chosen.goal = goal)), { active: goal === chosen.goal, note: `${goal} setores` })))),
      act("Nova campanha", () => game.newCampaign(), { primary: !c || c.lost, note: c && !c.lost ? "Toma o lugar da campanha atual" : undefined }),
      act("Voltar", () => game.openPage("conquest")),
    );
  }

  /** A tela da Grande partida. */
  /** A Grande partida: o globo inteiro e todas as civilizações, cada uma no lugar dela. */
  function grand(): HTMLElement {
    const { setup, drawn, data } = game;
    const chosen = drawn.player ? RANDOM : setup.player;
    const choose = (index: number) => {
      drawn.player = index === RANDOM;
      if (index !== RANDOM) setup.player = index;
    };
    const sizes: [MapSize, string, string][] = [
      ["World", "Enorme", "2048 × 1024"], ["CompactWorld", "Compacto", "1536 × 768, para celulares"],
    ];
    return h("div.card.paper.playbill.grand", {},
      h("header", {},
        h("h1", {}, "Grande partida"),
        h("p", {}, `Uma guerra só, no mundo inteiro: as ${data.nations.length} civilizações, cada uma perto de onde viveu, e terras sem dono do outro lado do mar.`),
      ),
      h("figure", {}, globeChart(chosen, choose), !globe && h("figcaption", {}, "Desenhando o mundo…")),
      h("section", {},
        panel("Seu império",
          nationStepper("Civilização", [RANDOM, ...alphabetical()], chosen, [], choose),
          h("p.note.bonus", {}, chosen === RANDOM ? "Sorteada quando a partida começar." : `${data.nations[chosen].summary}.`)),
        panel("Dificuldade", h("div.tabs.levels", {}, ...data.difficulties.map((d) =>
          act(d.label, change(() => (setup.ai = d.id)), { active: d.id === setup.ai })))),
        panel("Tamanho do mundo", h("div.pair", {}, ...sizes.map(([id, label, note]) =>
          act(label, change(() => (game.grandSize = id)), { active: id === game.grandSize, note })))),
      ),
      h("footer", {},
        act("Voltar", () => game.openConquest()),
        act(starting ? "Preparando…" : "Começar a partida", () => {
          starting = true;
          game.uiVersion++;
          later(() => game.startGrandMatch());
        }, { primary: true, disabled: working || starting }),
      ),
    );
  }

  function network(): HTMLElement {
    if (!net) {
      return h("div.card.paper", {},
        h("h1", {}, "Jogar em Rede"),
        h("p", {}, "O jogo em rede só está disponível no aplicativo desktop."),
        back(),
      );
    }
    const address = h("input", {
      value: game.joinAddress, spellcheck: false, ariaLabel: "Endereço do anfitrião",
      oninput: () => void (game.joinAddress = address.value.trim()),
    });
    game.settleRivals(1);
    const chosen = sides(1);
    return h("div.card.paper.playbill", {},
      h("header", {}, h("h1", {}, "Jogar em Rede")),
      h("section", {},
        h("h2", {}, "Criar uma partida"),
        ...empires(chosen),
        act("Hospedar", () => game.hostMatch(), { primary: true }),
        h("h2", {}, "Entrar numa partida"),
        panel("Endereço do anfitrião",
          h("p.note", {}, "Quem hospeda escolhe os impérios e o mapa."),
          h("div.net", {}, address, act("Conectar", () => game.joinMatch(), { primary: true }))),
      ),
      battlefield(chosen),
      h("footer", {}, back()),
    );
  }

  function volume(label: string, channel: VolumeChannel): HTMLElement {
    const shown = h("output");
    const slider = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(game.volumes[channel]) });
    const show = () => {
      shown.textContent = `${slider.value}%`;
      slider.style.setProperty("--level", shown.textContent);
    };
    slider.oninput = () => {
      game.setVolume(channel, slider.valueAsNumber);
      show();
    };
    // A música já está tocando; dos outros, uma amostra ao soltar o controle.
    slider.onchange = () => game.previewVolume(channel);
    show();
    return h("label.volume", {}, h("span", {}, label), slider, shown);
  }

  const fullscreenSwitch = () => act(`Tela cheia: ${fullscreen.on ? "ligada" : "desligada"}`, () => fullscreen.toggle(), {
    disabled: fullscreen.foreign,
    note: fullscreen.foreign ? "Foi o navegador que ligou: saia por ele" : undefined,
    hotkey: touchScreen ? undefined : "F11",
  });

  /** A mesma tela no menu principal e na pausa. */
  const options = () =>
    h("div.card.paper", {},
      h("h1", {}, "Opções"),
      fullscreen.available && fullscreenSwitch(),
      act(`Som: ${game.muted ? "desligado" : "ligado"}`, () => game.toggleMute(), { hotkey: "M", note: "Efeitos e música" }),
      musicSwitch(),
      act("Músicas", () => game.openPage("music"), { note: "Ouvir as músicas do jogo" }),
      h("h2", {}, "Volume"),
      volume("Música", "music"),
      volume("Construções", "buildings"),
      volume("Unidades", "units"),
      h("p.note", {}, "Cliques e avisos seguem o volume das construções."),
      act(`Grade do mapa: ${game.showGrid ? "visível" : "oculta"}`, () => game.toggleGrid(),
        touchScreen ? {} : { note: "Na partida, a tecla Q faz o mesmo" }),
      h("p.note", {}, fullscreen.available && !windowed
        ? "Suas escolhas ficam guardadas para a próxima vez, menos a tela cheia, que o navegador só abre a pedido."
        : "Suas escolhas ficam guardadas para a próxima vez."),
      back(),
    );

  /** No iPhone e no iPad só o Safari instala, e só pelo menu Compartilhar. */
  const installSteps = () =>
    h("div.card.paper", {},
      h("h1", {}, "Instalar no aparelho"),
      h("p", {}, "O jogo vira um aplicativo na Tela de Início, em tela cheia, e abre até sem internet."),
      h("ol", {},
        h("li", {}, "Abra esta página no Safari."),
        h("li", {}, "Toque em Compartilhar, o quadrado com a seta para cima. Se ele não aparecer, toque antes em ••• ao lado do endereço."),
        h("li", {}, "Escolha Adicionar à Tela de Início. Se houver a opção Abrir como App da Web, deixe-a ligada."),
        h("li", {}, "Toque em Adicionar e abra o jogo pelo ícone novo."),
      ),
      h("p.note", {}, "As partidas salvas aqui no navegador não passam para o aplicativo."),
      back(),
    );

  const about = () =>
    h("div.card.paper.about", {},
      h("h1", {}, "Sobre"),
      h("p", {}, "A Thousand Banners é uma produção da"),
      h("img", { src: studio, alt: "United Gamers of America" }),
      h("h2", {}, "Programação"),
      h("ul", {}, ...PROGRAMMERS.map((name) => h("li", {}, name))),
      h("p.note", {}, `Código aberto, sob a licença MIT, em ${REPOSITORY}`),
      h("div.pair", {}, act("Novidades", () => game.openPage("changelog")), back()),
    );

  /** O que ainda não foi publicado só aparece no modo de desenvolvimento, para ser revisto. */
  const changelog = () =>
    h("div.card.paper.credits.changelog", {},
      h("h1", {}, "Novidades"),
      ...parseChangelog(changelogText).filter((r) => r.published || import.meta.env.DEV).map(({ date, summary, changes }) => h("section", {},
        h("h2", {}, summary),
        h("p.note", {}, date),
        h("ul", {}, ...changes.map((change) => h("li", {}, change))),
      )),
      h("footer", {}, act("Voltar", () => game.openPage("about"), { hotkey: "Esc" })),
    );

  /** Link que abre no navegador, fora do jogo. */
  const external = (text: string, url?: string) =>
    url ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, text) : text;

  /** As licenças pedem autor, link, licença e aviso do que foi modificado. */
  const credits = () =>
    h("div.card.paper.credits", {},
      h("h1", {}, "Créditos"),
      h("p.note", {}, "As músicas e os sons foram editados para o jogo: cortes, volume, mistura e conversão de formato. " +
        "O som da Madeireira continua sob a CC BY-SA 3.0."),
      ...parseCredits(creditsText).map(({ title, credits }) => h("section", {},
        h("h2", {}, title),
        ...credits.map(({ author, license, licenseUrl, works }) => h("div", {},
          h("h3", {}, author, h("small", {}, external(license, licenseUrl))),
          h("ul", {}, ...works.map((w) => h("li", {}, external(w.title, w.url)))),
        )),
      )),
      h("footer", {}, back()),
    );

  const manualScreen = () => manualPage(game, () => game.openPage("main"));

  const lobby = () =>
    h("div.card.paper", {},
      h("h1", {}, "Multiplayer 1v1"),
      h("p.status", {}, game.net?.status ?? ""),
      h("p", {}, `O segundo jogador informa o IP do anfitrião e a porta ${NET_PORT}, e clica em Conectar.`),
      act("Cancelar e voltar ao menu", () => game.cancelLobby()),
    );

  const pause = () =>
    h("div.card.paper", {},
      h("h1", {}, "Jogo pausado"),
      h("p", {}, `Tick ${game.snap.tick}, checksum ${game.checksum()}`),
      act(game.watching ? "Continuar assistindo" : "Continuar partida", () => game.setMode("playing"), { primary: true }),
      ...(game.lesson ? [act("Recomeçar a lição", () => game.startLesson(game.lesson!.id))]
        : game.watching ? [act("Ver outra partida", () => game.startWatching())] : [
        act("Salvar partida", () => game.save(), { hotkey: "F5", note: game.currentSave && `Atualiza ${game.currentSave.name}` }),
      ]),
      act("Jogos salvos", () => game.openPage("saves"), {
        note: game.lesson || game.watching ? undefined : "Carregar outra partida ou salvar num jogo novo",
      }),
      musicSwitch(),
      game.playedMap && act(game.isSaved(game.playedMap) ? "Mapa salvo" : "Salvar este mapa", () => game.toggleSavedMap(game.playedMap!), {
        active: game.isSaved(game.playedMap), note: "Para jogar nele de novo, em Nova Partida",
      }),
      act("Opções", () => game.openPage("options")),
      act("Manual", () => game.openManual(), touchScreen ? {} : { hotkey: "F1" }),
      game.campaign?.battle && act(game.battleWon ? "Voltar ao mapa-múndi" : "Recuar para o mapa-múndi", () => game.finishBattle(), {
        note: game.battleWon ? "A batalha está ganha, e o setor é seu" : game.campaign.battle.attacker === game.campaign.nation ? "Desiste da invasão e perde uma peça" : "Entrega o setor ao invasor",
      }),
      act(game.lesson || game.watching ? "Voltar às lições" : "Voltar ao menu principal", () => game.returnToMenu()),
      quit && act("Sair do jogo", quit),
    );

  return {
    update(dt: number, now: number): void {
      songs.update();
      campaign.update(dt, now);
      const newKey = `${game.mode}:${game.uiVersion}`;
      if (newKey === key) return;
      key = newKey;
      root.hidden = game.mode === "playing";
      if (game.mode !== "campaign") campaign.close();
      const overVideo = game.mode === "menu" || game.mode === "lobby";
      backdrop.show(overVideo, game.reading);
      root.classList.toggle("over-video", overVideo);
      if (root.hidden) return void root.replaceChildren();
      const pages = { main: mainMenu, saves: saves.render, tutorial, match: newMatch, conquest, worldmap: worldMap, grand, net: network, options, music: songs.render, install: installSteps, about, changelog, credits, manual: manualScreen };
      const screens = { menu: pages[game.menuPage], lobby, paused: game.menuPage === "options" ? options : game.menuPage === "music" ? songs.render : game.menuPage === "manual" ? manualScreen : game.menuPage === "saves" ? saves.render : pause, campaign: campaign.render };
      // Redesenhar não pode tirar o foco de quem navega pelo teclado; numa tela nova, ele vai ao primeiro botão.
      const controls = () => root.querySelectorAll<HTMLElement>("button, select, input");
      const focused = [...controls()].indexOf(document.activeElement as HTMLElement);
      const newPage = `${game.mode}:${game.menuPage}:${game.manualChapter}`;
      if (newPage !== page) saves.reset();
      root.replaceChildren(screens[game.mode as keyof typeof screens]());
      if (focused >= 0) controls()[newPage === page ? focused : 0]?.focus();
      if (newPage !== page) root.scrollTo(0, 0);
      page = newPage;
    },
  };
}
