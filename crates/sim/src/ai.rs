use serde::{Deserialize, Serialize};

use crate::combat::canCaptureCities;
use crate::command::{Command, PlayerId, SiteId, UnitId};
use crate::conquest::{self, Plan, away};
use crate::growth;
use crate::{cabinet, laws};
use crate::data::{FormationKind, MovementDomain, ResourceBundle, TechDef, TechEffect, UnitClass};
use crate::map::{MapGrid, SiteKind, TerrainType};
use crate::math::{Fx, Vec2Fx};
use crate::sites::{Site, TOWN_RADIUS};
use crate::territory::City;
use crate::war::Front;
use crate::world::{Building, SimWorld, Unit, UnitOrder};

/// Nível de dificuldade da IA determinística (gera exclusivamente `Command`s).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AiDifficulty {
    Passive,
    Easy,
    #[default]
    Normal,
    Hard,
}

impl AiDifficulty {
    pub fn label(self) -> &'static str {
        match self {
            Self::Passive => "Passiva",
            Self::Easy => "Fácil",
            Self::Normal => "Normal",
            Self::Hard => "Difícil",
        }
    }

    pub fn next(self) -> Self {
        match self {
            Self::Passive => Self::Easy,
            Self::Easy => Self::Normal,
            Self::Normal => Self::Hard,
            Self::Hard => Self::Passive,
        }
    }

    fn decisionInterval(self) -> u64 {
        match self {
            Self::Passive => u64::MAX,
            Self::Easy => 60,
            Self::Normal => 30,
            Self::Hard => 20,
        }
    }

    fn attackWaveSize(self) -> usize {
        match self {
            Self::Passive => usize::MAX,
            Self::Easy => 4,
            Self::Normal => 5,
            Self::Hard => 6,
        }
    }

    /// Tempo de crescimento antes da primeira ofensiva, maior quanto maior o mapa. Acima de 128 tiles ele
    /// aumenta mais devagar: na mesma conta, um mapa imenso teria mais de uma hora de paz.
    fn growthTicks(self, map: &MapGrid) -> u64 {
        // No globo os rivais ficam mais perto uns dos outros do que o tamanho dele faz supor.
        let mapWidth = if map.width > map.height { map.height * 5 / 8 } else { map.width };
        let perTile = match self {
            Self::Passive => return u64::MAX,
            Self::Easy => 150,
            Self::Normal => 125,
            Self::Hard => 100,
        };
        let near = mapWidth.min(128);
        u64::from(near.saturating_sub(64)) * perTile + u64::from(mapWidth - near) * perTile / 4
    }

    /// Limite de cidades, que cresce com o mapa, porque há muito mais terra livre para ocupar, e diminui com mais
    /// impérios para dividi-la.
    fn maxCities(self, world: &SimWorld) -> usize {
        let share = u64::from(world.map.width) * u64::from(world.map.height) * 2 / world.players.len().max(2) as u64;
        let doublings = (share.isqrt() / 128).max(1).ilog2() as usize;
        match self {
            Self::Passive => 1,
            Self::Easy => 3 + doublings,
            Self::Normal => 4 + 2 * doublings,
            Self::Hard => 6 + 2 * doublings,
        }
    }
}

/// Tropas de terra que a IA junta, no mínimo, para tomar uma cidade independente: tantas quantas a guarda dela.
const EXPEDITION: usize = 5;

/// Avalia o estado da simulação de forma 100% determinística e retorna os comandos da IA para o tick.
pub fn decideAiCommands(world: &SimWorld, pid: PlayerId, diff: AiDifficulty) -> Vec<Command> {
    if diff == AiDifficulty::Passive || world.winner.is_some() {
        return Vec::new();
    }
    let interval = diff.decisionInterval();
    if world.tick == 0 || (world.tick + u64::from(pid.0) * 7) % interval != 0 {
        return Vec::new();
    }

    let Some(player) = world.player(pid) else { return Vec::new() };
    let myCities: Vec<_> = world.cities.iter().filter(|c| c.owner == pid).cloned().collect();
    // Sem a capital, retomá-la vem antes de tudo; sem cidade nenhuma, é só o que resta.
    let lost = player.decadence.as_ref().and_then(|d| Some((d, world.city(d.capital)?)));
    if myCities.is_empty() {
        let Some((_, capital)) = lost else { return Vec::new() };
        let front = Front::new(world, pid);
        return front.respond().into_iter().chain(front.retake(capital, true, &mut Vec::new())).collect();
    }

    let mut out = Vec::new();
    let mut spent = player.resources;
    // Na Grande partida a IA quer o mundo inteiro (ver `conquest.rs`).
    let conquers = conquest::applies(world);
    let wave = if conquers { conquest::waveSize(world, diff.attackWaveSize(), myCities.len()) } else { diff.attackWaveSize() + 2 * myCities.len() + 2 * usize::from(player.age) };

    // 1. Atribuir cidadãos ociosos a obras inacabadas ou coleta equilibrada.
    let idleCitizens: Vec<UnitId> = world
        .units
        .iter()
        .filter(|u| u.owner == pid && u.class == UnitClass::Citizen && u.order == UnitOrder::Idle)
        .map(|u| u.id)
        .collect();

    out.extend(conquest::employ(world, pid, growth::citizenGoal(world, diff, myCities.len())));
    let employed: Vec<UnitId> = out.iter().filter_map(|c| if let Command::GatherAt { units, .. } = c { Some(units.clone()) } else { None }).flatten().collect();
    // Sem vaga nenhuma, corta lenha.
    if let Some(woods) = findNearestTerrain(world, TerrainType::Forest, myCities[0].centerTile, 18).filter(|_| !conquers) {
        let units: Vec<UnitId> = idleCitizens.into_iter().filter(|id| !employed.contains(id)).collect();
        if !units.is_empty() {
            out.push(Command::GatherAt { owner: pid, units, tile: woods });
        }
    }
    out.extend(cabinet::tax(world, pid, growth::citizenGoal(world, diff, myCities.len())));
    out.extend(growth::rebalance(world, pid, growth::citizenGoal(world, diff, myCities.len())));

    let citizenCount = world
        .units
        .iter()
        .filter(|u| u.owner == pid && u.class == UnitClass::Citizen)
        .count();
    let militaryCount = world
        .units
        .iter()
        .filter(|u| u.owner == pid && !matches!(u.class, UnitClass::Citizen | UnitClass::Supply | UnitClass::Trade | UnitClass::Merchant))
        .count();
    let hasWagon = countClass(world, pid, UnitClass::Supply) > 0
        || world.buildings.iter().any(|b| {
            b.owner == pid && b.trainQueue.iter().any(|t| t.unitKind == "supply_wagon")
        });
    let front = Front::new(world, pid);
    let threat = front.threat();
    // Na fase de crescimento bastam alguns guardas: o resto vai para cidadãos, cidades e pesquisa.
    let growing = world.tick < diff.growthTicks(&world.map);
    // Quem guarda um lugar não conta para a ofensiva: sem isto, com muitas guarnições, ela nunca sairia.
    let keepers = if growing { Vec::new() } else { front.keepers((militaryCount / 5).max(3)) };
    let mut posted = postedTroops(world, pid);
    let outposts = posted.len();
    posted.extend(&keepers);
    let posted = &posted;
    let maxArmy =
        if growing { 4 } else if conquers { conquest::armyGoal(world, diff.attackWaveSize(), myCities.len()) } else { wave + (keepers.len() + 2).max(5) + outposts.min(12) };
    // Invadida, junta quantas tropas a invasão pedir, mesmo na fase de crescimento.
    let maxArmy = maxArmy.max(threat + 3);
    // A capital perdida pede todas as tropas que der para juntar, e o que rende vai para elas.
    let maxArmy = if lost.is_some() { maxArmy.max(conquest::armyCap(world)) } else { maxArmy };
    // Com tudo pesquisado, o que rende vai para a guerra.
    let isLearned = player.researchedTechs.len() >= world.data.researchLimit();
    let maxArmy = if isLearned { maxArmy.max(conquest::armyCap(world)) } else { maxArmy };
    let wave = if isLearned && !conquers { wave * 3 / 2 } else { wave };

    // 2. Pesquisas e eras. O que a próxima custa fica guardado: a gente e as tropas além do básico só gastam o que sobra.
    let (studies, hold) = if citizenCount < growth::PIONEERS || lost.is_some() { (Vec::new(), ResourceBundle::ZERO) } else { growth::study(world, pid, diff, &myCities, &mut spent) };
    out.extend(studies);

    // 3. Cidadãos: sem quem trabalhe não há pesquisa.
    let queuedCitizens: usize = world
        .buildings
        .iter()
        .filter(|b| b.owner == pid && b.kind == "city_center")
        .map(|b| b.trainQueue.len())
        .sum();

    // Cada cidade nova pede mais gente para as fazendas e obras.
    let targetCitizens = growth::citizenGoal(world, diff, myCities.len());
    if citizenCount + queuedCitizens < targetCitizens {
        let center = conquest::nursery(world, pid);
        if let Some(center) = center {
            if let Some(def) = world.data.unit("citizen") {
                let basic = citizenCount < if myCities.len() == 1 && !world.hasCityRoom(pid) { growth::PIONEERS + 1 } else { growth::staff(myCities.len()) };
                if if basic { spent.canAfford(&def.cost) } else { growth::fits(&spent, &hold, &def.cost) } {
                    spent.subtract(&def.cost);
                    out.push(Command::TrainUnit {
                        owner: pid,
                        building: center,
                        unitKind: "citizen".into(),
                    });
                }
            }
        }
    }

    // Uma carruagem de comércio por mercado, reposta se for destruída. Com Riqueza sobrando e pouca madeira, a
    // madeira dela faz mais falta em outro lugar.
    let wantsWealth = player.resources.wealth < 400 || player.resources.wood >= 200;
    if citizenCount >= 5 && wantsWealth {
        for b in world.buildings.iter().filter(|b| b.owner == pid && b.trainQueue.is_empty()) {
            let Some(def) = world.data.units.iter().find(|u| u.class == UnitClass::Trade && world.data.trains(&b.kind, &u.id)) else {
                continue;
            };
            let (owned, limit) = world.tradeSlots(b.id);
            let enough = conquers && world.unitCountOfKind(pid, &def.id) as usize >= conquest::MARKETS;
            if owned < limit && !enough && spent.canAfford(&def.cost) {
                spent.subtract(&def.cost);
                out.push(Command::TrainUnit { owner: pid, building: b.id, unitKind: def.id.clone() });
            }
        }
    }

    // Mercadores: um por vez para os recursos exclusivos livres e, com o exército em campo, para a cidade
    // independente que ele vai tomar.
    let exploits = freeResources(world, pid, myCities[0].centerTile);
    let town = if conquers { conquest::freeCity(world, pid, &myCities) } else { nextFreeCity(world, pid, myCities[0].centerTile) }.filter(|_| !growing);
    let merchants: Vec<&Unit> = world.units.iter().filter(|u| u.owner == pid && u.class == UnitClass::Merchant).collect();
    let idleMerchants: Vec<UnitId> = merchants.iter().filter(|u| u.order == UnitOrder::Idle).map(|u| u.id).collect();
    for (&unit, site) in idleMerchants.iter().zip(&exploits) {
        out.push(Command::Settle { owner: pid, units: vec![unit], site: *site });
    }
    let needsEnvoy = town.is_some_and(|t| t.holder.is_none());
    // A Riqueza dele não pode fazer falta para fundar a próxima cidade.
    let reserve = world.data.building("city_center").map_or(0, |d| d.cost.wealth);
    let settled = myCities.len() >= diff.maxCities(world) || myCities.len() >= 2 && (!world.hasCityRoom(pid) || spent.wealth >= 50 + reserve);
    if settled && citizenCount >= 5 && idleMerchants.is_empty() && (!exploits.is_empty() || needsEnvoy) {
        if let Some(def) = world.data.units.iter().find(|u| u.class == UnitClass::Merchant) {
            let training = world.unitCountOfKind(pid, &def.id) as usize > merchants.len();
            let market = world.buildings.iter().find(|b| {
                b.owner == pid && b.isActive() && b.trainQueue.is_empty() && world.data.trains(&b.kind, &def.id)
            });
            if let Some(market) = market.filter(|_| !training && spent.canAfford(&def.cost)) {
                spent.subtract(&def.cost);
                out.push(Command::TrainUnit { owner: pid, building: market.id, unitKind: def.id.clone() });
            }
        }
    }

    // Garante 2 Fazendas cedo (já que cada fazenda aceita 1 trabalhador) antes de gastar toda a madeira no quartel.
    let needEarlyFarm = world
        .buildings
        .iter()
        .filter(|b| b.owner == pid && b.kind == "farm")
        .count()
        < 2;
    if needEarlyFarm && !world.buildings.iter().any(|b| b.owner == pid && !b.isComplete()) {
        if let Some(builderId) = pickAiBuilder(world, pid) {
            if let Some(cost) = world.effectiveBuildingCost(pid, "farm", None) {
                if spent.canAfford(&cost) {
                    if let Some(site) =
                        findAiPlacementTile(world, pid, "farm", None, myCities[0].centerTile)
                    {
                        spent.subtract(&cost);
                        out.push(Command::ConstructBuilding {
                            owner: pid,
                            builders: vec![builderId],
                            kind: "farm".into(),
                            tile: site,
                            wonderId: None,
                        });
                    }
                }
            }
        }
    }

    // Onde o mar separa as terras, as primeiras cidades do outro lado valem mais que um exército maior.
    let savingForLandfall = world.map.hasOverseas()
        && myCities.len() < 4.min(diff.maxCities(world))
        && world.hasCityRoom(pid)
        && militaryCount >= diff.attackWaveSize()
        && world.sails(pid)
        && !conquers;
    // Quem defende as cidades não espera pelas pesquisas.
    let guard = match () {
        _ if lost.is_some() => maxArmy,
        _ if threat > 0 => maxArmy.min(diff.attackWaveSize() + myCities.len() + threat * 3 / 2),
        _ if growing => 3,
        _ if !conquers && growth::musters(world, pid, diff, myCities.len()) => wave + keepers.len(),
        _ => diff.attackWaveSize() + myCities.len() - 1,
    };
    let desire = if conquers { conquest::plan(world, pid, &myCities) } else { Plan::Usual };
    // Com tropas para uma ofensiva, a próxima cidade e a próxima era valem mais que outras.
    let savingForCity = (matches!(desire, Plan::Save | Plan::Found(_))) && militaryCount >= wave;
    if militaryCount < maxArmy && (threat > 0 || lost.is_some() || !savingForLandfall && !savingForCity) {
        let infCount = countClass(world, pid, UnitClass::Infantry);
        let archCount = countClass(world, pid, UnitClass::Archer);
        let cavCount = countClass(world, pid, UnitClass::Cavalry);
        let siegeCount = countClass(world, pid, UnitClass::Siege);
        let uniqueId = player.nation(&world.data).map(|n| n.uniqueUnitId.as_str());

        for b in world
            .buildings
            .iter()
            .filter(|b| b.owner == pid && b.isActive() && b.trainQueue.len() < 2)
        {
            let trainable = world.data.trainableUnitsFor(&b.kind, &player.nationId, player.age);
            if trainable.is_empty() || b.kind == "city_center" {
                continue;
            }
            let chosen = match b.kind.as_str() {
                "barracks" => {
                    if let Some(uDef) = uniqueId
                        .and_then(|uid| trainable.iter().find(|d| d.id == uid).copied())
                        .filter(|_| (infCount + archCount) % 2 == 0)
                    {
                        Some(uDef)
                    } else if infCount <= archCount {
                        trainable.iter().find(|d| d.id == "infantry").copied()
                    } else {
                        trainable.iter().find(|d| d.id == "archer").copied()
                    }
                }
                "castle" => trainable
                    .iter()
                    .find(|d| d.command.is_some())
                    .copied()
                    .filter(|d| !growing && world.unitCountOfKind(pid, &d.id) == 0),
                // Uma carruagem de suprimentos acompanha as ofensivas.
                "siege_workshop" if !growing && !hasWagon && militaryCount >= diff.attackWaveSize() / 2 => {
                    trainable.iter().find(|d| d.class == UnitClass::Supply).copied()
                }
                "stable" => uniqueId
                    .and_then(|uid| trainable.iter().find(|d| d.id == uid).copied())
                    .or_else(|| trainable.iter().find(|d| d.id == "cavalry").copied())
                    .filter(|_| cavCount <= infCount + 1),
                "siege_workshop" => uniqueId
                    .and_then(|uid| trainable.iter().find(|d| d.id == uid).copied())
                    .or_else(|| trainable.iter().find(|d| d.id == "siege").copied())
                    .filter(|_| siegeCount < conquest::siegeGoal(militaryCount)),
                "dock" => trainable
                    .iter()
                    .find(|d| d.id == "warship")
                    .or_else(|| trainable.iter().find(|d| d.id == "galley"))
                    .copied()
                    .filter(|_| countClass(world, pid, UnitClass::Naval) < 3),
                "airfield" => trainable
                    .iter()
                    .find(|d| d.id == "airship")
                    .copied()
                    .filter(|_| countClass(world, pid, UnitClass::Air) < 2),
                _ => None,
            };

            if let Some(uDef) = chosen {
                if if militaryCount < guard { spent.canAfford(&uDef.cost) } else { growth::fits(&spent, &hold, &uDef.cost) } {
                    spent.subtract(&uDef.cost);
                    out.push(Command::TrainUnit {
                        owner: pid,
                        building: b.id,
                        unitKind: uDef.id.clone(),
                    });
                }
            }
        }
    }

    // 4. Construções econômicas, militares, expansão de cidades e maravilhas.
    let hasUnfinished = if conquers {
        conquest::isBusy(world, pid, myCities.len())
    } else {
        world.buildings.iter().filter(|b| b.owner == pid && !b.isComplete()).count() > citizenCount / 10
    };
    let anyBuilder = pickAiBuilder(world, pid);

    // Reativa as principais conquistadas que lhe faltam: sai pela metade do preço de uma nova.
    for b in world.buildings.iter().filter(|b| b.disabled && world.canReactivate(pid, b.id)) {
        // Duas iguais: a segunda deixa de poder ser reativada assim que a primeira volta.
        if let Some(cost) = world.reactivationCost(b.id).filter(|cost| spent.canAfford(cost)) {
            spent.subtract(&cost);
            out.push(Command::Reactivate { owner: pid, building: b.id });
        }
    }

    if let (Plan::Found(site), false) = (&desire, hasUnfinished) {
        let cost = world.effectiveBuildingCost(pid, "city_center", None).filter(|cost| spent.canAfford(cost));
        if let (Some(cost), Some(builder)) = (cost, conquest::builderFor(world, pid, *site)) {
            spent.subtract(&cost);
            out.push(Command::ConstructBuilding { owner: pid, builders: vec![builder], kind: "city_center".into(), tile: *site, wonderId: None });
        }
    } else if !hasUnfinished && !matches!(desire, Plan::Save) {
        if let Some(builderId) = anyBuilder {
            // As principais, na ordem em que as ergue.
            let nextPrincipal = ["forum", "grand_library", "supreme_temple", "academy"].into_iter().find(|&k| {
                world.buildingCountOfKind(pid, k) == 0 && world.data.building(k).is_some_and(|d| d.minAge <= player.age)
            });
            // A principal conta como a comum cujo lugar ela ocupa.
            let countKind = |k: &str| {
                let isKind = |b: &&Building| {
                    b.kind == k || !b.disabled && world.data.building(&b.kind).is_some_and(|d| d.replaces.as_deref() == Some(k))
                };
                world.buildings.iter().filter(|b| b.owner == pid).filter(isKind).count()
            };
            let capitalTile = myCities[0].centerTile;
            let marketCity = || {
                let missing = wantsWealth && countKind("market") < myCities.len();
                // No mundo inteiro, um mercado por cidade seriam centenas de estradas entre eles.
                let missing = missing && !(conquers && countKind("market") >= conquest::MARKETS);
                myCities.iter().find(|c| missing && world.cityQuota(c, "market").is_some_and(|q| q.hasRoom()))
            };
            let studyCity = || myCities.iter().find(|c| countKind("archive") < 2 && world.cityQuota(c, "archive").is_some_and(|q| q.hasRoom()));
            // As cidades se revezam nas fazendas; a que já tem quantas sustenta passa a vez.
            let farmCity = (0..myCities.len())
                .map(|i| &myCities[(countKind("farm") + i) % myCities.len()])
                .find(|c| world.cityQuota(c, "farm").is_none_or(|q| q.hasRoom()));

            // Nos mapas em que o mar separa terras, sem Estaleiro ela não sai da própria. Só entra na lista o que
            // tem onde ficar: uma obra sem lugar travaria as próximas.
            let overseas = world.map.hasOverseas();
            // Sem recursos nenhum lugar serve: até lá, espera por eles em vez de procurar.
            let affords = |kind: &str| world.effectiveBuildingCost(pid, kind, None).is_some_and(|cost| spent.canAfford(&cost));
            let harbor = || {
                if !overseas || countKind("dock") > 0 {
                    return None;
                }
                let mut shores = myCities.iter().filter_map(|c| findNearestTerrain(world, TerrainType::Water, c.centerTile, 20));
                if affords("dock") { shores.find_map(|shore| findAiPlacementTile(world, pid, "dock", None, shore)) } else { shores.next() }
            };
            let hasCitySite = || world.hasCityRoom(pid) && (!overseas || !affords("city_center") || findCitySite(world, pid, capitalTile).is_some());
            let desiredBuild: Option<(&str, Option<&str>, (u32, u32))> = if let Plan::Build(kind, anchor) = desire {
                Some((kind, None, anchor))
            } else if let Some(woods) = findNearestTerrain(world, TerrainType::Forest, capitalTile, 16)
                .filter(|_| countKind("lumber_camp") == 0)
            {
                Some(("lumber_camp", None, woods))
            } else if countKind("archive") == 0 {
                Some(("archive", None, capitalTile))
            } else if let Some(city) = farmCity.filter(|_| countKind("farm") < myCities.len() + 2) {
                Some(("farm", None, city.centerTile))
            } else if countKind("market") == 0 {
                Some(("market", None, capitalTile))
            } else if let Some(peak) = findNearestTerrain(world, TerrainType::Mountain, capitalTile, 24)
                .filter(|_| countKind("mine") == 0)
            {
                Some(("mine", None, peak))
            } else if let Some((kind, tile)) = growth::nextWork(world, pid, &myCities, targetCitizens).filter(|_| citizenCount < 12) {
                // Primeiro o que alimenta mais gente: é o que apressa todo o resto.
                Some((kind, None, tile))
            } else if countKind("barracks") == 0 && (!growing || myCities.len() > 1) {
                // Ninguém começa com Quartel: sem ele, a IA não teria como atacar nem se defender.
                Some(("barracks", None, capitalTile))
            } else if let Some(site) = harbor() {
                Some(("dock", None, site))
            } else if myCities.len() < 2.min(diff.maxCities(world)) && hasCitySite() {
                // A segunda cidade vem cedo: mapas grandes premiam quem ocupa território.
                Some(("city_center", None, capitalTile))
            } else if countKind("library") == 0 && (myCities.len() > 2 || player.age > 0 || !hasCitySite()) {
                Some(("library", None, capitalTile))
            } else if let Some(kind) = growth::nextHost(world, pid, &myCities) {
                // Uma casa para as pesquisas de cada ramo: sem elas, a era passaria sem nada para estudar.
                Some((kind, None, capitalTile))
            } else if let Some((kind, tile)) = growth::nextWork(world, pid, &myCities, targetCitizens) {
                Some((kind, None, tile))
            } else if myCities.len() < diff.maxCities(world) && hasCitySite() {
                Some(("city_center", None, capitalTile))
            } else if let Some(city) = marketCity().filter(|_| countKind("market") < 2) {
                // Com um segundo mercado, as carruagens já têm com quem comerciar.
                Some(("market", None, city.centerTile))
            } else if cabinet::wantsParliament(world, pid) {
                Some((laws::PARLIAMENT, None, capitalTile))
            } else if let Some(kind) = ["mill", "temple", "sawmill", "foundry", "stable"].into_iter().find(|k| countKind(k) == 0) {
                Some((kind, None, capitalTile))
            } else if let Some(city) = studyCity() {
                // Duas Bibliotecas estudam ao mesmo tempo.
                Some(("archive", None, city.centerTile))
            } else if player.age >= 1 && countKind("siege_workshop") == 0 {
                Some(("siege_workshop", None, capitalTile))
            } else if player.age >= 1 && countKind("castle") == 0 {
                Some(("castle", None, capitalTile))
            } else if player.age >= 1 && world.buildingCountOfKind(pid, "grand_library") == 0 {
                // Ela faz também as pesquisas de que a IA não tem a construção, como as do Estaleiro longe do mar.
                Some(("grand_library", None, capitalTile))
            } else if player.age >= 4 && countKind("airfield") == 0 {
                Some(("airfield", None, capitalTile))
            } else if player.age >= 1 && !growing && lost.is_none() && world.buildingCountOfKind(pid, "palace") == 0 {
                Some(("palace", None, capitalTile))
            } else if let Some(city) = marketCity() {
                // Um por cidade: cada um é mais um destino para os outros.
                Some(("market", None, city.centerTile))
            } else if let Some(kind) = ["barracks", "stable"].into_iter().find(|k| isLearned && countKind(k) < 1 + myCities.len() / 3) {
                // Um exército maior pede mais de um lugar para treiná-lo.
                Some((kind, None, capitalTile))
            } else if let Some(city) = openCity(world, pid, &myCities).filter(|_| isLearned || player.age >= 2 && spent.wood >= 400 && !growing) {
                Some(("tower", None, city))
            } else if let Some(kind) =
                nextPrincipal.filter(|_| !growing && matches!(diff, AiDifficulty::Normal | AiDifficulty::Hard))
            {
                Some((kind, None, capitalTile))
            } else if matches!(diff, AiDifficulty::Normal | AiDifficulty::Hard)
                && player.wondersBuilt.is_empty()
            {
                world
                    .data
                    .wonders
                    .iter()
                    .find(|w| w.minAge <= player.age && !world.isWonderClaimed(&w.id))
                    .map(|w| ("wonder", Some(w.id.as_str()), capitalTile))
            } else {
                None
            };

            if let Some((kind, wonderId, anchor)) = desiredBuild {
                if let Some(cost) = world.effectiveBuildingCost(pid, kind, wonderId) {
                    // O que não rende recursos espera pela próxima pesquisa, ou a era demoraria a chegar.
                    let canWait = growth::canWait(kind) && !isLearned && threat == 0;
                    if if canWait { growth::fits(&spent, &hold, &cost) } else { spent.canAfford(&cost) } {
                        // Sem lugar perto da âncora, serve qualquer outra cidade: a obra não pode travar as próximas.
                        let around = |tile| match kind {
                            "city_center" => findCitySite(world, pid, tile),
                            _ => findAiPlacementTile(world, pid, kind, wonderId, tile),
                        };
                        let site = around(anchor).or_else(|| {
                            let elsewhere = myCities.iter().filter(|_| kind != "city_center");
                            elsewhere.map(|c| c.centerTile).filter(|&t| t != anchor).find_map(around)
                        });
                        if let Some(site) = site {
                            spent.subtract(&cost);
                            out.push(Command::ConstructBuilding {
                                owner: pid,
                                builders: vec![if conquers { conquest::builderFor(world, pid, site).unwrap_or(builderId) } else { builderId }],
                                kind: kind.into(),
                                tile: site,
                                wonderId: wonderId.map(str::to_string),
                            });
                        }
                    }
                }
            }
        }
    }

    out.extend(tradeSurplus(world, pid, &spent));

    // 5. Combate: quem está em luta responde, e as invasões recebem o bastante para vencê-las. O resto segue livre.
    let idle = |supply: bool| {
        world
            .units
            .iter()
            .filter(move |u| {
                u.owner == pid
                    && !u.class.isCivilian()
                    && (u.class == UnitClass::Supply) == supply
                    && u.isAvailable()
                    && !posted.contains(&u.id)
            })
            .map(|u| u.id)
    };
    let mut idleMilitary: Vec<UnitId> = idle(false).collect();

    front.shelter(&mut out);
    out.extend(front.mend());
    out.extend(front.garrison(&keepers));
    out.extend(front.defend(&mut idleMilitary, &keepers, if conquers { conquest::DEFENSE } else { i32::MAX }));
    // Quem sobrou da guarnição fica em casa.
    idleMilitary.retain(|id| !keepers.contains(id));
    // Quem já foi mandado à cidade independente fica por conta dela.
    let squadOut = town.map_or(Vec::new(), |t| front.around(t.center()));
    let awaited = world.sites.iter().filter(|s| world.units.iter().any(|u| u.owner == pid && u.order == UnitOrder::Settle(s.id)));
    let escorts: Vec<UnitId> = awaited.filter(|s| s.kind == SiteKind::City).flat_map(|s| front.around(s.center())).collect();
    idleMilitary.retain(|id| !squadOut.contains(id) && !escorts.contains(id));
    out.extend(front.callOff(&[squadOut.as_slice(), &escorts].concat()));
    out.extend(front.respond());
    if let Some((decadence, capital)) = lost {
        // Com metade do prazo gasta, vai com o que tem: depois dele não sobra império.
        out.extend(front.retake(capital, decadence.remaining < decadence.total / 2, &mut idleMilitary));
        return out;
    }
    out.extend(front.pressOn(&mut idleMilitary));

    // Uma parte do exército toma a cidade independente mais próxima, com um Mercador se ela ainda for livre.
    let envoy = idleMerchants.first().copied();
    if let Some(town) = town.filter(|t| idleMilitary.len() >= EXPEDITION && squadOut.len() < EXPEDITION && (t.holder.is_some() || envoy.is_some())) {
        let mut squad = idleMilitary.clone();
        squad.retain(|&id| world.unit(id).is_some_and(|u| u.domain == MovementDomain::Land));
        squad.sort_by_key(|&id| (world.unit(id).map(|u| u.pos.distanceSquared(town.center())), id));
        squad.truncate(diff.attackWaveSize() + 1);
        if squad.len() >= EXPEDITION {
            idleMilitary.retain(|id| !squad.contains(id));
            squad.extend(envoy.filter(|_| town.holder.is_none()));
            out.push(Command::Settle { owner: pid, units: squad, site: town.id });
        }
    }

    // 6. Onda de ataque coordenada quando acumula exército suficiente.
    let mut chosen = None;
    if conquers && !growing {
        let (attack, orders) = conquest::muster(world, pid, &myCities, &idleMilitary, wave);
        out.extend(orders);
        idleMilitary.clear();
        if let Some((city, troops)) = attack {
            (chosen, idleMilitary) = (Some(city), troops);
        }
    }
    if !growing && if conquers { chosen.is_some() } else { idleMilitary.len() >= wave } {
        idleMilitary.extend(idle(true));
        // Alvo prioritário: a cidade rival mais próxima, com preferência pelas capitais.
        let sails = world.sails(pid);
        let enemyCity = if conquers {
            chosen
        } else {
            world
            .cities
            .iter()
            .filter(|c| c.owner != pid)
            // Sem Estaleiro, só o que se alcança por terra.
            .filter(|c| sails || !world.map.hasOverseas() || world.map.sameLand(c.centerTile, myCities[0].centerTile))
            .min_by_key(|c| {
                (effort(world, pid, c, away(c.centerTile, myCities[0].centerTile)), c.id)
            })
        };
        // Contra uma defesa mais forte, espera juntar mais gente, até o exército não ter como crescer.
        if enemyCity.is_some_and(|c| militaryCount < maxArmy && !front.canTake(c, &idleMilitary)) {
            return out;
        }

        // Se houver um General entre elas, as tropas da onda seguem sob o comando dele.
        out.push(Command::AssignCommand { owner: pid, units: idleMilitary.clone() });
        if let Some(targetCity) = enemyCity {
            // Os navios só acompanham até cidades à beira-mar: atrás das outras, ficariam presos na costa.
            if findNearestTerrain(world, TerrainType::Water, targetCity.centerTile, 7).is_none() {
                idleMilitary.retain(|&id| world.unit(id).is_some_and(|u| u.class != UnitClass::Naval));
            }
            let targetBuilding = world.building(targetCity.buildingId);
            if targetBuilding.is_some_and(|b| b.hp > 0) {
                out.push(Command::AttackBuilding {
                    owner: pid,
                    units: idleMilitary,
                    target: targetCity.buildingId,
                });
            } else {
                // Cidade já está com 0 HP: quem pode conquistá-la marcha até ela, com as carruagens.
                idleMilitary.retain(|&id| {
                    world.unit(id).is_some_and(|u| canCaptureCities(u.class) || u.class == UnitClass::Supply)
                });
                out.push(Command::MoveUnits {
                    owner: pid,
                    units: idleMilitary,
                    target: Vec2Fx::tileCenter(targetCity.centerTile.0, targetCity.centerTile.1),
                    formation: FormationKind::Wedge,
                    facing: None,
                });
            }
        } else if let Some(enemyUnit) = world.units.iter().find(|u| u.owner != pid && u.owner != PlayerId::NATIVE && world.cities.iter().all(|c| c.owner == pid)) {
            out.push(Command::AttackUnit {
                owner: pid,
                units: idleMilitary,
                target: enemyUnit.id,
            });
        }
    }

    out
}

/// Um lote por decisão, no mercado: compra o que está em falta quando sobra Riqueza ou vende o que sobra quando
/// ela falta. `left` é o que resta depois dos gastos do tick.
fn tradeSurplus(world: &SimWorld, pid: PlayerId, left: &ResourceBundle) -> Option<Command> {
    /// Abaixo de `SHORT`, o recurso trava as obras; acima de `PLENTY`, nada o consome.
    const SHORT: i32 = 100;
    const PLENTY: i32 = 300;
    /// Riqueza que a IA guarda para cidades, pesquisas e Mercadores.
    const RESERVE: i32 = 120;
    /// Com tanta Riqueza parada, qualquer preço serve.
    const RICH: i32 = 1500;
    let market = world.buildings.iter().find(|b| world.canExchangeAt(pid, b.id))?.id;
    let quotes = world.quotes();
    let deal = |resource, buy| Command::Exchange { owner: pid, building: market, resource, buy };
    let scarce = quotes.iter().filter(|q| left.get(q.resource) < SHORT && q.pct <= if left.wealth > RICH { 400 } else { 150 } && left.wealth >= RESERVE + q.buy);
    let extra = quotes.iter().filter(|q| left.get(q.resource) > PLENTY && q.pct >= 60 && left.wealth < 3 * RESERVE);
    scarce.min_by_key(|q| (left.get(q.resource), q.resource)).map(|q| deal(q.resource, true))
        .or_else(|| extra.max_by_key(|q| (left.get(q.resource), q.resource)).map(|q| deal(q.resource, false)))
}

/// Recursos exclusivos livres para onde nenhum Mercador da IA vai ainda, do mais próximo ao mais distante. Os que
/// estão à porta de um rival ficam de fora.
fn freeResources(world: &SimWorld, pid: PlayerId, home: (u32, u32)) -> Vec<SiteId> {
    const RIVAL_GATE: u32 = 18;
    let away = |a: (u32, u32), b: (u32, u32)| a.0.abs_diff(b.0).pow(2) + a.1.abs_diff(b.1).pow(2);
    let mut free: Vec<&Site> = world
        .sites
        .iter()
        .filter(|s| world.canExploit(pid, s) && world.canReach(pid, home, s.tile))
        .filter(|s| !world.units.iter().any(|u| u.owner == pid && u.order == UnitOrder::Settle(s.id)))
        .filter(|s| world.cities.iter().all(|c| c.owner == pid || away(c.centerTile, s.tile) > RIVAL_GATE.pow(2)))
        .collect();
    free.sort_by_key(|s| (away(home, s.tile), s.id));
    free.into_iter().map(|s| s.id).collect()
}

/// A cidade independente que a IA quer agora: a mais próxima que não é dela e para onde ninguém dela vai ainda. As
/// livres valem até o dobro da distância do rival mais próximo; as que já têm dono, só se estiverem mais perto que ele.
fn nextFreeCity(world: &SimWorld, pid: PlayerId, home: (u32, u32)) -> Option<&Site> {
    let away = |t: (u32, u32)| t.0.abs_diff(home.0).pow(2) + t.1.abs_diff(home.1).pow(2);
    let rival = world.cities.iter().filter(|c| c.owner != pid).map(|c| away(c.centerTile)).min()?;
    world
        .sites
        .iter()
        .filter(|s| s.kind == SiteKind::City && s.holder != Some(pid) && away(s.tile) <= if s.holder.is_none() { 4 * rival } else { rival })
        .filter(|s| world.canReach(pid, home, s.tile))
        .filter(|s| !world.units.iter().any(|u| u.owner == pid && u.order == UnitOrder::Settle(s.id)))
        .min_by_key(|s| (away(s.tile), s.id))
}

/// O que custa ir atrás de uma cidade rival, em tiles. Uma capital compensa um caminho bem maior, porque derruba o
/// império todo; as outras cidades de quem já perdeu a dele podem esperar, porque ele cai sozinho.
pub(crate) fn effort(world: &SimWorld, pid: PlayerId, city: &City, far: i32) -> i32 {
    let isFading = world.player(city.owner).is_some_and(|p| p.decadence.as_ref().is_some_and(|d| d.invader == pid));
    far * if world.isCapital(city) { 60 } else if isFading { 130 } else { 100 } / 100
}

/// Tropas que a IA não tira do lugar: as que esperam o Mercador tomar uma cidade independente, a guarnição de duas
/// que fica em cada uma das que já controla e a que segura a capital de um império em decadência.
fn postedTroops(world: &SimWorld, pid: PlayerId) -> Vec<UnitId> {
    const GARRISON: usize = 2;
    const HOLD: usize = 6;
    let mut posted = Vec::new();
    for city in world.cities.iter().filter(|c| c.owner == pid && world.isLostCapital(c.id)) {
        let near = world.units.iter().filter(|u| {
            u.owner == pid && !u.class.isCivilian() && u.isAvailable() && away(world.posToTile(u.pos), city.centerTile) <= TOWN_RADIUS + 3
        });
        posted.extend(near.map(|u| u.id).take(HOLD));
    }
    for site in world.sites.iter().filter(|s| s.kind == SiteKind::City) {
        let taking = site.claimant == Some(pid)
            || world.units.iter().any(|u| u.owner == pid && u.order == UnitOrder::Settle(site.id));
        let keep = if taking { usize::MAX } else if site.holder == Some(pid) { GARRISON } else { continue };
        let near = world.units.iter().filter(|u| {
            u.owner == pid && !u.class.isCivilian() && u.pos.distance(site.center()) <= Fx::from_num(TOWN_RADIUS + 3)
        });
        posted.extend(near.map(|u| u.id).take(keep));
    }
    posted
}

/// O centro da cidade sem torre mais perto de um rival.
fn openCity(world: &SimWorld, pid: PlayerId, cities: &[City]) -> Option<(u32, u32)> {
    let hasTower = |c: &City| world.buildings.iter().any(|b| b.owner == pid && b.kind == "tower" && away(b.centerTile(), c.centerTile) <= 14);
    let danger = |c: &City| world.cities.iter().filter(|r| r.owner != pid).map(|r| away(r.centerTile, c.centerTile)).min().unwrap_or(i32::MAX);
    cities.iter().filter(|c| !hasTower(c)).min_by_key(|c| (danger(c), c.id)).map(|c| c.centerTile)
}

fn pickAiBuilder(world: &SimWorld, pid: PlayerId) -> Option<UnitId> {
    world
        .units
        .iter()
        .find(|u| u.owner == pid && u.class == UnitClass::Citizen && u.order == UnitOrder::Idle)
        .or_else(|| {
            world
                .units
                .iter()
                .rev()
                .find(|u| u.owner == pid && u.class == UnitClass::Citizen)
        })
        .map(|u| u.id)
}

fn countClass(world: &SimWorld, pid: PlayerId, class: UnitClass) -> usize {
    world.units.iter().filter(|u| u.owner == pid && u.class == class).count()
}

pub(crate) fn findNearestTerrain(
    world: &SimWorld,
    kind: TerrainType,
    center: (u32, u32),
    maxRadius: i32,
) -> Option<(u32, u32)> {
    let mut best: Option<(i32, u32, u32)> = None;
    for dy in -maxRadius..=maxRadius {
        for dx in -maxRadius..=maxRadius {
            let dSq = dx * dx + dy * dy;
            if dSq > maxRadius * maxRadius {
                continue;
            }
            let nx = center.0 as i32 + dx;
            let ny = center.1 as i32 + dy;
            if nx < 0 || ny < 0 || nx >= world.map.width as i32 || ny >= world.map.height as i32 {
                continue;
            }
            let (ux, uy) = (nx as u32, ny as u32);
            if world.map.tile(ux, uy) == Some(kind) {
                let cand = (dSq, uy, ux);
                if best.is_none_or(|b| cand < b) {
                    best = Some(cand);
                }
            }
        }
    }
    best.map(|(_, uy, ux)| (ux, uy))
}

/// A pesquisa civil que permite mais cidades, quando o império já fundou todas as que pode.
pub(crate) fn nextExpansion(world: &SimWorld, pid: PlayerId) -> Option<&TechDef> {
    let player = world.player(pid).filter(|_| !world.hasCityRoom(pid))?;
    world.data.techs.iter().find(|t| matches!(t.effect, TechEffect::CityLimit(_)) && !player.researchedTechs.contains(&t.id))
}

/// Lugar para uma cidade nova: dentro das fronteiras ou, quando ali não cabe mais, na costa mais próxima de outra
/// terra, se ela tiver como chegar lá.
fn findCitySite(world: &SimWorld, pid: PlayerId, anchor: (u32, u32)) -> Option<(u32, u32)> {
    /// Passo da busca e até onde ela vai, em tiles.
    const STEP: i32 = 3;
    const REACH: i32 = 240;
    findAiPlacementTile(world, pid, "city_center", None, anchor).or_else(|| {
        if !world.map.hasOverseas() || !world.sails(pid) {
            return None;
        }
        let side = world.map.width.max(world.map.height) as i32;
        let roomy = |(x, y): (u32, u32)| {
            (0..81).filter(|i| world.isTileWalkable((x + i % 9).saturating_sub(3), (y + i / 9).saturating_sub(3))).count() >= 60
        };
        (1..=REACH.min(side) / STEP).find_map(|ring| {
            (-ring..=ring)
                .flat_map(|dy| {
                    let step = if dy.abs() == ring { 1 } else { 2 * ring };
                    (-ring..=ring).step_by(step as usize).map(move |dx| (dx, dy))
                })
                .map(|(dx, dy)| (anchor.0 as i32 + dx * STEP, anchor.1 as i32 + dy * STEP))
                .filter(|&(x, y)| x > 3 && y > 3 && x < side - 6 && y < side - 6)
                .map(|(x, y)| (x as u32, y as u32))
                .find(|&tile| {
                    world.isTileWalkable(tile.0, tile.1)
                        && world.isLandfall(pid, tile, 3)
                        && roomy(tile)
                        && world.canPlaceBuilding(pid, "city_center", tile, None)
                })
        })
    })
}

pub(crate) fn findAiPlacementTile(
    world: &SimWorld,
    pid: PlayerId,
    kind: &str,
    wonderId: Option<&str>,
    anchor: (u32, u32),
) -> Option<(u32, u32)> {
    // Cidades novas nascem dentro da fronteira, tão longe das outras quanto o raio delas permite.
    const CITY_SPACING: i32 = 17;
    let isCity = kind == "city_center";
    let ours = |(x, y): (u32, u32)| world.territory.ownerAtTile(x, y) == Some(pid);
    // Uma cidade só cabe dentro do império: a busca vai até o tile mais distante dele.
    let radii = if isCity {
        let width = world.map.width;
        let border = (0u32..).zip(world.territory.owners()).filter(|(_, owner)| **owner == Some(pid));
        CITY_SPACING..=border.map(|(i, _)| (i % width).abs_diff(anchor.0).max((i / width).abs_diff(anchor.1)) as i32).max().unwrap_or(0)
    } else {
        2..=14
    };
    let hasRoom = |(x, y): (u32, u32)| {
        world.cities.iter().filter(|c| c.owner == pid).all(|c| {
            let (dx, dy) = (x as i32 - c.centerTile.0 as i32, y as i32 - c.centerTile.1 as i32);
            dx * dx + dy * dy >= CITY_SPACING * CITY_SPACING
        }) && (0..49).filter(|i| world.isTileWalkable((x + i % 7).saturating_sub(2), (y + i / 7).saturating_sub(2))).count() >= 40
    };
    // Um mercado cercado de prédios não tem por onde abrir estradas: em volta dele sempre sobra um tile livre.
    let isMarket = |k: &str| world.data.jobOf(k) == "market";
    let side = world.data.building(kind).map_or(1, |d| d.footprint);
    let crowdsMarket = |(x, y): (u32, u32)| {
        world.buildings.iter().filter(|b| isMarket(kind) || isMarket(&b.kind)).any(|b| {
            x <= b.tile.0 + b.footprint && b.tile.0 <= x + side && y <= b.tile.1 + b.footprint && b.tile.1 <= y + side
        })
    };
    for r in radii {
        for dy in -r..=r {
            for dx in -r..=r {
                if dx.abs().max(dy.abs()) != r {
                    continue;
                }
                let nx = anchor.0 as i32 + dx;
                let ny = anchor.1 as i32 + dy;
                if nx < 1 || ny < 1 {
                    continue;
                }
                let tile = (nx as u32, ny as u32);
                if isCity && !(ours(tile) && hasRoom(tile)) {
                    continue;
                }
                if world.canPlaceBuilding(pid, kind, tile, wonderId) {
                    // Mantém uma margem de 1 tile entre prédios da IA para não bloquear unidades.
                    let distOk = world.buildings.iter().all(|b| {
                        b.centerPos().distance(Vec2Fx::tileCenter(tile.0, tile.1)) >= Fx::from_num(3)
                    });
                    if (distOk || r >= 8) && !crowdsMarket(tile) {
                        return Some(tile);
                    }
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::GameData;
    use crate::save::{deserializeWorld, serializeWorld};

    /// A IA joga com qualquer povo e treina a unidade própria dele; a partida salva continua igual.
    #[test]
    fn aiTrainsTheUniqueUnitOfEveryNation() {
        let data = GameData::loadDefault();
        for nation in &data.nations {
            let map = MapGrid::generate(crate::mapgen::MapKind::Plains, 96, 96, 42);
            let mut world = SimWorld::newMatchWithAi(map, data.clone(), "roma", &nation.id, AiDifficulty::Hard);
            world.players[1].age = 1;
            let hasUnique = |world: &SimWorld| {
                world.units.iter().any(|u| u.owner == PlayerId(1) && u.kind == nation.uniqueUnitId)
            };
            while world.tick < 12_000 && !hasUnique(&world) {
                if world.tick % 200 == 0 {
                    world.players[1].resources = ResourceBundle { food: 900, wood: 900, metal: 900, wealth: 900, knowledge: 900 };
                }
                world.step(&[]);
            }
            assert!(hasUnique(&world), "{} nunca treinou {}", nation.id, nation.uniqueUnitId);

            let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), data.clone()).unwrap();
            for w in [&mut world, &mut loaded] {
                for _ in 0..200 {
                    w.step(&[]);
                }
            }
            assert_eq!(loaded.checksum(), world.checksum(), "{}", nation.id);
        }
    }
}
