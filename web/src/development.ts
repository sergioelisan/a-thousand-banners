// O desenvolvimento de um império, em pontos: pesquisas, economia e força militar. Só classifica os jogadores
// na lista da partida; nenhuma regra da simulação depende dele.

import type { GameData, Player, Unit, UnitClass } from "./types";

/** Pontos por pesquisa, multiplicados pela era dela: 1 na Antiguidade, 5 na Era Moderna. */
const TECH_POINTS = 15;
/** Pontos por avanço de era. */
const AGE_POINTS = 100;
/** Quantas vezes a raiz de vida × ataque vale um ponto: um soldado de infantaria do início vale 17. */
const FORCE_PER_POINT = 2;
/** Quantos recursos por minuto valem um ponto. */
const RATE_PER_POINT = 2;
const CIVILIANS = new Set<UnitClass>(["Citizen", "Supply", "Trade", "Merchant"]);

export interface Development { research: number; economy: number; military: number; total: number }

/** Os pontos de um jogador; `units` são as unidades de todos. */
export function developmentOf(data: Pick<GameData, "techs">, player: Player, units: Unit[]): Development {
  const known = data.techs.filter((t) => player.techs.includes(t.id));
  const research = known.reduce((sum, t) => sum + TECH_POINTS * (t.age + 1), AGE_POINTS * player.age);
  // Só o que se produz: o que está guardado não conta.
  const economy = Math.round(Object.values(player.rates).reduce((sum, rate) => sum + rate, 0) / RATE_PER_POINT);
  // Vida máxima e ataque já trazem as melhorias, e feridos não fazem o império cair na lista.
  const force = units.reduce((sum, u) =>
    u.owner === player.id && !CIVILIANS.has(u.class) ? sum + Math.sqrt(u.maxHp * u.attack) : sum, 0);
  const military = Math.round(force / FORCE_PER_POINT);
  return { research, economy, military, total: research + economy + military };
}

/** Do mais ao menos desenvolvido; no empate, na ordem dos jogadores. Quem já caiu fica no fim. */
export function byDevelopment<T extends { id: number; out: boolean; development: Development }>(list: T[]): T[] {
  return [...list].sort((a, b) => Number(a.out) - Number(b.out) || b.development.total - a.development.total || a.id - b.id);
}
