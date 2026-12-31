//! Rios, travessias e cidades do outro lado do mar.

use crate::data::ResourceBundle;
use crate::*;

const ME: PlayerId = PlayerId(0);
const FOE: PlayerId = PlayerId(1);
const RICH: ResourceBundle = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };

/// Dois impérios num mapa plano, separados por uma faixa de `terrain` de x = `from` a `to`.
fn divided(terrain: TerrainType, from: u32, to: u32) -> SimWorld {
    let mut map = MapGrid::new(96, 96);
    for (x, y) in (from..to).flat_map(|x| (0..96).map(move |y| (x, y))) {
        map.setTile(x, y, terrain);
    }
    let mut world = SimWorld::newMatchAmong(map, GameData::loadDefault(), &["roma", "grecia"], &[(20, 48), (76, 48)], AiDifficulty::Passive);
    world.playerMut(ME).unwrap().resources = RICH;
    world
}

fn march(world: &mut SimWorld, id: UnitId, to: (u32, u32), ticks: u32) {
    let target = Vec2Fx::tileCenter(to.0, to.1);
    world.step(&[Command::MoveUnits { owner: ME, units: vec![id], target, formation: FormationKind::Box, facing: None }]);
    for _ in 1..ticks {
        world.step(&[]);
    }
}

fn dock(world: &mut SimWorld) -> BuildingId {
    world.spawnCompletedBuilding(ME, "dock", (32, 60), None).unwrap()
}

#[test]
fn riversSlowTroopsAndTakeNoBuildings() {
    // Mesma viagem, com e sem rio no caminho.
    let time = |terrain: TerrainType| {
        let mut world = divided(terrain, 36, 44);
        let id = world.spawnUnitInternal(ME, "infantry", Vec2Fx::tileCenter(34, 70));
        march(&mut world, id, (48, 70), 1);
        (0..1000).find(|_| {
            world.step(&[]);
            world.unit(id).unwrap().order == UnitOrder::Idle
        }).expect("não chegou")
    };
    let (dry, wet) = (time(TerrainType::Grass), time(TerrainType::River));
    // Oito dos catorze tiles são de rio, na metade da velocidade.
    assert!((135..175).contains(&(wet * 100 / dry)), "{dry} e {wet} ticks");

    let mut world = divided(TerrainType::River, 30, 34);
    assert!(world.territory.ownerAtTile(31, 48) == Some(ME));
    assert!(!world.canPlaceBuilding(ME, "tower", (31, 52), None), "dentro do rio");
    assert!(world.canPlaceBuilding(ME, "tower", (28, 52), None), "na margem");
    // Navios não passam por ele.
    let ship = world.spawnUnitInternal(ME, "galley", Vec2Fx::tileCenter(31, 48));
    let before = world.unit(ship).unwrap().pos;
    march(&mut world, ship, (32, 60), 40);
    assert!(world.unit(ship).unwrap().pos.distance(before) < Fx::ONE);
}

#[test]
fn troopsCrossTheSeaOnlyWithADock() {
    let mut world = divided(TerrainType::Water, 36, 52);
    let id = world.spawnUnitInternal(ME, "infantry", Vec2Fx::tileCenter(30, 80));
    march(&mut world, id, (58, 80), 600);
    assert!(world.unit(id).unwrap().pos.x < Fx::from_num(36), "sem Estaleiro ninguém embarca");

    let port = dock(&mut world);
    march(&mut world, id, (58, 80), 90);
    assert!(world.isAfloat(world.unit(id).unwrap()));
    // Quem já embarcou termina a viagem mesmo sem o Estaleiro, e a partida salva continua igual.
    world.buildings.retain(|b| b.id != port);
    let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
    for w in [&mut world, &mut loaded] {
        for _ in 0..500 {
            w.step(&[]);
        }
    }
    assert_eq!(world.checksum(), loaded.checksum());
    assert_eq!(world.unit(id).unwrap().pos, Vec2Fx::tileCenter(58, 80));
}

#[test]
fn embarkedTroopsDoNotFightUntilTheyLand() {
    let mut world = divided(TerrainType::Water, 36, 52);
    dock(&mut world);
    let target = world.spawnCompletedBuilding(FOE, "farm", (54, 80), None).unwrap();
    let archer = world.spawnUnitInternal(ME, "archer", Vec2Fx::tileCenter(34, 80));
    world.step(&[Command::AttackBuilding { owner: ME, units: vec![archer], target }]);
    let full = world.building(target).unwrap().hp;
    let mut landed = false;
    for _ in 0..900 {
        world.step(&[]);
        let Some(farm) = world.building(target) else { break };
        landed |= !world.isAfloat(world.unit(archer).unwrap()) && world.unit(archer).unwrap().pos.x > Fx::from_num(50);
        assert!(landed || farm.hp == full, "atirou do barco");
    }
    assert!(landed && world.building(target).is_none_or(|b| b.hp < full), "desembarcou e atacou");

    // Quem está em terra não entra no mar atrás de um navio.
    let ship = world.spawnUnitInternal(FOE, "galley", Vec2Fx::tileCenter(44, 20));
    let soldier = world.spawnUnitInternal(ME, "infantry", Vec2Fx::tileCenter(33, 20));
    world.step(&[Command::AttackUnit { owner: ME, units: vec![soldier], target: ship }]);
    for _ in 0..200 {
        world.step(&[]);
        assert!(world.unit(soldier).is_none_or(|u| !world.isAfloat(u)));
    }
}

#[test]
fn aCityCanBeFoundedOverseasNearTheCoast() {
    let mut world = divided(TerrainType::Water, 36, 52);
    world.playerMut(ME).unwrap().researchedTechs.insert("civ_1".into());
    let free = |world: &SimWorld, x: u32| world.canPlaceBuilding(ME, "city_center", (x, 80), None);
    assert!(!free(&world, 30), "na própria terra, só dentro das fronteiras");
    assert!(free(&world, 54), "do outro lado do mar, na costa");
    assert!(!free(&world, 66), "longe da costa");
    assert!(!world.canPlaceBuilding(ME, "city_center", (60, 48), None), "em solo inimigo");
    // Com a primeira de pé, as próximas ali seguem a regra de sempre.
    let citizen = world.units.iter().find(|u| u.owner == ME && u.class == UnitClass::Citizen).unwrap().id;
    dock(&mut world);
    world.step(&[Command::ConstructBuilding { owner: ME, builders: vec![citizen], kind: "city_center".into(), tile: (54, 80), wonderId: None }]);
    for _ in 0..1500 {
        world.step(&[]);
    }
    let city = world.cities.iter().find(|c| c.owner == ME && c.centerTile.0 > 50).expect("o cidadão atravessou e construiu");
    assert!(world.building(city.buildingId).unwrap().isComplete());
    assert!(!world.canPlaceBuilding(ME, "city_center", (54, 10), None), "longe das fronteiras de novo");
}

/// Um mercado na terra da capital, outro do outro lado do mar, e a carruagem do primeiro se houver Estaleiro.
fn overseasMarkets(withDock: bool) -> (SimWorld, BuildingId, BuildingId) {
    let mut world = divided(TerrainType::Water, 36, 52);
    if withDock {
        dock(&mut world);
    }
    let home = world.spawnCompletedBuilding(ME, "market", (24, 56), None).unwrap();
    let far = world.spawnCompletedBuilding(ME, "market", (56, 80), None).unwrap();
    world.step(&[Command::TrainUnit { owner: ME, building: home, unitKind: "trade_wagon".into() }]);
    (world, home, far)
}

fn wagon(world: &SimWorld) -> Option<&Unit> {
    world.units.iter().find(|u| u.owner == ME && u.class == UnitClass::Trade)
}

fn runUntil(world: &mut SimWorld, what: &str, done: impl Fn(&SimWorld) -> bool) {
    let limit = world.tick + 3000;
    while !done(world) {
        world.step(&[]);
        assert!(world.tick < limit, "{what}");
    }
}

fn sailing(world: &SimWorld) -> bool {
    wagon(world).is_some_and(|u| world.isAfloat(u))
}

#[test]
fn wagonsTradeAcrossTheSeaWithADock() {
    let (mut world, home, far) = overseasMarkets(true);
    assert_eq!(world.tradeSlots(home), (1, 1));
    assert_eq!(world.tradeSlots(far), (0, 1), "o mercado da ilha também tem a dele");
    runUntil(&mut world, "não embarcou", sailing);
    assert_eq!(world.marketTrade(home).unwrap().active, 0);
    // No meio da travessia, a partida salva continua igual.
    let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
    for w in [&mut world, &mut loaded] {
        runUntil(w, "não completou a viagem", |w| w.marketTrade(home).unwrap().active == 1);
    }
    assert_eq!(world.checksum(), loaded.checksum());
    assert!(world.marketTrade(home).unwrap().income > 0);
    // Uma estrada só, e a carruagem segue indo e voltando por ela.
    let road = &world.roads[0];
    assert!(road.tiles.iter().all(|t| t.built) && world.roads.len() == 1);
    let lane = road.tiles.clone();
    let (mut crossings, mut before) = (0, sailing(&world));
    for _ in 0..3000 {
        world.step(&[]);
        let u = wagon(&world).unwrap();
        let at = world.posToTile(u.pos);
        assert!(lane.iter().any(|t| t.at.0.abs_diff(at.0) <= 1 && t.at.1.abs_diff(at.1) <= 1), "fora da rota em {at:?}");
        crossings += u32::from(sailing(&world) != before);
        before = sailing(&world);
    }
    assert!(crossings >= 6, "{crossings} embarques e desembarques");
}

#[test]
fn withoutADockTheMarketSaysWhatIsMissing() {
    let (mut world, home, far) = overseasMarkets(false);
    assert_eq!(world.tradeSlots(home), (0, 0));
    let states = |world: &SimWorld| world.marketTrade(home).unwrap().destinations.iter().map(|d| (d.market, d.state)).collect::<Vec<_>>();
    assert_eq!(states(&world), [(far, RouteState::NoDock)]);
    // Um mercado na mesma terra não depende dele, e a carruagem só vai a esse.
    let near = world.spawnCompletedBuilding(ME, "market", (12, 40), None).unwrap();
    assert_eq!(world.tradeSlots(home).1, 1);
    world.step(&[Command::TrainUnit { owner: ME, building: home, unitKind: "trade_wagon".into() }]);
    runUntil(&mut world, "não visitou o mercado vizinho", |w| w.marketTrade(home).unwrap().active == 1);
    let id = wagon(&world).unwrap().id;
    assert_eq!(world.marketsOverseas(world.unit(id).unwrap()), [far]);
    world.step(&[Command::Trade { owner: ME, units: vec![id], target: Some(far) }]);
    assert_eq!(world.unit(id).unwrap().route.as_ref().unwrap().target, Some(near));
    // Com o Estaleiro pronto, passa a ir ao outro sem nenhuma ordem.
    dock(&mut world);
    runUntil(&mut world, "não foi à outra ilha", |w| w.marketTrade(home).unwrap().active == 2);
}

#[test]
fn losingTheDockStopsTheTradeUntilThereIsAnother() {
    let (mut world, home, far) = overseasMarkets(true);
    runUntil(&mut world, "não completou a viagem", |w| w.marketTrade(home).unwrap().active == 1);
    runUntil(&mut world, "não embarcou de novo", sailing);
    world.buildings.retain(|b| b.kind != "dock");
    // Quem está no mar desembarca, e espera em terra.
    runUntil(&mut world, "não desembarcou", |w| !sailing(w));
    for _ in 0..900 {
        world.step(&[]);
        assert!(!sailing(&world));
    }
    let resting = wagon(&world).unwrap().pos;
    world.step(&[]);
    assert_eq!(wagon(&world).unwrap().pos, resting);
    assert!(world.awaitsDock(wagon(&world).unwrap()));
    let trade = world.marketTrade(home).unwrap();
    assert_eq!((trade.active, trade.income, trade.destinations[0].state), (0, 0, RouteState::NoDock));
    // Com outro, volta sozinha, e o que já visitou continua valendo.
    dock(&mut world);
    world.step(&[]);
    assert_eq!(world.marketTrade(home).unwrap().active, 1);
    runUntil(&mut world, "não voltou ao mar", sailing);
    assert!(!world.awaitsDock(wagon(&world).unwrap()));
    // Se o mercado dela cai, passa ao outro, do lado de lá.
    let third = world.spawnCompletedBuilding(ME, "market", (62, 70), None).unwrap();
    world.removeBuildings(&[home]);
    runUntil(&mut world, "não passou a outro mercado", |w| w.marketTrade(far).unwrap().active + w.marketTrade(third).unwrap().active == 1);
}

#[test]
fn wagonsOrderedAcrossTheSeaStopOnLand() {
    let (mut world, home, _) = overseasMarkets(true);
    runUntil(&mut world, "não completou a viagem", |w| w.marketTrade(home).unwrap().active == 1);
    let id = wagon(&world).unwrap().id;
    march(&mut world, id, (54, 78), 900);
    let u = world.unit(id).unwrap();
    assert!(u.order == UnitOrder::Idle && u.pos.x > Fx::from_num(51), "{:?} em {:?}", u.order, u.pos);
    march(&mut world, id, (44, 78), 900);
    let u = world.unit(id).unwrap();
    assert!(u.order == UnitOrder::Idle && !world.isAfloat(u), "parou no mar");
}

/// Num arquipélago de verdade, os mercados da IA em ilhas diferentes comerciam, e nenhuma carruagem fica presa.
#[test]
fn theAiTradesBetweenIslands() {
    let play = |seed: u64| {
        let map = MapGrid::generate(MapKind::Archipelago, 128, 128, seed);
        let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
        let (mut seen, mut crossed) = (std::collections::BTreeMap::new(), 0u32);
        while world.tick < 24_000 {
            if world.tick % 200 == 0 {
                world.playerMut(FOE).unwrap().resources = ResourceBundle { food: 900, wood: 900, metal: 900, wealth: 390, knowledge: 900 };
            }
            for b in world.buildings.iter_mut().filter(|b| b.cityId.is_some()) {
                b.hp = b.maxHp;
            }
            world.step(&[]);
            for u in world.units.iter().filter(|u| u.order == UnitOrder::Trade && !world.awaitsDock(u)) {
                let last = seen.entry(u.id).or_insert((u.pos, world.tick));
                if last.0.distance(u.pos) > Fx::ONE / Fx::from_num(2) {
                    *last = (u.pos, world.tick);
                }
                assert!(world.tick - last.1 < 300, "semente {seed}: {:?} presa em {:?}", u.id, u.pos);
                crossed += u32::from(world.isAfloat(u));
            }
        }
        let income: i32 = world.empireTrade(FOE).iter().map(|t| t.income).sum();
        println!("semente {seed}: {crossed} ticks no mar, renda {income}, {} mercados", world.empireTrade(FOE).len());
        crossed
    };
    let crossed: u32 = std::thread::scope(|scope| {
        let games: Vec<_> = [1, 3, 8].map(|seed| scope.spawn(move || play(seed))).into_iter().collect();
        games.into_iter().map(|g| g.join().unwrap()).sum()
    });
    assert!(crossed > 0, "nenhuma carruagem atravessou o mar");
}

/// Com Estaleiro, quem explora vê a própria terra e depois as outras.
#[test]
fn explorersGoOverseas() {
    let mut world = divided(TerrainType::Water, 40, 48);
    dock(&mut world);
    let scout = world.spawnUnitInternal(ME, "cavalry", Vec2Fx::tileCenter(30, 70));
    world.step(&[Command::Explore { owner: ME, units: vec![scout], start: true }]);
    let landed = (0..6000).any(|_| {
        world.step(&[]);
        world.unit(scout).is_some_and(|u| u.pos.x > Fx::from_num(48))
    });
    assert!(landed);
}

/// Uma partida só de IAs num mapa planejado. Devolve o mundo e quantas tropas desembarcaram em outra terra.
fn playAlone(plan: MapPlan, players: usize, ticks: u64) -> (SimWorld, usize, usize) {
    let data = GameData::loadDefault();
    let nations: Vec<String> = data.nations.iter().take(players).map(|n| n.id.clone()).collect();
    let nations: Vec<&str> = nations.iter().map(String::as_str).collect();
    let sites = plan.startSites(players);
    let mut world = SimWorld::newMatchAmong(plan.generate(&sites), data, &nations, &sites, AiDifficulty::Hard);
    world.players[0].aiDifficulty = Some(AiDifficulty::Hard);
    let homes: Vec<Option<u16>> = world.cities.iter().map(|c| world.map.landAt(c.centerTile.0, c.centerTile.1)).collect();
    let mut landed = std::collections::BTreeSet::new();
    while world.tick < ticks && world.winner.is_none() {
        world.step(&[]);
        if world.tick % 100 == 0 {
            for u in world.units.iter().filter(|u| u.owner != PlayerId::NATIVE && u.domain == MovementDomain::Land && !u.class.isCivilian()) {
                let at = (u.pos.x.to_num(), u.pos.y.to_num());
                if world.map.landAt(at.0, at.1).is_some_and(|land| Some(land) != homes[usize::from(u.owner.0)]) {
                    landed.insert(u.id);
                }
            }
        }
    }
    let abroad = |c: &City| world.map.landAt(c.centerTile.0, c.centerTile.1) != homes[usize::from(c.owner.0)];
    let founded = world.cities.iter().filter(|c| abroad(c)).count();
    (world, landed.len(), founded)
}

/// `ROE_SOAK=1 cargo test --release -p roeSim soak -- --nocapture` joga todos os pré-definidos e resume cada partida.
#[test]
fn soakPresets() {
    if std::env::var_os("ROE_SOAK").is_none() {
        return;
    }
    std::thread::scope(|scope| {
        for size in [MapSize::Small, MapSize::Medium] {
            for kind in MapKind::PRESETS {
                scope.spawn(move || {
                    let players = size.maxOpponents() + 1;
                    let started = std::time::Instant::now();
                    let (world, landed, founded) = playAlone(MapPlan { kind, side: size.tiles(), ..Default::default() }, players, 72_000);
                    let mut out = format!("{kind:?} {size:?}: {} ticks, vencedor {:?}, {landed} desembarques, {founded} cidades fora, {:?}\n", world.tick, world.winner, started.elapsed());
                    for p in &world.players {
                        let count = |kind: &str| world.buildings.iter().filter(|b| b.owner == p.id && b.kind == kind).count();
                        let cities = world.cityCount(p.id);
                        out += &format!(
                            "   {} era {} cidades {cities} estaleiros {} madeireiras {} minas {} obras {} unidades {} no mar {} madeira {} (+{}) ferro {} (+{})\n",
                            p.nationId, p.age, count("dock"), count("lumber_camp"), count("mine"),
                            world.buildings.iter().filter(|b| b.owner == p.id).count(),
                            world.units.iter().filter(|u| u.owner == p.id).count(),
                            world.units.iter().filter(|u| u.owner == p.id && world.isAfloat(u)).count(),
                            p.resources.wood, p.gatherRates.wood, p.resources.metal, p.gatherRates.metal,
                        );
                    }
                    println!("{out}");
                });
            }
        }
    });
}

/// A IA sai da própria ilha: constrói Estaleiro e desembarca nas dos outros.
#[test]
fn aiFightsAcrossTheSea() {
    let (world, landed, _) = playAlone(MapPlan { kind: MapKind::Archipelago, side: 128, ..Default::default() }, 3, 40_000);
    assert!(landed >= 10, "{landed} desembarques");
    assert!(world.buildings.iter().any(|b| b.kind == "dock"));
}

/// Mesmo com pouca madeira, no Deserto a IA ergue a cidade dela.
#[test]
fn aiGrowsInTheDesert() {
    let (world, ..) = playAlone(MapPlan { kind: MapKind::Desert, side: 128, ..Default::default() }, 2, 16_000);
    for p in &world.players {
        let has = |kind: &str| world.buildings.iter().any(|b| b.owner == p.id && b.kind == kind);
        assert!(["lumber_camp", "barracks", "mine", "market"].into_iter().all(has), "{}", p.nationId);
    }
}
