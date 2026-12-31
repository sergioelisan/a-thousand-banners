// A ficha de cada jogo salvo: o que a biblioteca mostra sem abrir a partida.

import type { GameData, MapPlan, Player } from "./types";

export interface SaveInfo {
  id: string;
  name: string;
  /** Quando foi salvo, em milissegundos; nulo no save antigo do navegador, que não guardava a data. */
  savedAt: number | null;
  tick: number;
  nation: string;
  age: number;
  /** Nomes dos adversários. */
  rivals: string[];
  /** Nulo nas partidas de antes de os mapas terem plano. */
  map: Pick<MapPlan, "kind" | "side"> | null;
  /** Numa batalha do Mapa-múndi, a campanha que vai junto. */
  campaign: { nation: string; turn: number; sector: string; defending: boolean; /** Quantas invasões já tinham acabado naquele turno. */ fought?: number } | null;
  /** O que se via na hora de salvar, em `data:`. */
  picture: string | null;
}

/** O save único das versões até dez/2026. Aparece na biblioteca, mas continua onde estava e nunca é regravado. */
export const LEGACY_SAVE = "quicksave";
/** Uma partida guardada. `info` é nulo se a ficha falta ou se perdeu; `changed` é a data do arquivo, se houver um. */
export interface LibraryEntry { id: string; info: SaveInfo | null; changed: number | null }
/** As partidas que o jogador guardou. Quem grava passa o texto da partida, ou `null` para mudar só a ficha. */
export interface Library {
  list(): Promise<LibraryEntry[]>;
  read(id: string): Promise<string | null>;
  write(info: SaveInfo, text: string | null): Promise<void>;
  remove(id: string): Promise<void>;
}

/** O que se sabe de uma partida: um `Snapshot` com a campanha, ou a resposta de `describe`. */
export interface Described {
  tick: number;
  plan: MapPlan | null;
  players: Pick<Player, "id" | "nation" | "people" | "age">[];
  campaign: { nation: string; turn: number; battle: { attacker: string; sector: string } | null; fought: unknown[] } | null;
}

const TICKS_PER_SECOND = 20;
export const MAX_NAME = 60;

type Names = Pick<GameData, "nations" | "maps">;
const nationName = (data: Names, id: string) => data.nations.find((n) => n.id === id)?.name ?? id;

/** Tudo da ficha menos o que só quem salva sabe. */
export function summarize(data: Names, { tick, plan, players, campaign }: Described): Omit<SaveInfo, "id" | "name" | "savedAt" | "picture"> {
  const me = players.find((p) => p.id === 0) ?? players[0];
  const battle = campaign?.battle;
  return {
    tick, nation: me.nation, age: me.age,
    rivals: players.filter((p) => p !== me).map((p) => p.people ?? nationName(data, p.nation)),
    map: plan && { kind: plan.kind, side: plan.side },
    campaign: campaign && battle
      ? { nation: campaign.nation, turn: campaign.turn, sector: battle.sector, defending: battle.attacker !== campaign.nation, fought: campaign.fought.length } : null,
  };
}

/** Onde a partida se passa. */
export function placeOf(data: Names, { map, campaign }: Pick<SaveInfo, "map" | "campaign">, sectorName: (id: string) => string): string {
  if (campaign) return `${campaign.defending ? "Defesa" : "Invasão"}: ${sectorName(campaign.sector)}`;
  if (map?.kind === "World") return "Grande partida";
  return data.maps.find((m) => m.id === map?.kind)?.label ?? "";
}

/** Um nome para começar, que o jogador pode trocar; repetido, ganha um número. */
export function suggestName(nation: string, place: string, taken: string[]): string {
  const name = place ? `${nation}, ${place}` : nation;
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} (${n})`)) n++;
  return `${name} (${n})`;
}

/** Tempo de jogo, como "1h05" ou "12 min". */
export function playTime(tick: number): string {
  const minutes = Math.floor(tick / TICKS_PER_SECOND / 60);
  if (!minutes) return "menos de 1 min";
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
}

/** Como "hoje, 14h05" ou "27 de dezembro de 2026, 1h04". */
export function savedWhen(savedAt: number, now = Date.now()): string {
  const [date, today] = [new Date(savedAt), new Date(now)];
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const day = date.toDateString() === today.toDateString() ? "hoje" : date.toDateString() === yesterday.toDateString() ? "ontem"
    : date.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  return `${day}, ${date.getHours()}h${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Da salva por último à mais antiga; as sem data, no fim. */
export const byNewest = (a: SaveInfo, b: SaveInfo) => (b.savedAt ?? 0) - (a.savedAt ?? 0);
