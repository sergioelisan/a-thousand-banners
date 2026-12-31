//! A assimilação: uma cidade tomada à força não serve ao novo dono de imediato. Por `ASSIMILATION_TICKS`, o centro e as
//! construções que vieram com ela não produzem, treinam, pesquisam, curam nem atiram; só podem ser reparados ou
//! demolidos. Quem retoma uma cidade que ele mesmo fundou não espera: o povo já é o dele.
//!
//! As cidades que se aliam sozinhas ao invasor (`decadence.rs`) e as independentes tomadas por um Mercador (`sites.rs`)
//! não passam por isto.

use crate::TICKS_PER_SECOND;
use crate::command::{BuildingId, PlayerId};
use crate::territory::City;
use crate::world::SimWorld;

pub const ASSIMILATION_TICKS: u32 = 2 * 60 * TICKS_PER_SECOND;

impl SimWorld {
    /// Por quanto tempo uma cidade recém-tomada por `by` fica parada.
    pub(crate) fn assimilationFor(&self, city: &City, by: PlayerId) -> u32 {
        let founder = self.building(city.buildingId).and_then(|b| b.founder).unwrap_or(city.owner);
        if founder == by { 0 } else { ASSIMILATION_TICKS }
    }

    pub fn isAssimilating(&self, city: &City) -> bool {
        self.building(city.buildingId).is_some_and(|b| b.assimilation > 0)
    }

    /// Cidades em funcionamento: as que ainda são assimiladas não rendem ao império.
    pub fn workingCityCount(&self, owner: PlayerId) -> usize {
        self.cities.iter().filter(|c| c.owner == owner && !self.isAssimilating(c)).count()
    }

    pub(crate) fn stepAssimilation(&mut self) {
        let mut ready: Vec<BuildingId> = Vec::new();
        for b in self.buildings.iter_mut().filter(|b| b.assimilation > 0) {
            b.assimilation -= 1;
            if b.assimilation == 0 {
                ready.push(b.id);
            }
        }
        if ready.is_empty() {
            return;
        }
        for id in ready {
            self.replaceCommon(id);
        }
        self.recomputeTerritory();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::command::{Command, UnitId};
    use crate::data::{GameData, ResourceBundle};
    use crate::map::MapGrid;
    use crate::math::Vec2Fx;
    use crate::save::{deserializeWorld, serializeWorld};
    use crate::world::UnitOrder;

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);

    /// Uma partida sem tropas em que o rival tem uma segunda cidade, com um Quartel, uma Fazenda e uma Torre.
    fn frontier() -> (SimWorld, City) {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        for p in &mut world.players {
            p.age = 2;
            p.resources = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        }
        let (x, y) = (64, 64);
        let center = world.spawnCompletedBuilding(FOE, "city_center", (x, y), None).unwrap();
        for (kind, dx, dy) in [("barracks", 5, 0), ("farm", 0, 5), ("tower", 5, 5), ("temple", -5, 0), ("market", -5, 5)] {
            world.spawnCompletedBuilding(FOE, kind, ((x as i32 + dx) as u32, (y as i32 + dy) as u32), None).unwrap();
        }
        world.recomputeTerritory();
        let city = world.cities.iter().find(|c| c.buildingId == center).unwrap().clone();
        (world, city)
    }

    fn of(world: &SimWorld, owner: PlayerId, kind: &str) -> BuildingId {
        world.buildings.iter().rev().find(|b| b.owner == owner && b.kind == kind).unwrap().id
    }

    fn army(world: &mut SimWorld, kind: &str, count: usize, city: &City) -> Vec<UnitId> {
        let near = Vec2Fx::tileCenter(city.centerTile.0, city.centerTile.1 - 6);
        (0..count)
            .map(|i| {
                let at = world.openGroundNear(near + Vec2Fx::fromInts(i as i32 % 6 - 3, -(i as i32) / 6));
                world.spawnUnitInternal(ME, kind, at)
            })
            .collect()
    }

    #[test]
    fn aStormedCityIsIdleForTwoMinutes() {
        let (mut world, city) = frontier();
        let size = city.size;
        world.transferCity(city.id, ME);
        let (barracks, farm, tower) = (of(&world, ME, "barracks"), of(&world, ME, "farm"), of(&world, ME, "tower"));
        assert_eq!(world.building(city.buildingId).unwrap().assimilation, 2400);
        assert_eq!(world.workingCityCount(ME), 1, "ainda não rende ao império");
        assert_eq!(world.city(city.id).unwrap().size, size, "não encolhe enquanto espera");
        let citizen = world.spawnUnitInternal(ME, "citizen", world.openGroundNear(Vec2Fx::tileCenter(64, 71)));
        let train = Command::TrainUnit { owner: ME, building: barracks, unitKind: "infantry".into() };
        let work = Command::GatherAt { owner: ME, units: vec![citizen], tile: world.building(farm).unwrap().tile };
        let enemy = world.spawnUnitInternal(FOE, "supply_wagon", world.openGroundNear(Vec2Fx::tileCenter(73, 70)));
        world.step(&[train.clone(), work.clone()]);
        (0..100).for_each(|_| world.step(&[]));
        assert!(world.building(barracks).unwrap().trainQueue.is_empty(), "não treina");
        assert!(!matches!(world.unit(citizen).unwrap().order, UnitOrder::Gather { .. }), "não dá trabalho");
        assert!(world.unit(enemy).is_some_and(|u| u.hp == u.maxHp), "não atira");
        assert!(!world.building(tower).unwrap().isActive());
        let (x, y) = city.centerTile;
        let isFree = |w: &SimWorld| (3..9).flat_map(|r| [(x - r, y - r), (x + r, y - r)]).any(|t| w.canPlaceBuilding(ME, "library", t, None));
        assert!(!isFree(&world), "nada de novo se ergue");

        // Reparar e demolir continuam valendo.
        let hp = world.building(city.buildingId).unwrap().hp;
        world.step(&[
            Command::RepairBuilding { owner: ME, builders: vec![citizen], target: city.buildingId },
            Command::Demolish { owner: ME, building: tower, start: true },
        ]);
        (0..300).for_each(|_| world.step(&[]));
        assert!(world.building(city.buildingId).unwrap().hp > hp);
        assert!(world.building(tower).is_none());

        // O prazo atravessa um jogo salvo.
        let ron = serializeWorld(&world).unwrap();
        let mut world = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        while world.building(barracks).unwrap().assimilation > 1 {
            world.step(&[]);
        }
        assert!(!world.building(barracks).unwrap().isActive());
        world.step(&[]);
        assert!(world.building(barracks).unwrap().isActive() && world.workingCityCount(ME) == 2);
        assert!(isFree(&world));
        world.step(&[train, work]);
        assert_eq!(world.building(barracks).unwrap().trainQueue.len(), 1);
        assert!(matches!(world.unit(citizen).unwrap().order, UnitOrder::Gather { .. }));

        // Saves de antes não têm os campos novos.
        let old: String = ron.lines().filter(|l| !["assimilation:", "wear:"].iter().any(|f| l.trim_start().starts_with(f))).collect::<Vec<_>>().join("\n");
        assert!(old.len() < ron.len());
        assert!(deserializeWorld(&old, GameData::loadDefault()).unwrap().building(barracks).unwrap().isActive());
    }

    #[test]
    fn onlyForceNeedsAssimilationAndFoundersDoNotWait() {
        let (mut world, city) = frontier();
        world.handCity(city.id, ME, false);
        assert_eq!(world.building(city.buildingId).unwrap().assimilation, 0, "aliou-se sozinha");
        world.transferCity(city.id, FOE);
        assert_eq!(world.building(city.buildingId).unwrap().assimilation, 0, "voltou para quem a fundou");
        world.transferCity(city.id, ME);
        assert!(world.buildings.iter().filter(|b| b.owner == ME && b.founder == Some(FOE)).all(|b| b.assimilation == ASSIMILATION_TICKS));
        world.transferCity(city.id, FOE);
        assert!(world.buildings.iter().all(|b| b.assimilation == 0), "retomada no meio do prazo");
    }

    /// Retomada, a cidade volta ao normal na hora, com a construção principal que o império tinha nela.
    #[test]
    fn retakenCitiesWorkAtOnce() {
        let (mut world, city) = frontier();
        let forum = world.spawnCompletedBuilding(FOE, "forum", (city.centerTile.0 + 4, city.centerTile.1 - 7), None).unwrap();
        world.recomputeTerritory();
        world.transferCity(city.id, ME);
        assert!(world.building(forum).unwrap().owner == ME && !world.building(forum).unwrap().isActive());
        let mut rebuilt = world.clone();
        world.transferCity(city.id, FOE);
        assert!(world.building(forum).unwrap().isActive());
        assert!(world.buildings.iter().filter(|b| b.owner == FOE).all(|b| b.isActive()));
        // Se ele já ergueu outra enquanto isso, só uma fica ativa.
        let (x, y) = rebuilt.cities.iter().find(|c| c.owner == FOE).unwrap().centerTile;
        rebuilt.spawnCompletedBuilding(FOE, "forum", (x + 5, y + 5), None).unwrap();
        rebuilt.transferCity(city.id, FOE);
        assert!(!rebuilt.building(forum).unwrap().isActive());
    }

    /// Segundos até o centro cair, sem ninguém para defendê-lo.
    fn siege(infantry: usize, machines: usize, defended: bool) -> u32 {
        let (mut world, city) = frontier();
        let units = [army(&mut world, "infantry", infantry, &city), army(&mut world, "siege", machines, &city)].concat();
        if defended {
            let builders = (0..3).map(|i| world.spawnUnitInternal(FOE, "citizen", world.openGroundNear(Vec2Fx::tileCenter(city.centerTile.0 + i, city.centerTile.1 + 4)))).collect();
            world.step(&[Command::RepairBuilding { owner: FOE, builders, target: city.buildingId }]);
        }
        world.units.iter_mut().filter(|u| u.owner == ME).for_each(|u| u.hp = 100_000);
        let start = world.tick;
        world.step(&[Command::AttackBuilding { owner: ME, units, target: city.buildingId }]);
        while world.building(city.buildingId).unwrap().hp > 0 {
            world.step(&[]);
            assert!(world.tick < start + 12_000, "a cidade não cai");
        }
        ((world.tick - start) / 20) as u32
    }

    #[test]
    fn citiesTakeEffortAndMachinesHelp() {
        let (bare, helped, repaired) = (siege(12, 0, false), siege(12, 4, false), siege(12, 4, true));
        println!("12 soldados: {bare} s; com 4 máquinas: {helped} s; contra 3 cidadãos: {repaired} s");
        assert!((60..300).contains(&bare), "{bare}");
        assert!(helped >= 25 && helped * 3 < bare * 2, "{helped}");
        assert!(repaired < 3 * helped, "{repaired}: três cidadãos não anulam um exército");
    }

    /// Com o inimigo à porta, os cidadãos não levantam um centro já sem vida, e a cidade é tomada.
    #[test]
    fn repairsDoNotKeepAFallenCityStanding() {
        let (mut world, city) = frontier();
        army(&mut world, "infantry", 4, &city);
        let builders = (0..3).map(|i| world.spawnUnitInternal(FOE, "citizen", world.openGroundNear(Vec2Fx::tileCenter(city.centerTile.0 + i, city.centerTile.1 + 4)))).collect();
        let at = world.buildings.iter().position(|b| b.id == city.buildingId).unwrap();
        world.buildings[at].hp = 0;
        world.step(&[Command::RepairBuilding { owner: FOE, builders, target: city.buildingId }]);
        (0..400).for_each(|_| world.step(&[]));
        assert_eq!(world.city(city.id).unwrap().owner, ME);
    }
}
