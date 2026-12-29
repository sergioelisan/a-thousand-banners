//! Como a IA governa: quando ergue o Parlamento, que lei escolhe de cada par e que alíquota cobra.

use crate::command::{Command, PlayerId};
use crate::data::{LawBonus, ResourceBundle, ResourceKind, TechDef, TechEffect, UnitClass};
use crate::growth;
use crate::laws::PARLIAMENT;
use crate::world::SimWorld;

/// De quanto em quanto tempo ela revê os impostos, em ticks: um múltiplo dos intervalos de decisão de todas as dificuldades.
const REVIEW_TICKS: u64 = 600;
/// De quanto em quanto a alíquota muda, em pontos.
const STEP: i32 = 5;
/// Até quando ela olha para decidir a alíquota, em minutos.
const AHEAD_MINUTES: i32 = 2;
/// Quanto a Riqueza vale para ela, em % dos outros recursos.
const WEALTH_PCT: i64 = 125;

/// Se está na hora de erguer o Parlamento: a segunda cidade, ou a segunda era, vale mais que ele.
pub(crate) fn wantsParliament(world: &SimWorld, pid: PlayerId) -> bool {
    world.buildingCountOfKind(pid, PARLIAMENT) == 0 && (world.cityCount(pid) > 1 || world.player(pid).is_some_and(|p| p.age > 0))
}

/// Se uma pesquisa já entra na conta do que falta comprar: as do Parlamento, só depois de ele existir.
pub(crate) fn budgets(world: &SimWorld, pid: PlayerId, tech: &TechDef) -> bool {
    supports(world, pid, tech) && (tech.building != PARLIAMENT || world.buildingCountOfKind(pid, PARLIAMENT) > 0)
}

/// Quanto uma lei serve à guerra.
fn warfare(l: &LawBonus) -> i32 {
    2 * (l.attackPct + l.hpPct) + l.trainSpeedPct + l.attritionPct / 2
}

/// Se a IA faria esta pesquisa: tudo, menos a lei que ela não quer de cada par. Os povos guerreiros ficam com a que mais
/// ajuda o exército; os outros, com a que mais ajuda a economia. Se uma já foi escolhida, a outra sai da conta.
pub(crate) fn supports(world: &SimWorld, pid: PlayerId, tech: &TechDef) -> bool {
    let Some(other) = tech.excludes.as_ref().and_then(|id| world.data.tech(id)) else { return true };
    let Some(player) = world.player(pid) else { return false };
    if player.researchedTechs.contains(&other.id) || world.isResearching(pid, &other.id) {
        return false;
    }
    let (TechEffect::Law(mine), TechEffect::Law(theirs)) = (&tech.effect, &other.effect) else { return true };
    let isWarlike = player.nation(&world.data).is_some_and(|n| {
        n.militaryTrainSpeedBonusPct > 0 || [UnitClass::Infantry, UnitClass::Cavalry].into_iter().any(|c| n.troopBonus(c).1 > 0)
    });
    // As duas nunca empatam (ver o teste): só uma do par passa por aqui.
    (warfare(mine) > warfare(theirs)) == isWarlike
}

/// A alíquota que mais apressa o que a IA ainda quer comprar, se não for a de agora.
pub(crate) fn tax(world: &SimWorld, pid: PlayerId, goal: usize) -> Option<Command> {
    if (world.tick + u64::from(pid.0) * 7) % REVIEW_TICKS != 0 {
        return None;
    }
    let player = world.player(pid)?;
    if !player.principals.iter().any(|p| p == PARLIAMENT) {
        return None;
    }
    let (most, share) = player.taxPowers(&world.data);
    let now = player.taxPct(&world.data);
    let demand = growth::demand(world, pid, goal);
    // O que cada recurso renderia sem impostos.
    let mut gross = ResourceBundle::ZERO;
    for r in ResourceKind::ALL.into_iter().filter(|r| *r != ResourceKind::Wealth) {
        gross.addOne(r, player.gatherRates.get(r) * 100 / (100 - now));
    }
    let income = |rate: i32| (gross.food + gross.wood + gross.metal + gross.knowledge) * rate * share / 10_000;
    gross.wealth = (player.gatherRates.wealth - income(now)).max(0);
    // Quanto valem os estoques de daqui a pouco: cada recurso vale mais quanto menos houver dele, e o que não tem mais em
    // que gastar, como o Conhecimento depois da última pesquisa, não vale nada.
    let worth = |rate: i32| -> i64 {
        let stocks = ResourceKind::ALL.into_iter().filter(|r| demand.get(*r) > 0).map(|r| {
            let perMin = match r {
                ResourceKind::Wealth => (gross.wealth + income(rate)).min(player.resourceCaps.wealth.max(gross.wealth)),
                _ => gross.get(r) * (100 - rate) / 100,
            };
            let value = (i64::from(player.resources.get(r).max(0) + AHEAD_MINUTES * perMin) * 1_000_000).isqrt();
            // O que os impostos trazem dispensa gente nos mercados.
            if r == ResourceKind::Wealth { value * WEALTH_PCT / 100 } else { value }
        });
        stocks.sum()
    };
    let best = (0..=most / STEP).map(|i| i * STEP).max_by_key(|&rate| (worth(rate), -rate))?;
    // Um passo só não vale a mudança, ou a alíquota ficaria indo e voltando.
    let isWorth = (best - now).abs() > STEP || best == 0 || best == most;
    (isWorth && best != now).then_some(Command::SetTax { owner: pid, rate: best as u8 })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::data::GameData;
    use crate::map::MapGrid;
    use crate::mapgen::MapKind;

    /// Cada povo escolhe exatamente uma lei de cada par.
    #[test]
    fn everyNationPicksOneLawOfEachPair() {
        let data = GameData::loadDefault();
        let mut warlike = 0;
        for nation in &data.nations {
            let world = SimWorld::newMatch(MapGrid::new(64, 64), data.clone(), &nation.id, if nation.id == "roma" { "grecia" } else { "roma" });
            let chosen: Vec<_> = data.techs.iter().filter(|t| t.excludes.is_some() && supports(&world, PlayerId(0), t)).collect();
            assert_eq!(chosen.iter().map(|t| t.age).collect::<Vec<_>>(), [0, 1, 2, 3, 4], "{}", nation.id);
            warlike += usize::from(chosen[0].id == "law_despotism");
        }
        assert!((3..=12).contains(&warlike), "{warlike} povos guerreiros");
    }

    /// A IA ergue o Parlamento, vota leis e muda os impostos conforme precisa.
    #[test]
    fn theAiGoverns() {
        let map = MapGrid::generate(MapKind::Plains, 128, 128, 1);
        let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
        let me = PlayerId(1);
        let mut rates = std::collections::BTreeSet::new();
        while world.tick < 40 * 1200 {
            world.step(&[]);
            // Ninguém cai: a partida acabaria antes de ela governar.
            for b in world.buildings.iter_mut().filter(|b| b.owner != me) {
                b.hp = b.maxHp;
            }
            rates.insert(world.player(me).unwrap().taxPct(&world.data));
        }
        let p = world.player(me).unwrap();
        assert!(p.researchedTechs.iter().any(|id| id.starts_with("law_")), "nenhuma lei");
        assert!(p.researchedTechs.contains("tax_1") && rates.len() > 1, "alíquotas: {rates:?}");
    }
}
