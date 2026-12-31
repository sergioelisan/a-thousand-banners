// Estado do cliente e tudo que mexe na simulação. A tela só lê `snap` e envia comandos por `issue`.

import { ofSector } from "./gazette";
import type { Attack } from "./attacks";
import type { March } from "./board";
import { CHUNK } from "./chunks";
import { LESSONS, type Before } from "./lessons";
import type { Comment } from "./narrator";
import { buildRelief, RELIEF_STEPS } from "./mountains";
import * as platform from "./platform";
import { byNewest, LEGACY_SAVE, MAX_NAME, placeOf, suggestName, summarize, type Described, type SaveInfo } from "./saves";
import type {
  BuildingDef, Climate, MapOptions,
  Building, Campaign, City, Command, Difficulty, Formation, GameData, HudInfo, MapKind, MapPreview, MapSize, NationDef, Stance,
  Boon, CitySize, Placement, Player, Quota, Road, Site, Street, Snapshot, Tile, Unit,
} from "./types";
import { hint, touchScreen } from "./touch";
import { loadWasm } from "./wasm.js";

export const TICK_SECONDS = 1 / 20;
export const NET_PORT = 7878;
const MUSIC_KEY = "roe-music";
const SOUND_KEY = "roe-sound";
const GRID_KEY = "roe-grid";
const VOLUME_KEY = "roe-volume-";
const LESSONS_KEY = "roe-lessons";
const MAPS_KEY = "roe-maps";
/** Os controles de volume das Opções, em porcentagem, com o padrão de cada um. */
export const DEFAULT_VOLUMES = { music: 100, buildings: 50, units: 50 };
export type VolumeChannel = keyof typeof DEFAULT_VOLUMES;
/** Construção onde se avança de era, como `LIBRARY` no Rust. */
export const LIBRARY = "archive";

/** Se o jogo abre no menu principal, e não direto numa partida ou na campanha (variáveis `ROE_*`). */
export const opensOnMenu = ((env) => !env.ROE_CAMPAIGN &&
  Boolean(env.ROE_MENU || !(env.ROE_QUICKSTART || env.ROE_NATION || env.ROE_DEMO_P10)))(platform.env);

/** Telas do menu principal, com `mode` em `menu`. `options`, `music`, `manual` e `saves` também abrem na pausa. */
export type MenuPage = "main" | "saves" | "tutorial" | "match" | "conquest" | "worldmap" | "grand" | "net" | "options" | "music" | "install" | "about" | "changelog" | "credits" | "manual";
export type Mode = "menu" | "campaign" | "lobby" | "playing" | "paused";
export type CommandMode = "default" | "move" | "attack" | "repair";
export type Sfx = "click" | "order" | "build" | "complete" | "combat" | "alarm" | "age" | "victory";
type Sim = Awaited<ReturnType<typeof loadWasm>>;

export const FOG = { unexplored: 0, explored: 1, visible: 2 } as const;
export const TERRAIN = { water: 0, sand: 1, grass: 2, forest: 3, hill: 4, mountain: 5, river: 6 } as const;
export const NO_OWNER = 255;
/** Se a construção não faz nada por ora: foi conquistada e ainda é assimilada, ou espera ser reativada. */
export const isHalted = (b: Building) => b.disabled || b.assimilation > 0;
/** Dono da guarda das cidades independentes e das que se separaram de um império, como `PlayerId::NATIVE` no Rust. */
export const NATIVE = 255;
/** Até onde, em tiles, um clique em volta do centro conta como na cidade independente. */
const TOWN_RADIUS = 6;

/** A lição do tutorial em andamento. Só dados, para sobreviver ao hot reload. */
export interface LessonRun {
  id: string;
  step: number;
  spots: Record<string, Tile>;
  squads: Record<string, number[]>;
  /** Como o jogo estava no começo do passo; nulo até ele começar. */
  before: Before | null;
  state: "playing" | "done" | "lost";
}

/** "Ver a IA jogando": a IA comanda os dois impérios, e o jogador só olha. Só dados, para sobreviver ao hot reload. */
export interface Watching {
  /** Quantas vezes mais rápido que o normal; 0 é parado, com o mapa livre para olhar. */
  speed: number;
  /** Se a câmera vai sozinha aonde o comentário aponta. */
  follow: boolean;
  comments: Comment[];
  /** O comentário na tela, por posição em `comments`. */
  shown: number;
}

/** Mapas de "Ver a IA jogando": por terra, para as duas se encontrarem cedo. */
const WATCHED_MAPS: MapKind[] = ["Plains", "Rivers", "Passes"];

function savedLessons(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(LESSONS_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

/** As abas do campo de batalha, em Nova Partida. */
export type MapTab = "preset" | "random" | "saved";

export const DEFAULT_OPTIONS: MapOptions = { water: "Normal", wood: "Normal", iron: "Normal", ocean: false, islands: false, coasts: true };

/** Um mapa aleatório que o jogador guardou. É a receita, não o terreno: o gerador refaz o mesmo mapa. */
export interface SavedMap { map: MapKind; size: MapSize; seed: number; options: MapOptions; opponents: number }

type MapChoice = Omit<SavedMap, "opponents">;

/** O que distingue um mapa guardado de outro. O número de oponentes muda só o entorno das capitais. */
export const mapKey = ({ map, size, seed, options: o }: Omit<SavedMap, "opponents">) =>
  [map, size, seed, o.water, o.wood, o.iron, o.ocean, o.islands && (o.coasts ? "coasts" : "round")].join(":");

function savedMaps(): SavedMap[] {
  try {
    return (JSON.parse(localStorage.getItem(MAPS_KEY) ?? "[]") as SavedMap[])
      // Os mais antigos não dizem como são as ilhas: elas continuam redondas.
      .map((m) => ({ ...m, options: { ...DEFAULT_OPTIONS, coasts: false, ...(m.options as Partial<MapOptions>) } }));
  } catch {
    return [];
  }
}

export interface GameMap {
  width: number;
  height: number;
  seed: number;
  climate: Climate;
  /** Alturas nos vértices, `(width + 1) x (height + 1)`. */
  heights: Float32Array;
  tiles: Uint8Array;
  /** O clima de cada quadrado da grade (`climateAt`), no globo e nas partidas do Mapa-múndi; nulo nos mapas de um clima só. */
  climates: Uint8Array | null;
  /** Altura extra das montanhas, só visual (`mountains.ts`). */
  relief: Float32Array;
}

/** Quem faz parte do exército: nem cidadão, nem comerciante. */
export const isMilitary = (u: Unit) => u.class !== "Citizen" && u.class !== "Trade" && u.class !== "Merchant";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function savedVolume(channel: VolumeChannel): number {
  const saved = Number.parseInt(localStorage.getItem(VOLUME_KEY + channel) ?? "", 10);
  return Number.isNaN(saved) ? DEFAULT_VOLUMES[channel] : clamp(saved, 0, 100);
}

/** Interpolação bilinear numa grade de vértices com `steps` amostras por tile. */
function sample(grid: Float32Array, { width, height }: GameMap, steps: number, x: number, z: number): number {
  const [w, h] = [width * steps, height * steps];
  const cx = clamp(x * steps, 0, w);
  const cz = clamp(z * steps, 0, h);
  const tx = Math.min(Math.floor(cx), w - 1);
  const tz = Math.min(Math.floor(cz), h - 1);
  const fx = cx - tx;
  const i = tz * (w + 1) + tx;
  const j = i + w + 1;
  const top = grid[i] + (grid[i + 1] - grid[i]) * fx;
  const bottom = grid[j] + (grid[j + 1] - grid[j]) * fx;
  return top + (bottom - top) * (cz - tz);
}

/** Centésimos de tile em ponto fixo I32F32, como o cliente original. */
const fixed = (v: number) => Math.trunc((Math.round(v * 100) * 2 ** 32) / 100);

export class Game {
  data: GameData;
  snap!: Snapshot;
  map!: GameMap;
  owners = new Uint8Array();
  fog = new Uint8Array();
  campaign: Campaign | null = null;
  /** Setor escolhido no mapa-múndi. */
  sector: string | null = null;
  /** A ordem que o jogador está montando no tabuleiro: um ataque ou uma marcha. */
  boardOrder: { from: string; to: string; pieces: number } | null = null;
  /** A campanha com a batalha em andamento já ganha, pronta para guardar; nulo enquanto não há vitória. */
  settled: string | null = null;
  /** As últimas peças que andaram, para o tabuleiro mostrar a marcha. */
  marched: March | null = null;
  /** Se a lista de impérios está aberta sobre o tabuleiro. */
  empires = false;
  /** Se o jornal com as notícias do último turno está aberto sobre o mapa-múndi. */
  newspaper = false;
  /** Dificuldade e setores da vitória da próxima campanha. */
  conquest = { ai: "Normal" as Difficulty, goal: 18 };
  lesson: LessonRun | null = null;
  watching: Watching | null = null;
  /** Lições já concluídas neste aparelho. */
  lessonsDone = savedLessons();

  mode: Mode = "menu";
  menuPage: MenuPage = "main";
  /** Capítulo aberto do manual; nulo no índice. */
  manualChapter: string | null = null;
  /** Muda sempre que o mundo inteiro é trocado (partida nova, save, campanha). */
  worldId = 0;
  /** Muda quando menus e campanha precisam ser redesenhados. */
  uiVersion = 0;
  localPlayer = 0;
  selectedUnits: number[] = [];
  /** Agrupamentos de 0 a 9 (`Ctrl` + número), com os ids das unidades. */
  groups: number[][] = [];
  selectedBuilding: number | null = null;
  /** Recurso exclusivo ou cidade independente clicado; vale enquanto nada mais estiver selecionado. */
  selectedSite: number | null = null;
  formation: Formation = "Box";
  placing: { kind: string; wonder: string | null } | null = null;
  commandMode: CommandMode = "default";
  /** Nas telas de toque, faz as vezes do `Shift`: enfileira ordens, soma à seleção e treina cinco de uma vez. */
  queueing = false;
  hoveredTile: Tile | null = null;
  showFog = true;
  // Som, música, volumes e grade ficam guardados para as próximas vezes que o jogo abrir.
  /** Linhas entre os tiles do terreno. */
  showGrid = localStorage.getItem(GRID_KEY) === "on";
  /** Silencia tudo, inclusive a música. */
  muted = localStorage.getItem(SOUND_KEY) === "off";
  /** Só a música. */
  musicMuted = localStorage.getItem(MUSIC_KEY) === "off";
  volumes: Record<VolumeChannel, number> = {
    music: savedVolume("music"), buildings: savedVolume("buildings"), units: savedVolume("units"),
  };
  drawer: "wonders" | null = null;
  camera = { x: 32, z: 32, viewHeight: touchScreen ? Math.min(24, innerHeight / 30) : 24 };
  /** `enemies` guarda uma civilização para cada oponente que o maior mapa comporta; valem as `opponents` primeiras. */
  setup = { player: 0, enemies: [1], opponents: 1, ai: "Normal" as Difficulty, seed: 42, map: "Plains" as MapKind, size: "Small" as MapSize, options: { ...DEFAULT_OPTIONS } };
  /** Tamanho do globo da Grande partida; o menor é o que cabe na memória de um celular. */
  grandSize: MapSize = touchScreen ? "CompactWorld" : "World";
  mapTab: MapTab = "random";
  /** Se as opções avançadas dos mapas aleatórios estão à vista. */
  advanced = false;
  /** Mapas aleatórios guardados neste aparelho, do mais novo ao mais antigo. */
  savedMaps = savedMaps();
  /** Lados cuja civilização se sorteia a cada partida; até lá, `setup` guarda a última. */
  drawn = { player: false, enemies: [false] };
  /** Os jogos salvos, do mais novo ao mais antigo. */
  saves: SaveInfo[] = [];
  /** Os que esta versão do jogo não consegue abrir. */
  brokenSaves = new Set<string>();
  /** O jogo salvo que Salvar atualiza: o desta partida, depois de salva ou carregada. */
  saveSlot: string | null = null;
  /** O tick em que a partida em andamento foi salva ou carregada; -1 se ainda não foi. */
  private savedTick = -1;
  private saving = false;
  /** Há uma partida interrompida para continuar (telas de toque). */
  hasAutosave = false;
  joinAddress = `127.0.0.1:${NET_PORT}`;
  net: { active: boolean; status: string; host: boolean; turn: number; desync: boolean } | null = null;
  toast = { text: "", seconds: 0 };
  /** Onde o jogador está sendo atacado, da luta mais nova à mais antiga; preenchido pelo módulo do alerta. */
  attacks: Attack[] = [];
  /** Fração do tick atual já decorrida, para interpolar posições. */
  alpha = 0;

  /** Preenchido pelo módulo de áudio. */
  playSound: (sfx: Sfx) => void = () => {};
  /** O som característico da construção clicada, também do módulo de áudio. */
  playBuilding: (building: Building) => void = () => {};
  /** Uma amostra do volume escolhido nas Opções, também do módulo de áudio. */
  previewVolume: (channel: VolumeChannel) => void = () => {};

  /** Fecha a pergunta aberta na biblioteca de jogos salvos, do módulo do menu; `false` se não havia uma. */
  closeQuestion: () => boolean = () => false;
  /** Uma imagem pequena do que está na tela, do módulo principal. */
  takePicture: () => string | null = () => null;

  private queue: Command[] = [];
  /** O último rival mostrado por `focusCity`. */
  private lastRival = -1;
  private pendingTime = 0;
  private units = new Map<number, Unit>();
  private buildings = new Map<number, Building>();
  /** Estradas que as carruagens de comércio abriram, e um número que muda com elas. */
  roads: Road[] = [];
  roadVersion = -1;
  private territoryVersion = -1;
  private fogKey = "";
  /** Quando cada pedaço do mapa mudou de aspecto pela última vez, e o número da última mudança. */
  private changes = new Uint32Array();
  private lastChange = 0;
  /** Unidades que o próximo `Delete` elimina sem perguntar de novo, até `until`. */
  private doomed: { units: number[]; until: number } = { units: [], until: 0 };
  /** Última seleção posta sob o comando de um General. */
  private commandKey = "";

  private constructor(private sim: Sim) {
    this.data = sim.call("data");
  }

  static async create(wasm: BufferSource): Promise<Game> {
    const game = new Game(await loadWasm(wasm));
    const { env } = platform;
    const nation = (id: string | undefined, fallback: number) => {
      const index = game.data.nations.findIndex((n) => n.id === id?.toLowerCase());
      return index < 0 ? fallback : index;
    };
    const setup = game.setup;
    setup.player = nation(env.ROE_NATION, nation("roma", 0));
    const asked = env.ROE_ENEMY?.split(",").map((id) => nation(id, -1)).filter((i) => i >= 0) ?? [];
    const order = [...asked, nation("grecia", 1), ...game.data.nations.keys()];
    setup.enemies = [...new Set(order)].filter((i) => i !== setup.player);
    setup.opponents = Math.max(1, asked.length);
    // Os oponentes que o jogador acrescenta no menu começam sorteados.
    game.drawn.enemies = setup.enemies.map((_, i) => i >= setup.opponents);
    const difficulties: Record<string, Difficulty> = {
      passiva: "Passive", passive: "Passive", facil: "Easy", easy: "Easy", dificil: "Hard", hard: "Hard",
    };
    setup.ai = difficulties[env.ROE_AI ?? ""] ?? "Normal";
    const seed = Number(env.ROE_SEED);
    if (env.ROE_SEED && Number.isSafeInteger(seed) && seed >= 0) setup.seed = seed;
    const option = <T extends { id: string }>(list: T[], id: string | undefined) =>
      list.find((item) => item.id.toLowerCase() === id?.toLowerCase());
    setup.map = option(game.data.maps, env.ROE_MAP)?.id ?? setup.map;
    if (game.presetMap) game.mapTab = "preset";
    setup.size = option(game.data.mapSizes, env.ROE_SIZE)?.id ?? setup.size;
    if (env.ROE_JOIN) game.joinAddress = env.ROE_JOIN;
    game.showFog = !env.ROE_NO_FOG && !env.ROE_DEMO_P10;
    if (env.ROE_SCREENSHOT) game.muted = true;

    game.newMatch(Boolean(env.ROE_DEMO_P10));
    await game.refreshSaves();
    game.hasAutosave = touchScreen && (await platform.saves.read("autosave")) !== null;
    if (env.ROE_CAMPAIGN) await game.openCampaign();
    else if (!opensOnMenu) game.mode = "playing";
    return game;
  }

  /** Continua a partida depois de uma troca de código TypeScript, agora com os métodos novos. */
  static resume(old: Game): Game {
    const fresh = new Game(old.sim);
    // As escolhas do menu que ainda não existiam ficam com o valor inicial.
    const [setup, drawn] = [{ ...fresh.setup, ...old.setup }, { ...fresh.drawn, ...old.drawn }];
    setup.options = { ...fresh.setup.options, ...setup.options };
    const game = Object.assign(fresh, old, { setup, drawn });
    if (game.net) game.listenNet();
    if (game.map) game.map = { ...game.map, climate: game.map.climate ?? "Temperate", climates: game.map.climates ?? null, relief: buildRelief(game.map) };
    game.resetChanges();
    game.uiVersion++;
    void game.refreshSaves();
    return game;
  }

  /** Troca as regras em execução preservando a partida (hot reload do Rust e dos arquivos RON). */
  async replaceSim(wasm: BufferSource): Promise<void> {
    const next = await loadWasm(wasm);
    const wasOnline = this.net !== null;
    this.closeNet();
    const ron = this.sim.call("save");
    const campaign = this.campaign && this.sim.call("campaignSave");
    this.sim = next;
    this.data = next.call("data");
    this.brokenSaves.clear();
    try {
      next.call("load", { ron });
      if (campaign) next.call("campaignLoad", { ron: campaign });
    } catch (error) {
      this.refreshCampaign();
      this.newMatch();
      this.showToast(`Regras incompatíveis com a partida, começando outra: ${message(error)}`);
      return;
    }
    this.refreshCampaign();
    this.territoryVersion = this.roadVersion = -1;
    this.fogKey = "";
    this.refresh();
    this.showToast(wasOnline ? "Regras recarregadas; multiplayer encerrado" : "Regras recarregadas");
  }

  // --- Leitura ---

  unit(id: number): Unit | undefined {
    return this.units.get(id);
  }
  building(id: number): Building | undefined {
    return this.buildings.get(id);
  }
  player(id: number): Player | undefined {
    return this.snap.players.find((p) => p.id === id);
  }
  get me(): Player {
    return this.player(this.localPlayer)!;
  }
  nation(id: string): NationDef | undefined {
    return this.data.nations.find((n) => n.id === id);
  }
  /** Como o império se chama: o nome da civilização ou o do povo provisório que ele é na campanha. */
  empireName(player: Player | undefined): string {
    return player?.people ?? this.nation(player?.nation ?? "")?.name ?? "";
  }
  playerNation(id: number): NationDef | undefined {
    return this.nation(this.player(id)?.nation ?? "");
  }

  buildingAt([tx, ty]: Tile): Building | undefined {
    return this.snap.buildings.find(
      ({ tile: [x, y], footprint: f }) => tx >= x && tx < x + f && ty >= y && ty < y + f,
    );
  }

  /** O recurso exclusivo ou a cidade independente naquele lugar, se o jogador já o descobriu. */
  siteAt([tx, ty]: Tile): Site | undefined {
    return this.snap.sites.find(({ kind, tile: [x, y] }) => {
      const reach = kind === "City" ? TOWN_RADIUS : 1;
      return Math.abs(tx - x) <= reach && Math.abs(ty - y) <= reach && this.fogAt([x, y]) !== FOG.unexplored;
    });
  }

  /** O lugar especial selecionado. */
  get site(): Site | undefined {
    if (this.selectedSite === null || this.selectedUnits.length || this.selectedBuilding !== null) return undefined;
    return this.snap.sites.find((s) => s.id === this.selectedSite);
  }

  siteName({ def }: Site): string {
    return [...this.data.sites.resources, ...this.data.sites.cities].find((d) => d.id === def)?.name ?? def;
  }

  siteBoon({ def }: Site): Boon | undefined {
    return [...this.data.sites.resources, ...this.data.sites.cities].find((d) => d.id === def)?.boon;
  }

  /** Civilização cujos trajes a guarda de uma cidade independente usa. */
  guardNation({ x, y }: Unit): string {
    const away = (s: { tile: Tile }) => Math.hypot(s.tile[0] - x, s.tile[1] - y);
    const [city] = this.snap.sites.filter((s) => s.kind === "City").sort((a, b) => away(a) - away(b));
    // A de uma cidade que se separou de um império se veste como o povo dele.
    const [town] = this.snap.cities.filter((c) => c.owner === NATIVE).sort((a, b) => away(a) - away(b));
    if (town && (!city || away(town) < away(city))) return this.player(this.building(town.building)?.founder ?? -1)?.nation ?? "mali";
    return this.data.sites.cities.some((c) => c.id === city?.def && c.native) ? "maias" : "mali";
  }

  tileAt(x: number, y: number): Tile {
    return [
      clamp(Math.floor(x), 0, this.map.width - 1),
      clamp(Math.floor(y), 0, this.map.height - 1),
    ];
  }

  fogAt([tx, ty]: Tile): number {
    return this.foggy ? this.fog[ty * this.map.width + tx] : FOG.visible;
  }

  /** Quem já perdeu o império assiste ao resto da guerra com o mapa todo à vista. */
  get foggy(): boolean {
    return this.showFog && !this.fallen && !this.watching;
  }

  /** Se o império do jogador já caiu. A guerra pode continuar entre os outros. */
  get fallen(): boolean {
    return !this.watching && this.me.defeatedBy != null;
  }

  /** Se a batalha da campanha já está ganha: basta o rival cair, mesmo com cidades independentes ainda de pé. */
  get battleWon(): boolean {
    return this.campaign?.battle != null && !this.fallen
      && (this.snap.winner === this.localPlayer || this.rivals.every((p) => p.defeatedBy != null));
  }

  /** Se o jogador pode selecionar o que é de `owner`: o que é dele ou, assistindo, o de qualquer império. */
  selects(owner: number): boolean {
    return this.watching ? owner !== NATIVE : owner === this.localPlayer;
  }

  /** Assistindo, passa a mostrar os recursos, as pesquisas e as cidades de um dos impérios. */
  viewEmpire(owner: number): void {
    if (!this.watching || owner === this.localPlayer || !this.player(owner)) return;
    this.localPlayer = owner;
    this.refresh();
  }

  /** Os outros impérios, na ordem dos jogadores. */
  get rivals(): Player[] {
    return this.snap.players.filter((p) => p.id !== this.localPlayer);
  }

  isVisible(x: number, y: number): boolean {
    return this.fogAt(this.tileAt(x, y)) === FOG.visible;
  }

  /** Altura visual do terreno, com as montanhas. */
  heightAt(x: number, z: number): number {
    return this.groundAt(x, z) + sample(this.map.relief, this.map, RELIEF_STEPS, x, z);
  }

  /** Altura do chão, sem o relevo das montanhas. */
  groundAt(x: number, z: number): number {
    return sample(this.map.heights, this.map, 1, x, z);
  }

  canPlace(kind: string, tile: Tile, wonder: string | null): boolean {
    return this.sim.call("canPlace", { player: this.localPlayer, kind, tile, wonder });
  }
  /** Como `canPlace`, mas separa a construção repetida dos outros impedimentos. */
  placementAt(kind: string, tile: Tile, wonder: string | null): Placement {
    return this.sim.call("placement", { player: this.localPlayer, kind, tile, wonder });
  }
  /** Título e texto do aviso de construção repetida em `tile`, o canto dela. */
  repeatedText(kind: string, tile: Tile, placement: Placement): [string, string] {
    const def = this.buildingDef(kind);
    const name = this.buildingName(kind);
    const half = Math.floor((def?.footprint ?? 0) / 2);
    const by = placement.by === null ? undefined : this.building(placement.by);
    const there: Tile = by ? [by.tile[0] + Math.floor(by.footprint / 2), by.tile[1] + Math.floor(by.footprint / 2)] : [tile[0] + half, tile[1] + half];
    const city = this.cityOf(there)?.name ?? "Seu império";
    if (def?.isPrincipal) return ["Já existe no império", `${city} já tem esta construção: ${name}. O império só pode ter uma.`];
    if (def?.isCityCenter) {
      return ["Limite de cidades", "Seu império já fundou todas as cidades que pode. Cada pesquisa civil da Biblioteca permite mais duas."];
    }
    if (by && by.kind !== kind) {
      return ["Lugar ocupado", `${city} já tem: ${this.buildingName(by.kind)}, que ocupa o lugar desta construção (${name}). Para erguer outra, escolha ou funde outra cidade.`];
    }
    const quota = this.quota(kind, there);
    if (def?.maxPerCity === null && quota && quota.limit > 1) {
      const size = this.cityOf(there)?.size ?? 0;
      const grows = size < this.citySizes.length - 1 ? " Erga tipos diferentes de construção para o centro crescer, ou escolha outra cidade." : " Escolha outra cidade.";
      return ["Limite da cidade", `${city} já tem ${quota.owned} de ${quota.limit} construções deste tipo: ${name}.${grows}`];
    }
    return ["Já existe na cidade", `${city} já tem esta construção: ${name}. Para erguer outra, escolha ou funde outra cidade.`];
  }
  /** A cidade nossa a que um lugar pertence: a mais próxima. */
  cityOf([x, y]: Tile): City | undefined {
    const away = (c: City) => (c.tile[0] - x) ** 2 + (c.tile[1] - y) ** 2;
    return this.snap.cities.filter((c) => c.owner === this.localPlayer).sort((a, b) => away(a) - away(b) || a.id - b.id)[0];
  }
  /** Rendimento, em %, dos trabalhadores de uma construção nossa centrada em `center`. */
  efficiency(kind: string, center: Tile): number {
    return this.sim.call("efficiency", { player: this.localPlayer, kind, center });
  }

  /** Quantas do tipo a cidade daquele lugar tem e sustenta; nulo se o tipo não depende do tamanho dela. */
  quota(kind: string, center: Tile): Quota | null {
    return this.sim.call("quota", { player: this.localPlayer, kind, center });
  }
  /** Os tamanhos de Centro Urbano, do menor ao maior. */
  get citySizes(): CitySize[] {
    return this.data.buildings.find((d) => d.isCityCenter)?.citySizes ?? [];
  }

  /** As ruas de todas as cidades. A simulação só as refaz quando uma construção ou cidade muda. */
  streets(): Street[] {
    return this.sim.call("streets");
  }

  workerSlots(kind: string, tile: Tile, footprint: number): number {
    return this.sim.call("workerSlots", { kind, tile, footprint });
  }
  /** `players` conta também o jogador: as capitais, e o terreno em volta delas, dependem de quantos são. */
  mapPreview(players: number, { seed, map, size, options }: MapChoice = this.setup): MapPreview {
    return this.sim.call("mapPreview", { seed, map, size, options, players });
  }
  /** As permissões de pesquisa valem para a construção `building`. */
  hudInfo(building = this.selectedBuilding): HudInfo {
    return this.sim.call("hud", { player: this.localPlayer, building });
  }
  checksum(): string {
    return this.sim.call("checksum");
  }

  // --- Interface ---

  setMode(mode: Mode): void {
    this.mode = mode;
    // Da sala de rede se volta à tela de onde ela foi aberta; do resto, ao começo do menu.
    if (mode !== "menu" && mode !== "lobby") this.menuPage = "main";
    this.uiVersion++;
  }

  openPage(page: MenuPage): void {
    this.menuPage = page;
    this.uiVersion++;
  }

  /** Se o manual está aberto, no menu ou na pausa. */
  get reading(): boolean {
    return (this.mode === "menu" || this.mode === "paused") && this.menuPage === "manual";
  }

  /** Abre o manual no índice ou num capítulo. No meio da partida, ela pausa. */
  openManual(chapter: string | null = null): void {
    if (this.mode === "playing") this.setMode("paused");
    this.manualChapter = chapter;
    this.openPage("manual");
  }

  showToast(text: string): void {
    this.toast = { text: hint(text), seconds: 3.5 };
  }

  toggleMute(): void {
    this.muted = !this.muted;
    localStorage.setItem(SOUND_KEY, this.muted ? "off" : "on");
    this.uiVersion++;
    this.playSound("click");
    this.showToast(this.muted ? "Som: mudo" : "Som: ativado");
  }

  toggleMusic(): void {
    this.musicMuted = !this.musicMuted;
    localStorage.setItem(MUSIC_KEY, this.musicMuted ? "off" : "on");
    this.uiVersion++;
    this.playSound("click");
    this.showToast(this.musicMuted ? "Música: desligada" : this.muted ? "Música: ligada, mas o Som está mudo" : "Música: ligada");
  }

  setVolume(channel: VolumeChannel, percent: number): void {
    this.volumes[channel] = percent;
    localStorage.setItem(VOLUME_KEY + channel, String(percent));
  }

  toggleGrid(): void {
    this.showGrid = !this.showGrid;
    localStorage.setItem(GRID_KEY, this.showGrid ? "on" : "off");
    this.uiVersion++;
  }

  /** Vai à capital do jogador ou, a cada chamada, à do próximo rival que ainda está na guerra. */
  focusCity(mine: boolean): void {
    if (mine) return this.focusEmpire(this.localPlayer);
    const alive = this.rivals.filter((p) => p.defeatedBy == null).map((p) => p.id);
    const next = alive.find((id) => id > this.lastRival) ?? alive[0];
    if (next === undefined) return;
    this.lastRival = next;
    this.focusEmpire(next);
  }

  focusEmpire(owner: number): void {
    const cities = this.snap.cities.filter((c) => c.owner === owner);
    // No exílio, a capital é a que se perdeu.
    const lost = this.player(owner)?.decadence?.capital;
    const city = this.snap.cities.find((c) => c.id === lost) ?? cities.find((c) => c.capital) ?? cities[0];
    if (city) this.centerOn(city);
  }

  /** Centraliza o mapa no Centro Urbano da cidade, na praça da independente ou no recurso exclusivo. */
  centerOn({ tile: [x, y] }: City | Site): void {
    this.camera.x = x + 0.5;
    this.camera.z = y + 0.5;
  }

  lookAt({ x, y }: { x: number; y: number }): void {
    this.camera.x = x;
    this.camera.z = y;
  }

  /** Leva a câmera ao ataque que o jogador não está vendo; com mais de um, um de cada vez. */
  nextAttack(): void {
    const next = this.attacks.filter((a) => a.hidden);
    if (!next.length) return this.showToast(this.attacks.length ? "O único ataque está à vista." : "Nenhum ataque acontecendo agora.");
    // O que nunca foi visitado, do mais novo ao mais antigo; depois, o visitado há mais tempo.
    const attack = next.reduce((a, b) => (b.visited < a.visited ? b : a));
    attack.visited = this.snap.tick;
    this.lookAt(attack);
  }

  /** Definição da construção de um tipo. */
  buildingDef(kind: string): BuildingDef | undefined {
    return this.data.buildings.find((d) => d.id === kind);
  }

  /** Nome de um tipo de construção para o povo do jogador: o Fórum é a Ágora dos gregos. */
  buildingName(kind: string): string {
    return this.nation(this.me.nation)?.buildingNames[kind] ?? this.buildingDef(kind)?.name ?? kind;
  }

  /** Se ali se fazem as pesquisas e eras da Biblioteca: ela mesma e a Grande Biblioteca. */
  isLibrary(kind: string): boolean {
    return kind === LIBRARY || Boolean(this.buildingDef(kind)?.researchesFor.includes(LIBRARY));
  }

  /** A construção de pesquisa selecionada (Biblioteca, Moinho, Quartel, Castelo...), se estiver pronta. */
  get researchBuilding(): Building | null {
    const b = this.selectedBuilding === null ? undefined : this.building(this.selectedBuilding);
    return b?.complete && !isHalted(b) && this.data.buildings.some((d) => d.id === b.kind && d.researches) ? b : null;
  }

  /** Seleciona a próxima Biblioteca do jogador, a Grande Biblioteca inclusive, e leva a câmera até ela. */
  openLibrary(): void {
    const own = this.snap.buildings.filter((b) => b.owner === this.localPlayer && !isHalted(b) && this.isLibrary(b.kind));
    const ready = own.filter((b) => b.complete);
    if (!ready.length) {
      if (this.watching) this.showToast(`${this.empireName(this.me)} está sem Biblioteca pronta.`);
      else this.showToast(own.length ? "A Biblioteca ainda está em obras." : "Construa uma Biblioteca para pesquisar e avançar de era.");
      return;
    }
    this.showBuilding(ready[(ready.findIndex((x) => x.id === this.selectedBuilding) + 1) % ready.length]);
  }

  /** Vai à próxima construção do jogador com uma pesquisa ou era que já pode ser iniciada. */
  selectResearch(): void {
    const ready = this.snap.buildings.filter((b) => {
      if (b.owner !== this.localPlayer || !b.complete || isHalted(b) || b.demolition) return false;
      if (!this.data.buildings.some((d) => d.id === b.kind && d.researches)) return false;
      const { canAdvance, techs } = this.hudInfo(b.id);
      return canAdvance || Object.values(techs).some((t) => t.can);
    }).sort((a, b) => a.id - b.id);
    if (!ready.length) return this.showToast("Nenhuma pesquisa pode ser iniciada agora.");
    const current = this.selectedBuilding ?? -1;
    this.showBuilding(ready.find((b) => b.id > current) ?? ready[0]);
  }

  /** Seleciona a construção e leva a câmera até ela. */
  private showBuilding(b: Building): void {
    this.selectedUnits = [];
    this.selectedBuilding = b.id;
    this.placing = null;
    this.commandMode = "default";
    this.drawer = null;
    this.camera.x = b.tile[0] + b.footprint / 2;
    this.camera.z = b.tile[1] + b.footprint / 2;
  }

  /** Se há um General na seleção: só com ele as tropas andam em formação. */
  get leading(): boolean {
    return this.selectedUnits.some((id) => {
      const u = this.unit(id);
      return u !== undefined && this.isGeneral(u);
    });
  }

  setFormation(formation: Formation): void {
    if (!this.leading) return this.showToast("Só com um General na seleção as tropas entram em formação.");
    this.formation = formation;
    if (this.selectedUnits.length) {
      this.issue({ SetFormation: { owner: this.localPlayer, units: [...this.selectedUnits], formation } });
    }
  }

  // --- Comandos e tempo ---

  /** Dá a ordem agora ou, com `queued`, no fim da fila de tarefas das unidades. */
  order(command: Command, queued: boolean): void {
    this.issue(queued ? { Queue: { command } } : command);
  }

  issue(command: Command): void {
    if (this.mode === "playing" && !this.watching) this.queue.push(command);
  }

  /** Forma o agrupamento `n` com a seleção atual, no lugar do anterior. */
  saveGroup(n: number): void {
    if (!this.selectedUnits.length) return this.showToast("Selecione unidades para formar um agrupamento.");
    this.groups[n] = [...this.selectedUnits];
    this.playSound("click");
    this.showToast(`Agrupamento ${n}: ${this.groups[n].length} ${this.groups[n].length === 1 ? "unidade" : "unidades"}`);
  }

  /** Nas telas de toque: forma um agrupamento novo com a seleção ou, se ela já é um, desfaz esse. */
  toggleGroup(): void {
    const key = [...this.selectedUnits].sort().join();
    const order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    const same = order.find((n) => key && [...this.groupUnits(n)].sort().join() === key);
    const free = order.find((n) => !this.groupUnits(n).length);
    if (same !== undefined) {
      this.groups[same] = [];
      this.showToast(`Agrupamento ${same} desfeito.`);
    } else if (free === undefined) this.showToast("Os dez agrupamentos já estão em uso.");
    else this.saveGroup(free);
  }

  /** Unidades vivas do agrupamento `n`. */
  groupUnits(n: number): number[] {
    return (this.groups[n] ?? []).filter((id) => this.unit(id)?.owner === this.localPlayer);
  }

  selectGroup(n: number): void {
    const alive = this.groupUnits(n);
    if (!alive.length) return this.showToast(`O agrupamento ${n} está vazio.`);
    this.groups[n] = alive;
    this.selectedUnits = [...alive];
    this.selectedBuilding = null;
    this.placing = null;
    this.commandMode = "default";
    this.playSound("click");
  }

  /** Tecla `Delete`: elimina as unidades selecionadas ou demole a construção. */
  deleteSelected(): void {
    if (this.selectedUnits.length) this.disbandSelected();
    else this.demolishSelected();
  }

  /**
   * Mata as unidades selecionadas. Uma unidade comum morre no primeiro toque; um grupo, um General ou o
   * Imperador, só no segundo, para não perder um exército por engano.
   */
  private disbandSelected(): void {
    const ids = [...this.selectedUnits];
    const units = ids.flatMap((id) => this.unit(id) ?? []);
    const officers = units.filter((u) => this.isGeneral(u));
    const now = performance.now();
    // Só vale para a mesma seleção, fora quem morreu entre os dois toques.
    const asked = this.doomed.units.filter((id) => this.unit(id));
    const confirmed = now < this.doomed.until && asked.length === ids.length && ids.every((id) => asked.includes(id));
    // Num botão se toca sem querer: ali a pergunta vale também para uma unidade só.
    if (!confirmed && (touchScreen || ids.length > 1 || officers.length)) {
      this.doomed = { units: ids, until: now + 3500 };
      const ruler = officers.find((u) => u.name !== null);
      const officer = ruler ? this.rulerName(ruler) : officers.length ? "General" : ids.length === 1 ? "esta unidade" : "";
      const who = ids.length === 1 ? officer : `${ids.length} unidades${officer && `, incluindo ${officer}`}`;
      this.playSound("click");
      return this.showToast(`Eliminar ${who}? Aperte Delete de novo para confirmar.`);
    }
    this.doomed = { units: [], until: 0 };
    this.issue({ Disband: { owner: this.localPlayer, units: ids } });
    this.playSound("order");
    this.showToast(ids.length === 1 ? "Unidade eliminada." : `${ids.length} unidades eliminadas.`);
  }

  /** Começa a demolir a construção selecionada. */
  private demolishSelected(): void {
    const b = this.selectedBuilding === null ? undefined : this.building(this.selectedBuilding);
    if (!b) return this.showToast("Selecione unidades para eliminar ou uma construção para demolir.");
    if (b.demolition) return;
    if (b.city !== null && this.snap.cities.filter((c) => c.owner === this.localPlayer).length < 2) {
      return this.showToast("Seu último Centro Urbano não pode ser demolido.");
    }
    if (b.city !== null && this.snap.players.some((p) => p.decadence?.capital === b.city)) {
      return this.showToast("A capital de um império em decadência não pode ser demolida: ele ainda pode retomá-la.");
    }
    this.issue({ Demolish: { owner: this.localPlayer, building: b.id, start: true } });
    this.playSound("order");
  }

  /** A construção selecionada, se ela treinar unidades. */
  get trainingBuilding(): Building | null {
    const b = this.selectedBuilding === null ? undefined : this.building(this.selectedBuilding);
    // As carruagens de comércio saem direto para a rota delas: o mercado não tem ponto de encontro.
    return b && !isHalted(b) && this.data.units.some((d) => d.trainedAt === b.kind && d.class !== "Trade") ? b : null;
  }

  /** Ponto de encontro das unidades treinadas; clicar na própria construção o remove. */
  setRally(x: number, z: number): void {
    const b = this.trainingBuilding;
    if (!b) return;
    const clear = this.buildingAt(this.tileAt(x, z))?.id === b.id;
    this.issue({
      SetRallyPoint: { owner: this.localPlayer, building: b.id, target: clear ? null : [fixed(x), fixed(z)] },
    });
  }

  /** Unidades militares selecionadas, as que podem explorar. */
  private get selectedTroops(): Unit[] {
    return this.selectedUnits.flatMap((id) => this.unit(id) ?? []).filter(isMilitary);
  }

  /** Se só há carruagens de comércio na seleção. */
  get trading(): boolean {
    return this.selectedUnits.length > 0 && this.selectedUnits.every((id) => this.unit(id)?.class === "Trade");
  }

  /** Põe as carruagens selecionadas de volta na rota ou, com `target`, manda-as a esse mercado agora. */
  resumeTrade(target: number | null = null): void {
    const units = this.selectedUnits.filter((id) => this.unit(id)?.route);
    if (target !== null && units.some((id) => this.unit(id)!.route!.overseas.includes(target))) {
      this.showToast("Esse mercado fica do outro lado do mar: construa um Estaleiro para a carruagem ir até lá.");
      return;
    }
    this.issue({ Trade: { owner: this.localPlayer, units, target } });
    this.playSound("order");
  }

  /** Se só há Mercadores na seleção. */
  get merchants(): boolean {
    return this.selectedUnits.length > 0 && this.selectedUnits.every((id) => this.unit(id)?.class === "Merchant");
  }

  /**
   * Manda a seleção ao recurso exclusivo ou à cidade independente. Devolve `false` se ninguém nela tem o que fazer
   * ali, para o clique valer como uma marcha comum.
   */
  settle(site: Site, queued = false): boolean {
    const units = this.selectedUnits.flatMap((id) => this.unit(id) ?? []);
    const merchants = units.some((u) => u.class === "Merchant");
    const troops = units.some(isMilitary);
    if (!merchants && !(troops && site.kind === "City")) return false;
    const name = this.siteName(site);
    if (merchants && site.holder === this.localPlayer) this.showToast(`Você já controla: ${name}.`);
    else if (merchants && site.kind === "Resource" && site.holder !== null) this.showToast(`Outro império já explora: ${name}. Destrua o entreposto dele primeiro.`);
    else if (merchants && site.kind === "Resource" && ![NO_OWNER, this.localPlayer].includes(this.owners[site.tile[1] * this.map.width + site.tile[0]])) {
      this.showToast("Um Mercador não ergue entreposto em território inimigo.");
    } else if (site.kind === "City" && site.holder === null && !merchants) this.showToast(`Para tomar ${name}, as tropas precisam de um Mercador junto.`);
    else if (site.kind === "City" && site.guarded && !troops && site.holder === null) this.showToast(`${name} tem guarda: mande tropas com o Mercador.`);
    this.order({ Settle: { owner: this.localPlayer, units: units.map((u) => u.id), site: site.id } }, queued && merchants && !troops);
    return true;
  }

  /** Se a construção é um mercado em funcionamento do jogador; o Fórum também é. */
  isOwnMarket(b: Building | undefined): boolean {
    return b !== undefined && b.owner === this.localPlayer && b.complete && !isHalted(b) &&
      (this.buildingDef(b.kind)?.worksAs ?? b.kind) === "market";
  }

  /** Se todas as unidades militares selecionadas estão explorando. */
  get exploring(): boolean {
    const troops = this.selectedTroops;
    return troops.length > 0 && troops.every((u) => u.exploring);
  }

  /** Manda as unidades militares selecionadas explorarem o mapa ou, se todas já exploram, pararem. */
  toggleExplore(): void {
    const units = this.selectedTroops.map((u) => u.id);
    if (!units.length) return this.showToast("Selecione unidades militares para explorar o mapa.");
    this.placing = null;
    this.commandMode = "default";
    this.issue({ Explore: { owner: this.localPlayer, units, start: !this.exploring } });
    this.playSound("order");
  }

  /** Tropas selecionadas que lutam: as carruagens de suprimentos não têm modo de combate. */
  private get selectedFighters(): Unit[] {
    return this.selectedTroops.filter((u) => u.class !== "Supply");
  }

  /** Modos de combate das tropas selecionadas; mais de um, se elas diferem. */
  get stances(): Stance[] {
    return [...new Set(this.selectedFighters.map((u) => u.stance))].sort();
  }

  /** Muda o modo de combate das tropas selecionadas ou, sem `stance`, passa ao próximo. */
  setStance(stance?: Stance): void {
    const units = this.selectedFighters.map((u) => u.id);
    if (!units.length) return this.showToast("Selecione tropas para mudar o modo de combate.");
    const order: Stance[] = ["Attack", "Defend", "Hold"];
    const next = stance ?? order[(order.indexOf(this.selectedFighters[0].stance) + 1) % order.length];
    this.issue({ SetStance: { owner: this.localPlayer, units, stance: next } });
    this.playSound("order");
  }

  isGeneral(unit: Unit): boolean {
    return this.data.units.some((d) => d.id === unit.kind && d.command);
  }

  /** O Imperador de um jogador, se houver um vivo. */
  rulerOf(player: number): Unit | undefined {
    return this.snap.units.find((u) => u.owner === player && u.name !== null);
  }

  /** Título e nome, como em "Faraó Ramsés II". */
  rulerName(unit: Unit): string {
    return `${this.playerNation(unit.owner)?.emperorTitle ?? "Imperador"} ${unit.name}`;
  }

  /** Seleciona o Imperador do jogador e leva a câmera até ele. */
  showRuler(): void {
    const ruler = this.rulerOf(this.localPlayer);
    if (!ruler) return;
    this.selectedUnits = [ruler.id];
    this.selectedBuilding = null;
    this.camera.x = ruler.x;
    this.camera.z = ruler.y;
  }

  /** Tropas do grupo de um General. */
  troopsOf(general: number): Unit[] {
    return this.snap.units.filter((u) => u.commander === general);
  }

  /** As tropas selecionadas junto com um General formam o grupo dele. */
  private assignCommand(): void {
    const units = this.selectedUnits.flatMap((id) => this.unit(id) ?? []).filter(isMilitary);
    const generals = units.filter((u) => this.isGeneral(u)).length;
    const key = `${this.worldId}:${units.map((u) => u.id).sort((a, b) => a - b)}`;
    if (key === this.commandKey) return;
    this.commandKey = key;
    if (generals && units.length > generals) {
      this.issue({ AssignCommand: { owner: this.localPlayer, units: units.map((u) => u.id) } });
    }
  }

  /** Seleciona, com cada General da seleção, o grupo dele. Sem nenhum na seleção, vai ao próximo General. */
  selectCommand(): void {
    const own = this.snap.units.filter((u) => u.owner === this.localPlayer && this.isGeneral(u));
    if (!own.length) return this.showToast("Você não tem nenhum General. Treine um no Castelo.");
    let generals = own.filter((u) => this.selectedUnits.includes(u.id));
    if (!generals.length) {
      generals = [own[0]];
      this.camera.x = own[0].x;
      this.camera.z = own[0].y;
    }
    const units = generals.flatMap((g) => [g, ...this.troopsOf(g.id)]).map((u) => u.id);
    this.selectedUnits = units;
    this.selectedBuilding = null;
    this.placing = null;
    this.commandMode = "default";
    this.playSound("click");
    if (units.length === generals.length) this.showToast("Selecione tropas junto com o General para formar o grupo dele.");
  }

  /** Com `facing`, um vetor de comprimento 1, as unidades ficam viradas para lá ao chegar. */
  moveSelected(x: number, z: number, queued = false, facing: Tile | null = null): void {
    this.order({
      MoveUnits: {
        owner: this.localPlayer,
        units: [...this.selectedUnits],
        target: [fixed(x), fixed(z)],
        formation: this.formation,
        facing: facing && [fixed(facing[0]), fixed(facing[1])],
      },
    }, queued);
  }

  advance(dt: number): void {
    if (this.mode === "playing") this.settleBattle();
    this.toast.seconds = Math.max(0, this.toast.seconds - dt);
    if (this.mode !== "playing") {
      this.queue.length = 0;
      return;
    }
    this.assignCommand();
    const speed = this.watching?.speed ?? 1;
    this.pendingTime = Math.min(this.pendingTime + dt * speed, 0.25 * Math.max(1, speed));
    let stepped = false;
    const started = performance.now();
    while (this.pendingTime >= TICK_SECONDS) {
      // Acelerada demais para o aparelho, a partida anda no ritmo que der, sem travar a tela.
      if (speed > 1 && performance.now() - started > 20) {
        this.pendingTime %= TICK_SECONDS;
        break;
      }
      if (!this.tick()) {
        this.pendingTime = Math.min(this.pendingTime, TICK_SECONDS);
        break;
      }
      this.pendingTime -= TICK_SECONDS;
      stepped = true;
    }
    if (stepped) this.refresh();
    this.alpha = Math.min(1, this.pendingTime / TICK_SECONDS);
  }

  private tick(): boolean {
    const commands = this.queue;
    this.queue = [];
    if (!this.net?.active) {
      this.sim.call("step", { commands, ticks: 1 });
      return true;
    }
    try {
      const result = this.sim.call("netTick", { commands });
      platform.net?.send(result.send);
      this.queue = result.requeue;
      this.net.turn = result.turn;
      if (result.desync && !this.net.desync) this.showToast("Alerta: as partidas dessincronizaram!");
      this.net.desync = result.desync;
      return result.stepped;
    } catch (error) {
      this.dropNet(`Erro no multiplayer: ${message(error)}`);
      return false;
    }
  }

  /** Relê o estado da simulação depois de avançar ou trocar o mundo. */
  private refresh(): void {
    this.snap = this.sim.call("snapshot");
    this.units = new Map(this.snap.units.map((u) => [u.id, u]));
    this.buildings = new Map(this.snap.buildings.map((b) => [b.id, b]));
    if (this.snap.territoryVersion !== this.territoryVersion) {
      this.territoryVersion = this.snap.territoryVersion;
      const before = this.owners;
      this.owners = this.sim.grid(2);
      this.noteChanges(before, this.owners);
    }
    if (this.snap.roadVersion !== this.roadVersion) {
      this.roadVersion = this.snap.roadVersion;
      this.roads = this.sim.call("roads");
    }
    const fogKey = `${this.localPlayer}:${this.me.fogVersion}`;
    if (fogKey !== this.fogKey) {
      this.fogKey = fogKey;
      const before = this.fog;
      this.fog = this.sim.grid(3, this.localPlayer);
      this.noteChanges(before, this.fog);
    }
    this.selectedUnits = this.selectedUnits.filter((id) => this.unit(id)?.owner === this.localPlayer);
    if (this.selectedUnits.length || this.selectedBuilding !== null) this.selectedSite = null;
    const selected = this.selectedBuilding;
    if (selected !== null && this.building(selected)?.owner !== this.localPlayer) this.selectedBuilding = null;
  }

  /** Marca todos os pedaços do mapa atual como mudados. */
  private resetChanges(): void {
    const { width, height } = this.snap;
    this.changes = new Uint32Array(Math.ceil(width / CHUNK) * Math.ceil(height / CHUNK)).fill(++this.lastChange);
  }

  /** Marca os pedaços com algum tile diferente entre duas versões de uma grade, e os vizinhos que ele encosta. */
  private noteChanges(before: Uint8Array<ArrayBuffer>, after: Uint8Array<ArrayBuffer>): void {
    const { width, height } = this.snap;
    const columns = Math.ceil(width / CHUNK);
    if (before.length !== after.length || this.changes.length !== columns * Math.ceil(height / CHUNK)) return this.resetChanges();
    this.lastChange++;
    // De quatro em quatro tiles: num mapa imenso quase todos são iguais.
    const words = before.length >> 2;
    const [a, b] = [new Uint32Array(before.buffer, 0, words), new Uint32Array(after.buffer, 0, words)];
    const mark = (i: number) => {
      const [x, y] = [i % width, Math.floor(i / width)];
      if (before[i] === after[i]) return;
      for (const ty of [Math.max(0, y - 1), Math.min(height - 1, y + 1)]) {
        for (const tx of [Math.max(0, x - 1), Math.min(width - 1, x + 1)]) {
          this.changes[Math.floor(ty / CHUNK) * columns + Math.floor(tx / CHUNK)] = this.lastChange;
        }
      }
    };
    for (let w = 0; w < words; w++) if (a[w] !== b[w]) for (let i = 4 * w; i < 4 * w + 4; i++) mark(i);
    for (let i = 4 * words; i < before.length; i++) mark(i);
  }

  /** Número que cresce quando a névoa ou as fronteiras mudam no pedaço do tile. */
  chunkVersion(tx: number, ty: number): number {
    return this.changes[Math.floor(ty / CHUNK) * Math.ceil(this.map.width / CHUNK) + Math.floor(tx / CHUNK)];
  }

  /** Cidade cujo centro urbano está selecionado. */
  get selectedCity(): City | undefined {
    return this.selectedBuilding === null ? undefined
      : this.snap.cities.find((c) => c.building === this.selectedBuilding);
  }

  /** Áreas mostradas no terreno: o alcance da cidade, da proteção das carruagens ou do comando dos Generais. */
  get selectedAreas(): { tile: Tile; range: number }[] {
    const city = this.selectedCity;
    if (city) return [city];
    return this.selectedUnits.flatMap((id) => {
      const u = this.unit(id);
      const def = u && this.data.units.find((d) => d.id === u.kind);
      const range = def?.supplyRadius || def?.command?.radius;
      return u && range ? [{ tile: [Math.floor(u.x), Math.floor(u.y)] as Tile, range }] : [];
    });
  }

  /** Versão da camada de fronteiras, névoa e áreas selecionadas. */
  get overlayKey(): string {
    const areas = this.selectedAreas.map((a) => `${a.tile}/${a.range}`).join(";");
    return `${this.worldId}:${this.territoryVersion}:${this.fogKey}:${this.foggy}:${areas}`;
  }

  private worldReplaced(): void {
    this.worldId++;
    this.lastRival = -1;
    this.queue = [];
    this.doomed = { units: [], until: 0 };
    this.pendingTime = 0;
    this.selectedUnits = [];
    this.groups = [];
    this.selectedBuilding = this.selectedSite = null;
    this.placing = null;
    this.commandMode = "default";
    this.drawer = null;
    this.territoryVersion = this.roadVersion = -1;
    this.fogKey = "";
    this.refresh();
    this.resetChanges();
    this.lesson = this.watching = null;
    this.saveSlot = null;
    this.savedTick = -1;
    const { width, height, seed, climate } = this.snap;
    const climates = this.sim.grid(4);
    const map = {
      width, height, seed, climate,
      heights: new Float32Array(this.sim.grid(0).buffer as ArrayBuffer),
      tiles: this.sim.grid(1),
      climates: climates.length ? climates : null,
    };
    this.map = { ...map, relief: buildRelief(map) };
    this.focusCity(true);
  }

  // --- Partidas e saves ---

  /** `demo` monta uma enseada com navios e uma aeronave, para conferir os modelos. */
  private newMatch(demo = false, { seed, map, size, options }: MapChoice = this.setup, rivals = this.setup.enemies.slice(0, this.opponents)): void {
    const { player, ai } = this.setup;
    this.closeNet();
    const nations = [player, ...rivals].map((i) => this.data.nations[i].id);
    this.sim.call("newMatch", { seed, map, size, options, nations, ai, demo });
    this.worldReplaced();
  }

  /** Se o mapa escolhido é pré-definido: sempre igual, sem semente nem opções. */
  get presetMap(): boolean {
    return Boolean(this.data.maps.find((m) => m.id === this.setup.map)?.preset);
  }

  /** O mapa aleatório da partida em andamento, para guardar; nulo nos outros e nos de saves antigos. */
  get playedMap(): SavedMap | null {
    const { plan, players } = this.snap;
    const size = this.data.mapSizes.find((s) => s.tiles === plan?.side)?.id;
    if (!plan || !size || this.lesson || this.data.maps.find((m) => m.id === plan.kind)?.preset !== false) return null;
    return { map: plan.kind, size, seed: plan.seed, options: plan.options, opponents: players.length - 1 };
  }

  isSaved(map: SavedMap): boolean {
    return this.savedMaps.some((m) => mapKey(m) === mapKey(map));
  }

  /** Guarda o mapa, ou o tira da lista se já estava nela. */
  toggleSavedMap({ map, size, seed, options, opponents }: SavedMap): void {
    const chosen: SavedMap = { map, size, seed, options: { ...options }, opponents };
    const others = this.savedMaps.filter((m) => mapKey(m) !== mapKey(chosen));
    this.savedMaps = others.length < this.savedMaps.length ? others : [chosen, ...others];
    localStorage.setItem(MAPS_KEY, JSON.stringify(this.savedMaps));
    this.uiVersion++;
  }

  /** Quantos oponentes o tamanho de mapa escolhido comporta. */
  get maxOpponents(): number {
    return this.data.mapSizes.find((s) => s.id === this.setup.size)?.maxOpponents ?? 1;
  }
  /** Oponentes da próxima partida. Um mapa menor não esquece quantos o jogador queria. */
  get opponents(): number {
    return Math.min(this.setup.opponents, this.maxOpponents);
  }

  /** Um oponente que voltou à lista pode ter a civilização de outro lado: nesse caso, passa a ser sorteado. */
  settleRivals(opponents = this.opponents): void {
    const { setup, drawn } = this;
    const taken = new Set(drawn.player ? [] : [setup.player]);
    for (let i = 0; i < opponents; i++) {
      if (drawn.enemies[i]) continue;
      if (taken.has(setup.enemies[i])) drawn.enemies[i] = true;
      else taken.add(setup.enemies[i]);
    }
  }

  /** Sorteia os lados marcados em `drawn`, sem repetir impérios. */
  private drawNations(opponents = this.opponents): void {
    this.settleRivals(opponents);
    const { setup, drawn } = this;
    const taken = new Set(setup.enemies.slice(0, opponents).filter((_, i) => !drawn.enemies[i]));
    if (!drawn.player) taken.add(setup.player);
    const pick = () => {
      const free = [...this.data.nations.keys()].filter((i) => !taken.has(i));
      const chosen = free[Math.floor(Math.random() * free.length)];
      taken.add(chosen);
      return chosen;
    };
    if (drawn.player) setup.player = pick();
    for (let i = 0; i < opponents; i++) if (drawn.enemies[i]) setup.enemies[i] = pick();
  }

  startMatch(): void {
    this.drawNations();
    this.abandonBattle();
    this.refreshCampaign();
    this.newMatch();
    this.setMode("playing");
    const label = this.data.difficulties.find((d) => d.id === this.setup.ai)?.label;
    const [rival, ...others] = this.rivals.map((p) => this.nation(p.nation)?.name);
    this.showToast(`${this.nation(this.me.nation)?.name} vs ${others.length ? `${others.length + 1} impérios` : rival} (IA ${label})`);
  }

  /** O globo da Grande partida, no tamanho escolhido. É sempre o mesmo mapa. */
  grandMap(size = this.grandSize): MapChoice {
    return { map: "World", size, seed: 1, options: DEFAULT_OPTIONS };
  }

  /** Uma partida única no globo, com todas as civilizações. */
  startGrandMatch(): void {
    // Só o jogador se sorteia: as outras jogam todas, e a lista de rivais de Nova Partida fica como estava.
    if (this.drawn.player) this.setup.player = Math.floor(Math.random() * this.data.nations.length);
    this.abandonBattle();
    this.refreshCampaign();
    this.newMatch(false, this.grandMap(), [...this.data.nations.keys()].filter((i) => i !== this.setup.player));
    this.setMode("playing");
    const label = this.data.difficulties.find((d) => d.id === this.setup.ai)?.label;
    this.showToast(`${this.nation(this.me.nation)?.name} contra o mundo: ${this.data.nations.length - 1} impérios (IA ${label})`);
  }

  /** Abre a partida preparada de uma lição do tutorial, do começo. */
  startLesson(id: string): void {
    this.closeNet();
    this.abandonBattle();
    this.refreshCampaign();
    const { spots, squads } = this.sim.call("tutorial", { lesson: id });
    this.worldReplaced();
    this.formation = "Box";
    this.lesson = { id, step: 0, spots, squads, before: null, state: "playing" };
    this.setMode("playing");
    this.playSound("age");
  }

  /** Uma partida em que a IA Difícil joga pelos dois lados, com civilizações e mapa sorteados. */
  startWatching(): void {
    this.closeNet();
    this.abandonBattle();
    this.refreshCampaign();
    const pick = <T>(list: T[]): T => list.splice(Math.floor(Math.random() * list.length), 1)[0];
    const nations = this.data.nations.map((n) => n.id);
    this.sim.call("newMatch", {
      seed: Math.floor(Math.random() * 100_000), map: pick([...WATCHED_MAPS]), size: "Small", options: DEFAULT_OPTIONS,
      nations: [pick(nations), pick(nations)], ai: "Hard", watch: true,
    });
    this.worldReplaced();
    this.watching = { speed: 1, follow: true, comments: [], shown: -1 };
    this.setMode("playing");
    this.playSound("age");
  }

  /** Encerra a lição em andamento; `won` a marca como concluída no menu. */
  finishLesson(won: boolean): void {
    if (!this.lesson) return;
    this.lesson.state = won ? "done" : "lost";
    if (!won) return;
    this.lessonsDone.add(this.lesson.id);
    localStorage.setItem(LESSONS_KEY, JSON.stringify([...this.lessonsDone]));
    this.playSound("victory");
  }

  /** A lição depois da atual, se houver. */
  get nextLesson(): string | null {
    return LESSONS[LESSONS.findIndex((l) => l.id === this.lesson?.id) + 1]?.id ?? null;
  }

  // --- Jogos salvos ---

  /** Relê a biblioteca. Um save sem ficha, como o das versões antigas, ganha uma a partir da própria partida. */
  async refreshSaves(): Promise<void> {
    try {
      const saves: SaveInfo[] = [];
      for (const { id, info, changed } of await platform.library.list()) {
        // O save antigo pode ter sido regravado por uma versão antiga do jogo.
        const stale = id === LEGACY_SAVE && changed !== null && info?.savedAt !== changed;
        saves.push(info && !stale ? info : await this.describeSave(id, info?.name, changed));
      }
      this.saves = saves.sort(byNewest);
    } catch (error) {
      console.warn("biblioteca de jogos salvos indisponível", error);
      this.showToast(`Não foi possível ler os jogos salvos: ${message(error)}`);
    }
    this.uiVersion++;
  }

  private async describeSave(id: string, name: string | undefined, savedAt: number | null): Promise<SaveInfo> {
    try {
      const text = await platform.library.read(id);
      const about: Described = this.sim.call("describe", unwrap(text ?? ""));
      const summary = summarize(this.data, about);
      const info: SaveInfo = { ...summary, id, savedAt, picture: null, name: name ?? this.suggestSaveName(summary) };
      await platform.library.write(info, null).catch((error) => console.warn("ficha do jogo salvo não guardada", error));
      return info;
    } catch (error) {
      console.warn(`jogo salvo ${id} não abre`, error);
      this.brokenSaves.add(id);
      return { id, name: name ?? "Partida de outra versão", savedAt, tick: 0, nation: "", age: 0, rivals: [], map: null, campaign: null, picture: null };
    }
  }

  /** Onde a partida salva se passa, como "Arquipélago" ou "Invasão: Itália". */
  savePlace(info: Pick<SaveInfo, "map" | "campaign">): string {
    return placeOf(this.data, info, (id) => this.data.sectorNames[id] ?? id);
  }

  private suggestSaveName(info: Pick<SaveInfo, "nation" | "map" | "campaign">): string {
    return suggestName(this.nation(info.nation)?.name ?? info.nation, this.savePlace(info), this.saves.map((s) => s.name));
  }

  /** O jogo salvo desta partida, que Salvar atualiza; indefinido se ela ainda não foi salva. */
  get currentSave(): SaveInfo | undefined {
    return this.saves.find((s) => s.id === this.saveSlot);
  }

  /** Salva a partida: por cima do jogo salvo dela ou, com `fresh` ou na primeira vez, num novo. */
  async save(fresh = false): Promise<void> {
    if (this.lesson) return this.showToast("As lições não são salvas: cada uma recomeça do início.");
    if (this.watching) return this.showToast("Esta partida não é salva: você só está assistindo.");
    if (this.saving) return;
    this.saving = true;
    try {
      const { worldId, snap: { tick } } = this;
      // Uma batalha da campanha leva a campanha junto, para continuar valendo o setor.
      const ron: string = this.sim.call("save");
      const campaign: string | null = this.campaign?.battle ? this.sim.call("campaignSave") : null;
      const old = fresh ? undefined : this.currentSave;
      const summary = summarize(this.data, { ...this.snap, campaign: this.campaign });
      const info: SaveInfo = {
        ...summary, id: old?.id ?? newId(), name: old?.name ?? this.suggestSaveName(summary), savedAt: Date.now(), picture: this.takePicture(),
      };
      await platform.library.write(info, campaign ? JSON.stringify({ ron, campaign }) : ron);
      this.saves = [info, ...this.saves.filter((s) => s.id !== info.id)];
      this.brokenSaves.delete(info.id);
      // Enquanto gravava, o jogador pode ter aberto outra partida.
      if (this.worldId === worldId) {
        this.saveSlot = info.id;
        this.savedTick = tick;
      }
      this.uiVersion++;
      this.playSound("complete");
      this.showToast(`Partida salva: ${info.name}`);
    } catch (error) {
      this.showToast(`Erro ao salvar: ${message(error)}`);
    } finally {
      this.saving = false;
    }
  }

  /** F9: volta ao jogo salvo desta partida ou, se ela não tem um, abre a biblioteca. */
  async quickLoad(): Promise<void> {
    const mine = this.currentSave;
    if (mine) return this.load(mine.id);
    if (this.mode === "playing") this.setMode("paused");
    else if (this.mode === "campaign") this.setMode("menu");
    this.openPage("saves");
  }

  /** O que se perde ao abrir esse jogo salvo agora; nulo se nada. */
  async loadRisk({ campaign }: SaveInfo): Promise<string | null> {
    const risks: string[] = [];
    if (this.mode === "paused" && !this.lesson && !this.watching && this.snap.winner === null && this.snap.tick !== this.savedTick) {
      risks.push("O que você jogou nesta partida desde que a salvou se perde.");
    }
    if (campaign) {
      await this.readCampaign();
      const c = this.campaign;
      if (c && !c.lost && (c.turn !== campaign.turn || c.nation !== campaign.nation)) {
        risks.push(`Esta batalha é de uma campanha no turno ${campaign.turn} (${this.nation(campaign.nation)?.name}). ` +
          `Ao terminar, ela toma o lugar da campanha atual, que está no turno ${c.turn} (${this.nation(c.nation)?.name}).`);
      } else if (c && c.fought.length > (campaign.fought ?? 0)) {
        risks.push("Esta batalha é de antes das últimas invasões do turno. Ao terminar, a campanha volta para ela, e o que veio depois se perde.");
      }
    }
    return risks.length ? risks.join(" ") : null;
  }

  async load(id: string): Promise<void> {
    let text: string | null;
    try {
      text = await platform.library.read(id);
      if (text === null) throw new Error("o arquivo não está mais lá");
    } catch (error) {
      return this.showToast(`Erro ao carregar: ${message(error)}`);
    }
    try {
      this.openSaved(unwrap(text));
    } catch (error) {
      console.warn(`jogo salvo ${id} não abre`, error);
      this.brokenSaves.add(id);
      this.uiVersion++;
      return this.showToast("Este jogo salvo não abre nesta versão do jogo.");
    }
    // O save antigo não se regrava: Salvar cria um novo.
    if (id !== LEGACY_SAVE) this.saveSlot = id;
    this.savedTick = this.snap.tick;
    this.showToast(`Partida carregada: ${this.saves.find((s) => s.id === id)?.name ?? ""}`);
  }

  async renameSave(id: string, name: string): Promise<void> {
    const info = this.saves.find((s) => s.id === id);
    const chosen = name.trim().slice(0, MAX_NAME);
    if (!info || !chosen || chosen === info.name) return;
    try {
      await platform.library.write({ ...info, name: chosen }, null);
      info.name = chosen;
      this.uiVersion++;
    } catch (error) {
      this.showToast(`Erro ao renomear: ${message(error)}`);
    }
  }

  async deleteSave(id: string): Promise<void> {
    try {
      await platform.library.remove(id);
      this.saves = this.saves.filter((s) => s.id !== id);
      this.brokenSaves.delete(id);
      if (this.saveSlot === id) {
        this.saveSlot = null;
        this.savedTick = -1;
      }
      this.uiVersion++;
    } catch (error) {
      this.showToast(`Erro ao apagar: ${message(error)}`);
    }
  }

  /** Troca a partida pela salva. Se ela não abrir, dá erro, e a atual continua como estava. */
  private openSaved({ ron, campaign }: SavedText): void {
    this.sim.call("load", { ron, campaign });
    this.closeNet();
    if (campaign) this.settled = null;
    else this.abandonBattle();
    this.refreshCampaign();
    this.worldReplaced();
    this.setMode("playing");
    this.playSound("age");
  }

  /**
   * Guarda a partida em andamento sem avisar: o celular pode fechar o jogo assim que ele sai da tela.
   * Fica fora da biblioteca, para nunca tomar o lugar de um jogo que o jogador salvou.
   */
  autosave(): void {
    if (!touchScreen || this.net || this.lesson || this.watching || (this.mode !== "playing" && this.mode !== "paused")) return;
    this.hasAutosave = (this.snap.winner === null && !this.fallen) || this.campaign?.battle != null;
    if (!this.hasAutosave) return platform.saves.forget("autosave");
    const campaign = this.campaign && this.sim.call("campaignSave");
    const { saveSlot: slot, savedTick } = this;
    platform.saves.write("autosave", JSON.stringify({ ron: this.sim.call("save"), campaign, slot, savedTick })).catch((error) => {
      // Sem espaço no aparelho, ficaria a partida anterior, que já não é esta.
      platform.saves.forget("autosave");
      this.hasAutosave = false;
      this.showToast(`Não foi possível guardar a partida: ${message(error)}`);
    });
  }

  /** Volta à partida interrompida. */
  async resumeAutosave(): Promise<void> {
    try {
      const { ron, campaign, slot = null, savedTick = -1 } = JSON.parse((await platform.saves.read("autosave")) ?? "null");
      this.openSaved({ ron, campaign });
      this.saveSlot = slot;
      this.savedTick = savedTick;
    } catch (error) {
      platform.saves.forget("autosave");
      this.hasAutosave = false;
      this.uiVersion++;
      this.showToast(`Não foi possível continuar a partida: ${message(error)}`);
    }
  }

  returnToMenu(): void {
    const sector = this.settled && this.campaign?.battle?.sector;
    if (sector) {
      // A batalha acabou: não há o que continuar.
      if (touchScreen) platform.saves.forget("autosave");
      this.hasAutosave = false;
    } else this.autosave();
    this.closeNet();
    this.abandonBattle();
    this.refreshCampaign();
    if (sector) this.showToast(`${this.sectorName(sector)}: a vitória está guardada na campanha.`);
    this.setMode("menu");
    if (this.lesson || this.watching) this.openPage("tutorial");
  }

  // --- Campanha ---

  /** Sai da batalha da campanha. Se ela já estava ganha, a vitória vale do mesmo jeito. */
  private abandonBattle(): void {
    if (this.settled) this.sim.call("campaignLoad", { ron: this.settled });
    else this.sim.call("campaignAbandon");
    this.settled = null;
  }

  /** Vencida a batalha, guarda logo a campanha com o resultado, para ele valer por onde quer que se saia, até fechando o jogo. */
  private settleBattle(): void {
    if (this.settled || !this.battleWon) return;
    this.settled = this.sim.call("campaignSettled");
    if (this.settled) void this.saveCampaign(this.settled);
  }

  private refreshCampaign(): void {
    this.campaign = this.sim.call("campaignView");
    this.uiVersion++;
  }

  /** Põe em `campaign` a campanha salva, se houver uma e outra não estiver aberta. */
  private async readCampaign(): Promise<void> {
    if (this.campaign) return;
    const ron = await platform.saves.read("campaign");
    if (ron === null) return;
    try {
      this.sim.call("campaignLoad", { ron });
      this.refreshCampaign();
    } catch (error) {
      this.showToast(`A campanha salva não pode continuar: ${message(error)}`);
    }
  }

  /** A escolha entre os dois modos da Conquista do Mundo. */
  async openConquest(): Promise<void> {
    this.openPage("conquest");
    await this.readCampaign();
  }

  /** Continua a campanha do mapa-múndi ou prepara outra. */
  openWorldMap(): void {
    this.setMode("menu");
    this.openPage("worldmap");
  }

  /** Continua a campanha aberta ou salva; sem nenhuma, começa uma. */
  async openCampaign(): Promise<void> {
    this.closeNet();
    await this.readCampaign();
    if (this.campaign) this.setMode("campaign");
    else this.newCampaign();
  }

  /** O save da campanha anterior só é trocado no fim do primeiro turno desta. */
  newCampaign(): void {
    this.closeNet();
    const { ai, goal } = this.conquest;
    const seed = Math.floor(Math.random() * 2 ** 32);
    this.sim.call("campaignNew", { nation: this.data.nations[this.setup.player].id, ai, goal, seed });
    this.sector = this.boardOrder = this.marched = null;
    this.empires = false;
    this.newspaper = false;
    this.refreshCampaign();
    this.setMode("campaign");
  }

  /** Guarda a campanha sem avisar, a cada passo dela. */
  private async saveCampaign(ron: string = this.sim.call("campaignSave")): Promise<void> {
    try {
      await platform.saves.write("campaign", ron);
    } catch (error) {
      this.showToast(`Erro ao salvar campanha: ${message(error)}`);
    }
  }

  chooseSector(id: string | null): void {
    this.sector = id;
    this.boardOrder = null;
    this.uiVersion++;
  }

  showEmpires(open: boolean): void {
    this.empires = open;
    this.uiVersion++;
  }

  /** Monta a ordem de levar peças de um setor a um vizinho, com quantas puderem ir. */
  planOrder(from: string, to: string): void {
    this.sector = from;
    this.boardOrder = { from, to, pieces: 1 };
    this.resizeOrder(Infinity);
  }

  resizeOrder(pieces: number): void {
    const { boardOrder: order, campaign: c } = this;
    if (!order || !c) return;
    const { ready } = c.sectors.find((s) => s.id === order.from)!;
    const attack = c.sectors.find((s) => s.id === order.to)!.owner !== c.nation;
    order.pieces = Math.max(1, Math.min(pieces, ready, attack ? c.maxAttack : ready));
    this.uiVersion++;
  }

  marchPieces(): void {
    const { boardOrder: order } = this;
    if (!order) return;
    this.sim.call("campaignMarch", order);
    this.marched = { ...order, at: performance.now() };
    this.playSound("click");
    this.piecesChanged(order.to);
  }

  placePiece(sector: string): void {
    this.sim.call("campaignPlace", { sector });
    this.playSound("complete");
    this.piecesChanged(sector);
  }

  private piecesChanged(sector: string | null): void {
    this.chooseSector(sector);
    this.refreshCampaign();
    void this.saveCampaign();
  }

  readNewspaper(open: boolean): void {
    this.newspaper = open;
    // Um aviso ainda na tela ficaria por cima dele.
    if (open) this.toast.seconds = 0;
    this.uiVersion++;
  }

  private sectorName(id: string): string {
    return this.campaign?.sectors.find((s) => s.id === id)?.name ?? id;
  }

  /** A partida é num mapa que junta `from`, um setor do jogador, e o atacado. */
  invade(sector: string, from: string, pieces: number): void {
    this.closeNet();
    const { overseas } = this.sim.call("campaignInvade", { sector, from, pieces });
    this.startBattle(`Invasão: ${this.sectorName(sector)}, a partir ${ofSector({ id: from, name: this.sectorName(from) })}`, overseas);
  }

  /** Vai a campo contra quem ataca um setor do jogador. */
  defend(): void {
    this.closeNet();
    const { from, sector, overseas } = this.sim.call("campaignDefend");
    this.startBattle(`Defesa: ${this.sectorName(sector)}, contra um ataque que vem ${ofSector({ id: from, name: this.sectorName(from) })}`, overseas);
  }

  private startBattle(title: string, overseas: boolean): void {
    this.refreshCampaign();
    this.worldReplaced();
    this.setMode("playing");
    this.playSound("age");
    this.showToast(`${title}. Contra ${this.empireName(this.rivals[0])}. Tome a capital do rival e derrube o império dele para vencer.${overseas ? " Ele está do outro lado do mar: com um Estaleiro, suas tropas embarcam." : ""}`);
  }

  trustGarrison(): void {
    const sector = this.campaign!.threat!.sector;
    const held = this.sim.call("campaignGarrison");
    this.playSound(held ? "complete" : "combat");
    this.turnEnded(`${this.sectorName(sector)}: ${held ? "a guarnição resistiu" : "a guarnição caiu, e o setor foi perdido"}.`);
  }

  passTurn(): void {
    this.sim.call("campaignPass");
    this.turnEnded("Turno encerrado.");
  }

  /** Um passo da campanha terminou: guarda-o e abre o jornal, que só sai com o turno completo. */
  private turnEnded(text: string): void {
    const before = this.campaign?.winner ?? null;
    this.chooseSector(null);
    this.empires = false;
    this.refreshCampaign();
    this.newspaper = !this.campaign!.threat;
    void this.saveCampaign();
    const { winner = null, nation, threat } = this.campaign!;
    if (winner !== before && winner === nation) this.playSound("victory");
    // Com o turno completo, o que houve está no jornal.
    if (threat) this.showToast(`${text} ${this.sectorName(threat.sector)} está sob ataque!`);
    else this.toast.seconds = 0;
  }

  /** Encerra a partida da campanha e volta ao mapa-múndi; sem a vitória, conta como derrota. */
  finishBattle(): void {
    if (touchScreen) platform.saves.forget("autosave");
    this.hasAutosave = false;
    const defending = this.campaign?.battle?.attacker !== this.campaign?.nation;
    const { from = null, pieces = 1 } = this.campaign?.battle ?? {};
    const result = this.sim.call("campaignFinish");
    this.settled = null;
    if (result?.won) this.playSound("victory");
    const name = this.sectorName(result?.sector ?? "");
    if (defending) this.turnEnded(result?.won ? `${name}: território defendido!` : `${name}: setor perdido.`);
    else {
      // A vez continua: as outras peças ainda podem agir, e o jornal só sai quando o jogador encerrar o turno.
      if (result?.won && from) this.marched = { from, to: result.sector, pieces, at: performance.now() };
      this.piecesChanged(result?.won ? result.sector : from);
      this.showToast(result?.won ? `${name}: setor conquistado! Uma peça nova chega no próximo turno.` : `${name}: a invasão falhou e custou uma peça.`);
    }
    this.setMode("campaign");
  }

  // --- Multiplayer (as linhas TCP passam pelo Electron) ---

  async hostMatch(): Promise<void> {
    this.drawNations(1);
    const { player, enemies: [enemy], seed, map, size, options } = this.setup;
    const address = platform.env.ROE_BIND ?? `0.0.0.0:${NET_PORT}`;
    this.sim.call("netHost", {
      handshake: {
        mapSeed: seed,
        mapKind: map,
        mapSize: size,
        mapOptions: options,
        hostNation: this.data.nations[player].id,
        clientNation: this.data.nations[enemy].id,
      },
    });
    await this.openLobby(true, `Abrindo ${address}...`, () => platform.net!.host(address));
  }

  async joinMatch(): Promise<void> {
    this.sim.call("netJoin");
    const address = this.joinAddress;
    await this.openLobby(false, `Conectando a ${address}...`, () => platform.net!.connect(address));
  }

  private async openLobby(host: boolean, status: string, open: () => Promise<void>): Promise<void> {
    const session = { active: false, status, host, turn: 0, desync: false };
    this.net = session;
    this.listenNet();
    this.setMode("lobby");
    try {
      await open();
    } catch (error) {
      if (this.net === session) this.dropNet(`Falha na conexão: ${message(error)}`);
    }
  }

  listenNet(): void {
    platform.net?.listen((event) => this.onNet(event));
  }

  private onNet(event: platform.NetEvent): void {
    if (!this.net) return;
    try {
      if (event.type === "listening") this.net.status = `Hospedando em ${event.address}. Aguardando oponente...`;
      else if (event.type === "closed") return this.dropNet(`Multiplayer encerrado: ${event.reason}`);
      else if (event.type === "connected") {
        this.net.status = "Conectado. Preparando a partida...";
        if (this.net.host) this.startNetMatch();
      } else {
        const ready = this.sim.call("netReceive", { line: event.line });
        if (ready && !this.net.active) this.startNetMatch();
      }
      this.uiVersion++;
    } catch (error) {
      this.dropNet(`Erro no multiplayer: ${message(error)}`);
    }
  }

  private startNetMatch(): void {
    const start = this.sim.call("netStart");
    platform.net!.send(start.send);
    this.net!.active = true;
    this.localPlayer = start.player;
    this.abandonBattle();
    this.refreshCampaign();
    this.worldReplaced();
    this.setMode("playing");
    this.playSound("age");
    const [a, b] = start.nations.map((id: string) => this.nation(id)?.name);
    this.showToast(`Multiplayer iniciado: ${a} vs ${b}`);
  }

  private dropNet(reason: string): void {
    this.closeNet();
    if (this.mode === "lobby") this.setMode("menu");
    this.showToast(reason);
  }

  cancelLobby(): void {
    this.closeNet();
    this.setMode("menu");
  }

  private closeNet(): void {
    const wasLocal = this.localPlayer;
    if (this.net) {
      platform.net?.close();
      platform.net?.listen(null);
      this.sim.call("netClose");
      this.net = null;
    }
    this.localPlayer = 0;
    if (wasLocal !== 0 && this.snap) this.refresh();
  }
}

/** Um save é a partida em RON ou, numa batalha da campanha, um JSON com as duas. */
interface SavedText { ron: string; campaign: string | null }
const unwrap = (text: string): SavedText => (text.startsWith("{") ? JSON.parse(text) : { ron: text, campaign: null });

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Texto de um erro, sem o prefixo que o Electron acrescenta aos erros vindos do processo principal. */
export const message = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).replace(/^Error invoking remote method '[^']*': (Error: )?/, "");
