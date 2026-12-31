// O manual do jogo, capítulo por capítulo. Preços, bônus e nomes vêm de `data/*.ron`; os números que só existem no Rust
// estão no texto, e `test/manual.test.mjs` avisa se um deles mudar.

import { boonLines } from "./boons";
import { lawLines, lawOf, taxOf } from "./laws";
import type { GameData, ResourceKey, Resources } from "./types";

/** Item de uma lista ilustrada: um ícone do jogo ou uma imagem do manual. */
export interface Entry { icon?: string; image?: string; name: string; meta?: string; text: string }
export type Block =
  | string
  | { title: string }
  | { list: string[] }
  | { steps: string[] }
  | { table: string[][] }
  | { entries: Entry[] }
  | { image: string; caption: string }
  | { tip: string };
export interface Chapter { id: string; name: string; summary: string; icon: string; blocks: Block[] }

const RESOURCES: [ResourceKey, string][] = [
  ["food", "Alimento"], ["wood", "Madeira"], ["metal", "Ferro"], ["wealth", "Riqueza"], ["knowledge", "Conhecimento"],
];
const join = (items: string[]) => items.join(", ").replace(/, ([^,]+)$/, " e $1");
const costOf = (cost: Resources) => join(RESOURCES.filter(([key]) => cost[key] > 0).map(([key, name]) => `${cost[key]} de ${name}`)) || "grátis";
const seconds = (ticks: number) => `${Math.round(ticks / 20)} s`;

/** Todos os capítulos, com os números das regras em uso. `touch` põe os controles por toque na frente. */
export function manual(data: GameData, touch = false): Chapter[] {
  const building = (id: string) => data.buildings.find((b) => b.id === id)!;
  const unit = (id: string) => data.units.find((u) => u.id === id)!;
  const { ages } = data;
  const library = data.techs.filter((t) => t.building === "archive");
  const effect = (id: string, kind: string) => (data.techs.find((t) => t.id === id)!.effect as Record<string, never>)[kind] as number;
  const buildings = (...ids: string[]): Block => ({
    entries: ids.map(building).map((b) => ({
      icon: b.id, name: b.name, meta: `${costOf(b.cost)}. ${ages[b.minAge].name}.`, text: b.description,
    })),
  });
  const troops = (...ids: string[]): Block => ({
    entries: ids.map(unit).map((u) => ({
      icon: u.id, name: u.id === "airship" ? "Biplano" : u.name, meta: `${costOf(u.cost)}. ${ages[u.minAge].name}, ${building(u.trainedAt).name}.`,
      text: `Vida ${u.hp}, ataque ${u.attack}, armadura ${u.armor}.`,
    })),
  });
  const { citySizes: sizes } = building("city_center");
  const general = unit("general").command!;
  const emperor = unit("emperor").command!;
  const comands = data.techs.filter((t) => t.building === "castle").length;
  const faith = data.techs.filter((t) => t.building === "temple").map((t) => (t.effect as { Faith: { hpPct: number; attritionPct: number } }).Faith);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const taxes = data.techs.flatMap((t) => (taxOf(t) ? [{ ...t, ...taxOf(t)! }] : []));
  const laws = data.techs.filter((t) => lawOf(t));
  const wagon = unit("trade_wagon");
  const merchant = unit("merchant");

  const mouse: Block[] = [
    { title: "No computador" },
    { table: [
      ["Para", "Faça"],
      ["Andar pelo mapa", "Setas, ou o mouse na borda da tela"],
      ["Aproximar e afastar", "Roda do mouse"],
      ["Selecionar", "Clique. Arraste para pegar um grupo; dois cliques pegam todos do mesmo tipo à vista"],
      ["Dar ordens", "Botão direito: marchar, atacar, coletar, reformar ou ocupar um recurso, conforme o alvo"],
      ["Escolher para onde as tropas ficam viradas", "Segure o botão direito no destino, arraste na direção e solte. Uma seta mostra a direção; Esc desiste"],
      ["Pôr ordens em fila", "Segure Shift ao dar a ordem"],
      ["Treinar cinco de uma vez", "Shift + clique na unidade"],
      ["Formar um agrupamento", "Ctrl + número. Depois, só o número o seleciona"],
      ["Próximo cidadão parado", "Tecla . (ponto)"],
      ["Próxima tropa parada", "Tecla , (vírgula). Duas vezes pega todo o exército à vista"],
      ["Capital", "H para a sua, E para a dos inimigos"],
      ["Ir até um ataque", "Espaço, ou clique no alerta ou na marca vermelha do minimapa. De novo, vai ao próximo"],
      ["Pesquisas", "T abre a Biblioteca. Tab vai à próxima construção que já pode pesquisar"],
      ["Maravilhas", "W"],
      ["Exército", "V muda o modo de combate, G a formação, X explora, C seleciona o General com o grupo"],
      ["Eliminar ou demolir", "Delete"],
      ["Mapa", "Q mostra a grade, F a névoa"],
      ["Som", "M silencia tudo, N só a música"],
      ["Tela cheia", "F11, ou o botão em Opções"],
      ["Partida", "F5 salva, F9 volta ao jogo salvo dela, F10 ou Esc pausa, F1 abre este manual"],
    ] },
  ];
  const fingers: Block[] = [
    { title: "No celular e no tablet" },
    { image: "celular", caption: "Com unidades selecionadas, os botões de toque aparecem acima das ordens." },
    { table: [
      ["Para", "Faça"],
      ["Andar pelo mapa", "Arraste com um dedo"],
      ["Aproximar e afastar", "Junte ou afaste dois dedos"],
      ["Selecionar", "Toque. Dois toques pegam todos do mesmo tipo à vista"],
      ["Pegar um grupo", "Toque em Área e arraste sobre as unidades. Exército pega todas as tropas à vista"],
      ["Dar ordens", "Com unidades selecionadas, toque no destino, no inimigo ou no recurso"],
      ["Construir", "Escolha a construção, arraste a marca até ficar verde e toque em Construir"],
      ["Pôr ordens em fila", "Ligue Fila antes de dar as ordens"],
      ["Treinar cinco de uma vez", "Ligue ×5 e toque na unidade"],
      ["Formar um agrupamento", "Toque em Grupo"],
      ["Ir até um ataque", "Toque no alerta ou na marca vermelha do minimapa"],
      ["Ver o que um botão faz", "Toque e segure"],
      ["Ponto de encontro", "Com a construção selecionada, toque e segure no lugar"],
      ["Tela cheia", "O botão em Opções. No iPhone e no jogo já instalado no Android ele não aparece: instalado, o jogo ocupa a tela"],
    ] },
    "Ao sair do jogo no meio de uma partida, ela fica guardada: volte por Continuar partida, no menu. Ela não ocupa o lugar de nenhum dos seus jogos salvos. Isso não vale para as lições do tutorial.",
  ];

  return [
    {
      id: "start", name: "Como se joga", summary: "O objetivo e os primeiros minutos", icon: "city_center",
      blocks: [
        "Você comanda uma civilização, da Antiguidade à Era Moderna. Junte recursos, funde cidades, pesquise, treine um exército e derrube os outros impérios. Todos lutam contra todos, e vence o último de pé.",
        "Para derrubar um império, tome a capital dele, a cidade com estrela no nome, e segure-a até o fim do prazo. Depois, conquiste as cidades que não se aliaram a você.",
        { image: "tela", caption: "No alto, os recursos e o relatório de um deles. À esquerda, as cidades e o mapa. Embaixo, o que está selecionado e as ordens." },
        { title: "O que você tem no começo" },
        { list: [
          "Um Centro Urbano, uma Fazenda e uma Biblioteca.",
          "Três cidadãos, um deles já na Fazenda, e quatro soldados.",
          "400 de Alimento e de Madeira, 140 de Ferro e de Riqueza.",
        ] },
        { title: "Os primeiros minutos" },
        { steps: [
          "Peça mais cidadãos no Centro Urbano e não deixe a fila dele parar.",
          "Erga uma Madeireira na borda da mata e uma Mina de Ferro ao pé da montanha.",
          "Mande os soldados explorarem: o mapa começa coberto pela névoa.",
          `Comece as pesquisas na Biblioteca. ${library.find((t) => t.id === "civ_1")!.name} permite fundar as próximas cidades.`,
          "Erga mais Fazendas, um Mercado e um Moinho. Depois, funde a segunda cidade.",
          "Construa um Quartel antes que alguém apareça.",
        ] },
        { tip: "O ícone de cidadão acima do rodapé conta quem está sem trabalho. Use-o para achar um por um." },
        "Se preferir aprender fazendo, o Tutorial, no menu principal, tem uma lição para cada assunto deste manual.",
        "Se preferir ver antes de jogar, escolha Ver a IA jogando, no alto do Tutorial. O computador joga pelos dois impérios, na dificuldade Difícil e com o mapa todo à vista, e comentários explicam o que ele faz. Você muda a velocidade, troca de império e clica em qualquer construção para ver o que há nela.",
      ],
    },
    {
      id: "controls", name: "Tela e controles", summary: "Mouse, teclado, toque e a lista de jogadores", icon: "move",
      blocks: [
        ...(touch ? [...fingers, ...mouse] : [...mouse, ...fingers]),
        { title: "Jogos salvos" },
        `${touch ? "Abra o Menu e toque em Salvar partida" : "Aperte F5 ou clique em Salvar"} quando quiser. A partida entra em Jogos Salvos, no menu principal e na pausa, com imagem, civilização, era, tempo de jogo, mapa e data. Dali você carrega, renomeia e apaga.`,
        { list: [
          "Cada partida tem o jogo salvo dela, e salvar de novo o atualiza.",
          "Para guardar também um momento anterior, abra Jogos salvos na pausa e escolha Salvar num jogo novo.",
          "Uma batalha do Mapa-múndi leva a campanha junto.",
          "As lições do Tutorial e Ver a IA jogando não são salvas.",
        ] },
        { title: "Lista de jogadores" },
        "O ícone à direita, acima do rodapé, mostra os impérios do mais ao menos desenvolvido. Os pontos somam pesquisas, eras, produção por minuto e força das tropas. Eles não decidem a partida: servem para você saber quem está na frente.",
        { list: [
          "Pesquisa: 15 pontos vezes a era dela, de 1 a 5. Cada avanço de era vale 100.",
          "Economia: 1 ponto a cada 2 recursos por minuto. O que está guardado não conta.",
          "Tropas: contam pela vida máxima e pelo ataque, já com as melhorias.",
        ] },
      ],
    },
    {
      id: "cities", name: "Cidades e construções", summary: "Crescer, fundar e o que cada construção faz", icon: "library",
      blocks: [
        { image: "cidade", caption: "Uma cidade grande chinesa. A linha verde é a fronteira do império." },
        "Cada construção pertence à cidade mais próxima. Quanto mais tipos diferentes a cidade tem, maior fica o Centro Urbano, com mais vida e lugar para mais fazendas, madeireiras e minas.",
        { table: [
          ["Centro", "Tipos", "Vida", "Fazendas", "Madeireiras", "Minas"],
          ...sizes.map((s, i) => [
            s.name, sizes[i + 1] ? `${s.minKinds} a ${sizes[i + 1].minKinds - 1}` : `${s.minKinds} ou mais`,
            `${(building("city_center") as unknown as { hp: number }).hp * s.hpPct / 100}`, `${s.limits.farm}`, `${s.limits.lumber_camp}`, `${s.limits.mine}`,
          ]),
        ] },
        { title: "Fundar outra cidade" },
        { list: [
          `Custa ${costOf(building("city_center").cost)}.`,
          "O lugar precisa estar dentro das suas fronteiras e a pelo menos 10 quadrados de outra cidade.",
          `No começo, você só pode ter a capital. Cada pesquisa civil da Biblioteca permite mais ${effect("civ_1", "CityLimit")}. As conquistadas não contam.`,
          "Em outra terra, do outro lado do mar, a primeira cidade pode ficar em qualquer ponto a até 6 quadrados da costa.",
        ] },
        { title: "O que se repete" },
        "Cada cidade tem uma construção de cada tipo. Só fazendas, madeireiras, minas, Quartel, Estábulo, Oficina de Cerco, Estaleiro e Torre se repetem. Ao escolher o lugar, a marca verde diz que dá, a vermelha que não dá, e a amarela que a cidade já tem o bastante daquele tipo.",
        "Reformar uma construção danificada não custa nada além do tempo dos cidadãos. Demolir leva metade do tempo da obra e não devolve o custo dela.",
        { title: "Economia" }, buildings("farm", "lumber_camp", "mine", "mill", "sawmill", "foundry", "market"),
        { title: "Cidade" }, buildings("city_center", "temple", "archive", "library"),
        { title: "Militares" }, buildings("barracks", "stable", "siege_workshop", "castle", "tower", "dock", "airfield"),
        "As construções principais, únicas em cada império, têm um capítulo próprio.",
      ],
    },
    {
      id: "economy", name: "Recursos e produção", summary: "De onde vem cada recurso e o limite de coleta", icon: "food",
      blocks: [
        { image: "economia", caption: "Fazendas, Mercado e Madeireira ligados ao centro por ruas. A mina fica ao pé da montanha." },
        { entries: [
          { icon: "food", name: "Alimento", text: "Vem das Fazendas, com um cidadão em cada. Paga cidadãos, tropas e pesquisas." },
          { icon: "wood", name: "Madeira", text: "Vem das Madeireiras, na borda da mata, com 1 a 5 vagas conforme as árvores em volta. Paga quase toda construção." },
          { icon: "metal", name: "Ferro", text: "Vem das Minas, ao pé das montanhas, com até 3 vagas. Paga cavalaria, cerco e construções de guerra." },
          { icon: "wealth", name: "Riqueza", text: "Vem dos Mercados, das carruagens de comércio e dos impostos." },
          { icon: "knowledge", name: "Conhecimento", text: "Vem das Universidades, com até 3 estudiosos em cada. Paga pesquisas e eras a partir da Clássica." },
        ] },
        "Cada trabalhador rende 24 por minuto, antes dos bônus. Um cidadão que corta mata ou quebra pedra sem uma construção por perto rende só 15.",
        { title: "O limite de coleta" },
        "O número depois da barra, no alto da tela, é o máximo que cada recurso pode render por minuto. O que passa dele se perde. O limite começa em 95 e sobe 55 a cada cidade. Também sobe com:",
        { list: [
          `as pesquisas econômicas da Biblioteca, de +${effect("com_1", "CommerceCapBonus")} a +${effect("com_5", "CommerceCapBonus")} em todos os recursos;`,
          `o Moinho, a Serraria e a Fundição, com +${building("mill").boostCap} cada no recurso deles;`,
          "as pesquisas dessas três construções, algumas leis, o Fórum, a Academia e o Colosso.",
        ] },
        "Só a vantagem de coleta da sua civilização, alguns recursos exclusivos e a cidade de Bacatá deixam produzir acima do limite.",
        { image: "relatorio", caption: "O relatório de um recurso mostra as vagas ocupadas, os bônus e de onde vem o limite." },
        { title: "Como render mais" },
        { list: [
          `Moinho, Serraria e Fundição dão +${building("mill").boostPct}% às construções da cidade em que estão. Faça um de cada em cada cidade que produz.`,
          "Minas e madeireiras fora do alcance das cidades rendem 15% menos. Fora do império, 33% menos.",
          "No Centro Urbano, o encontro automático manda cada cidadão novo para uma vaga livre.",
          "Limite cheio? Funde outra cidade ou pesquise as econômicas, em vez de pôr mais gente no mesmo recurso.",
        ] },
      ],
    },
    {
      id: "trade", name: "Mercado e comércio", summary: "Carruagens, estradas, compra e venda", icon: "trade_wagon",
      blocks: [
        { image: "comercio", caption: "A carruagem abre a estrada na primeira viagem entre dois mercados." },
        "Um Mercado sozinho rende pouco: os mercadores dele trabalham a 50%. Para melhorar, ligue-o aos outros.",
        { title: "Carruagem de Comércio" },
        { list: [
          `Cada Mercado tem uma, por ${costOf(wagon.cost)}. Ela visita os seus outros mercados sozinha, um de cada vez.`,
          "Um destino começa a render quando ela volta dele: 8 de Riqueza por minuto, mais 1 a cada 3 quadrados de distância, até 24.",
          "Com 2 destinos visitados, os mercadores rendem 75%. Com 3 ou mais, 100%.",
          "Ela só anda por ruas e estradas. Para visitar mercados em outra ilha, precisa de um Estaleiro no império: com ele, atravessa o mar de barco.",
          "Se ela for destruída, a renda para. Se você a mandar a outro lugar, use Retomar rota para voltar.",
        ] },
        { title: "Compra e venda" },
        { image: "mercado", caption: "O painel do Mercado: unidades, compra e venda e as rotas." },
        "No Mercado ou no Fórum, troque Riqueza por Alimento, Madeira ou Ferro, de 100 em 100, ou o contrário. O preço normal de 100 é 80 de Riqueza para Alimento e Madeira e 100 para Ferro. O mercado cobra 20% a mais na compra e paga 20% a menos na venda.",
        "Cada compra sobe o preço, e cada venda o baixa, para todos os impérios da partida. Com o tempo, ele volta ao normal. Comprar e vender em seguida nunca dá lucro.",
        { tip: "Sobrou Madeira no fim da partida? Venda aos poucos: dez vendas seguidas derrubam o preço pela metade." },
      ],
    },
    {
      id: "research", name: "Biblioteca e eras", summary: "As 20 grandes pesquisas e as cinco eras", icon: "archive",
      blocks: [
        { image: "biblioteca", caption: "A tabela da Biblioteca. O título da era vira um botão quando dá para avançar." },
        "Cada coluna é uma era, e cada linha, um tipo de pesquisa. Cada pesquisa pede a anterior da mesma linha.",
        { table: [
          ["Tipo", "O que dá", "O que libera"],
          ["Militares", `Alcance das cidades +${effect("mil_1", "BorderRadiusBonus")}`, "Melhorias das tropas e do Castelo"],
          ["Civis", `Mais ${effect("civ_1", "CityLimit")} cidades`, "A fé, no Templo, e as leis, no Parlamento"],
          ["Econômicas", "Limite de coleta maior", "Os impostos, no Parlamento"],
          ["Científicas", `Pesquisas e eras ${effect("sci_1", "TechDiscountPct")}% mais baratas`, "Melhorias do Moinho, da Serraria e da Fundição"],
        ] },
        { title: "Avançar de era" },
        "Só as pesquisas da tabela contam para avançar. Custos sem os descontos:",
        { table: [
          ["Era", "Pesquisas", "Custo", "Tempo"],
          ...ages.slice(1).map((a) => [a.name, `${a.requiredTechs}`, costOf(a.cost), seconds(a.researchTicks)]),
        ] },
        "Cada era deixa as tropas mais fortes, amplia as fronteiras e traz construções novas. As que já existem mudam de aspecto.",
        { image: "eras", caption: "Tropas romanas na Antiguidade, na Era Clássica, na Idade Média e na Era da Pólvora." },
        { list: [
          "Dá para adiantar pesquisas de outra era, pagando 50% a mais por era que falta.",
          "Cada Biblioteca tem a própria fila. Com duas cidades, pesquise duas coisas ao mesmo tempo.",
          "Cancelar uma pesquisa devolve o que foi pago.",
          "Os descontos se somam, até 60%.",
        ] },
        { tip: "Jogando para progredir, conte com uns 10 minutos em cada era. Faça cedo as civis e as científicas: elas pagam as outras." },
      ],
    },
    {
      id: "parliament", name: "Parlamento, leis e impostos", summary: "Escolhas sem volta e a alíquota", icon: "parliament",
      blocks: [
        { image: "parlamento", caption: "À esquerda, a barra de impostos. À direita, um par de leis por era." },
        `O Parlamento custa ${costOf(building("parliament").cost)} e só cabe um no império. Cada civilização lhe dá um nome, como Senado em Roma.`,
        { title: "Leis" },
        "Cada era oferece duas leis, liberadas pela pesquisa civil dela. Aprovada uma, a outra desaparece até o fim da partida. Antes de a votação acabar, cancelar traz a outra de volta.",
        { entries: laws.map((t) => ({ icon: t.id, name: t.name, meta: `${ages[t.age].name}. No lugar de: ${data.techs.find((o) => o.id === t.excludes)!.name}.`, text: `${lawLines(lawOf(t)!).join(". ")}.` })) },
        { title: "Impostos" },
        "A alíquota tira uma parte da produção de Alimento, Madeira, Ferro e Conhecimento e a transforma em Riqueza. Mude-a quando quiser, sem custo.",
        { table: [
          ["Pesquisa", "Era", "Alíquota até", "Vira Riqueza"],
          ...taxes.map((t) => [t.name, ages[t.age].name, `${t.maxPct}%`, `${t.yieldPct}%`]),
        ] },
        "Sem o Parlamento, os impostos param e não se vota mais nada, mas as leis já aprovadas continuam valendo.",
        { tip: "Suba a alíquota quando um recurso estiver sobrando e faltar Riqueza. O que passar do limite de Riqueza se perde." },
      ],
    },
    {
      id: "principals", name: "Principais, fé e maravilhas", summary: "Palácio, Imperador, Templo e as grandes obras", icon: "palace",
      blocks: [
        { image: "palacio", caption: "O Palácio Imperial e o Imperador, a cavalo, na frente dele." },
        "Cada império só pode ter uma de cada construção principal. Fórum, Grande Biblioteca, Templo Supremo e Academia ocupam o lugar da construção comum da cidade, que funciona até a obra acabar.",
        buildings("palace", "parliament", "forum", "grand_library", "supreme_temple", "academy"),
        "Conquistada a cidade, a construção principal muda de dono desativada. Terminada a assimilação da cidade, quem a tomou pode reativá-la pela metade do custo, se não tiver outra igual.",
        { title: "A fé" },
        `O Templo aumenta em 3 quadrados o alcance da cidade, cura quem está a até 8 quadrados e pesquisa a fé, um nível por era. Os ${faith.length} níveis somam +${sum(faith.map((f) => f.hpPct))}% de vida às unidades e +${sum(faith.map((f) => f.attritionPct))}% de atrito a quem invade você.`,
        { title: "Maravilhas" },
        { image: "maravilhas", caption: "O Coliseu e o Colosso, numa cidade romana." },
        "Cada uma só existe uma vez no mundo: quem começa primeiro fica com ela.",
        { entries: data.wonders.map((w) => ({ icon: "wonder", name: w.name, meta: `${costOf(w.cost)}. ${ages[w.minAge].name}.`, text: `${w.summary}.` })) },
      ],
    },
    {
      id: "troops", name: "Tropas", summary: "Quem vence quem e quanto custam", icon: "infantry",
      blocks: [
        { image: "tropas", caption: "Infantaria, arqueiros, cavalaria e cerco romanos na Era Clássica." },
        { title: "Quem vence quem" },
        { table: [
          ["Tropa", "Forte contra", "Fraca contra"],
          ["Infantaria", "Cavalaria (160% de dano)", "Arqueiros"],
          ["Arqueiros", "Infantaria (150%) e aeronaves (135%)", "Cavalaria"],
          ["Cavalaria", "Arqueiros (160%), cerco, carruagens e mercadores (175%)", "Infantaria"],
          ["Cerco", "Construções (250%)", "Cavalaria e qualquer tropa de perto"],
          ["Navios", "Construções (165%), infantaria e arqueiros (125%)", "Aeronaves"],
          ["Aeronaves", "Construções (150%), cerco e navios (145%)", "Arqueiros"],
        ] },
        "A armadura desconta do dano de cada golpe. Um exército misturado sofre menos do que um de um tipo só.",
        { title: "Quanto custam" },
        "Vida e ataque de base, antes dos bônus de era, pesquisas e leis.",
        troops("infantry", "archer", "cavalry", "siege", "supply_wagon", "galley", "warship", "airship"),
        "Cada civilização tem ainda uma unidade só dela, no capítulo das civilizações.",
        { title: "O nome muda com a era" },
        { table: [
          ["Era", "Infantaria", "Arqueiros", "Cavalaria", "Cerco"],
          ...ages.map((a) => [a.name, a.infantryTitle, a.archerTitle, a.cavalryTitle, a.index < unit("siege").minAge ? "–" : a.siegeTitle]),
        ] },
        { title: "Melhorias" },
        "Quartel, Estábulo, Oficina de Cerco, Estaleiro e Aeródromo pesquisam ataque e armadura para as próprias tropas enquanto treinam. A pesquisa militar da mesma era, na Biblioteca, as libera.",
      ],
    },
    {
      id: "command", name: "Comando e combate", summary: "Modos, General, formações e atrito", icon: "general",
      blocks: [
        { image: "formacao", caption: "Formação em Linha: infantaria à frente, arqueiros atrás, cavalaria nos flancos e o General no centro." },
        { title: "Modos de combate" },
        { entries: [
          { icon: "stance_attack", name: "Ataque", text: "Atacam sozinhas tudo o que enxergam e perseguem quem foge até perdê-lo de vista. Primeiro as unidades, com os soldados na frente, depois torres e castelos, centros de cidades e, por fim, as outras construções." },
          { icon: "stance_defend", name: "Defesa", text: "Atacam quem se aproxima, desistem se ele foge e voltam ao posto. Bom para proteger uma cidade." },
          { icon: "stance_hold", name: "Parado", text: "Não saem do lugar e só atacam o que alcançam dali. Bom para arqueiros atrás de uma passagem." },
        ] },
        "Uma ordem direta vale em qualquer modo e passa na frente de tudo isso: tropas em marcha, ou mandadas atacar um alvo, não param para lutar com outros. Cumprida a ordem, voltam a escolher sozinhas. As cidades independentes só são atacadas de perto.",
        { title: "Defesa e esquiva" },
        "Tropas a pé e a cavalo se defendem: de vez em quando dão um passo de lado e escapam de um tiro, ou aparam um golpe e sofrem só metade do dano. No modo Parado elas não se esquivam, só aparam.",
        { title: "Alerta de ataque" },
        "Se atacarem suas unidades, construções ou cidades fora da tela, uma corneta toca, um alerta aparece no alto e uma marca vermelha pulsa no minimapa enquanto durar a luta. Cada luta avisa uma vez, e de novo se chegar ao centro de uma cidade.",
        { title: "General e Imperador" },
        `O Castelo treina um General, por ${costOf(unit("general").cost)}. Selecione-o junto com as tropas para pô-las sob o comando dele. O Imperador, coroado de graça pelo Palácio, faz o mesmo e é mais forte.`,
        { table: [
          ["Quem comanda", "Tropas", "Distância", "Vida", "Atrito", "Marcha"],
          ...([["General", general], ["Imperador", emperor]] as const).map(([name, c]) =>
            [name, `${c.troops}`, `${c.radius}`, `+${c.hpPct}%`, `−${c.attritionPct}%`, `+${c.speedPct}%`]),
        ] },
        `O Imperador ainda dá +${emperor.armor} de armadura. As ${comands} pesquisas do Castelo aumentam tudo isso, menos a distância. Se o Imperador morrer, outro assume em ${seconds(unit("emperor").trainTicks)}.`,
        { title: "Formações" },
        "Só com um General ou Imperador na seleção. Todos marcham no passo do mais lento.",
        { entries: [
          { icon: "box", name: "Quadrado", text: "Defesa para todos os lados, com atiradores e cerco no meio." },
          { icon: "line", name: "Linha", text: "Infantaria à frente, atiradores atrás e cavalaria nos flancos. A melhor para uma batalha aberta." },
          { icon: "wedge", name: "Cunha", text: "Cavalaria na ponta, para romper uma linha de arqueiros." },
        ] },
        { title: "Atrito e suprimentos" },
        { image: "fronteira", caption: "Um exército cruza a fronteira de Cartago com a Carruagem de Suprimentos no meio." },
        "Em território inimigo, tropas de terra perdem 4 de vida a cada 2 segundos. A fé, as leis e o Coliseu do dono aumentam essa perda.",
        { list: [
          `A Carruagem de Suprimentos, da Oficina de Cerco, livra do atrito quem está a até ${unit("supply_wagon").supplyRadius} quadrados dela.`,
          "General, civilização e recursos exclusivos só o diminuem, no máximo 85%.",
          "Leve duas carruagens num cerco longo e proteja-as da cavalaria.",
        ] },
      ],
    },
    {
      id: "conquest", name: "Conquistar um império", summary: "Cerco, queda da capital e decadência", icon: "siege",
      blocks: [
        { image: "cerco", caption: "Legionários e balistas avançam sobre a capital de Cartago." },
        { title: "Tomar uma cidade" },
        { steps: [
          "Vença primeiro os soldados que a defendem.",
          "Derrube a vida do Centro Urbano até zero. O cerco faz isso bem mais rápido.",
          "Leve infantaria, arqueiros ou cavalaria até o centro, sem defensores por perto. Cerco, navios e aeronaves não conquistam.",
          "A cidade e as construções dela passam a ser suas, mas ficam 2 minutos em assimilação.",
        ] },
        "Construções e centros resistem muito a espadas e flechas. Sem cerco, derrubar uma cidade custa tempo e soldados, sob o fogo das torres: leve balistas e uma Carruagem de Suprimentos. Sob ataque, cidadãos quase não conseguem reformar.",
        { title: "A assimilação" },
        "Uma cidade tomada à força leva 2 minutos para funcionar para você. O nome dela mostra o tempo que falta. Até lá, ela e as construções que vieram junto não produzem, treinam, pesquisam nem se defendem, e nada de novo se ergue ali. Dá para reformá-las ou demoli-las.",
        { tip: "Uma cidade em assimilação está ferida e não atira: deixe tropas nela e mande cidadãos reformarem o centro. Quem retoma uma cidade que ele mesmo fundou não espera: tudo volta a funcionar na hora." },
        { title: "A queda da capital" },
        { image: "queda", caption: "Cartago perdeu a capital. O prazo aparece no alto da tela." },
        "O império que perde a capital entra em decadência: ele tem 2 minutos para cada cidade que tinha, contando a capital, para retomá-la. A cada 2 minutos, uma das outras cidades escolhe um lado:",
        { list: [
          "Continua fiel. A chance é de 35%, mais 10% por soldado do império por perto, até quatro, e mais 15% com um Templo. Nas cidades que ele tinha conquistado, 30% menos.",
          "Alia-se ao invasor. Das que não ficam fiéis, 40%, mais 10% por soldado dele por perto, até quatro.",
          "Fica independente, com guarda própria.",
        ] },
        "Se a capital for retomada, tudo acaba e as cidades que mudaram de lado voltam. Se o prazo terminar, o império cai, e as cidades que restavam ficam independentes. Para vencer a guerra, conquiste também essas: basta um exército.",
        { tip: "Ao tomar uma capital, deixe tropas nela até o fim do prazo e mande outras para perto das cidades vizinhas: cada soldado seu ajuda a convencê-las." },
        { title: "Se a capital for a sua" },
        { list: [
          "Junte tudo o que restou e volte para retomá-la. Outro Palácio não a substitui.",
          "Ponha até quatro soldados perto de cada cidade que ainda não escolheu.",
          "Sem nenhuma cidade nem tropas que conquistem, o império cai na hora.",
        ] },
      ],
    },
    {
      id: "sites", name: "Recursos e cidades livres", summary: "O que o Mercador faz pelo mapa", icon: "merchant",
      blocks: [
        `O Mercador sai do Mercado, por ${costOf(merchant.cost)}. Cada Mercado sustenta ${merchant.maxPerTrainer} ao mesmo tempo. Ele não luta.`,
        { title: "Recursos exclusivos" },
        { image: "recurso", caption: "Um entreposto junto aos Cavalos Selvagens." },
        "Mande o Mercador até o recurso: ele ergue ali um entreposto e fica nele. Enquanto o entreposto estiver de pé, o império recebe a vantagem. De dois recursos iguais, só a produção por minuto se soma. Dentro do território de um inimigo, não dá.",
        { entries: data.sites.resources.map((r) => ({ icon: r.id, name: r.name, text: `${boonLines(r.boon).join("; ")}.` })) },
        { title: "Cidades independentes" },
        { image: "independente", caption: "Bacatá, a cidade dos Muíscas, com a guarda na praça." },
        { steps: [
          "Mande um Mercador junto com tropas. Ele espera a salvo enquanto elas lutam.",
          "Vença a guarda: três de infantaria e dois arqueiros.",
          "Mantenha as tropas perto do Mercador por 10 segundos, até a barra encher.",
        ] },
        "Ela rende para você, mas não conta como cidade do império nem aumenta as fronteiras. Sem tropas suas nela, qualquer inimigo com soldados a toma, sem precisar de Mercador. Deixe uma guarnição.",
        "Cada uma dá vantagens próprias, que aparecem ao selecioná-la.",
        { title: "O que você controla" },
        "Os ícones à esquerda da tela mostram suas cidades, depois as independentes, em verde, e os recursos, em botões redondos azuis. Clique em um para centralizar a tela no lugar. Passe o mouse, ou segure o dedo, para ver o que ele dá e se falta guarnição na cidade.",
      ],
    },
    {
      id: "sea", name: "Mar, rios e ar", summary: "Cruzar a água, navios e aeronaves", icon: "warship",
      blocks: [
        { image: "frota", caption: "Galeões, galeras e biplanos saindo do Estaleiro." },
        { list: [
          "Rios rasos se atravessam a pé, com metade da velocidade.",
          "Com um Estaleiro pronto, tropas e cidadãos embarcam sozinhos: mande-os para o outro lado do mar. No barco ninguém luta, então escolte-os com navios.",
          "Com o Estaleiro, as carruagens de comércio também cruzam o mar, entre mercados de ilhas diferentes. Sem ele, o painel do Mercado avisa o que falta.",
          "Navios andam só na água e bombardeiam construções perto da costa. São bons para abrir caminho a um desembarque.",
          `Biplanos vêm do Aeródromo, na ${ages[building("airfield").minAge].name}. Voam sobre tudo e enxergam longe.`,
          "Navios e aeronaves derrubam cidades, mas não as conquistam.",
        ] },
        { tip: "No Arquipélago, erga o Estaleiro cedo: sem ele, você fica preso na sua ilha." },
      ],
    },
    {
      id: "nations", name: `As ${data.nations.length} civilizações`, summary: "Vantagens, unidade própria e como jogar com cada uma", icon: "ranking",
      blocks: [
        "Todas têm as mesmas construções e pesquisas, com aspecto próprio. O que muda são as vantagens e uma unidade que só ela treina.",
        { entries: data.nations.map((n) => ({
          image: `povo-${n.id}`, name: n.name,
          meta: `Comando: ${n.generalTitle} e ${n.emperorTitle}. Parlamento: ${n.buildingNames.parliament}.`,
          text: `${n.summary}. ${NATION_TIPS[n.id] ?? ""}`.trim(),
        })) },
      ],
    },
    {
      id: "maps", name: "Mapas e adversários", summary: "Tipos de mapa, tamanhos e dificuldade", icon: "explore",
      blocks: [
        { image: "mapas", caption: "Arquipélago, Deserto, Tundra e Floresta Tropical." },
        { title: "Tamanhos" },
        { table: [["Mapa", "Quadrados", "Oponentes"], ...data.mapSizes.map((s) => [s.label, `${s.tiles} × ${s.tiles}`, `até ${s.maxOpponents}`])] },
        { title: "Pré-definidos" },
        "São sempre iguais, para você conhecer o terreno.",
        { list: data.maps.filter((m) => m.preset).map((m) => `${m.label}: ${m.summary}`) },
        { title: "Aleatórios" },
        "Cada semente dá um mapa. Nas opções avançadas, escolha a quantidade de água, madeira e ferro, e se há oceano em volta ou ilhas. Gostou de um? Salve-o para jogar nele de novo.",
        { list: data.maps.filter((m) => !m.preset).map((m) => `${m.label}: ${m.summary}`) },
        { title: "Dificuldade" },
        "O computador joga pelas mesmas regras que você, e começa com um pouco menos de recursos e uma Torre. A dificuldade muda a rapidez com que ele decide e chega à última era.",
        { list: [
          "Passiva: não faz nada. Boa para aprender.",
          "Fácil: decide a cada 3 segundos.",
          "Normal: decide a cada 1,5 segundo.",
          "Difícil: decide a cada segundo e avança o mais rápido que a economia deixa.",
        ] },
      ],
    },
    {
      id: "world", name: "Conquista do Mundo", summary: "A campanha no Mapa-múndi e a Grande partida", icon: "free_city",
      blocks: [
        { title: "Mapa-múndi" },
        { image: "mundi", caption: "O tabuleiro, com as peças de cada império. Os setores riscados não têm dono." },
        `Uma campanha por turnos num tabuleiro, em que as peças são os exércitos. Cada civilização começa com um setor e três peças, e os outros setores não têm dono. Vence quem chegar primeiro a ${data.campaignGoals.join(", ").replace(/, (\d+)$/, " ou $1")} setores, conforme a duração escolhida.`,
        { list: [
          "Clique num setor seu e depois num vizinho, ou arraste a peça até ele, por terra ou pelas rotas marítimas tracejadas. Num setor seu, ela marcha para reforçá-lo; num alheio, ataca. Cada peça age uma vez por turno, e as prontas têm um aro dourado.",
          "Uma peça sempre fica no setor, de guarnição. Só as outras podem sair: com várias livres, você abre várias frentes no mesmo turno.",
          "A invasão é uma partida de verdade. Derrubado o rival, a batalha está ganha, mesmo que restem cidades independentes: o setor é seu, e as peças do ataque o ocupam. Perder custa uma peça. Até três atacam juntas, e cada uma além da primeira dá uma tropa de infantaria no começo da batalha. O mesmo vale para quem defende.",
          "Peças novas chegam no começo do turno: uma, e mais uma por setor conquistado. Ponha-as no setor seu que quiser. O império sustenta duas peças, mais uma por setor e outra a cada três setores.",
          "Mova o mapa arrastando-o, com as setas ou WASD, ou pelo mapa pequeno, e aproxime com a roda do mouse. No celular, use um dedo para mover e dois para aproximar.",
          "O campo de batalha é o pedaço da Terra que junta o setor de onde sai o ataque e o atacado, com o terreno e o clima do lugar. Cada império começa no próprio setor. Se vários setores seus fazem fronteira com o alvo, escolha de qual atacar. Quando há mar entre os dois, construa um Estaleiro para as tropas embarcarem.",
          "Um setor sem dono é defendido por um povo próprio, um pouco mais fraco que as civilizações nas dificuldades Normal e Difícil.",
          "Quando você encerra o turno, as outras civilizações movem as peças delas. No máximo uma por turno ataca você: defenda em batalha ou deixe com a guarnição, no dado. Quanto mais peças no setor, maior a chance de ele resistir.",
          "No fim de cada turno sai o jornal, com o que mudou no mapa. A última edição fica dobrada embaixo do tabuleiro, para reler.",
          "Cada setor dá recursos ou tropas no começo das suas partidas.",
          "Perder o último setor encerra a campanha. Ela é salva a cada jogada.",
        ] },
        { title: "Grande partida" },
        { image: "globo", caption: "Onde cada civilização começa." },
        `Uma guerra só, no mundo inteiro, com as ${data.nations.length} civilizações perto de onde viveram. O oeste da América do Norte, a Patagônia, a Sibéria e a Oceania têm terras vazias, e em toda parte há cidades independentes e recursos exclusivos.`,
        { list: [
          "É uma partida longa. Salve-a para continuar depois, em Jogos Salvos.",
          "No celular, escolha o tamanho Compacto.",
          "Erga um Estaleiro e funde cidades nas terras vazias antes dos outros.",
        ] },
      ],
    },
    {
      id: "strategy", name: "Estratégias", summary: "Planos de jogo e erros comuns", icon: "command",
      blocks: [
        { title: "Crescer sem parar" },
        { list: [
          "Treine cidadãos o tempo todo no começo. Gente parada e fila vazia são os erros que mais custam.",
          "Faça primeiro a pesquisa civil e funde a segunda cidade assim que puder: cada cidade sobe o limite de tudo.",
          "Varie as construções de cada cidade. Com cinco tipos o centro cresce, e com oito fica grande.",
          "Gaste. Recurso guardado não defende nem produz.",
          "Três ou quatro mercados distantes entre si rendem muito mais que o dobro de dois vizinhos.",
        ] },
        { title: "Três planos de jogo" },
        { entries: [
          { icon: "attack", name: "Ataque cedo", text: "Dois Quartéis, a pesquisa militar e um grupo misto ainda na Antiguidade. Cace cidadãos e carruagens do vizinho para atrasá-lo. Sem armas de cerco, não insista contra o centro. Bom com Grécia, Maias, Egito e Cartago." },
          { icon: "market", name: "Economia primeiro", text: "Três cidades, mercados ligados e Democracia e República no Parlamento. Defenda-se com Torres e um Castelo e ataque na Idade Média com um exército maior. Bom com Mali, Cartago e China." },
          { icon: "science", name: "Corrida das eras", text: "Universidades em todas as cidades, científicas cedo e a Biblioteca de Alexandria. Quem chega antes à próxima era tem tropas mais fortes por alguns minutos: ataque nessa hora. Bom com Grécia, Maias e Índia." },
        ] },
        { title: "Defender" },
        { list: [
          "Ponha as tropas da cidade no modo Defesa, perto de uma Torre ou de um Castelo.",
          "Um Templo cura os seus e aumenta o alcance da cidade. A fé castiga quem invade.",
          "Nunca deixe a capital vazia: perdê-la pode custar o império inteiro.",
          "Cidade sem defesa na fronteira é a primeira a cair. Funde-a com um Quartel ao lado.",
        ] },
        { title: "Atacar" },
        { list: [
          "Explore antes. Veja que tropas o inimigo tem e treine as que as vencem.",
          "Leve General, Carruagem de Suprimentos e pelo menos duas armas de cerco.",
          "Vença os soldados primeiro, longe das torres dele, se puder. Depois, o cerco.",
          "Uma boa hora é logo depois de repelir um ataque, quando ele está sem exército.",
          "Mire na capital. Cada cidade tomada antes encurta o prazo que ele terá para reagir.",
          "Perdendo? Recue. Tropas vivas se curam perto do Templo.",
        ] },
        { title: "Com vários oponentes" },
        { list: [
          "Escolha um vizinho de cada vez e guarde a outra fronteira.",
          "Olhe a lista de jogadores: quem dispara na frente é o próximo problema.",
          "Um império em decadência é uma chance: as cidades que ficam independentes são de quem chegar primeiro.",
        ] },
      ],
    },
  ];
}

/** Um conselho para cada civilização, a partir das vantagens dela. Uma nova precisa também da imagem `manual/povo-<id>.webp`. */
export const NATION_TIPS: Record<string, string> = {
  roma: "Avance com infantaria e deixe a cavalaria nos flancos.",
  egito: "Cresça rápido e erga as Pirâmides logo no começo.",
  grecia: "Pesquise mais que os outros e segure a frente com hoplitas.",
  persia: "Lute na terra dos outros: você sofre metade do atrito.",
  china: "Encha as vagas antes de todos e funde cidades cedo.",
  vikings: "Domine a costa e desembarque com berserkers.",
  cartago: "Viva do comércio e fustigue com a cavalaria númida, que ataca de longe.",
  india: "Junte elefantes na frente e arqueiros atrás. Cuidado com a infantaria.",
  japao: "Tropas rápidas de treinar: mantenha a pressão o tempo todo.",
  mongolia: "Ataque de cavalo, atire e saia. Evite infantaria parada.",
  maias: "Barateie as pesquisas e use o holcã, que fere de longe desde a Antiguidade.",
  mali: "Muitos mercados e minas pagam qualquer exército.",
  otomanos: "Ninguém derruba cidades mais rápido: invista no cerco.",
  inglaterra: "Arqueiros longos atrás de uma linha de infantaria vencem de longe.",
  khmer: "Construa mais depressa que todos e cerque com elefantes-balista.",
  franca: "Abra a linha inimiga com os gendarmes e use o Conhecimento para chegar antes às eras seguintes.",
  germanicos: "Minas cheias e obras rápidas: levante quartéis cedo e avance com os lansquenetes.",
  russia: "Ocupe muita terra e leve a guerra para longe: você sofre menos atrito que os outros.",
  brasil: "A madeira paga cidades e estaleiros. Expanda logo e responda aos ataques com os dragões.",
  incas: "Construa sem parar e use os fundibulários, que custam só Alimento, Madeira e um pouco de Riqueza.",
  astecas: "Treine tropas o tempo todo: os guerreiros-águia são velozes e chegam antes do reforço inimigo.",
  iroqueses: "Combine guerreiros mohawk na frente e arqueiros atrás, desde a Antiguidade.",
  inuites: "Domine o mar, desembarque onde não esperam e fustigue com arpoadores, que ferem de longe.",
  bantu: "As fronteiras largas dão espaço para crescer. Os impis alcançam qualquer infantaria.",
  etiopia: "Aguente o ataque com a infantaria resistente e revide com o shotel. Maravilhas saem mais baratas.",
  arabes: "Pesquise e comercie, e deixe os cameleiros, baratos em Ferro, protegerem as caravanas.",
  java: "Encha os portos: navios fortes e Riqueza bastam para tomar as ilhas dos outros.",
};
