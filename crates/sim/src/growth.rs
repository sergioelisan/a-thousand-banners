//! Como a IA cresce e estuda: gente e vagas para ela, e as pesquisas até a última era. A dificuldade decide em quanto
//! tempo ela chega lá com tudo pesquisado.

use crate::cabinet;
use crate::ai::{AiDifficulty, findNearestTerrain, nextExpansion};
use crate::conquest;
use crate::command::{Command, PlayerId};
use crate::data::{LIBRARY, ResourceBundle, ResourceKind, TechBranch, TechDef};
use crate::map::TerrainType;
use crate::territory::City;
use crate::world::{Building, SimWorld, UnitOrder};

type Tile = (u32, u32);

/// O que produz cada recurso.
const WORK: [(ResourceKind, &str); 5] = [
    (ResourceKind::Food, "farm"),
    (ResourceKind::Wood, "lumber_camp"),
    (ResourceKind::Metal, "mine"),
    (ResourceKind::Wealth, "market"),
    (ResourceKind::Knowledge, "library"),
];

/// Em quantos minutos a IA planeja ter tudo pesquisado; antes disso ela não corre. Sem prazo, vai o mais rápido que
/// a economia deixa.
fn schedule(diff: AiDifficulty) -> Option<u64> {
    match diff {
        AiDifficulty::Passive | AiDifficulty::Hard => None,
        AiDifficulty::Normal => Some(60),
        AiDifficulty::Easy => Some(75),
    }
}

/// Se a IA já fez tudo o que o prazo da dificuldade previa para agora.
fn isAhead(world: &SimWorld, pid: PlayerId, diff: AiDifficulty) -> bool {
    let (Some(minutes), Some(player)) = (schedule(diff), world.player(pid)) else { return false };
    let total = (world.data.researchLimit() + world.data.ages.len() - 1) as u64;
    let going: usize = world.buildings.iter().filter(|b| b.owner == pid).map(|b| b.researchQueue.len()).sum();
    let done = (player.researchedTechs.len() + usize::from(player.age) + going) as u64;
    done * minutes * 60 * u64::from(crate::TICKS_PER_SECOND) > total * world.tick
}

/// Quantas cidades vêm antes de tudo.
const SETTLED: usize = 2;
/// O máximo de cidadãos de cada império na Grande partida.
const CROWD: usize = 36;
/// Gente que a IA junta antes da primeira pesquisa.
pub(crate) const PIONEERS: usize = 6;

/// Até quantos cidadãos valem mais que a próxima pesquisa.
pub(crate) fn staff(cities: usize) -> usize {
    8 + 6 * cities
}

/// Se uma obra pode esperar pela próxima pesquisa: as que não rendem recursos.
pub(crate) fn canWait(kind: &str) -> bool {
    matches!(kind, "archive" | "stable" | "siege_workshop" | "castle" | "grand_library" | "supreme_temple" | "palace" | "airfield" | "tower" | "wonder")
}

/// Se é tempo de juntar uma ofensiva: de tantos em tantos minutos, durante três, as tropas passam na frente das
/// pesquisas. Fora disso elas só gastam o que sobra, ou a guerra pararia o avanço pelas eras.
pub(crate) fn musters(world: &SimWorld, pid: PlayerId, diff: AiDifficulty, cities: usize) -> bool {
    let minute = u64::from(crate::TICKS_PER_SECOND) * 60;
    let every = match diff {
        AiDifficulty::Passive => return false,
        AiDifficulty::Easy => 11,
        AiDifficulty::Normal => 9,
        AiDifficulty::Hard => 7,
    };
    cities > 1 && (world.tick / minute + u64::from(pid.0)) % every >= every - 3
}

enum Study<'a> {
    Age,
    Tech(&'a TechDef),
}

/// As pesquisas que começam agora, e o que guardar para a próxima, que ainda não dá para pagar.
pub(crate) fn study(world: &SimWorld, pid: PlayerId, diff: AiDifficulty, cities: &[City], spent: &mut ResourceBundle) -> (Vec<Command>, ResourceBundle) {
    let mut out = Vec::new();
    // As primeiras cidades valem mais que qualquer pesquisa ou tropa: é nelas que cabe a gente que faz o resto.
    let settles = cities.len() < SETTLED && world.hasCityRoom(pid) && !conquest::applies(world) && conquest::hasLand(world, pid, cities);
    let mut hold = world.effectiveBuildingCost(pid, "city_center", None).filter(|_| settles).unwrap_or_default();
    let mut waiting = false;
    let Some(player) = world.player(pid).filter(|_| !isAhead(world, pid, diff)) else { return (out, hold) };
    let mut hosts: Vec<&Building> = world
        .buildings
        .iter()
        .filter(|b| b.owner == pid && b.isActive() && b.demolition.is_none() && b.researchQueue.is_empty())
        .filter(|b| world.data.building(&b.kind).is_some_and(|d| d.researches))
        .collect();
    // A Grande Biblioteca faz qualquer uma: fica para o que as outras não podem.
    hosts.sort_by_key(|b| (world.data.building(&b.kind).map_or(0, |d| d.researchesFor.len()), b.id));

    let ready = |t: &TechDef| {
        !player.researchedTechs.contains(&t.id)
            && !world.isResearching(pid, &t.id)
            && world.data.prerequisites(t).all(|id| player.researchedTechs.contains(id))
    };
    // As que rendem mais primeiro: cidades, preço das outras, limite da economia, coleta; a guerra por último.
    let rank = |t: &TechDef| match (t.building.as_str(), t.branch) {
        (LIBRARY, TechBranch::Civic) => 0,
        (LIBRARY, TechBranch::Science) => 1,
        (LIBRARY, TechBranch::Commerce) => 2,
        ("mill" | "sawmill" | "foundry" | "parliament", _) => 3,
        (LIBRARY, _) => 4,
        _ => 5,
    };
    let mut techs: Vec<&TechDef> = world.data.techs.iter().filter(|t| t.age <= player.age && ready(t) && cabinet::supports(world, pid, t)).collect();
    techs.sort_by_key(|t| (t.age, rank(t)));
    let next = world.data.age(player.age + 1).filter(|a| player.libraryTechs(&world.data) >= a.requiredTechs && !world.isResearching(pid, &a.id));
    let mut wanted: Vec<Study> = next.map(|_| Study::Age).into_iter().collect();
    wanted.extend(nextExpansion(world, pid).filter(|t| t.age <= player.age && ready(t)).map(Study::Tech));
    // O que ficou para trás e rende vem antes da próxima era: custa pouco e paga o resto.
    let (behind, techs): (Vec<&TechDef>, Vec<&TechDef>) = techs.into_iter().partition(|t| t.age < player.age && rank(t) <= 3);
    wanted.splice(0..0, behind.into_iter().map(Study::Tech));
    wanted.extend(techs.into_iter().map(Study::Tech));

    let mut ordered: Vec<&str> = Vec::new();
    for want in wanted {
        let (building, cost) = match &want {
            Study::Age => (LIBRARY, world.effectiveAgeCost(pid)),
            Study::Tech(t) if ordered.contains(&t.id.as_str()) => continue,
            Study::Tech(t) => (t.building.as_str(), world.effectiveTechCost(pid, &t.id)),
        };
        let (Some(at), Some(cost)) = (hosts.iter().position(|b| world.hostsResearch(b, building)), cost) else { continue };
        if fits(spent, &hold, &cost) {
            spent.subtract(&cost);
            let building = hosts.remove(at).id;
            out.push(match want {
                Study::Age => Command::AdvanceAge { owner: pid, building },
                Study::Tech(t) => {
                    ordered.push(&t.id);
                    Command::ResearchTech { owner: pid, building, techId: t.id.clone() }
                }
            });
        } else if !waiting {
            waiting = true;
            hold.add(&cost);
        }
    }
    (out, hold)
}

/// Se dá para pagar `cost` sem mexer no que está guardado.
pub(crate) fn fits(have: &ResourceBundle, hold: &ResourceBundle, cost: &ResourceBundle) -> bool {
    WORK.iter().all(|&(r, _)| cost.get(r) == 0 || have.get(r) - hold.get(r) >= cost.get(r))
}

fn freeSlots(world: &SimWorld, b: &Building) -> u32 {
    b.workerSlots.saturating_sub(world.buildingAssignedWorkers(b.id))
}

/// Quantos cidadãos a IA quer: os que as cidades empregam, até o que a dificuldade permite. Na Grande partida são
/// dezenas de impérios no mesmo mapa, e cada um fica com menos gente, para o jogo não pesar.
pub(crate) fn citizenGoal(world: &SimWorld, diff: AiDifficulty, cities: usize) -> usize {
    let (base, each, most) = match diff {
        AiDifficulty::Passive => (0, 0, 0),
        AiDifficulty::Easy => (10, 6, 26),
        AiDifficulty::Normal => (12, 7, 36),
        AiDifficulty::Hard => (12, 10, 52),
    };
    (base + each * cities.saturating_sub(1)).min(if conquest::applies(world) { most.min(CROWD) } else { most })
}

pub(crate) fn workOf(r: ResourceKind) -> &'static str {
    WORK.iter().find(|w| w.0 == r).map_or("farm", |w| w.1)
}

/// O que as pesquisas desta era e da próxima, as obras, a gente e as tropas ainda pedem.
pub(crate) fn demand(world: &SimWorld, pid: PlayerId, goal: usize) -> ResourceBundle {
    let Some(player) = world.player(pid) else { return ResourceBundle::ZERO };
    let missing = goal.saturating_sub(world.unitCountOfKind(pid, "citizen") as usize) as i32;
    // Cada cidadão que falta pesa mais que o preço dele: é o alimento que apressa todo o resto.
    let mut demand = ResourceBundle { food: 300 + 130 * missing, wood: 500 + 20 * missing, metal: 150, wealth: 200, knowledge: 0 };
    // Sem as primeiras cidades, o que a próxima era pede ainda não importa.
    let horizon = player.age + u8::from(world.cityCount(pid) >= SETTLED || player.age > 0);
    for t in world.data.techs.iter().filter(|t| t.age <= horizon && !player.researchedTechs.contains(&t.id) && cabinet::budgets(world, pid, t)) {
        demand.add(&player.techCost(&world.data, t));
    }
    if let Some(cost) = world.effectiveAgeCost(pid) {
        demand.add(&cost);
    }
    demand
}

/// Os recursos, do que mais vai atrasar a IA ao que menos vai: o que ela ainda quer comprar, dividido pelo que rende.
pub(crate) fn shortages(world: &SimWorld, pid: PlayerId, goal: usize) -> Vec<ResourceKind> {
    let Some(player) = world.player(pid) else { return Vec::new() };
    let demand = demand(world, pid, goal);
    let mut kinds = WORK.map(|(r, _)| {
        let left = (demand.get(r) - player.resources.get(r)).max(0);
        (-(left * 10 / (player.gatherRates.get(r) + 12)), player.resources.get(r), r)
    });
    kinds.sort();
    kinds.into_iter().map(|k| k.2).collect()
}

/// O próximo lugar de trabalho: o do recurso que mais falta, se ele já não tem vaga, na cidade que ainda o comporta.
pub(crate) fn nextWork(world: &SimWorld, pid: PlayerId, cities: &[City], goal: usize) -> Option<(&'static str, Tile)> {
    let player = world.player(pid)?;
    let works = |b: &&Building| b.owner == pid && b.workerSlots > 0;
    let slots: u32 = world.buildings.iter().filter(works).map(|b| b.workerSlots).sum();
    if slots as usize >= goal + 14 {
        return None;
    }
    // No mundo inteiro, um mercado por cidade seriam centenas de estradas entre eles.
    let tooManyMarkets = conquest::applies(world) && world.buildingCountOfKind(pid, "market") as usize >= conquest::MARKETS;
    for r in shortages(world, pid, goal) {
        let kind = workOf(r);
        if player.gatherRates.get(r) >= player.resourceCaps.get(r) || kind == "market" && tooManyMarkets {
            continue;
        }
        if world.buildings.iter().any(|b| b.owner == pid && world.data.jobOf(&b.kind) == kind && freeSlots(world, b) > 0) {
            return None;
        }
        let mut open: Vec<&City> = cities.iter().filter(|c| world.cityQuota(c, kind).is_none_or(|q| q.hasRoom())).collect();
        open.sort_by_key(|c| (world.cityQuota(c, kind).map_or(0, |q| q.owned), c.id));
        let place = open.into_iter().find_map(|c| match kind {
            "lumber_camp" => findNearestTerrain(world, TerrainType::Forest, c.centerTile, 14),
            "mine" => findNearestTerrain(world, TerrainType::Mountain, c.centerTile, 14),
            _ => Some(c.centerTile),
        });
        if let Some(tile) = place {
            return Some((kind, tile));
        }
    }
    None
}

/// A próxima construção de pesquisa que falta, depois das primeiras cidades: uma a mais para cada grupo de cidadãos, para
/// as obras não tomarem o lugar das que dão trabalho.
pub(crate) fn nextHost(world: &SimWorld, pid: PlayerId, cities: &[City]) -> Option<&'static str> {
    const HOSTS: [&str; 5] = ["parliament", "mill", "temple", "sawmill", "foundry"];
    if cities.len() < SETTLED || world.player(pid)?.age == 0 {
        return None;
    }
    let owned = HOSTS.iter().filter(|k| world.buildingCountOfKind(pid, k) > 0).count();
    let enough = world.unitCountOfKind(pid, "citizen") as usize >= 20 + 4 * owned;
    HOSTS.into_iter().find(|k| enough && world.buildingCountOfKind(pid, k) == 0)
}

/// Muda gente do recurso que menos falta, ou que já bateu no limite, para uma vaga do que mais falta.
pub(crate) fn rebalance(world: &SimWorld, pid: PlayerId, goal: usize) -> Option<Command> {
    const PLENTY: i32 = 300;
    let player = world.player(pid)?;
    let isFull = |r: ResourceKind| player.gatherRates.get(r) >= player.resourceCaps.get(r);
    let order = shortages(world, pid, goal);
    let place: &Building = order.iter().take(2).filter(|r| !isFull(**r)).find_map(|r| {
        world.buildings.iter().find(|b| b.owner == pid && b.isActive() && world.data.jobOf(&b.kind) == workOf(*r) && freeSlots(world, b) > 0)
    })?;
    let rich = *order.iter().rev().take(2).find(|r| player.resources.get(**r) > PLENTY && player.gatherRates.get(**r) > 0)?;
    let to = place.centerTile();
    let mover = world
        .units
        .iter()
        .filter(|u| u.owner == pid)
        .filter(|u| matches!(u.order, UnitOrder::Gather { resource, building: Some(_), .. } if resource == rich))
        .map(|u| (world.posToTile(u.pos), u.id))
        .filter(|(at, _)| world.map.sameLand(*at, to))
        .min_by_key(|(at, id)| (at.0.abs_diff(to.0).max(at.1.abs_diff(to.1)), *id))?;
    Some(Command::GatherAt { owner: pid, units: vec![mover.1], tile: to })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::GameData;
    use crate::map::MapGrid;
    use crate::mapgen::MapKind;

    /// Em que minuto a IA termina cada era, a última com tudo pesquisado, sem ninguém que a derrote nem que ela possa
    /// derrotar.
    fn finishes(kind: MapKind, seed: u64, diff: AiDifficulty) -> Vec<f32> {
        let map = MapGrid::generate(kind, 128, 128, seed);
        let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Passive);
        let me = PlayerId(0);
        world.playerMut(me).unwrap().aiDifficulty = Some(diff);
        let last = world.data.ages.len() - 1;
        let mut ends = Vec::new();
        while ends.len() <= last && world.tick < 90 * 1200 {
            world.step(&[]);
            for b in world.buildings.iter_mut().filter(|b| b.owner != me) {
                b.hp = b.maxHp;
            }
            let p = world.player(me).unwrap();
            if usize::from(p.age) > ends.len() || ends.len() == last && p.researchedTechs.len() == world.data.researchLimit() {
                ends.push(world.tick as f32 / 1200.0);
            }
        }
        ends
    }

    /// A dificuldade é o tempo que a IA leva até a última era com tudo pesquisado. Na Difícil, que não espera por nada,
    /// as cinco eras duram parecido: em média, até uns 10 minutos cada.
    #[test]
    fn theAiFinishesEveryResearchAsFastAsItsLevelAllows() {
        let levels = [(AiDifficulty::Hard, 40.0..53.0), (AiDifficulty::Normal, 58.0..64.0), (AiDifficulty::Easy, 72.0..80.0)];
        let runs: Vec<_> = levels.into_iter().flat_map(|(diff, range)| [(MapKind::Plains, 1), (MapKind::Coast, 2)].map(|(kind, seed)| (diff, range.clone(), kind, seed))).collect();
        let ends: Vec<Vec<f32>> = std::thread::scope(|scope| {
            let going: Vec<_> = runs.iter().map(|&(diff, _, kind, seed)| scope.spawn(move || finishes(kind, seed, diff))).collect();
            going.into_iter().map(|t| t.join().unwrap()).collect()
        });
        for ((diff, range, kind, seed), ends) in runs.iter().zip(&ends) {
            assert!(ends.len() == 5 && range.contains(&ends[4]), "{diff:?} em {kind:?} {seed}: {ends:?}");
        }
        for age in 0..5 {
            let length = |ends: &Vec<f32>| ends[age] - if age > 0 { ends[age - 1] } else { 0.0 };
            let mean = (length(&ends[0]) + length(&ends[1])) / 2.0;
            assert!((6.0..13.5).contains(&mean), "a era {age} dura {mean} minutos");
        }
    }
}
