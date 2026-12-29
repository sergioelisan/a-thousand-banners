//! O Parlamento: as leis, que vêm aos pares, uma excluindo a outra para sempre, e os impostos. A alíquota é do jogador,
//! até o teto que as pesquisas de impostos dão: essa parte da produção de Alimento, Madeira, Ferro e Conhecimento deixa
//! de chegar aos armazéns e vira Riqueza. Sem um Parlamento em funcionamento ninguém cobra, mas as leis continuam valendo.

use crate::command::PlayerId;
use crate::data::{GameData, LawBonus, ResourceKind, TechEffect};
use crate::world::{PlayerState, SimWorld};

/// Onde se votam as leis e se cobram os impostos.
pub const PARLIAMENT: &str = "parliament";

/// A parte de uma produção por minuto que o imposto retém.
pub(crate) fn withheld(perMin: i32, rate: i32) -> i32 {
    perMin * rate / 100
}

impl PlayerState {
    fn laws<'a>(&'a self, data: &'a GameData) -> impl Iterator<Item = &'a LawBonus> {
        self.researchedTechs.iter().filter_map(|id| match &data.tech(id)?.effect {
            TechEffect::Law(bonus) => Some(bonus),
            _ => None,
        })
    }

    /// Soma de um bônus das leis em vigor.
    pub(crate) fn lawSum(&self, data: &GameData, bonus: impl Fn(&LawBonus) -> i32) -> i32 {
        self.laws(data).map(bonus).sum()
    }

    /// Quanto as leis em vigor mudam a coleta de um recurso, e o limite dela, em %.
    pub(crate) fn lawGatherPct(&self, data: &GameData, resource: ResourceKind) -> i32 {
        self.lawSum(data, |l| l.gather.iter().filter(|g| g.0 == resource).map(|g| g.1).sum())
    }

    /// A maior alíquota permitida e quanto do que é retido vira Riqueza, ambos em %.
    pub fn taxPowers(&self, data: &GameData) -> (i32, i32) {
        self.researchedTechs.iter().fold((0, 0), |(most, share), id| match data.tech(id).map(|t| &t.effect) {
            Some(TechEffect::Tax { maxPct, yieldPct }) => (most.max(*maxPct), share.max(*yieldPct)),
            _ => (most, share),
        })
    }

    /// A alíquota cobrada agora, em %: a escolhida, enquanto houver um Parlamento em funcionamento.
    pub fn taxPct(&self, data: &GameData) -> i32 {
        if self.taxRate == 0 || !self.principals.iter().any(|p| p == PARLIAMENT) {
            return 0;
        }
        i32::from(self.taxRate).min(self.taxPowers(data).0)
    }
}

impl SimWorld {
    pub(crate) fn setTax(&mut self, owner: PlayerId, rate: u8) {
        let Some(most) = self.player(owner).filter(|p| p.principals.iter().any(|k| k == PARLIAMENT)).map(|p| p.taxPowers(&self.data).0) else {
            return;
        };
        if let Some(p) = self.playerMut(owner) {
            p.taxRate = i32::from(rate).min(most) as u8;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::command::{BuildingId, Command};
    use crate::data::ResourceBundle;
    use crate::map::MapGrid;
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);

    /// Uma partida na última era, com as grandes pesquisas feitas e um Parlamento.
    fn governed() -> (SimWorld, BuildingId) {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        let grand: Vec<String> = world.data.techs.iter().filter(|t| t.building == crate::data::LIBRARY).map(|t| t.id.clone()).collect();
        world.players[0].age = 4;
        world.players[0].researchedTechs.extend(grand);
        world.players[0].resources = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        let id = world.spawnCompletedBuilding(ME, PARLIAMENT, (x + 5, y + 4), None).unwrap();
        (world, id)
    }

    fn research(world: &mut SimWorld, building: BuildingId, id: &str) {
        world.step(&[Command::ResearchTech { owner: ME, building, techId: id.into() }]);
        while world.isResearching(ME, id) {
            world.step(&[]);
        }
    }

    #[test]
    fn choosingALawRemovesTheOtherForever() {
        let (world, hall) = governed();
        let laws: Vec<(String, String)> =
            world.data.techs.iter().filter_map(|t| Some((t.id.clone(), t.excludes.clone()?))).collect();
        assert_eq!(laws.len(), 10);
        for (law, other) in laws {
            let mut world = world.clone();
            assert!(world.canResearchTech(ME, hall, &law) && world.canResearchTech(ME, hall, &other));
            let ask = |id: &str| Command::ResearchTech { owner: ME, building: hall, techId: id.into() };
            world.step(&[ask(&law), ask(&other)]);
            assert_eq!(world.building(hall).unwrap().researchQueue.len(), 1, "{law}: as duas na fila");
            // Enquanto não está decidida, cancelar traz a outra de volta.
            world.step(&[Command::CancelResearch { owner: ME, building: hall, id: law.clone() }]);
            assert!(world.canResearchTech(ME, hall, &other));
            research(&mut world, hall, &law);
            assert!(world.player(ME).unwrap().researchedTechs.contains(&law));
            assert!(!world.canResearchTech(ME, hall, &other), "{other} ainda disponível");
        }
    }

    #[test]
    fn everyLawChangesTheEmpire() {
        let (world, _) = governed();
        let sum = |world: &SimWorld| {
            let p = world.player(ME).unwrap();
            let d = &world.data;
            let infantry = p.effectiveUnitStats(d, d.unit("infantry").unwrap(), None);
            let gather: Vec<i32> = ResourceKind::ALL.iter().map(|k| p.gatherBonusPct(d, *k)).collect();
            (infantry, gather, p.effectiveCommerceCap(d, 1), p.techDiscountPct(d), p.enemyAttritionBonusPct(d), p.borderRadiusBonus(d),
                p.lawSum(d, |l| l.trainSpeedPct), p.lawSum(d, |l| l.buildSpeedPct))
        };
        let before = sum(&world);
        for law in world.data.techs.iter().filter(|t| t.excludes.is_some()) {
            let mut world = world.clone();
            world.players[0].researchedTechs.insert(law.id.clone());
            assert_ne!(sum(&world), before, "{}", law.id);
        }
    }

    #[test]
    fn taxesTurnPartOfTheProductionIntoWealth() {
        let (mut world, hall) = governed();
        let (x, y) = world.cities[0].centerTile;
        for i in 0..5 {
            let farm = world.spawnCompletedBuilding(ME, "farm", (x - 8, y - 8 + 3 * i), None).unwrap();
            let tile = world.building(farm).unwrap().centerTile();
            let unit = world.spawnUnitInternal(ME, "citizen", crate::math::Vec2Fx::tileCenter(tile.0, tile.1));
            world.step(&[Command::GatherAt { owner: ME, units: vec![unit], tile }]);
        }
        let settle = |world: &mut SimWorld| (0..60).for_each(|_| world.step(&[]));
        let tax = |rate| Command::SetTax { owner: ME, rate };
        settle(&mut world);
        // Sem nenhuma pesquisa de impostos, não há o que cobrar.
        world.step(&[tax(30)]);
        assert_eq!(world.player(ME).unwrap().taxRate, 0);
        let free = world.player(ME).unwrap().gatherRates;
        assert!(free.food > 50);

        let taxes: Vec<String> = world.data.techs.iter().filter(|t| matches!(t.effect, TechEffect::Tax { .. })).map(|t| t.id.clone()).collect();
        for id in &taxes {
            let before = world.player(ME).unwrap().taxPowers(&world.data);
            research(&mut world, hall, id);
            let after = world.player(ME).unwrap().taxPowers(&world.data);
            assert!(after.0 > before.0 && after.1 > before.1, "{id}");
        }
        settle(&mut world);
        let mut last = world.player(ME).unwrap().gatherRates;
        assert_eq!(last, free, "a alíquota começa em zero");
        for rate in [10, 25, 50, 99] {
            world.step(&[tax(rate)]);
            settle(&mut world);
            let p = world.player(ME).unwrap();
            let (now, real) = (p.gatherRates, i32::from(rate.min(50)));
            assert_eq!(i32::from(p.taxRate), real, "acima do teto");
            assert_eq!(now.food, free.food - free.food * real / 100);
            assert_eq!(p.resourceCaps.wealth, world.production(ME, ResourceKind::Wealth, &[]).unwrap().cap);
            assert!(rate == 99 || now.food < last.food && now.wealth > last.wealth, "{rate}%");
            assert!(now.wealth < free.wealth + free.food, "o imposto não cria riqueza do nada");
            last = now;
        }
        // Salva e aberta de novo, a partida cobra o mesmo; e a alíquota entra no checksum.
        let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        settle(&mut loaded);
        assert_eq!(loaded.player(ME).unwrap().gatherRates, last);
        let sum = world.checksum();
        world.players[0].taxRate = 7;
        assert_ne!(world.checksum(), sum);

        // Sem o Parlamento, ninguém paga; as leis e as pesquisas ficam.
        world.players[0].taxRate = 50;
        world.removeBuildings(&[hall]);
        settle(&mut world);
        assert_eq!(world.player(ME).unwrap().gatherRates, free);
    }

    #[test]
    fn taxIncomeStopsAtTheWealthLimit() {
        let (mut world, _) = governed();
        world.players[0].researchedTechs.insert("tax_5".into());
        world.players[0].taxRate = 50;
        // Mil vezes mais trabalhadores do que o limite comporta.
        let source = crate::production::ProductionSource { building: None, resource: ResourceKind::Food, workers: 999, base: 9_999_900, boost: 0, city: None };
        let all: Vec<_> = [ResourceKind::Food, ResourceKind::Wood, ResourceKind::Metal, ResourceKind::Knowledge]
            .map(|resource| crate::production::ProductionSource { resource, ..source.clone() }).into();
        let food = world.production(ME, ResourceKind::Food, &all).unwrap();
        assert_eq!((food.total + food.tax, food.tax), (food.cap + food.beyond, (food.cap + food.beyond) / 2));
        let wealth = world.production(ME, ResourceKind::Wealth, &all).unwrap();
        assert!(wealth.taxIncome > wealth.cap);
        assert_eq!(wealth.total, wealth.cap + wealth.beyond);
    }
}
