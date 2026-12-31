//! Ponte WebAssembly da simulação. O JavaScript escreve um pedido JSON na memória, chama `roeCall`
//! e lê a resposta em `roeOutPtr`. O estado do mundo só muda por `Command`s, como no resto do jogo.

// Os objetos de `view.rs` têm muitos campos, e `json!` gasta uma recursão com cada um.
#![recursion_limit = "256"]

mod lockstep;
mod view;

use std::cell::RefCell;

use roeSim::{
    AiDifficulty, BuildingId, CampaignState, Command, GameData, MapGrid, MapKind, MapOptions, MapPlan, MapSize, MatchHandshake,
    PlayerId, ResourceBundle, SimWorld, TerrainType, Vec2Fx, deserializeWorld, globe, serializeWorld,
};
use serde::Deserialize;
use serde_json::{Value, json};

use lockstep::Lockstep;

fn setUpDemo(world: &mut SimWorld) {
    let Some((cx, cy)) =
        world.cities.iter().find(|c| c.owner == PlayerId(0)).map(|c| c.centerTile)
    else {
        return;
    };
    for dy in 2..=9 {
        for dx in 2..=10 {
            let x = (cx + dx).min(world.map.width - 2);
            let y = (cy + dy).min(world.map.height - 2);
            let sand = dx <= 4 || dy <= 3;
            world.map.setTile(x, y, if sand { TerrainType::Sand } else { TerrainType::Water });
        }
    }
    if let Some(player) = world.playerMut(PlayerId(0)) {
        player.age = 4;
        player.resources =
            ResourceBundle { food: 1500, wood: 1500, metal: 1500, wealth: 1500, knowledge: 1500 };
    }
    let spawn = |kind: &str, dx, dy| Command::SpawnTypedUnit {
        owner: PlayerId(0),
        kind: kind.into(),
        pos: Vec2Fx::tileCenter(cx + dx, cy + dy),
    };
    world.step(&[spawn("galley", 6, 6), spawn("warship", 8, 7), spawn("airship", 4, 4)]);
}

#[derive(Default)]
pub struct Game {
    world: Option<SimWorld>,
    campaign: Option<CampaignState>,
    net: Option<Lockstep>,
    /// O último mapa gerado: a partida costuma começar no que a prévia do menu acabou de mostrar.
    lastMap: Option<(MapKey, Vec<(u32, u32)>, MapGrid)>,
}

/// O que define um mapa: o plano dele e quantos impérios nascem ali.
type MapKey = (MapPlan, usize);

/// O mapa pedido pelo cliente.
#[derive(Clone, Copy, Deserialize)]
struct MapChoice {
    seed: u64,
    #[serde(default)]
    map: MapKind,
    #[serde(default)]
    size: MapSize,
    #[serde(default)]
    options: MapOptions,
}

impl MapChoice {
    fn plan(self) -> MapPlan {
        MapPlan { kind: self.map, side: self.size.tiles(), seed: self.seed, options: self.options }
    }

    /// Recusa mais impérios do que o tamanho do mapa comporta, e o globo fora dos tamanhos dele.
    fn check(self, players: usize) -> Result<(), String> {
        if self.map == MapKind::Sector || (self.map == MapKind::World) != self.size.isWorld() {
            return Err("este mapa nao tem esse tamanho".into());
        }
        let most = self.size.maxOpponents() + 1;
        if (2..=most).contains(&players) { Ok(()) } else { Err(format!("este mapa comporta de 2 a {most} imperios")) }
    }
}

fn two() -> usize {
    2
}

fn one() -> u32 {
    1
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Request {
    /// Catálogo completo de `data/*.ron`.
    Data,
    NewMatch {
        #[serde(flatten)]
        choice: MapChoice,
        /// A do jogador e a de cada oponente.
        nations: Vec<String>,
        ai: AiDifficulty,
        /// Cena de conferência visual com navios e aeronave perto da capital.
        #[serde(default)]
        demo: bool,
        /// A IA joga também pelo jogador, que só assiste.
        #[serde(default)]
        watch: bool,
    },
    /// Uma partida preparada do tutorial; devolve os lugares e as tropas que os objetivos dela citam.
    Tutorial { lesson: String },
    /// Terreno e capitais de um mapa ainda não jogado, para a prévia do menu.
    MapPreview {
        #[serde(flatten)]
        choice: MapChoice,
        #[serde(default = "two")]
        players: usize,
    },
    /// Aplica os comandos e avança `ticks` passos (os comandos entram só no primeiro).
    Step { commands: Vec<Command>, ticks: u32 },
    Snapshot,
    /// Custos efetivos, limites e permissões do jogador para a HUD.
    Hud {
        player: PlayerId,
        #[serde(default)]
        building: Option<BuildingId>,
    },
    CanPlace { player: PlayerId, kind: String, tile: (u32, u32), wonder: Option<String> },
    Placement { player: PlayerId, kind: String, tile: (u32, u32), wonder: Option<String> },
    WorkerSlots { kind: String, tile: (u32, u32), footprint: u32 },
    Efficiency { player: PlayerId, kind: String, center: (u32, u32) },
    Streets,
    Roads,
    Quota { player: PlayerId, kind: String, center: (u32, u32) },
    Checksum,
    Save,
    /// Troca a partida e, se ela for uma batalha, também a campanha. Se uma das duas não abrir, nada muda.
    Load {
        ron: String,
        #[serde(default)]
        campaign: Option<String>,
    },
    /// O que há num save, sem abri-lo.
    Describe {
        ron: String,
        #[serde(default)]
        campaign: Option<String>,
    },

    CampaignNew { nation: String, ai: AiDifficulty, goal: usize, seed: u64 },
    CampaignLoad { ron: String },
    CampaignSave,
    /// A campanha como fica com a batalha em andamento já ganha, sem encerrá-la; nulo se ela não está ganha.
    CampaignSettled,
    CampaignView,
    CampaignInvade {
        sector: String,
        /// De qual setor do jogador o ataque sai; sem ele, do primeiro que alcança o alvo.
        #[serde(default)]
        from: Option<String>,
        /// Quantas peças atacam.
        #[serde(default = "one")]
        pieces: u32,
    },
    /// Põe num setor do jogador uma peça da reserva dele.
    CampaignPlace { sector: String },
    /// Leva peças de um setor do jogador a outro, vizinho.
    CampaignMarch { from: String, to: String, pieces: u32 },
    /// Vai a campo contra quem ataca um setor do jogador.
    CampaignDefend,
    /// Deixa essa defesa com a guarnição; devolve se ela resistiu.
    CampaignGarrison,
    /// Encerra a vez do jogador.
    CampaignPass,
    /// Sai da batalha sem consequências (voltar ao menu, iniciar partida avulsa).
    CampaignAbandon,
    CampaignFinish,

    NetHost { handshake: MatchHandshake },
    NetJoin,
    NetReceive { line: String },
    /// Cria o mundo a partir do handshake recebido.
    NetStart,
    /// Tenta avançar um tick; devolve as linhas que devem ser enviadas ao par remoto.
    NetTick { commands: Vec<Command> },
    NetClose,
}

impl Game {
    fn world(&mut self) -> Result<&mut SimWorld, String> {
        self.world.as_mut().ok_or_else(|| "nenhuma partida carregada".into())
    }

    fn campaign(&mut self) -> Result<&mut CampaignState, String> {
        self.campaign.as_mut().ok_or_else(|| "nenhuma campanha aberta".into())
    }

    /// Derrubado o rival, a batalha é do jogador, mesmo com cidades independentes ainda de pé.
    fn battleWon(&mut self) -> Result<bool, String> {
        let world = self.world()?;
        Ok(world.winner == Some(PlayerId(0)) || world.players.iter().all(|p| p.defeatedBy.is_some() != (p.id == PlayerId(0))))
    }

    fn saveCampaign(campaign: &CampaignState) -> Result<Value, String> {
        let text = ron::ser::to_string_pretty(campaign, ron::ser::PrettyConfig::default());
        Ok(json!(text.map_err(|e| format!("serializar campanha: {e}"))?))
    }

    /// O mapa e os lugares das capitais nele.
    fn map(&mut self, key: MapKey) -> (&MapGrid, &[(u32, u32)]) {
        if self.lastMap.as_ref().is_none_or(|(last, ..)| *last != key) {
            let (plan, players) = key;
            let sites = plan.startSites(players);
            let map = plan.generate(&sites);
            self.lastMap = Some((key, sites, map));
        }
        let (_, sites, map) = self.lastMap.as_ref().expect("gerado acima");
        (map, sites)
    }

    fn startMatch(
        &mut self,
        choice: MapChoice,
        nations: &[&str],
        ai: AiDifficulty,
    ) -> Result<(), String> {
        choice.check(nations.len())?;
        let plan = choice.plan();
        self.startOn(plan, nations, ai, |sites| plan.seatsOf(nations, sites))
    }

    /// Começa a partida no mapa de `plan`; `seat` diz onde fica a capital de cada um, a partir dos lugares que ele tem.
    fn startOn(
        &mut self,
        plan: MapPlan,
        nations: &[&str],
        ai: AiDifficulty,
        seat: impl Fn(&[(u32, u32)]) -> Vec<(u32, u32)>,
    ) -> Result<(), String> {
        let data = GameData::loadDefault();
        for (i, id) in nations.iter().enumerate() {
            data.nation(id).ok_or_else(|| format!("civilizacao desconhecida: {id}"))?;
            if nations[..i].contains(id) {
                return Err(format!("civilizacao repetida: {id}"));
            }
        }
        let (map, sites) = self.map((plan, nations.len()));
        self.world = Some(SimWorld::newMatchAmong(map.clone(), data, nations, &seat(sites), ai));
        Ok(())
    }

    /// Abre a partida da invasão que a campanha acabou de começar.
    fn startBattle(&mut self) -> Result<Value, String> {
        let data = GameData::loadDefault();
        let camp = self.campaign()?.clone();
        let (Some(battle), Some((rival, people))) = (&camp.battle, camp.opponent(&data)) else { return Err("nenhuma invasao em curso".into()) };
        let (from, sector) = camp.battlefield(&data).ok_or("invasao sem setor de origem")?;
        let front = globe::Front::between(&from, &sector).ok_or_else(|| format!("setores sem mapa: {from} e {sector}"))?;
        self.net = None;
        // O mapa junta o setor de onde sai o ataque e o atacado, e cada um começa no seu.
        let plan = MapPlan { kind: MapKind::Sector, side: globe::FRONT_SIDE, seed: front.seed(), options: MapOptions::default() };
        let mine = if battle.attacker == camp.playerNation { &from } else { &sector };
        let theirs = if battle.attacker == camp.playerNation { &sector } else { &from };
        self.startOn(plan, &[&camp.playerNation, &rival], camp.battleDifficulty(), |sites| {
            [mine, theirs].into_iter().map(|side| sites[front.seat(side)]).collect()
        })?;
        // As peças além da primeira viram tropas no começo da partida.
        let (mut ours, mut others) = (camp.bonuses(&data, &camp.playerNation), camp.bonuses(&data, &rival));
        let (more, against) = camp.supports();
        ours.infantry += more;
        others.infantry += against;
        let world = self.world()?;
        world.applyCampaignBonuses(PlayerId(0), &ours);
        match people {
            Some(sector) => world.assumePeople(PlayerId(1), &sector),
            None => world.applyCampaignBonuses(PlayerId(1), &others),
        }
        // Se só se chega ao rival pelo mar.
        let overseas = !world.map.sameLand(world.cities[0].centerTile, world.cities[1].centerTile);
        Ok(json!({ "from": from, "sector": sector, "overseas": overseas }))
    }

    pub fn handle(&mut self, request: &str) -> Result<Value, String> {
        let request: Request =
            serde_json::from_str(request).map_err(|e| format!("pedido invalido: {e}"))?;
        Ok(match request {
            Request::Data => view::gameData(&GameData::loadDefault()),
            Request::NewMatch { choice, nations, ai, demo, watch } => {
                self.net = None;
                let ai = if demo { AiDifficulty::Passive } else { ai };
                let nations: Vec<&str> = nations.iter().map(String::as_str).collect();
                self.startMatch(choice, &nations, ai)?;
                if demo {
                    setUpDemo(self.world()?);
                }
                if let Some(player) = self.world()?.playerMut(PlayerId(0)).filter(|_| watch) {
                    player.aiDifficulty = Some(ai);
                }
                Value::Null
            }
            Request::Tutorial { lesson } => {
                let lesson = roeSim::tutorial::prepare(&lesson, GameData::loadDefault())?;
                self.net = None;
                self.world = Some(lesson.world);
                json!({ "spots": lesson.spots, "squads": lesson.squads })
            }
            Request::MapPreview { choice, players } => {
                choice.check(players)?;
                let key = (choice.plan(), players);
                let (map, sites) = self.map(key);
                view::mapPreview(map, sites)
            }
            Request::Step { commands, ticks } => {
                let world = self.world()?;
                for i in 0..ticks {
                    world.step(if i == 0 { &commands } else { &[] });
                }
                Value::Null
            }
            Request::Snapshot => view::snapshot(self.world()?),
            Request::Hud { player, building } => view::hud(self.world()?, player, building),
            Request::CanPlace { player, kind, tile, wonder } => {
                json!(self.world()?.canPlaceBuilding(player, &kind, tile, wonder.as_deref()))
            }
            Request::Placement { player, kind, tile, wonder } => {
                view::placement(self.world()?, player, &kind, tile, wonder.as_deref())
            }
            Request::WorkerSlots { kind, tile, footprint } => {
                json!(self.world()?.computeWorkerSlots(&kind, tile, footprint))
            }
            Request::Efficiency { player, kind, center } => {
                json!(self.world()?.efficiencyPct(player, &kind, center))
            }
            Request::Streets => view::streets(self.world()?),
            Request::Roads => view::roads(self.world()?),
            Request::Quota { player, kind, center } => view::quota(self.world()?, player, &kind, center),
            Request::Checksum => json!(format!("{:016x}", self.world()?.checksum())),
            Request::Save => json!(serializeWorld(self.world()?)?),
            Request::Load { ron, campaign } => {
                let loaded = deserializeWorld(&ron, GameData::loadDefault())?;
                if let Some(ron) = campaign {
                    self.campaign = Some(CampaignState::parse(&ron, &GameData::loadDefault())?);
                }
                self.net = None;
                self.world = Some(loaded);
                Value::Null
            }
            Request::Describe { ron, campaign } => {
                let data = GameData::loadDefault();
                let campaign = campaign.map(|ron| CampaignState::parse(&ron, &data)).transpose()?;
                view::summary(&deserializeWorld(&ron, data)?, campaign.as_ref())
            }

            Request::CampaignNew { nation, ai, goal, seed } => {
                self.campaign = Some(CampaignState::new(&GameData::loadDefault(), &nation, ai, goal, seed)?);
                Value::Null
            }
            Request::CampaignLoad { ron } => {
                self.campaign = Some(CampaignState::parse(&ron, &GameData::loadDefault())?);
                Value::Null
            }
            Request::CampaignSave => Self::saveCampaign(self.campaign()?)?,
            Request::CampaignSettled => {
                if !self.battleWon()? {
                    return Ok(Value::Null);
                }
                let mut camp = self.campaign()?.clone();
                camp.finishBattle(&GameData::loadDefault(), true);
                Self::saveCampaign(&camp)?
            }
            Request::CampaignView => {
                self.campaign.as_ref().map_or(Value::Null, |c| view::campaign(c, &GameData::loadDefault()))
            },
            Request::CampaignInvade { sector, from, pieces } => {
                self.campaign()?.invade(&GameData::loadDefault(), &sector, from.as_deref(), pieces)?;
                self.startBattle()?
            }
            Request::CampaignPlace { sector } => {
                self.campaign()?.place(&sector)?;
                Value::Null
            }
            Request::CampaignMarch { from, to, pieces } => {
                self.campaign()?.march(&GameData::loadDefault(), &from, &to, pieces)?;
                Value::Null
            }
            Request::CampaignDefend => {
                self.campaign()?.defend()?;
                self.startBattle()?
            }
            Request::CampaignGarrison => json!(self.campaign()?.trustGarrison(&GameData::loadDefault())?),
            Request::CampaignPass => {
                self.campaign()?.pass(&GameData::loadDefault())?;
                Value::Null
            }
            Request::CampaignAbandon => {
                if let Some(camp) = &mut self.campaign {
                    camp.battle = None;
                }
                Value::Null
            }
            Request::CampaignFinish => {
                let won = self.battleWon()?;
                match self.campaign()?.finishBattle(&GameData::loadDefault(), won) {
                    Some((sector, won)) => json!({ "won": won, "sector": sector }),
                    None => Value::Null,
                }
            }

            Request::NetHost { handshake } => {
                self.net = Some(Lockstep::host(handshake)?);
                Value::Null
            }
            Request::NetJoin => {
                self.net = Some(Lockstep::client());
                Value::Null
            }
            Request::NetReceive { line } => {
                let net = self.net.as_mut().ok_or("sem sessao de rede")?;
                net.receive(&line)?;
                json!(net.handshake.is_some())
            }
            Request::NetStart => {
                let net = self.net.as_mut().ok_or("sem sessao de rede")?;
                let hs = net.handshake.clone().ok_or("handshake ausente")?;
                let result = json!({
                    "send": net.takeOutbox(),
                    "player": net.localPlayer(),
                    "nations": [hs.hostNation, hs.clientNation],
                });
                self.startMatch(
                    MapChoice { map: hs.mapKind, size: hs.mapSize, seed: hs.mapSeed, options: hs.mapOptions },
                    &[&hs.hostNation, &hs.clientNation],
                    AiDifficulty::Passive,
                )?;
                result
            }
            Request::NetTick { mut commands } => {
                let net = self.net.as_mut().ok_or("sem sessao de rede")?;
                let world = self.world.as_mut().ok_or("nenhuma partida carregada")?;
                let stepped = net.tick(world, &mut commands)?;
                json!({
                    "stepped": stepped,
                    "send": net.takeOutbox(),
                    // Comandos ainda não aceitos voltam para a fila do cliente.
                    "requeue": commands,
                    "turn": net.currentTurn,
                    "desync": net.desyncDetected,
                })
            }
            Request::NetClose => {
                self.net = None;
                Value::Null
            }
        })
    }
}

// --- ABI do WebAssembly ---

thread_local! {
    static GAME: RefCell<Game> = RefCell::new(Game::default());
    static OUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Reserva `len` bytes para o pedido; `roeCall` devolve essa memória.
#[unsafe(no_mangle)]
pub extern "C" fn roeAlloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}

/// Executa o pedido JSON e devolve o tamanho da resposta `{"ok":...}` ou `{"err":"..."}`.
///
/// # Safety
/// `ptr` deve vir de `roeAlloc(len)` e não pode ser usado de novo depois da chamada.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn roeCall(ptr: *mut u8, len: usize) -> usize {
    let bytes = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) };
    let result = std::str::from_utf8(&bytes)
        .map_err(|e| e.to_string())
        .and_then(|request| GAME.with_borrow_mut(|game| game.handle(request)));
    let response = match result {
        Ok(value) => json!({ "ok": value }),
        Err(message) => json!({ "err": message }),
    };
    respond(response.to_string().into_bytes())
}

/// Grades do mapa em binário: `0` alturas (f32), `1` terreno, `2` donos (255 = ninguém),
/// `3` névoa do jogador `arg`, `4` clima de cada quadrado do globo (vazio nos mapas de um clima só).
#[unsafe(no_mangle)]
pub extern "C" fn roeGrid(kind: u32, arg: u32) -> usize {
    respond(GAME.with_borrow(|game| {
        game.world.as_ref().map_or(Vec::new(), |world| view::grid(world, kind, PlayerId(arg as u8)))
    }))
}

fn respond(bytes: Vec<u8>) -> usize {
    OUT.with_borrow_mut(|out| {
        *out = bytes;
        out.len()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn roeOutPtr() -> *const u8 {
    OUT.with_borrow(|out| out.as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ok(game: &mut Game, request: Value) -> Value {
        game.handle(&request.to_string()).unwrap_or_else(|e| panic!("{request}: {e}"))
    }

    fn newGame() -> Game {
        let mut game = Game::default();
        ok(&mut game, json!({"op":"newMatch","seed":42,"nations":["roma","grecia"],"ai":"Hard"}));
        game
    }

    #[test]
    fn commandsFromJsonMoveUnits() {
        let mut game = newGame();
        let snap = ok(&mut game, json!({"op":"snapshot"}));
        let unit = snap["units"].as_array().unwrap().iter().find(|u| u["owner"] == 0).unwrap();
        let (id, x) = (unit["id"].clone(), unit["x"].as_f64().unwrap());
        let bits = |v: f64| (v * 100.0).round() as i64 * (1i64 << 32) / 100;
        let target = [bits(x + 3.0), bits(unit["y"].as_f64().unwrap())];
        ok(&mut game, json!({"op":"step","ticks":10,"commands":[
            {"MoveUnits":{"owner":0,"units":[id],"target":target,"formation":"Line"}}]}));
        let snap = ok(&mut game, json!({"op":"snapshot"}));
        assert_eq!(snap["tick"], 10);
        let moved = snap["units"].as_array().unwrap().iter().find(|u| u["id"] == id).unwrap();
        assert_ne!(moved["x"].as_f64().unwrap(), x);
    }

    /// Assistida, a partida tem a IA nos dois lados, também depois de salva e aberta, como no hot reload das regras.
    #[test]
    fn aWatchedMatchIsPlayedByTheAiAlone() {
        let mut game = Game::default();
        let request = json!({"op":"newMatch","seed":7,"nations":["roma","cartago"],"ai":"Hard","watch":true});
        ok(&mut game, request);
        let ron = ok(&mut game, json!({"op":"save"}));
        ok(&mut game, json!({"op":"load","ron":ron}));
        assert!(game.world().unwrap().players.iter().all(|p| p.aiDifficulty == Some(AiDifficulty::Hard)));
        let before = game.world().unwrap().buildings.len();
        ok(&mut game, json!({"op":"step","ticks":1200,"commands":[]}));
        let world = game.world().unwrap();
        assert!([0, 1].iter().all(|&i| world.buildings.iter().filter(|b| b.owner == PlayerId(i)).count() > before / 2));
        assert_eq!(newGame().world().unwrap().players[0].aiDifficulty, None);
    }

    #[test]
    fn everyMapSizeStartsAndMatchesItsPreview() {
        for (size, tiles) in [("Small", 128), ("Medium", 256), ("Large", 512), ("Huge", 1024)] {
            let map = json!({"seed": 9, "map": "InlandSea", "size": size});
            let mut request = map.clone();
            request["op"] = json!("mapPreview");
            let mut game = Game::default();
            let preview = ok(&mut game, request);
            assert_eq!(preview["width"], tiles);
            let mut request = map;
            request["op"] = json!("newMatch");
            request["nations"] = json!(["roma", "grecia"]);
            request["ai"] = json!("Easy");
            ok(&mut game, request);
            let world = game.world().unwrap();
            let played: String =
                view::grid(world, 1, PlayerId(0)).iter().map(|t| char::from(b'0' + t)).collect();
            assert_eq!(preview["tiles"], played);
            // Cada capital nasce no lugar marcado na prévia.
            for (city, spot) in world.cities.iter().zip(preview["capitals"].as_array().unwrap()) {
                let away = |tile: u32, i: usize| tile.abs_diff(spot[i].as_u64().unwrap() as u32);
                assert!(away(city.centerTile.0, 0) <= 4 && away(city.centerTile.1, 1) <= 4);
            }
        }
    }

    #[test]
    fn eachMapSizeHasItsOwnLimitOfOpponents() {
        let mut game = Game::default();
        let data = ok(&mut game, json!({"op":"data"}));
        let ids: Vec<&Value> = data["nations"].as_array().unwrap().iter().map(|n| &n["id"]).collect();
        for size in data["mapSizes"].as_array().unwrap() {
            let most = size["maxOpponents"].as_u64().unwrap() as usize + 1;
            let map = json!({"seed": 3, "map": "Coast", "size": size["id"], "ai": "Easy"});
            let start = |players: usize| {
                let mut request = map.clone();
                request["op"] = json!("newMatch");
                request["nations"] = json!(ids[..players]);
                request.to_string()
            };
            game.handle(&start(most)).unwrap();
            assert_eq!(game.world().unwrap().players.len(), most);
            let mut request = map.clone();
            request["op"] = json!("mapPreview");
            request["players"] = json!(most);
            let preview = ok(&mut game, request);
            for (city, spot) in game.world().unwrap().cities.iter().zip(preview["capitals"].as_array().unwrap()) {
                let away = |tile: u32, i: usize| tile.abs_diff(spot[i].as_u64().unwrap() as u32);
                assert!(away(city.centerTile.0, 0) <= 4 && away(city.centerTile.1, 1) <= 4);
            }
            assert!(game.handle(&start(most + 1)).is_err());
            assert!(game.handle(&start(1)).is_err());
        }
        let twice = json!({"op":"newMatch","seed":1,"nations":["roma","roma"],"ai":"Easy"});
        assert!(game.handle(&twice.to_string()).is_err());
    }

    /// Na Grande partida entram todas as civilizações, cada uma no lugar dela, quem quer que o jogador escolha.
    #[test]
    fn theGrandMatchPutsEveryNationAtHome() {
        let mut game = Game::default();
        let data = ok(&mut game, json!({"op":"data"}));
        let ids: Vec<&Value> = data["nations"].as_array().unwrap().iter().map(|n| &n["id"]).collect();
        let world = json!({"seed": 1, "map": "World", "size": "CompactWorld", "players": ids.len()});
        let mut request = world.clone();
        request["op"] = json!("mapPreview");
        let preview = ok(&mut game, request);
        assert_eq!((&preview["width"], &preview["height"]), (&json!(1536), &json!(768)));
        assert_eq!(preview["climates"].as_str().unwrap().len(), 1024 * 512);
        let mut order = ids.clone();
        order.rotate_left(10);
        let mut request = world.clone();
        request["op"] = json!("newMatch");
        request["nations"] = json!(order);
        request["ai"] = json!("Normal");
        ok(&mut game, request.clone());
        let match_ = game.world().unwrap();
        assert_eq!(match_.players.len(), ids.len());
        for (i, p) in match_.players.iter().enumerate() {
            // A cidade inicial tem o número do império, e a prévia segue a ordem do catálogo.
            assert_eq!(match_.cities[i].owner, p.id);
            let spot = &preview["capitals"][ids.iter().position(|id| **id == p.nationId.as_str()).unwrap()];
            let away = |tile: u32, k: usize| tile.abs_diff(spot[k].as_u64().unwrap() as u32);
            let tile = match_.cities[i].centerTile;
            assert!(away(tile.0, 0) <= 4 && away(tile.1, 1) <= 4, "{}", p.nationId);
        }
        request["size"] = json!("Huge");
        assert!(game.handle(&request.to_string()).is_err());
    }

    #[test]
    fn saveAndLoadKeepChecksum() {
        let mut game = newGame();
        ok(&mut game, json!({"op":"step","ticks":300,"commands":[]}));
        let before = ok(&mut game, json!({"op":"checksum"}));
        let ron = ok(&mut game, json!({"op":"save"}));
        let mut other = Game::default();
        ok(&mut other, json!({"op":"load","ron":ron}));
        assert_eq!(ok(&mut other, json!({"op":"checksum"})), before);
        for g in [&mut game, &mut other] {
            ok(g, json!({"op":"step","ticks":200,"commands":[]}));
        }
        let after = ok(&mut game, json!({"op":"checksum"}));
        assert_eq!(ok(&mut other, json!({"op":"checksum"})), after);
    }

    /// A partida é num mapa que junta os dois setores, o mesmo no ataque e na defesa, e cada um começa no seu.
    #[test]
    fn campaignBattlesJoinTheTwoSectors() {
        let play = |setup: &dyn Fn(&mut Game) -> Value| {
            let mut game = Game::default();
            ok(&mut game, json!({"op":"campaignNew","nation":"egito","ai":"Normal","goal":18,"seed":5}));
            let started = setup(&mut game);
            let world = game.world().unwrap();
            let homes = [world.cities[0].centerTile, world.cities[1].centerTile];
            (started, homes, world.map.clone(), view::grid(world, 4, PlayerId(0)))
        };
        let (started, invading, map, climates) = play(&|game| ok(game, json!({"op":"campaignInvade","sector":"nubia"})));
        assert_eq!(started, json!({"from":"egito","sector":"nubia","overseas":false}));
        assert_eq!((map.plan.unwrap().kind, map.width), (MapKind::Sector, globe::FRONT_SIDE));
        assert_eq!(climates.len(), 256 * 256);
        assert!([0, 1, 3].iter().all(|code| climates.contains(code)), "savana, deserto e floresta");
        // O Egito fica ao norte da Núbia.
        assert!(invading[0].1 + 40 < invading[1].1, "{invading:?}");
        let attacked = |from: Option<&str>| {
            let from = from.map(String::from);
            play(&|game| {
                let camp = game.campaign.as_mut().unwrap();
                camp.threat = Some(roeSim::campaign::Invasion { attacker: "etiopia".into(), sector: "egito".into(), from: from.clone(), pieces: 1 });
                ok(game, json!({"op":"campaignDefend"}))
            })
        };
        for from in [Some("nubia"), None] {
            let (_, defending, same, _) = attacked(from);
            assert!(map.tiles() == same.tiles());
            assert_eq!(invading, defending);
        }
        // Com mais de um setor ao lado do alvo, o jogador escolhe de onde atacar.
        let (started, _, other, _) = play(&|game| {
            let camp = game.campaign.as_mut().unwrap();
            camp.owners.insert("mesopotamia".into(), "egito".into());
            camp.pieces.insert("mesopotamia".into(), 2);
            let view = ok(game, json!({"op":"campaignView"}));
            let arabia = view["sectors"].as_array().unwrap().iter().find(|s| s["id"] == "arabia").unwrap();
            assert_eq!(arabia["origins"], json!(["egito", "mesopotamia"]));
            assert!(game.handle(r#"{"op":"campaignInvade","sector":"arabia","from":"china"}"#).is_err());
            ok(game, json!({"op":"campaignInvade","sector":"arabia","from":"mesopotamia"}))
        });
        assert_eq!(started["from"], "mesopotamia");
        assert!(map.tiles() != other.tiles());
        let (started, ..) = play(&|game| {
            let camp = game.campaign.as_mut().unwrap();
            camp.owners.insert("australia".into(), "egito".into());
            camp.pieces.insert("australia".into(), 2);
            ok(game, json!({"op":"campaignInvade","sector":"nova_zelandia"}))
        });
        assert_eq!(started["overseas"], true);
        let mut game = Game::default();
        assert!(game.handle(r#"{"op":"mapPreview","seed":1,"map":"Sector","size":"Small"}"#).is_err());
        // Salva e carregada, continua no mesmo lugar e com os mesmos climas.
        ok(&mut game, json!({"op":"campaignNew","nation":"egito","ai":"Normal","goal":18,"seed":5}));
        ok(&mut game, json!({"op":"campaignInvade","sector":"nubia"}));
        let ron = ok(&mut game, json!({"op":"save"}));
        let sum = ok(&mut game, json!({"op":"checksum"}));
        let mut other = Game::default();
        ok(&mut other, json!({"op":"load","ron":ron}));
        assert_eq!(ok(&mut other, json!({"op":"checksum"})), sum);
        assert_eq!(view::grid(other.world().unwrap(), 4, PlayerId(0)), climates);
    }

    #[test]
    fn campaignInvasionAppliesBonusesAndRetreatCostsAPiece() {
        let mut game = Game::default();
        ok(&mut game, json!({"op":"campaignNew","nation":"egito","ai":"Normal","goal":18,"seed":5}));
        assert!(game.handle(r#"{"op":"campaignInvade","sector":"japao"}"#).is_err());
        ok(&mut game, json!({"op":"campaignInvade","sector":"nubia"}));
        assert_eq!(game.world().unwrap().player(PlayerId(0)).unwrap().resources.food, 400 + 60);
        assert_eq!(ok(&mut game, json!({"op":"campaignFinish"}))["won"], false);
        let view = ok(&mut game, json!({"op":"campaignView"}));
        assert_eq!((&view["turn"], &view["pieces"]), (&json!(1), &json!(2)));
        ok(&mut game, json!({"op":"campaignPass"}));
        let view = ok(&mut game, json!({"op":"campaignView"}));
        assert_eq!((&view["turn"], &view["reserve"]), (&json!(2), &json!(1)));
        assert_eq!(view["sectors"].as_array().unwrap().iter().filter(|s| s["owner"] == "egito").count(), 1);
    }

    /// Com o rival derrubado, sair da batalha anexa o setor, mesmo que restem cidades independentes por conquistar.
    #[test]
    fn aFallenRivalGivesTheSectorEvenWithIndependentCitiesLeft() {
        for (fallen, won) in [(1, true), (0, false)] {
            let mut game = Game::default();
            ok(&mut game, json!({"op":"campaignNew","nation":"brasil","ai":"Normal","goal":18,"seed":5}));
            ok(&mut game, json!({"op":"campaignInvade","sector":"africa_ocidental","pieces":2}));
            let world = game.world().unwrap();
            world.playerMut(PlayerId(fallen)).unwrap().defeatedBy = Some(PlayerId(1 - fallen));
            assert_eq!(world.winner, None);
            // Quem sai sem anexar o setor também fica com ele: é esta a campanha que se guarda.
            let settled = ok(&mut game, json!({"op":"campaignSettled"}));
            assert!(game.campaign.as_ref().unwrap().battle.is_some());
            assert_eq!(settled.as_str().map(|ron| {
                let camp = CampaignState::parse(ron, &GameData::loadDefault()).unwrap();
                (camp.battle.is_none(), camp.owner("africa_ocidental").map(String::from), camp.have("africa_ocidental"))
            }), won.then(|| (true, Some("brasil".into()), 2)));
            assert_eq!(ok(&mut game, json!({"op":"campaignFinish"}))["won"], won);
            let camp = game.campaign.as_ref().unwrap();
            let expected = if won { ("brasil", 2, 1) } else { ("mali", 3, 2) };
            assert_eq!((camp.owner("africa_ocidental").unwrap(), camp.have("africa_ocidental"), camp.have("brasil")), expected);
        }
    }

    /// Olhar um save não mexe na partida, e um que não abre deixa tudo como estava.
    #[test]
    fn describeAndFailedLoadKeepTheMatch() {
        let mut game = newGame();
        let saved = ok(&mut game, json!({"op":"save"}));
        ok(&mut game, json!({"op":"step","ticks":40,"commands":[]}));
        let sum = ok(&mut game, json!({"op":"checksum"}));
        let about = ok(&mut game, json!({"op":"describe","ron":saved}));
        assert_eq!((&about["tick"], &about["players"][0]["nation"]), (&json!(0), &json!("roma")));
        assert!(about["campaign"].is_null());
        let newer = saved.as_str().unwrap().replacen("version: 2", "version: 99", 1);
        for request in [
            json!({"op":"load","ron":newer}),
            json!({"op":"describe","ron":newer}),
            json!({"op":"load","ron":saved,"campaign":"(antiga: true)"}),
        ] {
            assert!(game.handle(&request.to_string()).is_err());
        }
        assert_eq!(ok(&mut game, json!({"op":"checksum"})), sum);
        assert!(ok(&mut game, json!({"op":"campaignView"})).is_null());
    }

    /// Um setor sem dono é defendido por um povo com nome, cidades e líderes próprios, também depois de salvar e carregar.
    #[test]
    fn unclaimedSectorsAreHeldByProvisionalPeoples() {
        let mut game = Game::default();
        ok(&mut game, json!({"op":"campaignNew","nation":"persia","ai":"Normal","goal":18,"seed":5}));
        ok(&mut game, json!({"op":"campaignInvade","sector":"mesopotamia"}));
        let snap = ok(&mut game, json!({"op":"snapshot"}));
        // A Pérsia, primeira base dos babilônios, já é do jogador.
        assert_eq!((&snap["players"][1]["people"], &snap["players"][1]["nation"]), (&json!("Babilônios"), &json!("arabes")));
        assert_eq!((&snap["players"][0]["people"], &snap["cities"][0]["name"]), (&Value::Null, &json!("Persépolis")));
        assert_eq!(snap["cities"][1]["name"], "Babilônia");
        let ron = ok(&mut game, json!({"op":"save"}));
        ok(&mut game, json!({"op":"load","ron":ron}));
        assert_eq!(ok(&mut game, json!({"op":"snapshot"}))["players"][1]["people"], "Babilônios");
        for _ in 0..40 {
            ok(&mut game, json!({"op":"step","ticks":500,"commands":[]}));
        }
        let snap = ok(&mut game, json!({"op":"snapshot"}));
        let data = GameData::loadDefault();
        let babylon = data.people("mesopotamia").unwrap();
        for city in snap["cities"].as_array().unwrap().iter().filter(|c| c["owner"] == 1 && c["id"].as_u64() > Some(1)) {
            assert!(babylon.cities.iter().any(|n| city["name"] == **n), "{city}");
        }
    }

    /// Escreve checksums de referência para `web/test` comparar com o WebAssembly.
    #[test]
    fn nativeChecksumsForWasmComparison() {
        let mut game = newGame();
        let mut sums = Vec::new();
        for _ in 0..12 {
            ok(&mut game, json!({"op":"step","ticks":250,"commands":[]}));
            sums.push(ok(&mut game, json!({"op":"checksum"})));
        }
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../web/test/checksums.json");
        let expected: Vec<Value> =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(sums, expected, "se a regra mudou de proposito, atualize web/test/checksums.json");
    }
}
