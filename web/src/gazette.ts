// O que o jornal do Mapa-múndi publica: as manchetes e os textos tirados dos ataques do último turno.
// Só palavras, sem tela: a folha impressa fica em `newspaper.ts`.

import type { Campaign, CampaignEvent, Sector } from "./types";

type Article = "" | "o" | "a" | "os" | "as";

/** Artigo de cada civilização e de cada setor, por id; sem ele não se escreve "da Gália" nem "aos Vikings". */
export const ARTICLES: { nations: Record<string, Article>; sectors: Record<string, Article> } = {
  nations: {
    roma: "", egito: "o", grecia: "a", persia: "a", china: "a", vikings: "os", cartago: "", india: "a", japao: "o", mongolia: "a", maias: "os",
    mali: "o", otomanos: "os", inglaterra: "a", khmer: "os", franca: "a", germanicos: "os", russia: "a", brasil: "o", incas: "os", astecas: "os",
    iroqueses: "os", inuites: "os", bantu: "os", etiopia: "a", arabes: "os", java: "os",
  },
  sectors: {
    alasca: "o", canada: "o", groenlandia: "a", oeste_americano: "o", leste_americano: "o", mexico: "o", mesoamerica: "a", colombia: "a", andes: "os",
    brasil: "o", patagonia: "a", escandinavia: "a", britania: "a", iberia: "a", galia: "a", germania: "a", italia: "a", grecia: "a", russia: "a",
    magrebe: "o", egito: "o", africa_ocidental: "a", nubia: "a", congo: "o", africa_austral: "a", madagascar: "", anatolia: "a", mesopotamia: "a",
    arabia: "a", persia: "a", asia_central: "a", siberia_ocidental: "a", siberia_oriental: "a", mongolia: "a", coreia: "a", japao: "o", china: "a",
    tibete: "o", india: "a", indochina: "a", insulindia: "a", australia: "a", nova_zelandia: "a",
  },
};

/** Um nome com o artigo dele, pronto para entrar numa frase. */
class Noun {
  constructor(readonly name: string, private readonly article: Article) {}
  private join(forms: Record<Article, string>): string {
    return `${forms[this.article]}${this.article ? " " : ""}${this.name}`;
  }
  get the() { return this.join({ "": "", o: "o", a: "a", os: "os", as: "as" }); }
  get The() { return this.the[0].toUpperCase() + this.the.slice(1); }
  get of() { return this.join({ "": "de ", o: "do", a: "da", os: "dos", as: "das" }); }
  get in() { return this.join({ "": "em ", o: "no", a: "na", os: "nos", as: "nas" }); }
  /** O verbo certo para ele: no singular ou no plural. */
  verb(one: string, many: string) { return this.article.endsWith("s") ? many : one; }
}

/** O setor com "do", "da" ou "de" antes: "da Gália". */
export const ofSector = ({ id, name }: Pick<Sector, "id" | "name">): string => new Noun(name, ARTICLES.sectors[id] ?? "").of;

export interface Story {
  /** Chamada curta acima da manchete. */
  kicker: string;
  headline: string; deck: string; text: string;
  /** Onde aconteceu. */
  sector: string;
}
export interface Edition {
  number: number;
  lead: Story;
  /** As outras notícias que mudam a vida do jogador ou tiram um império do mapa. */
  stories: Story[];
  /** As demais conquistas, uma linha cada. */
  telegrams: { sector: string; place: string; text: string }[];
  /** Quantos ataques entre os outros não mudaram nada. */
  repelled: number;
  advert: { title: string; text: string };
}

const ADVERTS = [
  { title: "Vendem-se bússolas", text: "Apontam para o norte em qualquer continente. O freguês escolhe a direção." },
  { title: "Botas de marcha", text: "Aprovadas em três invasões e uma retirada. Fazem-se meias-solas." },
  { title: "Tônico do General", text: "Revigora a tropa antes da batalha. Não substitui a muralha." },
  { title: "Procura-se cartógrafo", text: "Com paciência e boa borracha. As fronteiras mudam todo turno." },
  { title: "Bandeiras sob medida", text: "Mil estandartes em estoque. Entrega rápida em território conquistado." },
  { title: "Aulas de estratégia", text: "Lições noturnas, com mapa e soldados de chumbo. Sigilo garantido." },
  { title: "Lunetas de precisão", text: "Veja o inimigo antes que ele veja o senhor. Estojo de couro incluído." },
];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A edição do último turno; nula enquanto nada aconteceu. `nameOf` dá o nome de uma civilização. */
export function editionOf(c: Campaign, nameOf: (nation: string) => string): Edition | null {
  if (!c.events.length) return null;
  // Com um ataque à espera de resposta ou a campanha perdida, o turno ainda é o das notícias.
  const number = c.threat || c.lost ? c.turn : c.turn - 1;
  const sectors = new Map(c.sectors.map((s) => [s.id, s]));
  const nation = (id: string) => new Noun(nameOf(id), ARTICLES.nations[id] ?? "");
  const place = (id: string) => new Noun(sectors.get(id)?.name ?? id, ARTICLES.sectors[id] ?? "");
  /** Quem perdeu ou manteve o setor: um império ou o povo dali. */
  const defender = (e: CampaignEvent) => (e.defender ? nation(e.defender) : new Noun(sectors.get(e.sector)?.people ?? "defensores", "os"));
  /** Uma das formas de dizer, sempre a mesma para a mesma notícia. */
  const vary = (sector: string, ...forms: string[]) => forms[(number + [...sector].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)) % forms.length];
  const owned = `O império conta agora ${plural(c.owned, "setor", "setores")}.`;

  const mine = (e: CampaignEvent): Story => {
    const [where, foe, attacker] = [place(e.sector), defender(e), nation(e.attacker)];
    const story = (kicker: string, headline: string, deck: string, text: string): Story => ({ kicker, headline, deck, text, sector: e.sector });
    if (e.attacker === c.nation) {
      return e.won
        ? story("Vitória das nossas armas",
          vary(e.sector, `Vitória ${where.in}!`, `${where.The} ${where.verb("é nosso domínio", "são nosso domínio")}!`, `Nossa bandeira ${where.in}!`),
          `As nossas tropas vencem ${foe.the} e anexam o setor`,
          `Os despachos do front confirmam a notícia que a capital esperava. ${e.fell ? `Era o último setor ${foe.of}, e esse império chegou ao fim. ` : ""}` +
          `O novo domínio traz ao império: ${sectors.get(e.sector)?.bonus}. ${owned}`)
        : story("Notícias do front",
          vary(e.sector, `Revés ${where.in}`, `Recuamos ${where.of}`, `Invasão fracassa ${where.in}`),
          `As nossas tropas não conseguem vencer ${foe.the}`,
          `Os batalhões voltaram às fronteiras sem o setor. ${owned} O alto-comando estuda os mapas e escolhe o próximo alvo.`);
    }
    return e.won
      ? story("Dia de luto",
        vary(e.sector, `Perdemos ${where.the}`, `${where.The} ${where.verb("cai", "caem")} em mãos inimigas`),
        `As tropas ${attacker.of} tomam o setor`,
        e.fell ? "Era o nosso último setor. As prensas deste jornal param aqui." : `O império amanhece menor. ${owned} Quem quiser o setor de volta terá de invadi-lo.`)
      : story("Defesa da pátria",
        vary(e.sector, `${where.The} ${where.verb("resiste", "resistem")}!`, `Inimigo repelido ${where.in}!`),
        `O ataque ${attacker.of} fracassa diante das nossas linhas`,
        `O invasor chegou às portas do setor e voltou sem ele. A nossa bandeira continua no mastro.`);
  };

  const dispatch = (e: CampaignEvent) => {
    const [attacker, foe] = [nation(e.attacker), defender(e)];
    return e.defender
      ? vary(e.sector, `As tropas ${attacker.of} expulsam as ${foe.of}.`, `Sai a bandeira ${foe.of}, sobe a ${attacker.of}.`, `Guarnição ${foe.of} se rende às tropas ${attacker.of}.`)
      : vary(e.sector, `${foe.The} se rendem às tropas ${attacker.of}.`, `As tropas ${attacker.of} vencem ${foe.the}.`);
  };
  const empires = new Set(c.sectors.map((s) => s.owner).filter(Boolean)).size;
  const fall = (e: CampaignEvent, index: number): Story => ({
    kicker: "Fim de um império", headline: `Cai o império ${defender(e).of}`, sector: e.sector,
    deck: `As tropas ${nation(e.attacker).of} tomam ${place(e.sector).the}, seu último domínio`,
    text: index === 0 ? `Mais uma bandeira some do mapa. ${empires === 1 ? "Resta um só império" : `Restam ${empires} impérios`} no mundo.`
      : ["Os cartógrafos já refazem as suas cartas.", "A sua bandeira agora só se vê nos museus.", "As embaixadas do mundo inteiro fecham as portas dele."][index % 3],
  });

  const involves = (e: CampaignEvent) => e.attacker === c.nation || e.defender === c.nation;
  const own = c.events.filter(involves);
  const others = c.events.filter((e) => e.won && !involves(e));
  // A perda vem antes da conquista, e esta, antes do que não mudou o mapa. O próprio ataque vem antes do alheio.
  const weight = (e: CampaignEvent) => (e.won ? (e.defender === c.nation ? 0 : 1) : 2);
  const stories = [...own.sort((a, b) => weight(a) - weight(b)).map(mine), ...others.filter((e) => e.fell).map(fall)];

  if (c.threat) {
    const [where, attacker] = [place(c.threat.sector), nation(c.threat.attacker)];
    stories.unshift({
      kicker: "Última hora", headline: `Inimigo às portas ${where.of}!`, sector: c.threat.sector,
      deck: `As tropas ${attacker.of} marcham contra o nosso território`,
      text: "O império aguarda a ordem do soberano: ir a campo ou confiar na guarnição.",
    });
  }
  const conquests = own.filter((e) => e.won && e.attacker === c.nation);
  const losses = own.filter((e) => e.won && e.defender === c.nation).length;
  /** Quantos setores o jogador tinha depois das conquistas do turno, antes das perdas dele. */
  const reached = c.owned + losses;
  if (c.lost && c.winner) {
    const winner = nation(c.winner);
    const last = c.events.filter((e) => e.won && e.attacker === c.winner).at(-1) ?? c.events[c.events.length - 1];
    const ending = c.owned
      ? { headline: `O mundo ${winner.of}`, deck: `${winner.The} ${winner.verb("chega", "chegam")} primeiro a ${c.goal} setores`, text: "A disputa pelo mundo tem um vencedor, e não somos nós. Os nossos estandartes se recolhem." }
      : { headline: "Cai o nosso império", deck: `As tropas ${winner.of} tomam ${place(last.sector).the}, nosso último setor`, text: "Era tudo o que nos restava. As prensas deste jornal param aqui." };
    // Sem setores, a perda do último já é a manchete.
    if (!c.owned) stories.splice(stories.findIndex((s) => s.kicker === "Dia de luto"), 1);
    stories.unshift({ kicker: "Edição final", sector: last.sector, ...ending });
  } else if (c.winner === c.nation && conquests.length && [c.goal, c.sectors.length].some((mark) => reached >= mark && reached - conquests.length < mark)) {
    const everything = c.owned === c.sectors.length;
    stories.unshift({
      kicker: "Edição histórica", headline: "O mundo é nosso!", sector: conquests[0].sector,
      deck: everything ? "Todos os setores do mapa estão sob a nossa bandeira" : `O império chega a ${c.goal} setores e vence a disputa pelo mundo`,
      text: "Há festa nas ruas da capital e bandeiras em todas as janelas.",
    });
  }

  const telegrams = others.filter((e) => !e.fell);
  if (!stories.length && telegrams.length) {
    const first = telegrams.shift()!;
    const where = place(first.sector);
    stories.push({
      kicker: "Do estrangeiro", headline: vary(first.sector, `${where.The} ${where.verb("muda", "mudam")} de mãos`, `Nova bandeira ${where.in}`), sector: first.sector,
      deck: dispatch(first).slice(0, -1), text: "Nas nossas fronteiras, nenhum combate neste turno.",
    });
  }
  const [lead = {
    kicker: "Do estrangeiro", headline: "Fronteiras em calma", deck: "Nenhum setor mudou de dono neste turno", sector: c.events[0].sector,
    text: "Nas nossas fronteiras, nenhum combate neste turno.",
  }, ...rest] = stories;
  return {
    number, lead, stories: rest,
    telegrams: telegrams.map((e) => ({ sector: e.sector, place: place(e.sector).name, text: dispatch(e) })),
    repelled: c.events.filter((e) => !e.won && !involves(e)).length,
    advert: ADVERTS[number % ADVERTS.length],
  };
}

/** A legenda do mapa que ilustra a manchete. */
export const captionOf = (sector: Sector) => `${new Noun(sector.name, ARTICLES.sectors[sector.id] ?? "").The} e arredores, segundo os nossos cartógrafos.`;
