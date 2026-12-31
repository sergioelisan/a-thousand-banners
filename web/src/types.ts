// Formatos que saem de crates/wasm/src/view.rs e comandos que entram em crates/sim/src/command.rs.

/** O que se compra e vende nos mercados. */
export type Good = "Food" | "Wood" | "Metal";
export type ResourceKey = "food" | "wood" | "metal" | "wealth" | "knowledge";
export type Resources = Record<ResourceKey, number>;
export type UnitClass = "Citizen" | "Infantry" | "Archer" | "Cavalry" | "Siege" | "Naval" | "Air" | "Supply" | "Trade" | "Merchant";
export type Domain = "Land" | "Naval" | "Air";
export type Formation = "Box" | "Line" | "Wedge";
export type Difficulty = "Passive" | "Easy" | "Normal" | "Hard";
export type MapKind = "Plains" | "Rivers" | "Passes" | "Coast" | "InlandSea" | "Highlands"
  | "GreatPlain" | "Continent" | "Archipelago" | "Desert" | "Tundra" | "Tropical" | "Colonial"
  /** O globo da Grande partida, com os tamanhos próprios dele. */
  | "World"
  /** O pedaço da Terra que junta dois setores do Mapa-múndi; a semente diz quais são. */
  | "Sector";
export type Climate = "Temperate" | "Desert" | "Snow" | "Tropical";
/** Quanto de algo o mapa tem. */
export type Level = "Low" | "Normal" | "High";
/** Opções avançadas dos mapas aleatórios; os pré-definidos as ignoram. */
export interface MapOptions { water: Level; wood: Level; iron: Level; ocean: boolean; islands: boolean;
  /** As ilhas têm contornos de ilhas de verdade; sem isto, são redondas, como nos mapas salvos até dez/2026. */
  coasts: boolean }
/** De onde um mapa veio: o mesmo plano dá sempre o mesmo mapa. `side` é o lado dele, em tiles. */
export interface MapPlan { kind: MapKind; side: number; seed: number; options: MapOptions }
export type MapSize = "Small" | "Medium" | "Large" | "Huge" | "World" | "CompactWorld";
export type WorkAnim = "None" | "Farming" | "Chopping" | "Mining" | "Building" | "Market" | "Working" | "Teaching" | "Learning";
export type Tile = [number, number];
export type ByteRgb = [number, number, number];

/** O que o General dá às tropas do grupo dele, até `radius` tiles. */
export interface CommandAura { radius: number; troops: number; hpPct: number; attritionPct: number; speedPct: number; armor: number }
export interface UnitDef {
  id: string; name: string; class: UnitClass; minAge: number; nationOnly: string | null;
  trainedAt: string; hp: number; attack: number; armor: number; supplyRadius: number; cost: Resources;
  /** Só em quem comanda, o General e o Imperador; têm um limite por construção que os cria. */
  command: CommandAura | null; maxPerTrainer: number;
  /** Não se treina: o Palácio Imperial cria sozinho o Imperador. */
  automatic: boolean; trainTicks: number;
}
export interface BuildingDef {
  id: string; name: string; description: string; minAge: number; footprint: number;
  isWonder: boolean; isCityCenter: boolean; isPalace: boolean; isPrincipal: boolean; requiresBorder: boolean; byMerchant: boolean; requiresShore: boolean; requiresMountain: boolean; requiresForest: boolean; researches: boolean;
  /** Outras construções cujas pesquisas ela também faz, na ordem dos grupos do painel. */
  researchesFor: string[];
  /** Só no Centro Urbano, do menor ao maior. */
  citySizes: CitySize[];
  /** O Fórum conta como Mercado, e a Academia, como Universidade. */
  worksAs: string | null;
  /** Construção comum cujo lugar ela ocupa na cidade. */
  replaces: string | null;
  boosts: string | null; boostPct: number; boostCap: number; producesResource: string | null;
  /** 0 nas que não atiram. */
  attack: number;
  maxWorkers: number; maxPerCity: number | null; cost: Resources;
}
/** Tamanho do Centro Urbano; `limits` diz quantas construções de cada tipo a cidade sustenta. */
export interface CitySize { name: string; minKinds: number; hpPct: number; limits: Record<string, number> }
export interface AgeDef {
  index: number; id: string; name: string; requiredTechs: number; researchTicks: number; cost: Resources;
  infantryTitle: string; archerTitle: string; cavalryTitle: string; siegeTitle: string;
}
/** Melhoria de uma classe de tropa, pesquisada onde ela é treinada. */
export interface TroopUpgrade { class: UnitClass; attackPct: number; armor: number }
/** O que uma lei dá, como `LawBonus` em data.rs; os pares são recurso e valor. */
export interface LawBonus {
  gather: [string, number][]; commerceCap: number; attackPct: number; hpPct: number; attritionPct: number;
  trainSpeedPct: number; buildSpeedPct: number; techDiscountPct: number; borderRadius: number;
}
export interface TechDef {
  id: string; name: string; building: string; branch: "Military" | "Civic" | "Commerce" | "Science";
  /** A era certa dela; antes, ela custa mais. */
  age: number; cost: Resources;
  requires: string | null; researchTicks: number;
  /** A outra lei do par: escolhida uma, a outra desaparece. */
  excludes: string | null;
  /** Como em `TechEffect`, no Rust: `{ CityLimit: 2 }`. */
  effect: string | Record<string, number | [string, number] | { hpPct: number; attritionPct: number } | TroopUpgrade | Omit<CommandAura, "radius" | "armor"> | LawBonus | { maxPct: number; yieldPct: number }>;
}
export interface NationDef {
  id: string; name: string; summary: string; generalTitle: string; emperorTitle: string; buildingNames: Record<string, string>; primaryColorRgb: ByteRgb; accentColorRgb: ByteRgb;
}
export interface WonderDef { id: string; name: string; minAge: number; summary: string; cost: Resources }
/** O que um recurso exclusivo ou uma cidade independente dá; os pares são recurso e valor. */
export interface Boon {
  income: [string, number][]; gather: [string, number][]; beyondCap: [string, number][];
  troops: { class: UnitClass; hpPct: number; attackPct: number; speedPct: number; armor: number }[];
  buildSpeedPct: number; techDiscountPct: number; attritionReductionPct: number;
}
export interface SiteCatalog {
  resources: { id: string; name: string; description: string; boon: Boon }[];
  cities: { id: string; name: string; people: string; native: boolean; boon: Boon }[];
}
/** Recurso exclusivo ou cidade independente. `def` é o id em `data.sites`; `progress`, de 0 a 1, é de `claimant`. */
export interface Site {
  id: number; kind: "Resource" | "City"; def: string; tile: Tile; holder: number | null; post: number | null;
  claimant: number | null; progress: number; guarded: boolean; houses: { tile: Tile; footprint: number }[];
}
export interface GameData {
  sites: SiteCatalog;
  /** Quantos setores dão a vitória na campanha, conforme a duração. */
  campaignGoals: number[];
  /** O nome de cada setor do mapa-múndi, por id. */
  sectorNames: Record<string, string>;
  units: UnitDef[]; buildings: BuildingDef[]; ages: AgeDef[]; techs: TechDef[];
  nations: NationDef[]; leaders: { nation: string; leaders: { name: string; deed: string }[] }[]; wonders: WonderDef[]; difficulties: { id: Difficulty; label: string }[];
  maps: { id: MapKind; label: string; summary: string; preset: boolean; climate: Climate }[];
  mapSizes: { id: MapSize; label: string; tiles: number; maxOpponents: number }[];
}

export interface Player {
  id: number; nation: string;
  /** Nome da civilização provisória que ele é, com `nation` por base; só na campanha. */
  people: string | null;
  age: number; resources: Resources; rates: Resources; commerceCap: number; caps: Resources; libraryTechs: number;
  /** Alíquota cobrada agora, a maior que as pesquisas permitem e quanto do que ela retém vira Riqueza, em %. */
  tax: number; taxMax: number; taxYield: number;
  techs: string[]; wonders: string[]; fogVersion: number; ai: string | null;
  /** Quem o tirou da partida, por ter a capital dele quando a decadência acabou. */
  defeatedBy: number | null;
  /** Só enquanto ele está sem a capital. */
  decadence: Decadence | null;
}
/** A queda da capital: `left` e `total` são ticks; `choices`, o lado que cada cidade já escolheu, em ordem. */
export interface Decadence {
  /** A cidade perdida, a que é preciso retomar. */
  capital: number;
  invader: number; left: number; total: number;
  choices: { city: number; side: "Loyal" | "Independent" | "Invader" }[];
}
/** O que uma tropa sem ordens faz com os inimigos por perto. */
export type Stance = "Attack" | "Defend" | "Hold";
export interface Unit {
  id: number; owner: number; kind: string; class: UnitClass; domain: Domain;
  /** O líder histórico que o Imperador é. */
  name: string | null;
  x: number; y: number; px: number; py: number; fx: number; fy: number;
  hp: number; maxHp: number; attack: number; armor: number; lunging: boolean; tier: number;
  /** Ticks até poder golpear de novo, e quantos eram no golpe. */
  cooldown: number; cooldownMax: number;
  /** Como ela reagiu ao último golpe, e em que tick. */
  reaction?: { kind: "Block" | "Dodge" | "Hit"; tick: number } | null;
  /** Tropa de terra embarcada, atravessando o mar. */
  afloat: boolean;
  order: string; idle: boolean; exploring: boolean; stance: Stance; tasks: string[]; waypoints: Tile[]; attrition: boolean; supplied: boolean;
  /** General do grupo da unidade, e se ela está perto dele o bastante para receber os bônus. */
  commander: number | null; commanded: boolean; work: WorkAnim; carrying: "log" | "ore" | null;
  /** Só das carruagens de comércio: `trading` se está em rota, `active` se algum destino já rende e `needsDock` se
   *  espera por um Estaleiro para atravessar o mar. `overseas` são os mercados a que não vai sem ele. */
  route: { home: number; target: number | null; returning: boolean; trading: boolean; active: boolean; needsDock: boolean; overseas: number[] } | null;
}
/** Item da fila de treino ou de pesquisa; o primeiro é o que está em andamento. */
export interface QueueItem { kind: string; left: number; total: number }
export interface Building {
  id: number; owner: number; founder: number; kind: string; wonder: string | null; tile: Tile; footprint: number;
  hp: number; maxHp: number; progress: number; required: number; complete: boolean;
  /** Construção principal que veio de uma conquista e ainda não foi reativada. */
  disabled: boolean;
  /** Ticks que faltam para uma construção tomada à força funcionar para o novo dono. */
  assimilation: number;
  slots: number; workers: number; efficiency: number; queue: QueueItem[]; research: QueueItem[]; demolition: QueueItem | null; rally: Tile | null; autoRally: string | null; city: number | null;
}
export interface City { id: number; owner: number; name: string; tile: Tile; building: number; capital: boolean; range: number;
  /** Posição em `citySizes` e quantos tipos diferentes de construção pronta a cidade tem. */
  size: number; kinds: number;
}
/** `city` é a cidade a que a construção pertence, a mais próxima. */
/** Se dá para construir num lugar. Em `repeated`, `by` é a construção que já está na cidade ou, nas únicas, no império. */
export interface Placement { state: "free" | "repeated" | "blocked"; by: number | null }
export interface Quota { city: number | null; owned: number; limit: number }
/** `victim` falta nos golpes de saves antigos. */
export interface CombatEvent { tick: number; owner: number; victim: number | null; from: Tile; to: Tile; ranged: boolean; siege: boolean }
export interface Snapshot {
  tick: number; width: number; height: number; seed: number; climate: Climate; plan: MapPlan | null; winner: number | null;
  territoryVersion: number; roadVersion: number; players: Player[]; units: Unit[]; buildings: Building[]; cities: City[]; sites: Site[];
  combat: CombatEvent[];
}

/** Rua de uma construção até o Centro Urbano: os tiles e os trechos à vista, de parede a parede. */
export interface Street { owner: number; tiles: Tile[]; pieces: Tile[][] }
/** Trechos abertos de uma estrada entre mercados, de tile em tile. */
export interface Road { owner: number; pieces: Tile[][] }

/** Mapa ainda não jogado: um dígito de terreno por tile e o lugar das capitais, na ordem dos jogadores. */
export interface MapPreview { width: number; height: number; tiles: string; capitals: Tile[]; climates: string | null }

/** Comércio de um mercado. `income` é por minuto, sem o bônus do império; `efficiency`, o rendimento dos mercadores, em %. */
export interface MarketTrade {
  market: number; city: number | null; wagon: number | null; owned: number; active: number; efficiency: number; income: number;
  /** Os outros mercados, do mais próximo ao mais distante. `current` é o da viagem atual da carruagem. */
  destinations: {
    market: number; city: number | null; current: boolean; income: number;
    state: "Pending" | "FirstTrip" | "Active" | "Stopped" | "NoDock";
  }[];
}

/**
 * Valores por minuto. `uncapped` é a produção com todos os bônus, antes do limite, e `beyond`, quanto as
 * vantagens da civilização e dos recursos exclusivos deixam passar dele. O limite é (`generalCap` + `extraCap`) mais `capTechPct`.
 */
export interface Production {
  producers: { building: number; city: number | null; slots: number; workers: number }[];
  supports: { building: number; city: number | null; pct: number; cap: number; gain: number }[];
  /** Construções principais ativas; o `pct` já está em `bonusPct`. */
  principals: { building: number; pct: number; cap: number }[];
  /** De cada mercado; vazio fora da Riqueza. */
  trade: MarketTrade[];
  /** Dos recursos exclusivos e cidades independentes, já em `passive`, `bonusPct` e `beyond`. */
  siteIncome: number; sitePct: number; siteBeyondPct: number;
  bonusPct: number; passive: number; cap: number; generalCap: number; extraCap: number; capTechPct: number; beyond: number;
  uncapped: number; total: number;
  /** A parte retida pelos impostos, já fora de `total`, e, na Riqueza, o que eles arrecadam, já em `uncapped`. */
  tax: number; taxIncome: number;
}
export interface HudInfo {
  production: Record<ResourceKey, Production>;
  /** Só com um mercado em funcionamento selecionado. */
  trade: MarketTrade | null;
  /** Só com um mercado em funcionamento selecionado: preço de `lot` unidades, em Riqueza; `pct` é o preço em % do normal. */
  exchange: { lot: number; goods: { resource: Good; pct: number; buy: number; sell: number }[] } | null;
  /** Os bônus de comando de cada tipo de oficial, já com as pesquisas do Castelo. */
  command: Record<string, CommandAura>;
  /** Só das unidades com limite. */
  unitLimits: Record<string, { owned: number; limit: number }>;
  /** Só com uma construção principal desativada selecionada. */
  reactivation: { can: boolean; cost: Resources } | null;
  ageCost: Resources | null; canAdvance: boolean;
  buildings: Record<string, { owned: number; limit: number | null; full: boolean }>;
  techs: Record<string, { can: boolean; cost: Resources }>;
  wonders: Record<string, { claimed: boolean; cost: Resources }>;
}
/** Um setor do mapa-múndi; `people` e `leader` são a civilização provisória que o defende enquanto não tem dono. */
export interface Sector {
  id: string; name: string; owner: string | null; people: string | null; leader: string | null;
  /** A civilização que começou ali. */
  home: string | null;
  /** A civilização que `people` imita. */
  base: string | null;
  /** Os exércitos ali e, num setor do jogador, quantos ainda podem agir neste turno. */
  pieces: number; ready: number;
  invadable: boolean;
  /** Os setores do jogador de onde ele pode atacá-lo; o primeiro é o de costume. */
  origins: string[];
  bonus: string; map: string; neighbors: string[];
}
/** Um ataque do último turno. `fell`: o defensor perdeu o último setor. */
export interface CampaignEvent { attacker: string; sector: string; defender: string | null; won: boolean; fell: boolean }
export interface Campaign {
  nation: string; ai: Difficulty; turn: number; owned: number;
  /** Quantos setores dão a vitória. */
  goal: number; winner: string | null; lost: boolean;
  /** A partida em andamento e o ataque que espera a resposta do jogador, com a chance de a guarnição resistir. */
  battle: { attacker: string; sector: string; from: string | null; pieces: number } | null;
  threat: { attacker: string; sector: string; from?: string | null; pieces: number; holds: number } | null;
  events: CampaignEvent[];
  /** Os ataques do jogador no turno em andamento, que ainda não saíram no jornal. */
  fought: CampaignEvent[];
  /** As peças do jogador: todas, quantas o império sustenta, as da reserva e as que chegam no próximo turno. */
  pieces: number; limit: number; reserve: number; recruits: number;
  /** Quantas peças, no máximo, atacam juntas. */
  maxAttack: number;
  bonuses: { resources: Resources; infantry: number; cavalry: number; citizens: number };
  sectors: Sector[];
}

export type Command =
  | { MoveUnits: { owner: number; units: number[]; target: Tile; formation: Formation; facing: Tile | null } }
  | { AttackUnit: { owner: number; units: number[]; target: number } }
  | { AttackBuilding: { owner: number; units: number[]; target: number } }
  | { Explore: { owner: number; units: number[]; start: boolean } }
  | { SetStance: { owner: number; units: number[]; stance: Stance } }
  | { GatherAt: { owner: number; units: number[]; tile: Tile } }
  | { ConstructBuilding: { owner: number; builders: number[]; kind: string; tile: Tile; wonderId: string | null } }
  | { RepairBuilding: { owner: number; builders: number[]; target: number } }
  | { TrainUnit: { owner: number; building: number; unitKind: string } }
  | { Queue: { command: Command } }
  | { CancelTraining: { owner: number; building: number; index: number; unitKind: string } }
  | { Demolish: { owner: number; building: number; start: boolean } }
  | { Disband: { owner: number; units: number[] } }
  | { Reactivate: { owner: number; building: number } }
  | { SetRallyPoint: { owner: number; building: number; target: Tile | null } }
  | { SetAutoRally: { owner: number; building: number; kind: string | null } }
  | { ResearchTech: { owner: number; building: number; techId: string } }
  | { CancelResearch: { owner: number; building: number; id: string } }
  | { AdvanceAge: { owner: number; building: number } }
  | { AssignCommand: { owner: number; units: number[] } }
  | { SetTax: { owner: number; rate: number } }
  | { Settle: { owner: number; units: number[]; site: number } }
  | { Exchange: { owner: number; building: number; resource: Good; buy: boolean } }
  | { Trade: { owner: number; units: number[]; target: number | null } }
  | { SetFormation: { owner: number; units: number[]; formation: Formation } };
