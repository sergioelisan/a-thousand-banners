// Onde o jogador está sendo atacado: junta os golpes de um mesmo lugar numa luta só, para avisar uma vez de cada uma.

import type { Snapshot } from "./types";

/** O que apanha, do menos ao mais grave: unidades, uma construção ou o Centro Urbano de uma cidade. */
export type Prey = "units" | "building" | "city";

export interface Attack {
  /** O lugar da luta, que acompanha os golpes. */
  x: number; y: number;
  prey: Prey;
  /** O último atacante que o jogador viu; nulo se todos atacam de dentro da névoa. */
  by: number | null;
  /** A cidade do jogador cujo centro está sob ataque. */
  city: number | null;
  /** Tick do último golpe. */
  last: number;
  /** Se está fora da tela. */
  hidden: boolean;
  /** Do que o jogador já sabe, por aviso ou por ter visto. */
  known: Prey | null;
  /** Tick em que o jogador pediu para ir até lá; -1 se não pediu. */
  visited: number;
}

export interface Watch {
  snap: Snapshot;
  me: number;
  /** Muda quando a partida é outra. */
  world: number;
  /** Se o jogador enxerga o ponto pela névoa. */
  visible(x: number, y: number): boolean;
  /** Se o ponto está na tela. */
  onScreen(x: number, y: number): boolean;
}

/** Golpes a até esta distância, em tiles, são da mesma luta. */
const RADIUS = 16;
/** Ticks sem golpes que encerram uma luta: um golpe depois disso é outro ataque, com outro aviso. */
export const QUIET = 15 * 20;
const RANK: Prey[] = ["units", "building", "city"];
const rank = (prey: Prey | null) => (prey ? RANK.indexOf(prey) : -1);

export function createLookout() {
  let attacks: Attack[] = [];
  let world: number | null = null;
  let tick = -1;
  let seen = -1;

  /** O que um golpe acertou. O evento só diz onde: no meio de uma construção, é nela. */
  function struck({ snap, me }: Watch, [x, y]: [number, number]): Pick<Attack, "prey" | "city"> {
    const b = snap.buildings.find(({ owner, tile, footprint }) =>
      owner === me && Math.abs(tile[0] + footprint / 2 - x) < 0.1 && Math.abs(tile[1] + footprint / 2 - y) < 0.1);
    return { prey: !b ? "units" : b.city === null ? "building" : "city", city: b?.city ?? null };
  }

  return {
    /** As lutas em andamento, da que começou por último à mais antiga. */
    get attacks(): Attack[] {
      return attacks;
    },
    /** Devolve as lutas que pedem um aviso agora. Chame a cada quadro: a câmera anda mesmo com o jogo parado. */
    update(watch: Watch): Attack[] {
      const { snap, me, visible, onScreen } = watch;
      if (watch.world !== world) {
        // Os golpes que já vinham num save não são novidade.
        world = watch.world;
        attacks = [];
        seen = Math.max(-1, ...snap.combat.map((e) => e.tick));
      }
      const news = new Set<Attack>();
      if (snap.tick !== tick) {
        tick = snap.tick;
        attacks = attacks.filter((a) => tick - a.last < QUIET);
        for (const hit of snap.combat) {
          if (hit.tick <= seen || hit.victim !== me || hit.owner === me) continue;
          const [x, y] = hit.to;
          const { prey, city } = struck(watch, hit.to);
          let attack: Attack | undefined;
          for (const a of attacks) {
            const away = Math.hypot(a.x - x, a.y - y);
            if (away <= RADIUS && (!attack || away < Math.hypot(attack.x - x, attack.y - y))) attack = a;
          }
          if (!attack) attacks.unshift((attack = { x, y, prey, by: null, city, last: 0, hidden: false, known: null, visited: -1 }));
          attack.x += (x - attack.x) * 0.2;
          attack.y += (y - attack.y) * 0.2;
          attack.last = hit.tick;
          if (visible(...hit.from)) attack.by = hit.owner;
          if (rank(prey) >= rank(attack.prey)) Object.assign(attack, { prey, city });
          // Avisado de uma luta, o jogador só volta a ser chamado se ela chegar ao centro de uma cidade.
          if (attack.known === null || (prey === "city" && attack.known !== "city")) news.add(attack);
        }
        seen = Math.max(seen, ...snap.combat.map((e) => e.tick));
      }
      for (const a of attacks) {
        a.hidden = !onScreen(a.x, a.y);
        if (!a.hidden || news.has(a)) a.known = a.prey;
      }
      return [...news].filter((a) => a.hidden);
    },
  };
}
