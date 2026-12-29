//! O que a IA faz a mais na Grande partida, onde o objetivo é conquistar o mundo: não para em poucas cidades, funda
//! colônias do outro lado do mar, trabalha em todas elas e junta exércitos maiores conforme o império cresce.

use std::collections::BTreeMap;

use crate::ai::{AiDifficulty, findNearestTerrain, nextExpansion};
use crate::command::{BuildingId, Command, PlayerId, UnitId};
use crate::data::{FormationKind, LIBRARY, MovementDomain, ResourceKind, UnitClass};
use crate::map::{SiteKind, TerrainType};
use crate::mapgen::MapKind;
use crate::math::Vec2Fx;
use crate::sites::Site;
use crate::territory::City;
use crate::world::{Building, SimWorld, Unit, UnitOrder};

type Tile = (u32, u32);

/// Até onde um cidadão vai a pé por trabalho, em tiles. Os de uma colônia ficam nela.
const COMMUTE: i32 = 70;
/// Quantos mercados e quantas carruagens de comércio a IA quer.
pub(crate) const MARKETS: usize = 4;
/// Distância mínima entre as cidades de um império: elas nascem dentro das fronteiras, que no começo são estreitas.
const SPACING: i32 = 13;

/// Se a partida é a do globo.
pub(crate) fn applies(world: &SimWorld) -> bool {
    world.map.plan.is_some_and(|p| p.kind == MapKind::World)
}

fn away(a: Tile, b: Tile) -> i32 {
    let (dx, dy) = (i64::from(a.0) - i64::from(b.0), i64::from(a.1) - i64::from(b.1));
    (dx * dx + dy * dy).isqrt() as i32
}

pub(crate) fn citizenGoal(diff: AiDifficulty, base: usize, cities: usize) -> usize {
    let each = if diff == AiDifficulty::Easy { 3 } else { 4 };
    (base + each * (cities - 1)).min(48)
}

/// O maior exército de um império. O total no mapa é limitado, para o jogo não ficar lento: com menos impérios de pé,
/// cada um junta mais tropas, e a guerra pelo mundo se decide.
fn armyCap(world: &SimWorld) -> usize {
    const TOTAL: usize = 500;
    let alive = world.players.iter().filter(|p| world.cities.iter().any(|c| c.owner == p.id)).count();
    (TOTAL / alive.max(1)).clamp(36, 110)
}

/// Quantas tropas ociosas bastam para uma ofensiva. Um império grande não ataca com meia dúzia.
pub(crate) fn waveSize(world: &SimWorld, base: usize, cities: usize) -> usize {
    (base + cities - 1).min(armyCap(world) * 2 / 5)
}

pub(crate) fn armyGoal(world: &SimWorld, base: usize, cities: usize) -> usize {
    (base + 5 + 4 * (cities - 1)).min(armyCap(world))
}

/// Quantas máquinas de cerco acompanham o exército: sem elas, as cidades grandes não caem.
pub(crate) fn siegeGoal(army: usize) -> usize {
    2 + army / 10
}

fn isWork(kind: &str, b: &Building, world: &SimWorld) -> bool {
    world.data.jobOf(&b.kind) == kind && b.isActive()
}

/// Cidade do outro lado do mar cuja fundação ainda não terminou: a viagem é longa, e as outras obras não esperam por ela.
fn isExpedition(world: &SimWorld, b: &Building) -> bool {
    let center = b.centerTile();
    b.kind == "city_center" && !b.isComplete()
        && !world.buildings.iter().any(|o| o.owner == b.owner && o.kind == b.kind && o.isComplete() && world.map.sameLand(o.centerTile(), center))
}

/// Se há obras demais em andamento para começar outra.
pub(crate) fn isBusy(world: &SimWorld, pid: PlayerId, cities: usize) -> bool {
    let works = world.buildings.iter().filter(|b| b.owner == pid && !b.isComplete() && !isExpedition(world, b)).count();
    works > cities / 3
}

fn citizens(world: &SimWorld, pid: PlayerId) -> impl Iterator<Item = &Unit> {
    world.units.iter().filter(move |u| u.owner == pid && u.class == UnitClass::Citizen)
}

/// Quem começa uma obra em `site`: o cidadão mais próximo que não esteja em outra, de preferência o que não faz nada.
pub(crate) fn builderFor(world: &SimWorld, pid: PlayerId, site: Tile) -> Option<UnitId> {
    citizens(world, pid)
        .filter(|u| !matches!(u.order, UnitOrder::Build(_)))
        .min_by_key(|u| {
            let at = world.posToTile(u.pos);
            let idle = if u.order == UnitOrder::Idle { 0 } else { 12 };
            // A bordo ou em outra terra, chega depois.
            (away(at, site) + idle + if world.map.sameLand(at, site) { 0 } else { 150 }, u.id)
        })
        .map(|u| u.id)
}

/// Dá trabalho a quem está ocioso, perto de onde está, e um construtor a cada obra parada.
pub(crate) fn employ(world: &SimWorld, pid: PlayerId) -> Vec<Command> {
    let mut out = Vec::new();
    let mut busy: Vec<UnitId> = Vec::new();
    let build = |units: Vec<UnitId>, b: &Building| Command::GatherAt { owner: pid, units, tile: b.centerTile() };
    let sites: Vec<&Building> = world.buildings.iter().filter(|b| b.owner == pid && !b.isComplete()).collect();
    for b in &sites {
        if citizens(world, pid).any(|u| u.order == UnitOrder::Build(b.id)) {
            continue;
        }
        if let Some(id) = builderFor(world, pid, b.centerTile()).filter(|id| !busy.contains(id)) {
            busy.push(id);
            out.push(build(vec![id], b));
        }
    }
    let Some(player) = world.player(pid) else { return out };
    let mut taken: BTreeMap<BuildingId, u32> = BTreeMap::new();
    for u in world.units.iter().filter(|u| u.owner == pid) {
        if let UnitOrder::Gather { building: Some(id), .. } = u.order {
            *taken.entry(id).or_default() += 1;
        }
    }
    let rates = &player.gatherRates;
    // O que já sobra no estoque espera; alimento e madeira sustentam as cidades e as tropas.
    let need = |resource: ResourceKind, less: i32| rates.get(resource) / less + player.resources.get(resource) / 8;
    let mut wants = vec![
        (need(ResourceKind::Food, 2), ResourceKind::Food, "farm"),
        (need(ResourceKind::Wood, 2), ResourceKind::Wood, "lumber_camp"),
        (need(ResourceKind::Metal, 1) + 12, ResourceKind::Metal, "mine"),
        (need(ResourceKind::Wealth, 1) + 12, ResourceKind::Wealth, "market"),
        (need(ResourceKind::Knowledge, 1) + 4, ResourceKind::Knowledge, "library"),
    ];
    for u in citizens(world, pid).filter(|u| u.order == UnitOrder::Idle) {
        if busy.contains(&u.id) {
            continue;
        }
        let at = world.posToTile(u.pos);
        let near = |b: &&Building| away(at, b.centerTile()) <= COMMUTE && world.map.sameLand(at, b.centerTile());
        // Dois por obra: o resto produz.
        let help = sites.iter().copied().filter(near).find(|b| {
            citizens(world, pid).filter(|u| u.order == UnitOrder::Build(b.id)).count() < 2
        });
        if let Some(b) = help {
            out.push(build(vec![u.id], b));
            continue;
        }
        wants.sort_by_key(|&(rate, resource, _)| (rate, resource));
        let job = wants.iter_mut().find_map(|want| {
            // O que passa do limite de coleta se perde.
            if rates.get(want.1) >= player.resourceCaps.get(want.1) && player.resourceCaps.get(want.1) > 0 {
                return None;
            }
            let free = |b: &&Building| b.owner == pid && isWork(want.2, b, world) && taken.get(&b.id).copied().unwrap_or(0) < b.workerSlots;
            let place = world.buildings.iter().filter(free).filter(near).min_by_key(|b| (away(at, b.centerTile()), b.id))?;
            want.0 += 12;
            Some(place)
        });
        if let Some(b) = job {
            *taken.entry(b.id).or_default() += 1;
            out.push(build(vec![u.id], b));
        }
    }
    out
}

/// O Centro Urbano que deve treinar o próximo cidadão: o da cidade com menos gente em volta para as vagas que tem.
pub(crate) fn nursery(world: &SimWorld, pid: PlayerId) -> Option<BuildingId> {
    let centers = world.buildings.iter().filter(|b| {
        b.owner == pid && b.kind == "city_center" && b.isComplete() && b.hp > 0 && b.trainQueue.len() < 2
    });
    let near = |a: Tile, b: Tile| world.nearestCity(pid, a).map(|c| c.centerTile) == Some(b);
    centers
        .min_by_key(|center| {
            let here = center.centerTile();
            let slots: u32 = world.buildings.iter()
                .filter(|b| b.owner == pid && b.isActive() && near(b.centerTile(), here)).map(|b| b.workerSlots).sum();
            let people = citizens(world, pid).filter(|u| near(world.posToTile(u.pos), here)).count() + center.trainQueue.len();
            (people as i32 - slots as i32, center.id)
        })
        .map(|b| b.id)
}

/// O próximo passo de quem já tem o básico: o que falta às cidades que tem, ou mais uma.
pub(crate) enum Plan {
    Build(&'static str, Tile),
    /// Funda uma cidade exatamente ali.
    Found(Tile),
    /// Guarda os recursos para a próxima cidade.
    Save,
    /// Segue a ordem comum da IA.
    Usual,
}

pub(crate) fn plan(world: &SimWorld, pid: PlayerId, cities: &[City]) -> Plan {
    let Some(player) = world.player(pid) else { return Plan::Usual };
    let count = |kind: &str| world.buildings.iter().filter(|b| b.owner == pid && b.kind == kind).count();
    if ["lumber_camp", "barracks", "mine", "market"].into_iter().any(|k| count(k) == 0) {
        return Plan::Usual;
    }
    let have = &player.resources;
    let roomIn = |city: &City, kind: &str| world.cityQuota(city, kind).is_none_or(|q| q.hasRoom());
    // A cidade com lugar e o terreno certo por perto.
    let placeFor = |kind: &str, terrain: TerrainType| {
        cities.iter().filter(|c| roomIn(c, kind)).find_map(|c| findNearestTerrain(world, terrain, c.centerTile, 13))
    };
    if have.wood < 400 && count("lumber_camp") < 2 * cities.len() {
        if let Some(woods) = placeFor("lumber_camp", TerrainType::Forest) {
            return Plan::Build("lumber_camp", woods);
        }
    }
    if have.food < 300 && count("farm") < 4 * cities.len() {
        // As que têm menos fazendas primeiro.
        let hungry = cities.iter().filter(|c| roomIn(c, "farm")).min_by_key(|c| (world.cityQuota(c, "farm").map_or(0, |q| q.owned), c.id));
        if let Some(city) = hungry {
            return Plan::Build("farm", city.centerTile);
        }
    }
    if have.metal < 120 && count("mine") < cities.len() {
        if let Some(peak) = placeFor("mine", TerrainType::Mountain) {
            return Plan::Build("mine", peak);
        }
    }
    // Uma cidade nova para cada melhoria que o império já tem, para crescer sem ficar para trás nas eras.
    let improvements = ["dock", "temple", "library", "stable", "mill", "sawmill", "foundry", "siege_workshop", "castle", "palace", "forum", "grand_library"]
        .into_iter().filter(|k| count(k) > 0).count();
    // As conquistadas não contam: quem toma cidades continua a fundar as que as pesquisas civis permitem.
    if world.foundedCities(pid) as usize >= 2 + improvements || !world.hasCityRoom(pid) || world.buildings.iter().any(|b| b.owner == pid && b.kind == "city_center" && !b.isComplete()) {
        return Plan::Usual;
    }
    let affords = world.effectiveBuildingCost(pid, "city_center", None).is_some_and(|cost| have.canAfford(&cost));
    if !affords {
        return if hasLand(world, pid, cities) { Plan::Save } else { Plan::Usual };
    }
    // Procurar custa caro: cada império o faz uma vez a cada quatro decisões, em momentos diferentes.
    if (world.tick / 30 + u64::from(pid.0)) % 4 != 0 {
        return Plan::Save;
    }
    // Uma terra nova a cada três cidades; entre uma e outra, cresce onde já está.
    let mut lands: Vec<u16> = cities.iter().filter_map(|c| world.map.landAt(c.centerTile.0, c.centerTile.1)).collect();
    lands.sort_unstable();
    lands.dedup();
    let abroad = cities.len() >= 3 * lands.len();
    let site = if abroad {
        landfall(world, pid, cities).or_else(|| inland(world, pid, cities))
    } else {
        inland(world, pid, cities).or_else(|| landfall(world, pid, cities))
    };
    site.map_or(Plan::Usual, Plan::Found)
}

/// Se só faltam recursos para a próxima era, para a pesquisa que ela exige ou para a que permite mais cidades.
pub(crate) fn awaitsAge(world: &SimWorld, pid: PlayerId) -> bool {
    let Some(player) = world.player(pid) else { return false };
    let researching = world.buildings.iter().any(|b| b.owner == pid && b.kind == LIBRARY && !b.researchQueue.is_empty());
    let next = world.data.age(player.age + 1);
    // As eras seguintes pedem Conhecimento, que não vem sem uma Universidade.
    let studies = player.age == 0 || world.buildings.iter().any(|b| b.owner == pid && b.kind == "library" && b.isActive());
    (next.is_some() || nextExpansion(world, pid).is_some()) && studies && !researching
}

/// Se ainda pode haver onde fundar outra cidade: sem isso, guardar recursos para ela pararia o império.
fn hasLand(world: &SimWorld, pid: PlayerId, cities: &[City]) -> bool {
    world.sails(pid) || cities.iter().any(|c| spots(c.centerTile, SPACING, SPACING + 6).any(|t| isOurs(world, pid, t) && isApart(cities, t)))
}

fn isOurs(world: &SimWorld, pid: PlayerId, (x, y): Tile) -> bool {
    world.territory.ownerAtTile(x, y) == Some(pid)
}

fn isApart(cities: &[City], tile: Tile) -> bool {
    cities.iter().all(|c| away(c.centerTile, (tile.0 + 1, tile.1 + 1)) >= SPACING)
}

/// Chão livre para a cidade e as construções dela.
fn isRoomy(world: &SimWorld, (x, y): Tile, side: u32, need: usize) -> bool {
    let from = side / 2 - 1;
    (0..side * side).filter(|i| world.isTileWalkable((x + i % side).saturating_sub(from), (y + i / side).saturating_sub(from))).count() >= need
}

/// Os tiles em volta de um ponto, de dois em dois, do anel `from` ao `to`.
fn spots((cx, cy): Tile, from: i32, to: i32) -> impl Iterator<Item = Tile> {
    (from..=to).step_by(2).flat_map(move |r| {
        (-r..=r).step_by(2).flat_map(move |i| [(i, -r), (i, r), (-r, i), (r, i)])
            .map(move |(dx, dy)| (cx as i32 + dx, cy as i32 + dy))
            .filter(|&(x, y)| x > 3 && y > 3)
            .map(|(x, y)| (x as u32, y as u32))
    })
}

/// Lugar para uma cidade dentro das fronteiras, o mais longe possível das outras.
fn inland(world: &SimWorld, pid: PlayerId, cities: &[City]) -> Option<Tile> {
    let gap = |t: Tile| cities.iter().map(|c| away(c.centerTile, t)).min().unwrap_or(0);
    let mut found: Vec<(i32, Tile)> = cities
        .iter()
        .flat_map(|c| spots(c.centerTile, SPACING - 2, SPACING + 15))
        .filter(|&t| isOurs(world, pid, t) && isApart(cities, t))
        .map(|t| (-gap(t), t))
        .collect();
    found.sort_unstable();
    found.into_iter().map(|(_, t)| t).find(|&t| isRoomy(world, t, 9, 60) && world.canPlaceBuilding(pid, "city_center", t, None))
}

/// A praia livre mais próxima de alguma cidade do império, numa terra em que ele ainda não tem nenhuma.
fn landfall(world: &SimWorld, pid: PlayerId, cities: &[City]) -> Option<Tile> {
    /// Uma colônia ao lado de um rival não dura.
    const RIVAL: i32 = 34;
    if !world.sails(pid) {
        return None;
    }
    let mine: Vec<Option<u16>> = cities.iter().map(|c| world.map.landAt(c.centerTile.0, c.centerTile.1)).collect();
    let mut shores: Vec<(i32, Tile)> = world
        .map
        .beaches()
        .iter()
        .filter(|&&(land, _)| !mine.contains(&Some(land)))
        .map(|&(_, tile)| (cities.iter().map(|c| away(c.centerTile, tile)).min().unwrap_or(0), tile))
        .collect();
    shores.sort_unstable();
    shores.into_iter().map(|(_, tile)| tile).find(|&tile| {
        world.cities.iter().all(|c| c.owner == pid || away(c.centerTile, tile) >= RIVAL)
            && isRoomy(world, tile, 11, 80)
            && world.canPlaceBuilding(pid, "city_center", tile, None)
    })
}

/// Defende o império sem parar a guerra: contra cada grupo de invasores vão só tropas ociosas dali de perto, o bastante
/// para vencê-lo. As que saem somem de `idle`.
pub(crate) fn defend(world: &SimWorld, pid: PlayerId, idle: &mut Vec<UnitId>) -> Vec<Command> {
    /// Até onde se vai atrás de um invasor, e o que conta como um mesmo grupo deles.
    const REACH: i32 = 60;
    const GROUP: i32 = 12;
    let mut out = Vec::new();
    let mut met: Vec<Tile> = Vec::new();
    let invaders: Vec<(&Unit, Tile)> = world
        .units
        .iter()
        .filter(|u| u.owner != pid && u.owner != PlayerId::NATIVE && world.territory.ownerAtPos(&world.map, u.pos) == Some(pid))
        .map(|u| (u, world.posToTile(u.pos)))
        .collect();
    for &(enemy, at) in &invaders {
        if idle.is_empty() || met.iter().any(|&m| away(m, at) <= GROUP) {
            continue;
        }
        met.push(at);
        let size = invaders.iter().filter(|(_, t)| away(*t, at) <= GROUP).count();
        let mut near: Vec<(i32, UnitId)> = idle.iter().filter_map(|&id| Some((away(world.posToTile(world.unit(id)?.pos), at), id))).filter(|n| n.0 <= REACH).collect();
        near.sort_unstable();
        near.truncate(2 * size + 2);
        let units: Vec<UnitId> = near.into_iter().map(|(_, id)| id).collect();
        if !units.is_empty() {
            idle.retain(|id| !units.contains(id));
            out.push(Command::AttackUnit { owner: pid, units, target: enemy.id });
        }
    }
    out
}

/// A cidade rival que a próxima ofensiva deve tomar, e a do império de onde ela parte: as mais próximas entre si, com
/// preferência pelas mal defendidas e sem travessia. As que já caíram e esperam quem as ocupe vêm antes.
fn front<'a>(world: &'a SimWorld, pid: PlayerId, cities: &[City]) -> Option<(Tile, &'a City)> {
    let sails = world.sails(pid);
    let soldiers: Vec<(PlayerId, Tile)> = world.units.iter().filter(|u| !u.class.isCivilian()).map(|u| (u.owner, world.posToTile(u.pos))).collect();
    world
        .cities
        .iter()
        .filter(|c| c.owner != pid)
        .filter_map(|c| {
            let (far, home) = cities
                .iter()
                .filter_map(|from| {
                    let sameLand = world.map.sameLand(c.centerTile, from.centerTile);
                    (sameLand || sails).then_some((away(c.centerTile, from.centerTile) + if sameLand { 0 } else { 60 }, from.centerTile))
                })
                .min()?;
            let guards = soldiers.iter().filter(|(owner, at)| *owner == c.owner && away(*at, c.centerTile) <= 16).count() as i32;
            let down = world.building(c.buildingId).is_some_and(|b| b.hp <= 0);
            Some((far + 4 * guards.min(15) - if down { 60 } else { 0 }, c.id, home, c))
        })
        .min_by_key(|&(effort, id, ..)| (effort, id))
        .map(|(.., home, city)| (home, city))
}

/// Reúne as tropas ociosas na cidade mais próxima do alvo e só ataca com uma onda inteira ali: aos poucos, vindas de
/// vários continentes, elas cairiam uma a uma. Devolve o alvo e quem ataca, ou a ordem de se reunir.
pub(crate) fn muster<'a>(world: &'a SimWorld, pid: PlayerId, cities: &[City], idle: &[UnitId], wave: usize) -> (Option<(&'a City, Vec<UnitId>)>, Vec<Command>) {
    const CAMP: i32 = 34;
    let Some((home, target)) = front(world, pid, cities) else { return (None, Vec::new()) };
    let isLand = |u: &Unit| u.domain == MovementDomain::Land;
    let (here, far): (Vec<&Unit>, Vec<&Unit>) = idle.iter().filter_map(|&id| world.unit(id)).partition(|u| {
        // Navios e aeronaves chegam depressa de onde estiverem.
        !isLand(u) || away(world.posToTile(u.pos), home).min(away(world.posToTile(u.pos), target.centerTile)) <= CAMP
    });
    let coming: Vec<UnitId> = far.iter().filter(|u| world.canReach(pid, world.posToTile(u.pos), home)).map(|u| u.id).collect();
    let mut orders = Vec::new();
    if !coming.is_empty() {
        let target = Vec2Fx::tileCenter(home.0 + 4, home.1 + 4);
        orders.push(Command::MoveUnits { owner: pid, units: coming, target, formation: FormationKind::Box });
    }
    let ready = here.iter().filter(|u| isLand(u)).count() >= wave;
    (ready.then(|| (target, here.iter().map(|u| u.id).collect())), orders)
}

/// A cidade independente que o império quer agora: a mais próxima de qualquer cidade dele. As que têm dono só valem se
/// ficarem perto.
pub(crate) fn freeCity<'a>(world: &'a SimWorld, pid: PlayerId, cities: &[City]) -> Option<&'a Site> {
    const NEAR: i32 = 90;
    world
        .sites
        .iter()
        .filter(|s| s.kind == SiteKind::City && s.holder != Some(pid))
        .filter(|s| world.canReach(pid, cities[0].centerTile, s.tile))
        .filter(|s| !world.units.iter().any(|u| u.owner == pid && u.order == UnitOrder::Settle(s.id)))
        .map(|s| (cities.iter().map(|c| away(c.centerTile, s.tile)).min().unwrap_or(0), s))
        .filter(|&(far, s)| s.holder.is_none() || far <= NEAR)
        .min_by_key(|&(far, s)| (far, s.id))
        .map(|(_, s)| s)
}
