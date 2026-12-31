# A Thousand Banners

RTS histórico original com simulação em **Rust (WebAssembly)** e apresentação em **Three.js**, inspirado nos clássicos do gênero (fronteiras nacionais, cidades como âncora da economia, eras históricas, atrito em território inimigo e maravilhas). Toda a arte (texturas procedurais, modelos low-poly, ícones em gravura SVG e efeitos sonoros da interface) é gerada em código, exceto as músicas, os sons das construções e das tropas e as fontes tipográficas (Alegreya Sans e Playfair Display SC, licença OFL), e a simulação é 100% determinística em ponto fixo (`I32F32`).

## Funcionalidades implementadas

- **Mapas pré-definidos:** `Grande Planície` (só terra firme), `Continente` (uma ilha gigante no oceano), `Arquipélago` (cada império na própria ilha, com contornos tirados de ilhas de verdade, em `coasts.rs`), `Deserto` (pouca madeira, concentrada nos oásis), `Tundra` (neve e lagos gelados), `Floresta Tropical` (mata fechada e rios) e `Colonial` (dois continentes até as bordas do mapa e um mar no meio: os impérios dividem o menor, e o maior tem cidades independentes e recursos exclusivos de sobra), nos quatro tamanhos. São sempre iguais, com lugares conhecidos para as capitais, matas e montanhas, e com clareiras reservadas em `MapGrid::sites` para recursos exclusivos e cidades independentes. Ficam em `crates/sim/src/presets.rs`.
- **Mapas aleatórios:** seis tipos (`Grandes Planícies`, `Vale dos Rios`, `Passos da Cordilheira`, `Costa do Canal`, `Mar Interior`, `Terras Altas`), sorteados por uma semente, com opções avançadas: quantidade de água, madeira e ferro, oceano em volta e ilhas. As capitais são postas para que todos tenham terra parecida para crescer. Um mapa de que se gostou pode ser salvo, no menu ou na pausa, para outra partida nele.
- **Mapas sempre jogáveis:** quatro tamanhos, com prévia no menu: pequeno (128×128), médio (256×256), grande (512×512) e imenso (1024×1024). Em cada terra, todo tile passável é alcançável a pé, há espaço para várias cidades de cada lado, nenhuma construção pode fechar uma passagem, e cada capital tem mata e uma montanha de ferro por perto.
- **Rios e mar:** as tropas atravessam os rios rasos a pé, com metade da velocidade, e nada se constrói neles. Com um Estaleiro pronto, qualquer tropa de terra ou cidadão mandado para o outro lado do mar embarca sozinho e desembarca na chegada; no barco ninguém luta. As carruagens de comércio também embarcam, para visitar os mercados de outras ilhas. Uma cidade nova fica dentro das fronteiras, menos a primeira do império em outra terra, que pode nascer em qualquer ponto a até 6 tiles da costa.
- **Vários oponentes:** em Nova Partida, de 1 a 3 rivais no mapa pequeno, 5 no médio, 7 no grande e 9 no imenso (`MapSize::maxOpponents`), cada um com a civilização escolhida ou sorteada, sem repetir. Todos lutam contra todos, e cada capital tem campo, mata e ferro. Quem perde a capital e não a retoma a tempo sai da partida com o que ainda tinha (ver **Queda da capital**), e vence o último que sobrar, com todas as cidades; o jogador derrotado pode assistir ao resto da guerra. A campanha e o jogo em rede seguem com dois impérios.
- **Terreno procedural determinístico:** relevo, lagos com margem/espuma, praias, planícies, florestas low-poly, colinas e montanhas facetadas com picos, encostas de rocha e neve no alto, com iluminação direcional e sombras.
- **Unidades, *flow fields* e formações:** seleção por clique e caixa de arrasto, pathfinding por *flow fields* com cache, marcha solta ou, com um General na seleção, em formação (`Quadrado`, `Linha`, `Cunha`), sempre na velocidade da unidade mais lenta do grupo (mandadas atacar, cada uma avança na própria velocidade ao chegar perto do alvo), modelos low-poly por classe e animações procedurais de marcha/trabalho/combate.
- **Economia e dados em RON (`data/`):** Alimento, Madeira, Ferro, Riqueza e Conhecimento; fazendeiros trabalham dentro das fazendas (1 trabalhador cada), lenhadores espaçados cortam na floresta e entregam toras na madeireira (1 a 5 vagas conforme a mata próxima), **Moinho**, **Serraria** e **Fundição** (1 por cidade) que dão +20% às fazendas, madeireiras e minas da cidade, ampliam o limite de coleta do recurso e pesquisam uma técnica por era para o império todo, minas de ferro só ao pé das montanhas e madeireiras só na borda das florestas (até 2 tiles), minas e madeireiras em qualquer lugar fora do território inimigo (−15% de rendimento fora do alcance das cidades, −33% fora do império), cada império começa com Centro Urbano, Fazenda e Biblioteca, mercadores trabalham dentro do pátio do mercado (1/cidade), cada mercado tem uma **Carruagem de Comércio**, que visita os outros mercados do império um de cada vez, e cada destino rende Riqueza (8/min mais 1/min a cada 3 tiles de distância, até 24/min) depois da primeira ida e volta e só enquanto ela existir e estiver em rota; os mercadores rendem 50%, 75% com 2 destinos visitados e 100% com 3, e o Fórum conta como mercado, mineradores quebram a rocha espalhados ao redor da montanha e levam o minério à mina, Templo (1/cidade, +3 tiles no alcance da cidade, empurra a fronteira quando fica na borda, cura aliados próximos e pesquisa 5 níveis de **fé**, um por era, que somam +40% de vida às unidades e +125% de atrito aos invasores) e Universidade (1/cidade, com sala de aula aberta onde um cidadão leciona e os outros estudam), com limite de coleta por recurso (*Commerce Cap*: cresce com cidades, pesquisas e construções, e só a vantagem da civilização num recurso, na mesma porcentagem, alguns recursos exclusivos e a cidade independente de Bacatá produzem além dele) e reparo/reforma de construções.
- **Tamanho das cidades:** o Centro Urbano cresce com os tipos diferentes de construção pronta na cidade, sem contar ele mesmo. **Pequeno** (até 4 tipos): 900 de vida, 3 fazendas, 1 madeireira e 1 mina. **Médio** (5 a 7): 1350 de vida, 5 fazendas, 2 madeireiras e 2 minas. **Grande** (8 ou mais): 1800 de vida, 6 fazendas, 3 madeireiras e 3 minas. O modelo muda com o tamanho em cada povo e era, sempre no mesmo terreno de 3x3. Cada construção conta para a cidade mais próxima do império, mesmo as minas e madeireiras fora do alcance dela. Se a cidade encolhe, nada se perde: ela só não aceita outras até voltar a ficar abaixo do limite. Os valores estão em `citySizes`, em `data/buildings.ron`.
- **Território e combate:** cidades que projetam fronteiras nacionais 25% além do próprio alcance, mais largas na capital e ampliadas a cada pesquisa militar; novos Centros Urbanos só dentro das próprias fronteiras; nomes históricos para as cidades (`data/cities.ron`: a capital é fixa por civilização, as demais são sorteadas sem repetir) escritos sob cada Centro Urbano, que ao ser selecionado colore no terreno o alcance da cidade; atrito em solo inimigo (tropas de terra perdem vida, salvo a até 8 tiles de uma **Carruagem de Suprimentos** do próprio império, treinada na Oficina de Cerco na Era Clássica; um **General** por perto só o diminui), triângulo de *counters* (`Infantaria` > `Cavalaria` > `Arqueiros` > `Infantaria`; `Cerco` 250% contra prédios), unidades militares sem ordens que atacam sozinhas inimigos a até 7 tiles (ou ao próprio alcance, se maior), primeiro as unidades e, sem nenhuma por perto, as construções, a começar pelas que atiram; cidades que qualquer ataque derruba a 0 de HP, mas que só infantaria, arqueiros e cavalaria (com General e Imperador) conquistam (as construções conquistadas mantêm a arquitetura do povo de origem, nas cores do novo dono) e névoa de guerra.
- **Castelo e General:** o Castelo (1/cidade, Era Clássica) é uma fortaleza com arquitetura de cada povo, que dispara nos inimigos, reforça a fronteira e treina um General: Centurião (Roma), Estratego (Grécia), Imi-er Mesha (Egito), Spahbed (Pérsia), Jiangjun (China), Jarl (Vikings), Rab Mahanet (Cartago), Senapati (Índia), Shogun (Japão), Noyan (Mongólia), Nacom (Maias), Farin (Mali), Paxá (Otomanos), Marechal (Inglaterra), Oknha (Khmer), Condestável (França), Feldmarechal (Germânicos), Voivoda (Rússia), Brigadeiro (Brasil), Apuskipay (Incas), Tlacochcalcatl (Astecas), Chefe de Guerra (Iroqueses), Umialik (Inuítes), Induna (Bantu), Ras (Etiópia), Emir (Árabes) ou Tumenggung (Javaneses). As tropas selecionadas junto com ele formam o grupo dele (até 15) e, a até 10 tiles, ganham +10% de vida, −20% de atrito e +5% de marcha, além de toda a seleção com ele marchar em formação. Quatro pesquisas do Castelo, uma por era, levam isso a 35 tropas, +30%, −60% e +25%. A vida soma com a da fé, e o atrito nunca cai mais que 85% sem a carruagem.
- **Palácio Imperial e Imperador:** o Palácio (um por império, Era Clássica) faz da cidade onde fica a capital, com o alcance de capital, e coroa sozinho, sem custo, o Imperador: Imperador (Roma), Basileu (Grécia), Faraó (Egito), Xainxá (Pérsia), Huangdi (China), Konungr (Vikings), Sufete (Cartago), Samrat (Índia), Tenno (Japão), Grande Cã (Mongólia), Ajau (Maias), Mansa (Mali), Sultão (Otomanos), Monarca (Inglaterra), Devaraja (Khmer), Soberano (França), Kaiser (Germânicos), Czar (Rússia), Chefe de Estado (Brasil), Sapa Inca (Incas), Huey Tlatoani (Astecas), Hoyaneh (Iroqueses), Isumataq (Inuítes), Nkosi (Bantu), Negus (Etiópia), Califa (Árabes) ou Maharaja (Javaneses). Ele é um General maior: 480 de vida base contra 220, até 25 tropas a 12 tiles, +20% de vida, +2 de armadura, −35% de atrito e +10% de marcha, somados às pesquisas do Castelo. Cada um é um líder histórico de `data/leaders.ron`, sem repetir na partida; quando morre, outro assume em 30 segundos, enquanto o Palácio estiver ativo. A cidade inicial não encolhe quando a capital muda. Sem Palácio, a capital é a cidade inicial ou, se ela já não é do império, a mais antiga das que ele fundou.
- **Queda da capital:** o império que perde a capital entra em decadência por 2 minutos para cada cidade que tinha nesse momento, contando a capital, com o prazo no alto da tela. O governo segue no exílio, com as tropas e as cidades que restam, e uma a cada 2 minutos, das mais próximas às mais distantes, elas escolhem um lado: continuam fiéis (35% de chance, +10% por soldado do império a até 12 tiles, até quatro, +15% com um Templo e −30% nas que ele tinha conquistado), aliam-se a quem tem a capital (40% das que não ficam fiéis, +10% por soldado dele, até quatro; as que eram dele voltam sempre para ele) ou ficam independentes, com guarda própria. Retomada a capital, a decadência acaba, as cidades que mudaram de lado voltam, tanto as independentes quanto as aliadas do invasor, e as construções principais dela funcionam de novo, sem custo; as que um exército conquistou só voltam pela força. Se um terceiro império toma a capital, o prazo continua e ele passa a ser o invasor. No fim do prazo, ou antes, se o império ficar sem cidades nem tropas de infantaria, arqueiros ou cavalaria, ele cai: as cidades que restavam ficam independentes, e as tropas a até 12 tiles do centro de uma delas ficam com ela, somadas à guarda própria; o resto do exército some. Vence o último império de pé, quando não resta nenhuma cidade que se separou de um deles: qualquer exército as conquista, sem Mercador. Regras em `crates/sim/src/decadence.rs`.
- **Construções principais:** seis construções de base 4x4 que só existem uma vez em cada império, com grupo próprio no painel dos cidadãos. Além do Palácio, o **Fórum** (Era Clássica; Ágora na Grécia, Grande Empório no Egito, Grande Bazar na Pérsia, Mercado Imperial na China; os outros povos têm cada um o seu nome, em `data/nations.ron`) emprega 6 mercadores, dá +15% de coleta de todos os recursos e +40/min no limite de todos, com mais +110/min no de Riqueza; a **Grande Biblioteca** (Era Clássica) faz qualquer pesquisa, menos as leis e os impostos, com a tabela da Biblioteca e os grupos Produção, Fé e comando e Tropas, e conduz o avanço de eras, com fila própria, ao lado das Bibliotecas comuns; o **Templo Supremo** (Idade Média) dá ao império +10% de vida e de ataque, +50% de atrito aos invasores e +2 tiles em todas as cidades, e à cidade dele 5 tiles a mais e 40% menos dano nas construções, cura o dobro do Templo a até 12 tiles e pesquisa a fé; a **Academia** (Idade Média) emprega 7 estudiosos, com +25% de Conhecimento e +180/min no limite dele. Conquistada a cidade, a construção muda de mãos desativada; o novo dono a reativa por metade do custo, se não tiver outra igual ativa. O encontro automático de Mercados e Universidades também preenche o Fórum e a Academia. Fórum, Grande Biblioteca, Templo Supremo e Academia ocupam o lugar do Mercado, da Biblioteca, do Templo e da Universidade da cidade: a comum funciona durante a obra e sai quando a principal fica pronta, com os trabalhadores, as filas e as carruagens passando para ela. Fora isso, cada cidade só tem uma construção de cada tipo; repetem-se apenas fazendas, madeireiras, minas, Quartel, Estábulo, Oficina de Cerco, Estaleiro e Torre.
- **Parlamento, leis e impostos:** o Parlamento (uma das principais, desde a Antiguidade, 160 de Madeira e 80 de Riqueza) tem um nome em cada povo: Senado (Roma), Grande Kenbet (Egito), Buleutério (Grécia), Conselho dos Sete (Pérsia), Secretariado Imperial (China), Thing (Vikings), Adirim (Cartago), Sabha (Índia), Daijō-kan (Japão), Kurultai (Mongólia), Popol Nah (Maias), Gbara (Mali), Divã Imperial (Otomanos), Parlamento (Inglaterra), Conselho Real (Khmer), Estados Gerais (França), Dieta Imperial (Germânicos), Duma dos Boiardos (Rússia), Assembleia Geral (Brasil), Conselho dos Quatro Suyus (Incas), Tlatocan (Astecas), Grande Conselho (Iroqueses), Qaggiq (Inuítes), Indaba (Bantu), Conselho da Coroa (Etiópia), Majlis al-Shura (Árabes) e Bhattara Saptaprabhu (Javaneses). Cada era oferece um par de leis, e escolher uma faz a outra desaparecer para sempre: Despotismo ou Democracia, Monarquia ou República, Teocracia ou Carta Magna, Protecionismo ou Livre Comércio, Comunismo ou Capitalismo. Cinco pesquisas de impostos, uma por era (Tributo, Censo, Dízimo, Alfândegas e Imposto de Renda), elevam a alíquota máxima de 10% a 50%. O jogador escolhe a alíquota numa barra, a qualquer momento: essa parte da produção de Alimento, Madeira, Ferro e Conhecimento deixa de chegar aos armazéns, e de 80% a 100% dela, conforme a pesquisa, vira Riqueza, até o limite de coleta. As leis dependem das pesquisas civis da Biblioteca e os impostos, das econômicas, e nenhum deles conta para avançar de era. Sem o Parlamento em funcionamento os impostos param, mas as leis escolhidas continuam valendo. Regras em `crates/sim/src/laws.rs`, decisões da IA em `cabinet.rs` e valores em `data/techs.ron`.
- **Melhorias de tropas:** Quartel, Estábulo, Oficina de Cerco, Estaleiro e Aeródromo treinam e, ao mesmo tempo, pesquisam armas e proteções para as próprias tropas, uma por era para cada classe, menos as duas das aeronaves, ambas da Era Moderna (26 no total). Só mexem em ataque e armadura; vida, atrito e marcha ficam com a fé e o comando. Com todas: infantaria +40% de ataque e +2 de armadura, arqueiros +35% e +3, cavalaria e General +35% e +3, cerco +40% e +2, navios +25% e +5, aeronaves +15% e +1. Não contam para avançar de era.
- **Progressão e conteúdo:** 5 eras (`Antiguidade`, `Era Clássica`, `Idade Média`, `Era da Pólvora`, `Era Moderna`) com troca visual automática de unidades e construções, **Biblioteca** onde se pesquisa, com tempo e fila, 20 grandes pesquisas numa tabela de eras por tipos (as militares ampliam as fronteiras, cada civil permite fundar mais 2 cidades além da capital, as econômicas aumentam o limite de coleta e as científicas barateiam pesquisas e eras; cada uma libera as melhorias do mesmo tipo e era nas outras construções, e dá para adiantar as de outra era por +50% do preço a cada era que falta) e o avanço de era, que pede 3, 6, 10 e 15 pesquisas dessa tabela, 27 civilizações históricas (`Roma`, `Egito`, `Grécia`, `Pérsia`, `China`, `Vikings`, `Cartago`, `Índia`, `Japão`, `Mongólia`, `Maias`, `Mali`, `Otomanos`, `Inglaterra`, `Khmer`, `França`, `Germânicos`, `Rússia`, `Brasil`, `Incas`, `Astecas`, `Iroqueses`, `Inuítes`, `Bantu`, `Etiópia`, `Árabes`, `Javaneses`) com bônus e unidades únicas (em Nova Partida e ao hospedar em rede, `Aleatória` sorteia a sua, a do rival ou as duas a cada partida), e 5 Maravilhas globais.
- **Arquitetura por civilização:** cada povo tem construções próprias, que evoluem a cada era: Roma (panteão, templo sobre pódio, castro), Grécia (ágora, Partenon, palestra), Egito (pilonos, obeliscos, Casa da Vida), Pérsia/Mesopotâmia (Porta de Ishtar, zigurate, apadana) China (salão de beiral duplo, Templo do Céu, pagode), Vikings (salão de hidromel, igreja de aduelas), Cartago (cótão, templo de Eshmun), Índia (estupa, shikhara, palácio de mármore), Japão (castelo tenshu, pagode, torii), Mongólia (iurtas e salões de Caracórum), Maias (pirâmides com cresta, observatório), Mali (mesquita de barro de Djenné), Otomanos (cúpulas e minaretes), Inglaterra (enxaimel, gótico, torre de menagem), Khmer (Angkor, torres de rostos do Bayon), França (castelos do Loire, catedral gótica), Germânicos (empenas em degraus, catedral românica), Rússia (izbás, cúpulas em bulbo, Kremlin), Brasil (casario colonial, igreja barroca, paço), Incas (pedra encaixada, Coricancha, terraços), Astecas (templo duplo, chinampas), Iroqueses (casas comunais, Árvore da Paz), Inuítes (iglus, casas de turfa e osso, inuksuit), Bantu (Grande Zimbábue, casas pintadas), Etiópia (Axum, Lalibela, Gondar), Árabes (cúpulas, torres de vento, pátios) e Javaneses (pendopos, Prambanan, portão partido). As doze últimas dividem uma planta comum, em `web/src/architecture/plans.ts`, e cada uma entra com as próprias peças.
- **Mercador e recursos exclusivos:** o Mercado (e o Fórum) treina o **Mercador** (30 de Ferro e 50 de Riqueza, 2 por Mercado ao mesmo tempo), que não luta. Mandado a um recurso exclusivo do mapa, ergue ali um **Entreposto** em 8 segundos e se estabelece nele. Enquanto o entreposto estiver de pé, o império recebe a produção e a vantagem do recurso: Cavalos Selvagens, Mina de Ouro, Pasto de Bisões, Minerais Estratégicos, Ruínas Antigas, Madeira Nobre e Salinas. Só Mina de Ouro, Minerais Estratégicos e Madeira Nobre deixam produzir acima do limite de coleta. De dois recursos iguais, só a produção fixa se soma. Não se explora um recurso em território inimigo, e nada se constrói em cima de um.
- **Cidades independentes:** têm casas e guarda próprias (3 de infantaria e 2 arqueiros, que só enfrentam tropas) e não pertencem a ninguém. No Colonial são de povos originários das Américas. Vencida a guarda, um Mercador acompanhado de ao menos uma tropa a toma em 10 segundos. Ela dá produção e vantagens, mas não conta como cidade do império: não muda as fronteiras, os limites nem a vitória. Sem tropas de quem a controla a até 6 tiles do centro, qualquer inimigo com soldados a toma, sem precisar de Mercador. Os valores de recursos e cidades estão em `data/sites.ron`, e as regras, em `crates/sim/src/sites.rs`. Os mapas sorteados têm um recurso perto de cada capital e o resto em terra disputada; a IA explora e toma os dois.
- **Ruas:** cada construção pronta dentro do alcance de uma cidade se liga por uma rua ao Centro Urbano dela, de terra batida na Antiguidade e de pedra a partir da Era Clássica. O traçado contorna construções, água, mata e montanhas, aproveita as ruas que já existem e se refaz quando algo é erguido ou destruído. Fica na simulação (`streets.rs`), porque as Carruagens de Comércio só andam por ruas e estradas; para as outras unidades é só visual.
- **Compra e venda:** em qualquer Mercado, ou no Fórum, troca-se Riqueza por Alimento, Madeira ou Ferro, e o contrário, em lotes de 100. O preço normal de um lote é 80 (Alimento e Madeira) ou 100 (Ferro); o mercado cobra 20% a mais na compra e paga 20% a menos na venda. Cada compra sobe o preço em 5 pontos percentuais, e cada venda o baixa outro tanto, entre 25% e 400% do normal. Os preços são os mesmos para todos os impérios e voltam 1 ponto a cada 10 segundos. A IA vende o que sobra e compra o que falta. As regras estão em `crates/sim/src/exchange.rs`.
- **Estradas:** a primeira Carruagem de Comércio que vai de um mercado a outro abre a estrada entre eles, tile a tile, por onde passa; as viagens seguintes, nos dois sentidos, andam por ela. Um traçado novo sai da porta do mercado e aproveita as ruas e as estradas que já existem, desvia do que for construído em cima e fica no mapa e na partida salva mesmo sem os mercados. Entre ilhas, com um Estaleiro pronto, a carruagem faz de barco o trecho de mar; sem ele, o painel do mercado avisa o que falta, e o destino não rende. Tem o mesmo aspecto das ruas, aparece no minimapa e não muda a velocidade das unidades.
- **Exércitos por civilização:** soldados, cavaleiros, cidadãos, máquinas de cerco, navios e aeronaves têm trajes, armas e símbolos de cada povo, que mudam por era: do legionário de lorica segmentada ao hoplita de aspis, do mameluco ao catafractário persa e ao junco chinês com proa de dragão, ao samurai, ao janízaro aos elefantes de guerra da Índia e do Khmer, ao trenó de cães dos inuítes e aos camelos árabes.
- **Como a IA luta:** ela enfrenta os soldados que a atacam no caminho antes de derrubar construções, manda contra cada invasão o bastante para vencê-la (chamando de volta quem ainda marcha, se preciso), recua quando a ofensiva está perdida, tira os cidadãos da frente do inimigo, conserta o que foi danificado e, com tudo pesquisado, gasta o que sobra em torres e num exército maior. Fácil, Normal e Difícil decidem a cada 3, 1,5 e 1 segundo. As regras estão em `crates/sim/src/war.rs`.
- **IA e acabamento:** oponente IA determinístico (`Passiva`, `Fácil`, `Normal`, `Difícil`), em que a dificuldade é o tempo que ele leva até a última era com tudo pesquisado, se ninguém o atrapalhar (uns 75, 60 e 47 minutos), abertura e menu principal com uma batalha do próprio jogo ao fundo, pausa, minimapa interativo, HUD em tema vitoriano (mogno, latão e papel impresso) com ícones e dicas, relatório de produção ao apontar cada recurso (vagas ocupadas e bônus de Moinho, Serraria ou Fundição em cada cidade, bônus das construções principais e de onde vem o limite, que também aparece ao lado da produção de cada recurso), um som característico ao clicar em cada construção, sons próprios de cada tipo de tropa ao selecionar, dar ordens e combater, e save/load determinístico bit-a-bit em RON.
- **Música:** uma faixa para o menu e outras que acompanham a partida: calmas na paz, épicas em batalha, militares quando o jogador leva vantagem e tristes quando está em desvantagem ou perdendo tropas. A vantagem compara vida e ataque das tropas e defesas na batalha, mais as baixas dos últimos 30 segundos, e só conta inimigos à vista: a música não entrega o que a névoa esconde. As calmas e as de batalha tocam em ordem sorteada; se a civilização do jogador tem um tema (`THEMES`, em `tracks.ts`), ele abre a partida e volta a cada quatro faixas. As trocas são graduais, e durante a batalha há pelo menos 15 segundos entre uma e outra. `N` liga e desliga a música; `M` silencia tudo.
- **Volumes:** Opções, no menu principal e no menu de pausa, tem um controle para a música (padrão 100%), um para os sons das construções (50%) e um para os das unidades (50%). Em 100%, cada som toca no volume em que foi preparado; em 50%, com metade da amplitude (−6 dB). Cliques e avisos seguem o controle das construções. As escolhas ficam guardadas.
- **Tela cheia:** Opções tem um botão, e `F11` faz o mesmo. No aplicativo desktop a escolha fica guardada; no navegador, não, porque ele só entra em tela cheia a pedido. No Chrome e no Edge, `Esc` continua valendo para os menus (segurar a tecla sai da tela cheia); nos outros, `Esc` sai. O botão não aparece no iPhone, onde o Safari não permite, nem no jogo instalado no Android, que já ocupa a tela.
- **Unidades navais e aéreas:** `Estaleiro` costeiro que treina `Galera` e `Galeão` com navegação determinística em água; `Aeródromo` (só na Era Moderna) que treina `Biplano` com voo livre sobre qualquer terreno, sombra projetada no chão e *counters* próprios.
- **Multiplayer Lockstep (TCP 1v1):** hospede (`HOSPEDAR LAN :7878`) ou conecte (`CONECTAR` / `ROE_JOIN=IP:7878`) com troca de `Command`s por turno e validação contínua de `checksum()`.
- **Tutorial:** no menu principal, 14 lições em quatro grupos (Primeiros passos, O império, A guerra e A batalha final), cada uma numa partida preparada, com objetivos passo a passo conferidos pelo jogo, marca no mapa e destaque no botão da vez, com textos para mouse ou para toque. A última é uma guerra em andamento contra a IA. As concluídas ficam marcadas; lições não são salvas nem tomam o lugar da partida guardada.
- **Ver a IA jogando:** no alto do Tutorial, uma partida 1x1 em que a IA Difícil joga pelos dois lados, com o mapa revelado, civilizações e mapa sorteados. `narrator.ts` compara os estados da partida e comenta o que cada império fez, com as razões da IA; `watcher.ts` é o painel, com a velocidade (0 a 8×), a troca de império e a câmera que acompanha. O jogador não dá ordens, e a partida não é salva.
- **Manual:** no menu principal, na pausa e na tecla `F1`, 17 capítulos ilustrados com capturas do próprio jogo: controles, cidades, economia, comércio, pesquisas, leis, tropas, conquista, civilizações, mapas e estratégias. Custos, bônus e nomes saem de `data/*.ron` (`web/src/manual.ts`); os números que só existem no Rust estão no texto, e `web/test/manual.test.mjs` falha se um deles mudar. As imagens ficam em `web/src/manual`.
- **Conquista do Mundo, no Mapa-múndi:** campanha por turnos num tabuleiro 3D da Terra, dividido em 43 setores, em que as peças são os exércitos, como no jogo de tabuleiro War. As 27 civilizações começam com um setor e três peças cada, na região de onde vieram, e os outros 16 não têm dono. A cada turno, cada peça marcha para um setor vizinho ou o invade, por terra ou pelas rotas marítimas tracejadas, e uma sempre fica de guarnição. A invasão é uma partida de verdade: vencer anexa o setor, que as peças ocupam, e perder custa uma. Até três atacam juntas, e as além da primeira dão tropas no começo da partida. Conquistar rende peças novas, até o limite que o tamanho do império sustenta. Um setor sem dono é defendido por uma civilização provisória (Lusitanos, Mapuches, Maoris...), que joga como uma das 27, com nome, cidades e líderes próprios. Encerrado o turno, as outras civilizações movem as peças delas e atacam, no dado, e no máximo uma por turno ataca o jogador, que defende em batalha ou deixa com a guarnição. Cada setor dá recursos ou tropas no começo das partidas. Vence quem chegar primeiro a 12, 18 ou 24 setores, conforme a duração escolhida; perder o último setor encerra a campanha, que é salva a cada jogada. O tabuleiro é desenhado em `web/src/board.ts`, com a carta de `boardprint.ts`, e a HUD, em `worldmap.ts`. A partida é jogada no pedaço da Terra que junta o setor de onde sai o ataque e o atacado, com as costas, serras, rios e climas do lugar, e cada império começa no seu. Setores, vizinhos e povos ficam em `data/world.ron`; o lugar de cada um, em `packaging/seeds.mjs`; o desenho sai de `packaging/worldmap.mjs`, e a geografia das partidas, de `packaging/sectors.mjs`.
- **Conquista do Mundo, na Grande partida:** uma partida única num globo com os continentes, as serras e os climas da Terra, com as 27 civilizações, cada uma perto de onde viveu, e cidades independentes e recursos exclusivos por toda parte, com mais terra vazia no oeste da América do Norte, na Patagônia, na Sibéria e na Oceania. São dois tamanhos: `Enorme` (2048 × 1024) e `Compacto` (1536 × 768), o padrão nos celulares. Os contornos ficam em `packaging/globe.mjs`, que grava `crates/sim/src/globe/shapes.rs`; a projeção amplia a Europa, a Índia, a Indochina, o Japão, a terra dos maias e Java, para todos terem espaço. Para medir: `ROE_BENCH=1 cargo test --release -p roeSim grandMatchSpeed -- --nocapture`.

## Como executar

Requisitos: Rust (edition 2024) com o alvo WebAssembly (`rustup target add wasm32-unknown-unknown`) e Node.js 22+.

```bash
./run               # modo dev, com hot reload
./run release       # build de produção
./run phone         # versão para celular, na rede local
```

O script instala as dependências do npm quando preciso. Os comandos por trás dele, e os demais:

```bash
cd web
npm install

npm run app        # janela do Electron com hot reload
npm run dev        # o mesmo no navegador, em http://localhost:5173 (sem multiplayer)
npm start          # build de produção na janela do Electron
npm run package    # instaladores de Linux e Windows (ver "Instaladores")
```

Com o jogo aberto, salve qualquer arquivo e a partida continua de onde estava:

| O que mudou | O que acontece |
|-------------|----------------|
| `web/src/**` (visual, HUD, menus) | O Vite troca os módulos na hora |
| `crates/sim`, `crates/wasm`, `data/*.ron` (regras) | O cargo recompila, e a partida é salva e recarregada nas regras novas |

Se uma regra nova for incompatível com a partida em andamento, o jogo avisa e começa outra. Uma sessão multiplayer é encerrada quando as regras mudam. No console de desenvolvimento, `game` dá acesso ao estado do cliente.

As variáveis de ambiente valem no Electron. No navegador, passe as mesmas chaves na URL (`?ROE_QUICKSTART=1&ROE_SEED=42`):

```bash
# Entrar direto em uma partida
ROE_QUICKSTART=1 ROE_NATION=roma ROE_ENEMY=grecia ROE_AI=normal ROE_SEED=42 npm run app

# Vários oponentes: ROE_ENEMY aceita uma lista
ROE_QUICKSTART=1 ROE_ENEMY=grecia,egito,china npm run app

# Escolher o mapa: greatplain, continent, archipelago, desert, tundra, tropical, colonial,
# plains, rivers, passes, coast, inlandsea, highlands; small, medium, large, huge
ROE_QUICKSTART=1 ROE_MAP=rivers ROE_SIZE=huge npm run app

# Entrar direto na campanha
ROE_CAMPAIGN=1 npm run app

# Preencher o endereço do anfitrião no menu
ROE_JOIN=192.168.1.10:7878 npm run app
```

Testes:

```bash
cargo test -p roeSim -p roeWasm    # simulação e ponte, em Rust nativo
cd web && npm test                 # checksums do WebAssembly iguais aos nativos
cd web && npm run typecheck
```

## Instaladores

Prontos em [Releases](https://github.com/sergioelisan/a-thousand-banners/releases): `.exe` (Windows), `.deb` e `.AppImage` (Linux) e `.apk` (Android 8 ou mais novo). O de Windows não tem certificado pago, então o sistema avisa na primeira abertura. Ainda não há instalador de macOS.

Para gerar os de uma versão nova, mude `version` em `web/package.json` e, dentro de `web`:

```bash
npm install                # leva a versão ao package-lock.json
npm run package            # .deb, .AppImage e .exe (no Linux, o .exe precisa do Wine)
npm run package:android    # .apk (precisa do Android SDK e de Java)
npm run package:mac        # .dmg, só num Mac
```

Tudo sai em `web/release`. Com a release criada, o workflow `.github/workflows/installers.yml` testa o `.exe` num Windows do GitHub, por cima da versão anterior. Com `-f macos=true`, tenta também fazer o `.dmg`, o que ainda não foi concluído nenhuma vez:

```bash
gh release create v0.5.0 --draft web/release/a-thousand-banners[-_]0.5.0*.{deb,AppImage,exe,apk}
gh workflow run installers.yml -f tag=v0.5.0
```

- **Android:** o projeto em `android/` põe o jogo de `web/dist` num WebView, sem usar a internet. O botão Voltar vale como `Esc`.
- **Chave do APK:** fica fora do repositório, em `~/.config/rise-of-empires/` (ou onde `ROE_ANDROID_SIGNING` apontar). Sem a mesma chave, o Android não aceita uma versão nova por cima da instalada. Sem chave nenhuma, o APK sai sem assinatura.

## Celular e tablet

A mesma versão web roda no navegador do celular, deitado ou em pé, com controles por toque, e se instala pela web: não passa pela App Store.

```bash
./run phone                     # compila e serve na rede local; abra no celular o endereço "Network"
cd web && npm run build:phone   # só compila, em web/dist-phone
cd web && npm run publish:phone # compila e publica em https://sergioelisan.github.io/a-thousand-banners/
```

`web/dist-phone` é um site estático, que funciona em qualquer hospedagem com HTTPS, na raiz ou numa subpasta. Precisa do `ffmpeg`: os navegadores da Apple não tocam bem Opus em Ogg nem WebM, então cada som e vídeo ganha uma cópia em AAC ou H.264 (`phone.js`).

- **iPhone e iPad:** no Safari, Compartilhar, Adicionar à Tela de Início. O menu do jogo tem o passo a passo.
- **Android:** o menu do jogo mostra "Instalar no aparelho" quando o navegador permite.
- **Sem internet:** em HTTPS, o jogo fica guardado no aparelho ao ser aberto; músicas, depois de tocadas. Uma versão nova entra na segunda vez que o jogo é aberto. Pelo endereço da rede local, que é HTTP, não há uso offline.
- **Partida interrompida:** o celular pode fechar o jogo quando ele sai da tela. A partida é guardada nessa hora e volta por "Continuar partida", no menu.
- Jogar em rede continua só no aplicativo desktop.

| Toque | Ação |
|-------|------|
| Tocar numa unidade ou construção sua | Selecionar |
| Com unidades selecionadas, tocar no mapa, num inimigo ou recurso | Mover, atacar, coletar, construir ou reformar |
| Tocar duas vezes numa unidade | Selecionar todas as do mesmo tipo à vista |
| Arrastar com um dedo / dois dedos | Mover o mapa / aproximar e afastar |
| Segurar e arrastar, ou `Área` e arrastar | Caixa de seleção |
| Segurar e soltar no mapa | O mesmo que o clique direito: com uma construção que treina, define o ponto de encontro |
| Escolher uma construção | A marca aparece no mapa: arraste-a ou toque no lugar, e confirme em `Construir` |
| `Fila` / `×5` | O mesmo que `Shift`: enfileirar ordens / treinar cinco de uma vez |
| `Grupo` | Formar um agrupamento com a seleção; de novo, desfazer |
| `Exército` | Selecionar as unidades militares à vista |
| `Eliminar` / `Demolir` | O mesmo que `Delete`; eliminar pede um segundo toque |
| Segurar num botão, ou tocar num desligado | Mostrar a dica |
| Tocar num recurso, no alto | Relatório de produção |
| Tocar no alerta de ataque ou na marca vermelha do minimapa | Ir até o ataque |
| `Mover` e tocar no minimapa | Mandar as unidades para lá |

## Controles principais

| Comando | Ação |
|---------|------|
| `WASD` / Setas / borda da tela | Mover câmera |
| Roda do mouse | Zoom |
| Clique esquerdo / arrastar | Selecionar unidade, grupo (caixa) ou construção |
| Clique duplo em uma unidade | Selecionar todas as do mesmo tipo visíveis na tela (`Shift` soma à seleção) |
| Ícones no cartão de seleção | Um por tipo de unidade selecionada, com a quantidade: clicar deixa só aquele tipo na seleção; `Shift` + clique o retira |
| `Ctrl` + `0` a `9` / `0` a `9` | Formar um agrupamento com a seleção / selecionar o agrupamento (os formados aparecem como ícones acima do rodapé, à direita) |
| Ícone acima do painel inferior | Mostra quantos cidadãos estão ociosos; clicar vai ao próximo |
| `.` / `,` | Selecionar o próximo cidadão ocioso / a próxima unidade militar ociosa |
| `,` duas vezes | Selecionar todas as unidades militares visíveis na tela |
| Clique direito | Ordem contextual (mover, atacar, coletar, construir/reformar) |
| Clique direito com uma construção que treina selecionada | Definir o ponto de encontro das novas unidades (na própria construção, remove) |
| Fazendas, Madeireiras, Minas de Ferro, Mercados ou Universidades no painel do Centro Urbano | Encontro automático: cada cidadão criado ocupa a vaga livre mais próxima (clicar de novo desliga; sem vagas, ele espera ocioso) |
| Selecionar uma construção que treina | Mostra a fila de unidades, com ícones e o progresso da atual; clicar em um ícone cancela a unidade e devolve o custo |
| Clique em uma pesquisa ou era que está na fila ou em andamento | Cancela e devolve todo o custo, no botão dela ou no ícone da fila, em qualquer construção que pesquisa; as da mesma fila que dependem dela saem junto |
| `Shift` + clique em uma unidade para treinar | Enfileirar 5 de uma vez (a fila aceita até 10) |
| Clique no minimapa | Mover câmera (esquerdo) / enviar tropas ou definir o ponto de encontro (direito) |
| `T` / `W` | Ir à Biblioteca ou à Grande Biblioteca (pesquisas e eras) / abrir Maravilhas |
| `TAB` | Ir à próxima construção com uma pesquisa ou era que já pode ser iniciada |
| Ícones no canto esquerdo, sob a barra superior | Um por cidade do império, com estrela na capital, por cidade independente (verde) e por recurso exclusivo (redondo, azul) sob seu controle: passar o mouse mostra o nome e, nos dois últimos, o que dão; clicar centraliza o mapa no lugar |
| Fila no canto direito, sob a barra superior | Mostra as pesquisas em andamento e na fila de todas as construções; cada uma some ao ser concluída |
| `Delete`, com unidades selecionadas | Eliminar as próprias unidades, sem devolver o custo. Uma unidade comum morre na hora; um grupo, um General ou o Imperador pede um segundo `Delete` em até 3,5 segundos |
| `Delete`, com uma construção selecionada | Demolir a construção (leva um tempo; clicar no ícone da demolição na fila cancela) |
| `Shift` + ordem, com unidades selecionadas | Enfileirar ordens (mover e atacar; com cidadãos, também construir, coletar e reformar), feitas na ordem dos cliques. Os pontos do caminho ficam marcados no chão enquanto a unidade estiver selecionada |
| `X` | Explorar: as unidades militares selecionadas vão sozinhas aos pontos do mapa ainda não explorados e deixam o território inimigo por último (de novo, ou qualquer outra ordem, encerra) |
| `V` | Alternar o modo de combate das tropas selecionadas, também nos botões do painel: `Ataque` (atacam o que entrar no raio delas e o perseguem), `Defesa` (atacam o que entrar no raio, sem se afastar muito, e voltam para onde estavam) ou `Parado` (não saem do lugar e só atacam o que alcançam dali). Uma ordem direta vem sempre antes do modo |
| `C` | Selecionar o General com todo o grupo dele (o grupo é o das últimas tropas selecionadas com ele, marcadas em dourado) |
| `G` | Com um General na seleção, alternar a formação e rearranjar o grupo: `Quadrado` (infantaria por fora, o resto protegido no meio), `Linha` (infantaria à frente, atiradores atrás, cavalaria nos flancos) ou `Cunha` (cavalaria na ponta). Sem ele, as tropas andam soltas |
| `F` / `Q` / `M` | Alternar Névoa de Guerra / Grade do mapa (começa oculta) / Som. Grade e som ficam guardados e também estão em Opções, no menu principal e no de pausa |
| `N` | Ligar / desligar só a música (a escolha fica guardada) |
| `Espaço`, ou clique no alerta ou na marca vermelha do minimapa | Ir até o ataque que acontece fora da tela; com mais de um, um de cada vez |
| `H` / `E` | Focar Capital aliada / Capital inimiga |
| `F11` | Ligar / desligar a tela cheia, também em Opções |
| `F5` / `F9` / `F10` | Salvar rápido / Carregar rápido / Menu de pausa |

## Arquitetura do workspace

- `crates/sim` (`roeSim`) — núcleo 100% determinístico (sem `f32`/`f64`, sem iteração de `HashMap`), guiado exclusivamente por `Command`s com `checksum()` para validação de determinismo e save/load bit-a-bit.
- `crates/wasm` (`roeWasm`) — ponte WebAssembly: recebe `Command`s e pedidos em JSON, devolve o estado para desenhar e conduz o lockstep sem saber de rede.
- `web/src` — cliente TypeScript. `game.ts` guarda o estado e fala com a simulação; `terrain`, `mountains`, `units` e `buildings` desenham; `architecture/` modela as construções (um arquivo por civilização, `parts.ts` e `fortress.ts` com o que várias delas dividem, `common.ts` com as construções de trabalho, `centers.ts` com os três tamanhos do Centro Urbano, `principals.ts` com as principais, `wonders.ts` com as maravilhas, `props.ts` e `dressing.ts` com o que há em volta delas, e `model.ts` com o relevo do modelo de perto; de longe, vale um modelo mais simples); `army/` modela as unidades (`nations.ts` define os trajes por civilização e era; `gear.ts`, os elmos, escudos e armas; `emblems.ts`, os emblemas e as proas; `mounts.ts` e `machines.ts`, montarias, cerco, navios e aeronaves); `attacks.ts` junta os golpes sofridos em lutas e `alarm.ts` mostra o alerta de ataque; `mood.ts` mede o clima da partida e `music.ts` toca a música dele; `intro`, `input`, `hud`, `menu` e `minimap` são a interface; `lessons.ts` tem os textos e objetivos do tutorial, `tutor.ts` o painel da lição, e `crates/sim/src/tutorial.rs` monta as partidas; `touch.ts` (gestos e botões), `touchbar.ts`, `touch.css` e `install.ts` só agem em telas de toque. O fundo do menu alterna quatro cenas gravadas no jogo e já desfocadas no arquivo: batalha, cidade, marcha e frota (`menu-battle.webm`, `menu-city.webm`, `menu-march.webm` e `menu-fleet.webm`).
- `android` — o APK: o jogo de `web/dist` num WebView.
- `web/electron` — janela, saves em disco e conexão TCP do multiplayer. A biblioteca de jogos salvos fica em `saves/library/`, com a partida (`.ron.gz`) e a ficha dela (`.json`); no navegador, no IndexedDB (`web/src/browserlibrary.ts`).
- `data/` — definições de unidades, construções, tecnologias, eras, civilizações e maravilhas em RON.

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE). As músicas e os sons das construções e das tropas têm licenças próprias, em [CREDITS.md](CREDITS.md).
