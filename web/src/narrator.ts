// Os comentários de "Ver a IA jogando": compara o estado da partida com o de antes e conta o que cada império fez, e por quê.
// As razões são as da IA de verdade (crates/sim/src/ai.rs, growth.rs, cabinet.rs e war.rs): se ela mudar, reveja os textos.

import { developmentOf } from "./development";
import type { City, GameData, Player, Snapshot, Tile, Unit, UnitClass } from "./types";

export interface Comment {
  tick: number;
  /** O império de que se fala; nulo quando é dos dois. */
  owner: number | null;
  title: string;
  text: string;
  spot: Tile | null;
  /** 1 explica uma coisa miúda, 2 é uma decisão importante, 3 muda o rumo da guerra e 4 é o fim dela. */
  weight: 1 | 2 | 3 | 4;
}

const TICKS_PER_MINUTE = 1200;
/** De quanto em quanto tempo de jogo sai a comparação entre os dois. */
const STANDINGS = 5 * TICKS_PER_MINUTE;
/** A esta distância do centro de uma cidade rival, em tiles, um soldado a ataca. */
const SIEGE_RADIUS = 15;
/** Com menos soldados que isto não é um ataque. */
const RAID = 5;
/** Tempo, depois de uma ofensiva, em que as sobras dela não contam como outra. */
const TRUCE = TICKS_PER_MINUTE;
const NATIVE = 255;

/** O que uma construção traz, na primeira vez que alguém ergue uma. */
const BUILDINGS: Record<string, string> = {
  farm: "Cada Fazenda emprega um cidadão e dá Alimento, que paga mais cidadãos e tropas. Gente nova pede sempre uma vaga nova.",
  lumber_camp: "Quase toda construção custa Madeira, por isso ela vem primeiro. Na borda de uma mata grande cabem mais lenhadores.",
  mine: "Ferro paga cavalaria, cerco e melhorias militares. A Mina só fica ao pé de uma montanha, com até 3 mineradores.",
  market: "Dá Riqueza e tem uma carruagem que visita os outros mercados do império. Por isso vale a pena ter um em cada cidade.",
  library: "Dá Conhecimento, que as pesquisas avançadas e as novas eras pedem. Sem ela, o império para no tempo.",
  archive: "Cada Biblioteca tem a própria fila: com duas, duas pesquisas andam ao mesmo tempo.",
  barracks: "Ninguém começa com um. Sem Quartel não há infantaria nem arqueiros, nem para atacar, nem para se defender.",
  mill: "As fazendas da cidade passam a render mais, e ele pesquisa técnicas agrícolas. Serraria e Fundição fazem o mesmo com Madeira e Ferro.",
  temple: "Amplia o alcance da cidade, cura as tropas por perto e pesquisa a fé, que dá vida às unidades.",
  stable: "A cavalaria é rápida e forte contra arqueiros e máquinas de cerco.",
  siege_workshop: "As armas de cerco causam muito mais dano às construções. Daqui também sai a carruagem de suprimentos, que evita o atrito em solo inimigo.",
  castle: "Atira em quem chega perto, reforça a fronteira e treina o General, que fortalece as tropas em volta dele.",
  tower: "Atira sozinha em quem chega perto. É a defesa que fica quando o exército está longe.",
  parliament: "Vota uma lei de cada par e cobra impostos, que transformam parte dos outros recursos em Riqueza.",
  palace: "A cidade dele passa a ser a capital, e dele sai o Imperador, um General mais forte e de graça.",
  forum: "É o maior mercado do império, e aumenta a coleta de todos os recursos. Só pode haver um por império.",
  grand_library: "Faz quase todas as pesquisas do império numa fila só dela, sem parar as outras.",
  supreme_temple: "Dá vida e ataque a todas as tropas e protege as construções da cidade em que está.",
  academy: "É a maior universidade do império: aumenta o Conhecimento de todas as cidades.",
  dock: "Treina navios e deixa tropas e cidadãos cruzarem o mar.",
  airfield: "Só existe na Era Moderna. Os Biplanos voam sobre montanhas, matas e água.",
  wonder: "Cada Maravilha só pode ser erguida uma vez por partida, e o bônus vale para todo o império.",
};

/** O que cada linha da tabela da Biblioteca dá, na primeira pesquisa dela. */
const BRANCHES: Record<string, string> = {
  Military: "As pesquisas militares ampliam as fronteiras, e a de cada era libera melhorias onde as tropas são treinadas.",
  Civic: "Cada pesquisa civil da Biblioteca permite fundar mais 2 cidades. É ela que abre caminho para crescer.",
  Commerce: "As pesquisas de comércio deixam o império coletar mais por minuto antes de bater no limite.",
  Science: "As pesquisas de ciência deixam as outras mais baratas. Quanto antes, mais se economiza.",
};

/** A primeira unidade de cada classe. */
const TROOPS: Partial<Record<UnitClass, [string, string]>> = {
  Trade: ["carruagem de comércio na estrada", "Ela visita os outros mercados sozinha, e cada destino rende Riqueza depois da primeira ida e volta. Com um mercado só, ela não tem aonde ir."],
  Merchant: ["um Mercador a caminho", "Ele ergue um entreposto num recurso exclusivo do mapa, ou toma uma cidade independente com a ajuda de tropas."],
  Supply: ["carruagem de suprimentos pronta", "Em solo inimigo, as tropas perdem vida aos poucos. Perto dela, não. Leve sempre uma na ofensiva."],
  Siege: ["primeira máquina de cerco", "Ela derruba construções bem mais rápido que os soldados, mas precisa de gente em volta para protegê-la."],
  Air: ["primeiro Biplano no céu", "Ele enxerga longe e passa por cima de tudo. Arqueiros são a melhor resposta."],
  Naval: ["primeiro navio na água", "Navios bombardeiam o que está perto da costa, mas não ocupam cidades."],
};

/** Como a IA ataca: uma lição por ofensiva, em rodízio. */
const OFFENSIVES = [
  "Ela junta um grupo grande e só parte se achar que vence quem defende. Mandar tropas aos poucos é perdê-las à toa.",
  "Repare na ordem: primeiro os soldados que defendem, depois o Centro Urbano. As máquinas de cerco, quando há, batem na cidade enquanto isso.",
  "O exército saiu, mas a capital não ficou vazia: alguns soldados ficam para defendê-la.",
  "Se perder a maior parte das tropas, o exército volta para casa e junta outro grupo, em vez de insistir.",
];

const CIVILIANS = new Set<UnitClass>(["Citizen", "Trade", "Merchant", "Supply"]);
const isSoldier = (u: Unit) => !CIVILIANS.has(u.class);
const center = (b: { tile: Tile; footprint: number }): Tile => [b.tile[0] + Math.floor(b.footprint / 2), b.tile[1] + Math.floor(b.footprint / 2)];
const at = (u: Unit): Tile => [Math.floor(u.x), Math.floor(u.y)];
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** `won`: já tomou alguma cidade; `capital`: já se contou o ataque à capital. */
interface Raid { attacker: number; city: number; peak: number; since: number; won: boolean; capital: boolean }

export function createNarrator(data: GameData) {
  let last: Snapshot | null = null;
  /** O que já foi explicado: cada razão se conta uma vez por partida. */
  const told = new Set<string>();
  let raids: Raid[] = [];
  const truce = new Map<number, number>();
  let offensives = 0;
  let standings = 0;
  let over = false;

  const nameOf = (p: Player | undefined) => p?.people ?? data.nations.find((n) => n.id === p?.nation)?.name ?? "As cidades independentes";
  const buildingName = (p: Player, kind: string, wonder: string | null) => data.wonders.find((w) => w.id === wonder)?.name
    ?? data.nations.find((n) => n.id === p.nation)?.buildingNames[kind] ?? data.buildings.find((b) => b.id === kind)?.name ?? kind;
  const once = (key: string) => !told.has(key) && Boolean(told.add(key));

  /** O que há no mapa quando se começa a assistir não é novidade. */
  function open(snap: Snapshot): Comment[] {
    for (const { kind } of snap.buildings) if (kind !== "farm" && kind !== "archive") told.add(`building:${kind}`);
    for (const u of snap.units) told.add(`class:${u.class}`);
    for (const p of snap.players) for (const id of p.techs) told.add(`branch:${data.techs.find((t) => t.id === id)?.branch}`);
    standings = snap.tick + STANDINGS;
    over = snap.winner !== null;
    // Depois de uma troca de código no meio da partida, os comentários só continuam.
    if (snap.tick > TICKS_PER_MINUTE) return [];
    const [a, b] = snap.players.map(nameOf);
    return [{
      tick: snap.tick, owner: 0, weight: 2, title: `${a} contra ${b}`, spot: snap.cities.find((c) => c.owner === 0)?.tile ?? null,
      text: "O computador joga pelos dois. No começo, repare que ninguém fica parado: cada cidadão novo ganha uma vaga, e o Centro Urbano não para de criar gente.",
    }];
  }

  function works(before: Snapshot, snap: Snapshot): Comment[] {
    const known = new Set(before.buildings.map((b) => b.id));
    return snap.buildings.flatMap((b): Comment[] => {
      const p = snap.players.find((x) => x.id === b.owner);
      if (known.has(b.id) || !p || !BUILDINGS[b.kind] || !once(`building:${b.kind}`)) return [];
      return [{ tick: snap.tick, owner: p.id, title: `${nameOf(p)}: ${buildingName(p, b.kind, b.wonder)} em obras`, text: BUILDINGS[b.kind], spot: center(b), weight: b.kind === "wonder" ? 2 : 1 }];
    });
  }

  function studies(before: Snapshot, snap: Snapshot): Comment[] {
    return snap.players.flatMap((p) => {
      const [old, name, home] = [before.players.find((x) => x.id === p.id)!, nameOf(p), snap.cities.find((c) => c.owner === p.id && c.capital)?.tile ?? null];
      const out: Comment[] = [];
      if (p.age > old.age) {
        const rival = snap.players.find((x) => x.id !== p.id)!;
        out.push({
          tick: snap.tick, owner: p.id, spot: home, weight: 3, title: `${name} na ${data.ages[p.age].name}`,
          text: "Uma era nova melhora todas as tropas, amplia as fronteiras e libera construções. " +
            (rival.age >= p.age ? "O rival chegou antes." : `O rival ainda está na ${data.ages[rival.age].name}.`),
        });
      }
      for (const id of p.techs) {
        const tech = old.techs.includes(id) ? undefined : data.techs.find((t) => t.id === id);
        if (!tech) continue;
        const spot = (tech.building === "archive" ? null : center(snap.buildings.find((b) => b.owner === p.id && b.kind === tech.building) ?? { tile: home ?? [0, 0], footprint: 0 })) ?? home;
        if (tech.excludes) {
          const other = data.techs.find((t) => t.id === tech.excludes)!.name;
          out.push({
            tick: snap.tick, owner: p.id, spot, weight: 2, title: `${name}: lei em vigor, ${tech.name}`,
            text: `${other}, a outra do par, está descartada para sempre. ${once("law") ? "Povos guerreiros ficam com a lei que mais ajuda o exército; os outros, com a que mais ajuda a economia." : ""}`.trim(),
          });
        } else if (tech.building === "archive" && once(`branch:${tech.branch}`)) {
          out.push({ tick: snap.tick, owner: p.id, spot, weight: tech.branch === "Civic" ? 2 : 1, title: `${name}: pesquisa pronta, ${tech.name}`, text: BRANCHES[tech.branch] });
        }
      }
      if (p.tax > 0 && old.tax === 0 && once("tax")) {
        out.push({
          tick: snap.tick, owner: p.id, spot: home, weight: 1, title: `${name}: impostos em vigor`,
          text: `Alíquota de ${p.tax}%: os outros recursos rendem menos, e a Riqueza rende mais. A IA muda a alíquota conforme o que falta comprar.`,
        });
      }
      return out;
    });
  }

  function troops(before: Snapshot, snap: Snapshot): Comment[] {
    const known = new Set(before.units.map((u) => u.id));
    return snap.units.flatMap((u): Comment[] => {
      const p = snap.players.find((x) => x.id === u.owner);
      if (known.has(u.id) || !p) return [];
      const say = (title: string, text: string): Comment => ({ tick: snap.tick, owner: p.id, title: `${nameOf(p)}: ${title}`, text, spot: at(u), weight: 1 });
      if (u.name !== null) {
        const title = data.nations.find((n) => n.id === p.nation)?.emperorTitle ?? "Imperador";
        return once(`ruler:${p.id}`) ? [say(`${title} ${u.name} assume o trono`, "O líder de um império comanda tropas como um General, com bônus maiores. Se morrer, outro assume enquanto o Palácio estiver de pé.")] : [];
      }
      if (data.units.find((d) => d.id === u.kind)?.command) {
        return once("general") ? [say("um General no comando", "Perto dele, as tropas do grupo têm mais vida, andam mais rápido e sofrem menos atrito. Um exército deve sair sempre com um.")] : [];
      }
      const [title, text] = TROOPS[u.class] ?? [];
      return title && text && once(`class:${u.class}`) ? [say(title, text)] : [];
    });
  }

  /** Cidades fundadas, tomadas e perdidas, e recursos exclusivos. */
  function lands(before: Snapshot, snap: Snapshot): Comment[] {
    const out: Comment[] = [];
    const player = (id: number) => snap.players.find((p) => p.id === id);
    const owned = (id: number) => snap.cities.filter((c) => c.owner === id).length;
    for (const city of snap.cities) {
      const [old, p] = [before.cities.find((c) => c.id === city.id), player(city.owner)];
      if (old?.owner === city.owner || !p) continue;
      const theirs = owned(snap.players.find((x) => x.id !== p.id)!.id);
      const versus = `Já são ${count(owned(p.id), "cidade", "cidades")}${theirs ? `, contra ${theirs} do rival` : ""}.`;
      if (!old) {
        out.push({
          tick: snap.tick, owner: p.id, spot: city.tile, weight: owned(p.id) > 4 ? 1 : 2, title: `${nameOf(p)}: nova cidade, ${city.name}`,
          text: once("city") ? "Cada cidade sobe em 55 por minuto o limite de coleta de todos os recursos e dá espaço para mais fazendas, minas e oficinas. Por isso a segunda vem cedo."
            : `${versus} Mais cidades, mais recursos por minuto.`,
        });
        continue;
      }
      for (const raid of raids) if (raid.attacker === p.id) raid.won = true;
      // A capital, as que mudam de lado sozinhas e as que voltam com ela são contadas na queda do império.
      const both = [...before.players, ...snap.players];
      const returned = p.decadence === null && before.players.some((x) => x.id === p.id && x.decadence);
      if (returned || both.some((x) => x.decadence?.capital === city.id || x.decadence?.choices.some((c) => c.city === city.id && c.side === "Invader"))) continue;
      out.push({
        tick: snap.tick, owner: p.id, spot: city.tile, weight: 3, title: `${nameOf(p)}: ${city.name} conquistada`,
        text: once("capture") ? "Com o Centro Urbano no chão, soldados a pé ou a cavalo o ocuparam. Navios, aeronaves e máquinas de cerco não ocupam cidades: leve infantaria. A cidade fica parada 2 minutos, em assimilação." : versus,
      });
    }
    for (const site of snap.sites) {
      const old = before.sites.find((s) => s.id === site.id);
      const p = site.holder === null || old?.holder === site.holder ? undefined : player(site.holder);
      if (!p || !once(`site:${site.kind}`)) continue;
      const name = [...data.sites.resources, ...data.sites.cities].find((d) => d.id === site.def)?.name ?? site.def;
      out.push({
        tick: snap.tick, owner: p.id, spot: site.tile, weight: 2, title: `${nameOf(p)}: ${name} sob controle`,
        text: site.kind === "City" ? "Uma cidade independente dá uma vantagem a quem a controla, mas precisa de guarnição, ou o rival a toma."
          : "Um recurso exclusivo rende e dá uma vantagem ao império enquanto o entreposto estiver de pé.",
      });
    }
    return out;
  }

  /** Os soldados de um império às portas de cidades de outros, por cidade: cada um conta só para a mais próxima dele. */
  function besieged(snap: Snapshot, attacker: number): Map<City, number> {
    const sieges = new Map<City, number>();
    for (const u of snap.units) {
      if (u.owner !== attacker || !isSoldier(u)) continue;
      const away = (c: City) => Math.hypot(u.x - c.tile[0], u.y - c.tile[1]);
      const near = snap.cities.reduce<City | null>((best, c) => (!best || away(c) < away(best) ? c : best), null);
      if (near && near.owner !== attacker && away(near) <= SIEGE_RADIUS) sieges.set(near, (sieges.get(near) ?? 0) + 1);
    }
    return sieges;
  }

  /** Uma ofensiva por vez de cada império, mesmo que ela passe de uma cidade a outra. */
  function war(snap: Snapshot): Comment[] {
    const out: Comment[] = [];
    for (const { id, people, nation } of snap.players) {
      const name = nameOf({ people, nation } as Player);
      const sieges = [...besieged(snap, id)].sort((a, b) => b[1] - a[1] || a[0].id - b[0].id);
      const force = sieges.reduce((sum, [, n]) => sum + n, 0);
      const raid = raids.find((r) => r.attacker === id);
      const [city] = sieges[0] ?? [];
      const attack = (target: City): Comment => ({
        tick: snap.tick, owner: id, spot: target.tile, weight: 3, title: `${name}: ataque a ${target.name}${target.capital ? ", a capital" : ""}`,
        text: `Os primeiros ${force} soldados chegaram. ${OFFENSIVES[offensives++ % OFFENSIVES.length]}`,
      });
      if (!raid) {
        if (!city || force < RAID || snap.tick < (truce.get(id) ?? 0)) continue;
        raids.push({ attacker: id, city: city.id, peak: force, since: snap.tick, won: false, capital: city.capital });
        out.push(attack(city));
        continue;
      }
      raid.peak = Math.max(raid.peak, force);
      if (city && force > raid.peak * 0.2) {
        raid.city = city.id;
        if (city.capital && !raid.capital && force >= RAID) {
          raid.capital = true;
          out.push(attack(city));
        }
        continue;
      }
      if (snap.tick - raid.since < 200) continue;
      raids = raids.filter((r) => r !== raid);
      truce.set(id, snap.tick + TRUCE);
      const held = snap.cities.find((c) => c.id === raid.city);
      if (raid.won || !held || held.owner === id) continue;
      out.push({
        tick: snap.tick, owner: held.owner === NATIVE ? id : held.owner, spot: held.tile, weight: 2, title: `${held.name} resiste ao ataque`,
        text: once("held") ? "Quem defende leva vantagem: as torres e o Centro Urbano também atiram, e quem ataca longe de casa sofre atrito. Logo depois é boa hora de contra-atacar."
          : `O ataque chegou a ter ${count(raid.peak, "soldado", "soldados")} e não bastou.`,
      });
    }
    return out;
  }

  /** A queda da capital, o fim do prazo e o fim da guerra. */
  function falls(before: Snapshot, snap: Snapshot): Comment[] {
    const out: Comment[] = [];
    for (const p of snap.players) {
      const old = before.players.find((x) => x.id === p.id)!;
      const [name, now] = [nameOf(p), p.decadence];
      if (now && !old.decadence) {
        const minutes = Math.round(now.total / TICKS_PER_MINUTE);
        out.push({
          tick: snap.tick, owner: now.invader === NATIVE ? p.id : now.invader, weight: 3, title: `${name}: a capital caiu`, spot: snap.cities.find((c) => c.id === now.capital)?.tile ?? null,
          text: `O império tem ${count(minutes, "minuto", "minutos")} para retomá-la, ou acaba. Enquanto isso, cada cidade escolhe um lado: continua fiel, fica independente ou se alia ao invasor.`,
        });
      } else if (now && old.decadence && now.choices.length > old.decadence.choices.length) {
        const { city, side } = now.choices.at(-1)!;
        const town = snap.cities.find((c) => c.id === city);
        if (town) {
          out.push({
            tick: snap.tick, owner: p.id, weight: 2, spot: town.tile,
            title: side === "Loyal" ? `${town.name} continua fiel` : side === "Independent" ? `${town.name} fica independente` : `${town.name} se alia ao invasor`,
            text: side === "Loyal" ? "Soldados e um Templo na cidade ajudam a mantê-la fiel ao império que perdeu a capital."
              : side === "Independent" ? "Ela não é mais de ninguém. Para vencer a guerra, é preciso conquistá-la também."
              : "O invasor ganha a cidade sem lutar. Se a capital for retomada, ela volta.",
          });
        }
      } else if (!now && old.decadence && p.defeatedBy === null) {
        out.push({ tick: snap.tick, owner: p.id, weight: 3, title: `${name}: capital retomada`, spot: snap.cities.find((c) => c.id === old.decadence!.capital)?.tile ?? null,
          text: "A decadência acabou, e as cidades que tinham mudado de lado voltaram para o império." });
      } else if (p.defeatedBy !== null && old.defeatedBy === null && snap.winner === null) {
        const free = snap.cities.filter((c) => c.owner === NATIVE).length;
        out.push({ tick: snap.tick, owner: p.defeatedBy, weight: 3, title: `O império caiu: ${name}`, spot: snap.cities.find((c) => c.owner === NATIVE)?.tile ?? null,
          text: free ? `Para vencer, ainda ${free === 1 ? "falta" : "faltam"} ${count(free, "cidade independente", "cidades independentes")}. Basta um exército, sem Mercador.` : "O prazo acabou sem que ele retomasse a capital." });
      }
    }
    if (snap.winner !== null && !over) {
      over = true;
      const winner = snap.players.find((p) => p.id === snap.winner)!;
      out.push({
        tick: snap.tick, owner: winner.id, weight: 4, title: `Vitória: ${nameOf(winner)}`, spot: snap.cities.find((c) => c.owner === winner.id && c.capital)?.tile ?? null,
        text: `Foram ${count(Math.round(snap.tick / TICKS_PER_MINUTE), "minuto", "minutos")} de jogo. Olhe à vontade as cidades e as pesquisas, veja outra partida ou tente você mesmo.`,
      });
    }
    return out;
  }

  /** De tempos em tempos, quem está na frente e em quê. */
  function compare(snap: Snapshot): Comment[] {
    if (snap.tick < standings || snap.winner !== null || snap.players.some((p) => p.decadence || p.defeatedBy !== null)) return [];
    standings = snap.tick + STANDINGS;
    const [first, second] = snap.players.map((p) => ({ p, d: developmentOf(data, p, snap.units) })).sort((a, b) => b.d.total - a.d.total);
    const parts = ([["research", "pesquisas"], ["economy", "economia"], ["military", "exército"]] as const);
    const [ahead, behind] = [parts.filter(([key]) => first.d[key] > second.d[key]), parts.filter(([key]) => first.d[key] < second.d[key])];
    const list = (items: typeof ahead) => items.map(([, label]) => label).join(" e ").replace(/ e (?=.* e )/, ", ");
    return [{
      tick: snap.tick, owner: first.p.id, spot: null, weight: 1, title: `Na frente: ${nameOf(first.p)}`,
      text: `${first.d.total} pontos de desenvolvimento, contra ${second.d.total} do rival. Vantagem em ${list(ahead)}${behind.length ? `, mas não em ${list(behind)}` : ""}.`,
    }];
  }

  return {
    /** O que aconteceu desde a última chamada, na ordem em que se conta. */
    observe(snap: Snapshot): Comment[] {
      const before = last;
      last = snap;
      if (!before || snap.tick < before.tick) return open(snap);
      if (snap.tick === before.tick) return [];
      return [...falls(before, snap), ...lands(before, snap), ...war(snap), ...studies(before, snap), ...works(before, snap), ...troops(before, snap), ...compare(snap)];
    },
  };
}

/** Segundos que um comentário precisa ficar na tela para ser lido. */
export const readingTime = ({ title, text }: Comment) => 3 + (title.length + text.length) * 0.045;

/**
 * Qual comentário mostrar em seguida: o mais importante e, entre iguais, o mais antigo. O que esperou demais já passou, e
 * sai da fila: `patience` são os ticks de espera, multiplicados pela importância. O fim da guerra não passa.
 */
export function nextComment(queue: Comment[], tick: number, patience: number): Comment | undefined {
  const fresh = queue.filter((c) => c.weight === 4 || tick - c.tick <= patience * c.weight);
  queue.splice(0, queue.length, ...fresh);
  const best = [...fresh].sort((a, b) => b.weight - a.weight || a.tick - b.tick)[0];
  // Depois do fim, o que ainda esperava não interessa mais.
  if (best) queue.splice(best.weight === 4 ? 0 : queue.indexOf(best), best.weight === 4 ? queue.length : 1);
  return best;
}
