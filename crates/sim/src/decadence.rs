//! A queda da capital: o império que a perde entra em decadência. O governo segue no exílio, com as tropas e as cidades
//! que restam, mas uma a uma elas escolhem um lado: continuam fiéis, viram independentes ou se aliam a quem tomou a
//! capital. Retomá-la a tempo encerra a decadência; se o prazo acaba, as cidades que sobraram ficam independentes e o
//! império cai.
//!
//! Uma cidade independente destas continua em `SimWorld::cities`, com dono `PlayerId::NATIVE`: qualquer exército a
//! conquista, sem Mercador, e enquanto houver uma ninguém venceu a guerra. As de `sites.rs` são outra coisa.

use std::hash::{Hash, Hasher};

use serde::{Deserialize, Serialize};

use crate::TICKS_PER_SECOND;
use crate::combat::{Stance, canCaptureCities};
use crate::command::{BuildingId, CityId, PlayerId, UnitId};
use crate::conquest::away;
use crate::data::UnitClass;
use crate::math::Vec2Fx;
use crate::territory::City;
use crate::world::{Fnv1a, SimWorld, UnitOrder};

/// Quanto dura a decadência para cada cidade que o império tinha ao perder a capital, contando com ela.
pub const DECADENCE_TICKS_PER_CITY: u32 = 2 * 60 * TICKS_PER_SECOND;

/// Chance, em %, de uma cidade continuar fiel, e o que a muda.
const LOYALTY: i32 = 35;
const TEMPLE_LOYALTY: i32 = 15;
const FOREIGN_LOYALTY: i32 = -30;
/// Chance, em %, de quem não continua fiel se aliar ao invasor em vez de ficar independente.
const SWAY: i32 = 40;
/// O que cada soldado por perto soma a uma ou à outra, em %, e até quantos contam.
const SOLDIER_WEIGHT: i32 = 10;
const SOLDIERS: usize = 4;
/// Até onde do centro, em tiles, os soldados pesam na escolha.
const PRESENCE: i32 = 12;

/// O lado que uma cidade escolheu.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Allegiance {
    Loyal,
    Independent,
    Invader,
}

/// Uma cidade que deixou o império na decadência: com quem ela ficou e, se independente, a guarda que levantou.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
struct Breakaway {
    city: CityId,
    side: PlayerId,
    guards: Vec<UnitId>,
}

/// A decadência de um império, da queda da capital até a retomada ou o fim do prazo.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Decadence {
    /// A capital perdida.
    pub capital: CityId,
    /// Quem a tomou por último.
    pub invader: PlayerId,
    pub remaining: u32,
    pub total: u32,
    /// O que cada cidade já escolheu, em ordem.
    pub choices: Vec<(CityId, Allegiance)>,
    /// As que ainda vão escolher, da próxima à última, e de quantos em quantos ticks uma escolhe.
    undecided: Vec<CityId>,
    interval: u32,
    breakaways: Vec<Breakaway>,
}

impl SimWorld {
    /// A capital de um império: a cidade do Palácio pronto; sem ele, a cidade inicial e, se ela não é mais dele, a mais
    /// antiga das que fundou. No exílio não há capital.
    pub fn capitalOf(&self, owner: PlayerId) -> Option<&City> {
        if self.player(owner)?.decadence.is_some() {
            return None;
        }
        let isConquered = |c: &City| self.building(c.buildingId).is_some_and(|b| b.founder.is_some_and(|f| f != owner));
        self.palaceCity(owner).or_else(|| {
            self.cities.iter().filter(|c| c.owner == owner).min_by_key(|c| (!Self::isFoundingCity(c), isConquered(c), c.id))
        })
    }

    /// Se a cidade é a capital perdida de um império que ainda pode retomá-la.
    pub fn isLostCapital(&self, city: CityId) -> bool {
        self.players.iter().any(|p| p.decadence.as_ref().is_some_and(|d| d.capital == city))
    }

    /// Um exército conquistou a cidade.
    pub(crate) fn transferCity(&mut self, id: CityId, by: PlayerId) {
        let Some(loser) = self.city(id).map(|c| c.owner) else { return };
        let isCapital = self.capitalOf(loser).is_some_and(|c| c.id == id);
        let isReturn = self.city(id).is_some_and(|c| self.assimilationFor(c, by) == 0);
        self.handCity(id, by, true);
        if isReturn {
            self.reopenPrincipals(by, &[id]);
        }
        if isCapital {
            self.beginDecadence(loser, id, by);
        }
        // De quem era a capital, se ela já tinha caído antes: ou a retomou, ou agora outro império a tem.
        for i in 0..self.players.len() {
            let owner = self.players[i].id;
            let Some(d) = self.players[i].decadence.as_mut().filter(|d| d.capital == id) else { continue };
            if owner == by {
                self.restore(owner);
            } else {
                d.invader = by;
            }
        }
        self.checkExile(loser);
        self.crownWinner();
    }

    fn beginDecadence(&mut self, owner: PlayerId, capital: CityId, invader: PlayerId) {
        let Some(at) = self.city(capital).map(|c| c.centerTile) else { return };
        // A notícia corre: as mais próximas escolhem antes.
        let mut left: Vec<(i32, CityId)> = self.cities.iter().filter(|c| c.owner == owner).map(|c| (away(c.centerTile, at), c.id)).collect();
        left.sort_unstable();
        // Assim, uma cidade escolhe a cada parcela, e a última parcela é de quem ainda está de pé.
        let total = DECADENCE_TICKS_PER_CITY * (left.len() as u32 + 1);
        let decadence = Decadence {
            capital,
            invader,
            remaining: total,
            total,
            choices: Vec::new(),
            undecided: left.into_iter().map(|c| c.1).collect(),
            interval: DECADENCE_TICKS_PER_CITY,
            breakaways: Vec::new(),
        };
        if let Some(p) = self.playerMut(owner) {
            p.decadence = Some(decadence);
        }
        // O alcance de capital some com ela.
        self.recomputeTerritory();
    }

    pub(crate) fn stepDecadence(&mut self) {
        for i in 0..self.players.len() {
            let owner = self.players[i].id;
            let Some(d) = &mut self.players[i].decadence else { continue };
            d.remaining = d.remaining.saturating_sub(1);
            let isDue = (d.total - d.remaining) % d.interval == 0;
            if d.remaining == 0 {
                self.collapse(owner);
            } else {
                if isDue {
                    self.nextChoice(i);
                }
                self.checkExile(owner);
            }
            self.crownWinner();
        }
    }

    /// A próxima cidade escolhe um lado. As que caíram antes da vez delas ficam de fora.
    fn nextChoice(&mut self, i: usize) {
        let owner = self.players[i].id;
        let Some(d) = &mut self.players[i].decadence else { return };
        let mut undecided = std::mem::take(&mut d.undecided).into_iter();
        let invader = d.invader;
        let next = undecided.find(|&id| self.city(id).is_some_and(|c| c.owner == owner));
        let choice = next.map(|id| (id, self.allegianceOf(id, invader)));
        let breakaway = match choice {
            Some((id, Allegiance::Independent)) => Some(Breakaway { city: id, side: PlayerId::NATIVE, guards: self.breakAway(id) }),
            Some((id, Allegiance::Invader)) => {
                self.handCity(id, invader, false);
                Some(Breakaway { city: id, side: invader, guards: Vec::new() })
            }
            _ => None,
        };
        let Some(d) = &mut self.players[i].decadence else { return };
        d.undecided = undecided.collect();
        d.choices.extend(choice);
        d.breakaways.extend(breakaway);
    }

    fn allegianceOf(&self, id: CityId, invader: PlayerId) -> Allegiance {
        let Some(city) = self.city(id) else { return Allegiance::Loyal };
        let founder = self.building(city.buildingId).and_then(|b| b.founder).unwrap_or(city.owner);
        let soldiers = |side: PlayerId| {
            let near = self.units.iter().filter(|u| {
                u.owner == side && !u.class.isCivilian() && u.class != UnitClass::Supply && away(self.posToTile(u.pos), city.centerTile) <= PRESENCE
            });
            near.take(SOLDIERS).count() as i32 * SOLDIER_WEIGHT
        };
        let hasTemple = self.buildings.iter().any(|b| {
            b.owner == city.owner && b.isActive() && (b.kind == "temple" || self.data.building(&b.kind).is_some_and(|d| d.replaces.as_deref() == Some("temple")))
                && self.nearestCity(b.owner, b.centerTile()).is_some_and(|c| c.id == id)
        });
        let loyalty = LOYALTY + soldiers(city.owner) + if hasTemple { TEMPLE_LOYALTY } else { 0 } + if founder == city.owner { 0 } else { FOREIGN_LOYALTY };
        if self.roll(id, 0) < loyalty {
            return Allegiance::Loyal;
        }
        // Ninguém se alia a um império que também já caiu ou que perdeu a capital tomada.
        let holds = self.players.iter().any(|p| {
            p.id == invader && p.defeatedBy.is_none() && self.cities.iter().any(|c| c.owner == invader && self.isLostCapital(c.id))
        });
        if holds && (founder == invader || self.roll(id, 1) < SWAY + soldiers(invader)) { Allegiance::Invader } else { Allegiance::Independent }
    }

    /// De 0 a 99, igual em todas as máquinas.
    fn roll(&self, city: CityId, what: u8) -> i32 {
        let mut hasher = Fnv1a::default();
        (self.map.seed, self.tick, city, what).hash(&mut hasher);
        // O FNV mistura pouco os últimos bytes.
        let mut value = hasher.finish();
        value = (value ^ (value >> 33)).wrapping_mul(0xff51_afd7_ed55_8ccd);
        ((value ^ (value >> 33)) % 100) as i32
    }

    /// A cidade fica independente e levanta uma guarda, maior nas grandes e nas eras avançadas.
    fn breakAway(&mut self, id: CityId) -> Vec<UnitId> {
        const GUARDS: [&str; 3] = ["infantry", "archer", "infantry"];
        let Some(city) = self.city(id).cloned() else { return Vec::new() };
        // Armada como o império de que ela saiu.
        let from = self.player(city.owner).cloned();
        self.handCity(id, PlayerId::NATIVE, false);
        let (x, y) = city.centerTile;
        let age = from.as_ref().map_or(0, |p| usize::from(p.age));
        (0..4 + 2 * city.size + age).map(|k| {
            let spot = self.openGroundNear(Vec2Fx::tileCenter(x, y + 2) + Vec2Fx::fromInts(k as i32 % 5 - 2, k as i32 / 5));
            let guard = self.spawnUnitInternal(PlayerId::NATIVE, GUARDS[k % GUARDS.len()], spot);
            let stats = from.as_ref().and_then(|p| Some((p.age, p.effectiveUnitStats(&self.data, self.data.unit(GUARDS[k % GUARDS.len()])?, None))));
            if let Some(u) = self.unitMut(guard) {
                u.stance = Stance::Defend;
                if let Some((age, (hp, attack, armor))) = stats {
                    (u.eraTier, u.hp, u.maxHp, u.attack, u.armor) = (age, hp, hp, attack, armor);
                }
            }
            guard
        }).collect()
    }

    /// A capital foi retomada: a decadência acaba, e as cidades que mudaram de lado nela voltam, tanto as independentes,
    /// com a guarda dispensada, quanto as que se aliaram ao invasor. As que alguém conquistou só voltam pela força.
    fn restore(&mut self, owner: PlayerId) {
        let Some(d) = self.playerMut(owner).and_then(|p| p.decadence.take()) else { return };
        let mut home = vec![d.capital];
        let mut allies: Vec<PlayerId> = Vec::new();
        for Breakaway { city, side, guards } in d.breakaways {
            self.units.retain(|u| !guards.contains(&u.id));
            if self.city(city).is_none_or(|c| c.owner != side) {
                continue;
            }
            // O aliado pode ter mudado a própria capital para lá: ele a perde como se ela tivesse caído.
            let isCapital = self.capitalOf(side).is_some_and(|c| c.id == city);
            self.handCity(city, owner, false);
            if isCapital {
                self.beginDecadence(side, city, owner);
            }
            home.push(city);
            allies.push(side);
        }
        self.reopenPrincipals(owner, &home);
        self.refreshAllFog();
        for side in allies {
            self.checkExile(side);
        }
    }

    /// As construções principais que o império ergueu nas cidades que voltaram a ser dele funcionam de novo, sem pagar
    /// outra vez, menos as que ele já refez em outro lugar. Outro Palácio não substitui a capital perdida.
    fn reopenPrincipals(&mut self, owner: PlayerId, home: &[CityId]) {
        let inExile = self.player(owner).is_some_and(|p| p.decadence.is_some());
        let own: Vec<BuildingId> = self.buildings.iter()
            .filter(|b| b.owner == owner && b.disabled && b.founder == Some(owner) && b.isComplete())
            .filter(|b| !inExile || self.data.building(&b.kind).is_none_or(|d| !d.isPalace))
            .filter(|b| self.nearestCity(owner, b.centerTile()).is_some_and(|c| home.contains(&c.id)))
            .map(|b| b.id).collect();
        for id in own {
            let Ok(at) = self.buildings.binary_search_by_key(&id, |b| b.id) else { continue };
            if self.buildingCountOfKind(owner, &self.buildings[at].kind) == 0 {
                self.buildings[at].disabled = false;
                self.replaceCommon(id);
            }
        }
        self.recomputeTerritory();
    }

    /// Sem nenhuma cidade nem tropas que retomem a capital, o exílio acaba antes do prazo.
    fn checkExile(&mut self, owner: PlayerId) {
        if self.player(owner).is_some_and(|p| p.decadence.is_some()) && self.isStranded(owner) {
            self.collapse(owner);
        }
    }

    fn isStranded(&self, owner: PlayerId) -> bool {
        self.cityCount(owner) == 0 && !self.units.iter().any(|u| u.owner == owner && u.hp > 0 && canCaptureCities(u.class))
    }

    /// O império cai: as cidades que ainda tinha ficam independentes, com as tropas que as ocupam, e o resto dele some do
    /// mapa, para ninguém perder tempo caçando sobras.
    fn collapse(&mut self, fallen: PlayerId) {
        let left: Vec<CityId> = self.cities.iter().filter(|c| c.owner == fallen).map(|c| c.id).collect();
        for &id in &left {
            self.breakAway(id);
        }
        self.leaveGarrisons(fallen, &left);
        if let Some(p) = self.playerMut(fallen) {
            let by = p.decadence.take().map(|d| d.invader);
            p.defeatedBy = by;
        }
        self.units.retain(|u| u.owner != fallen);
        let ruins: Vec<BuildingId> = self.buildings.iter().filter(|b| b.owner == fallen).map(|b| b.id).collect();
        self.removeBuildings(&ruins);
        self.freeCitiesOf(fallen);
        self.refreshAllFog();
    }

    /// As tropas de um império que caiu passam para a cidade que ocupam, a até `PRESENCE` tiles do centro, e a defendem
    /// como a guarda dela.
    fn leaveGarrisons(&mut self, fallen: PlayerId, towns: &[CityId]) {
        let centers: Vec<(u32, u32)> = towns.iter().filter_map(|&id| self.city(id)).map(|c| c.centerTile).collect();
        for i in 0..self.units.len() {
            let u = &self.units[i];
            let at = self.posToTile(u.pos);
            if u.owner != fallen || u.class.isCivilian() || self.isAfloat(u) || centers.iter().all(|&c| away(c, at) > PRESENCE) {
                continue;
            }
            let u = &mut self.units[i];
            (u.owner, u.stance, u.order) = (PlayerId::NATIVE, Stance::Defend, UnitOrder::Idle);
            (u.target, u.waypoint, u.heading, u.post, u.commander) = (None, None, None, None, None);
            (u.exploring, u.raiding, u.waypointQueued, u.pace) = (false, false, false, 0);
            u.tasks.clear();
        }
    }

    /// Vence o último império de pé, quando não resta cidade fora dele. Sozinho, ele não cai mais por decadência.
    fn crownWinner(&mut self) {
        let mut alive = self.players.iter().filter(|p| p.defeatedBy.is_none()).map(|p| p.id);
        let (Some(last), None) = (alive.next(), alive.next()) else { return };
        if self.winner.is_some() || self.players.len() < 2 {
            return;
        }
        if let Some(p) = self.playerMut(last) {
            p.decadence = None;
        }
        if self.cities.iter().all(|c| c.owner == last) || self.isStranded(last) {
            self.winner = Some(last);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::command::Command;
    use crate::data::GameData;
    use crate::map::MapGrid;
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);

    /// Um campo plano, sem tropas, em que o rival, passivo, tem a capital e mais `towns` cidades.
    fn empire(towns: u32) -> SimWorld {
        let mut world = SimWorld::newMatch(MapGrid::new(192, 192), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        for i in 0..towns {
            found(&mut world, FOE, (20 + 24 * (i % 6), 90 + 24 * (i / 6)));
        }
        world.recomputeTerritory();
        world
    }

    fn found(world: &mut SimWorld, owner: PlayerId, tile: (u32, u32)) -> CityId {
        world.spawnCompletedBuilding(owner, "city_center", tile, None).unwrap();
        world.cities.last().unwrap().id
    }

    fn capital(owner: PlayerId) -> CityId {
        CityId(u32::from(owner.0))
    }

    fn wait(world: &mut SimWorld, ticks: u32) {
        (0..ticks).for_each(|_| world.step(&[]));
    }

    fn state(world: &SimWorld, owner: PlayerId) -> &Decadence {
        world.player(owner).unwrap().decadence.as_ref().unwrap()
    }

    #[test]
    fn losingAnotherCityIsNotTheFallOfTheEmpire() {
        let mut world = empire(3);
        world.transferCity(CityId(2), ME);
        assert!(world.player(FOE).unwrap().decadence.is_none());
        world.transferCity(capital(FOE), ME);
        let d = state(&world, FOE);
        assert_eq!((d.capital, d.invader, d.remaining, d.total), (capital(FOE), ME, 3 * DECADENCE_TICKS_PER_CITY, 3 * DECADENCE_TICKS_PER_CITY), "a capital e as duas que restavam");
        assert!(world.capitalOf(FOE).is_none() && world.isLostCapital(capital(FOE)));
        assert!(!world.canDemolish(ME, world.city(capital(FOE)).unwrap().buildingId), "o rival ainda pode retomá-la");
        assert_eq!(world.winner, None);
    }

    /// Uma a uma, todas as cidades escolhem um lado antes do fim, e as três escolhas acontecem.
    #[test]
    fn citiesChooseSidesOneByOne() {
        let mut world = empire(18);
        world.transferCity(capital(FOE), ME);
        let mut seen = 0;
        while world.player(FOE).unwrap().decadence.as_ref().is_some_and(|d| d.remaining > 1) {
            world.step(&[]);
            let now = state(&world, FOE).choices.len();
            assert!(now - seen <= 1, "duas de uma vez");
            seen = now;
        }
        let choices = state(&world, FOE).choices.clone();
        assert_eq!(choices.len(), 18);
        for (side, owner) in [(Allegiance::Loyal, FOE), (Allegiance::Independent, PlayerId::NATIVE), (Allegiance::Invader, ME)] {
            let mut took = choices.iter().filter(|c| c.1 == side).peekable();
            assert!(took.peek().is_some(), "nenhuma: {side:?}");
            assert!(took.all(|c| world.city(c.0).unwrap().owner == owner), "{side:?}");
        }
        assert!(world.units.iter().any(|u| u.owner == PlayerId::NATIVE), "as independentes têm guarda");

        // Acabado o prazo, as fiéis também se separam, e só quem conquista todas vence.
        wait(&mut world, 1);
        let fallen = world.player(FOE).unwrap();
        assert_eq!((fallen.defeatedBy, fallen.decadence.is_none()), (Some(ME), true));
        assert_eq!(world.cityCount(FOE), 0);
        assert!(!world.units.iter().any(|u| u.owner == FOE) && !world.buildings.iter().any(|b| b.owner == FOE));
        let free: Vec<CityId> = world.cities.iter().filter(|c| c.owner == PlayerId::NATIVE).map(|c| c.id).collect();
        assert_eq!(free.len(), choices.iter().filter(|c| c.1 != Allegiance::Invader).count());
        for id in free {
            assert_eq!(world.winner, None);
            world.transferCity(id, ME);
        }
        assert_eq!(world.winner, Some(ME));
    }

    #[test]
    fn retakingTheCapitalBringsTheOtherCitiesBack() {
        let mut world = empire(18);
        let palace = {
            let (x, y) = world.city(capital(FOE)).unwrap().centerTile;
            world.spawnCompletedBuilding(FOE, "palace", (x + 4, y + 4), None).unwrap()
        };
        world.transferCity(capital(FOE), ME);
        assert!(world.building(palace).unwrap().disabled);
        let total = state(&world, FOE).total;
        wait(&mut world, total / 2);
        let choices = state(&world, FOE).choices.clone();
        let count = |side| choices.iter().filter(|c| c.1 == side).count();
        assert!(count(Allegiance::Independent) > 0 && count(Allegiance::Invader) > 0, "{choices:?}");
        // Uma cidade que um exército conquistou depois não volta sozinha.
        let taken = choices.iter().find(|c| c.1 == Allegiance::Independent).unwrap().0;
        world.transferCity(taken, ME);
        // Um save no meio da decadência continua igual.
        let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        for w in [&mut world, &mut loaded] {
            w.transferCity(capital(FOE), FOE);
            assert!(w.player(FOE).unwrap().decadence.is_none());
            assert_eq!((w.cityCount(FOE), w.city(taken).unwrap().owner), (18, ME), "voltam as independentes e as aliadas");
            assert!(!w.units.iter().any(|u| u.owner == PlayerId::NATIVE), "a guarda volta para casa");
            assert_eq!(w.capitalOf(FOE).unwrap().id, capital(FOE));
            assert!(!w.building(palace).unwrap().disabled, "o Palácio volta a funcionar de graça");
            wait(w, total);
            assert_eq!(w.player(FOE).unwrap().defeatedBy, None);
        }
        assert_eq!(world.checksum(), loaded.checksum());
    }

    /// No fim do prazo, quem ocupa uma cidade fica com ela e a defende; as outras tropas e os cidadãos somem.
    #[test]
    fn troopsInsideACityStayWithItWhenTheEmpireFalls() {
        let mut world = empire(1);
        world.transferCity(capital(FOE), ME);
        let total = state(&world, FOE).total;
        world.playerMut(FOE).unwrap().decadence.as_mut().unwrap().undecided.clear();
        wait(&mut world, total - 1);
        let (x, y) = world.city(CityId(2)).unwrap().centerTile;
        let spot = |dx: u32| Vec2Fx::tileCenter(x + dx, y + 4);
        let kept = ["infantry", "siege", "general"].map(|kind| world.spawnUnitInternal(FOE, kind, spot(3)));
        let gone = [world.spawnUnitInternal(FOE, "infantry", spot(40)), world.spawnUnitInternal(FOE, "citizen", spot(3))];
        world.step(&[Command::MoveUnits { owner: FOE, units: kept.to_vec(), target: spot(8), formation: crate::data::FormationKind::Box, facing: None }]);
        assert_eq!(world.player(FOE).unwrap().defeatedBy, Some(ME));
        assert!(gone.iter().all(|&id| world.unit(id).is_none()));
        for id in kept {
            let u = world.unit(id).unwrap();
            assert_eq!((u.owner, u.stance, &u.order), (PlayerId::NATIVE, Stance::Defend, &UnitOrder::Idle));
        }
        // Defendem a cidade de quem chega.
        let intruder = world.spawnUnitInternal(ME, "infantry", spot(5));
        wait(&mut world, 300);
        assert!(world.unit(intruder).is_none());
        assert_eq!(world.city(CityId(2)).unwrap().owner, PlayerId::NATIVE);
    }

    /// O invasor que mudou a capital para uma cidade aliada a perde na retomada, e entra ele em decadência.
    #[test]
    fn anAllyThatBecameTheInvadersCapitalAlsoReturns() {
        let mut world = empire(18);
        world.transferCity(capital(FOE), ME);
        let ally = loop {
            world.step(&[]);
            if let Some(c) = state(&world, FOE).choices.iter().find(|c| c.1 == Allegiance::Invader) {
                break c.0;
            }
        };
        let (x, y) = world.city(ally).unwrap().centerTile;
        world.spawnCompletedBuilding(ME, "palace", (x + 4, y + 4), None).unwrap();
        assert_eq!(world.capitalOf(ME).unwrap().id, ally);
        world.transferCity(capital(FOE), FOE);
        assert_eq!(world.city(ally).unwrap().owner, FOE);
        assert!(world.player(FOE).unwrap().decadence.is_none());
        assert_eq!((state(&world, ME).capital, state(&world, ME).invader), (ally, FOE));
    }

    /// Tropas dentro da cidade seguram quase sempre a fidelidade; as conquistadas do invasor voltam para ele.
    #[test]
    fn garrisonsAndOriginWeighOnTheChoice() {
        let mut world = empire(12);
        let towns: Vec<City> = world.cities.iter().filter(|c| c.id.0 > 1).cloned().collect();
        let loyal = |w: &SimWorld| towns.iter().filter(|c| w.allegianceOf(c.id, ME) == Allegiance::Loyal).count();
        world.transferCity(capital(FOE), ME);
        let alone: usize = (0..40).map(|t| { world.tick = t; loyal(&world) }).sum();
        for c in &towns {
            for i in 0..4 {
                world.spawnUnitInternal(FOE, "infantry", Vec2Fx::tileCenter(c.centerTile.0 + i, c.centerTile.1 + 4));
            }
        }
        let held: usize = (0..40).map(|t| { world.tick = t; loyal(&world) }).sum();
        assert!((25..45).contains(&(alone * 100 / 480)) && (65..85).contains(&(held * 100 / 480)), "{alone} e {held} de 480");

        world.units.clear();
        let i = world.buildings.iter().position(|b| b.id == towns[0].buildingId).unwrap();
        world.buildings[i].founder = Some(ME);
        assert!((0..200).all(|t| { world.tick = t; world.allegianceOf(towns[0].id, ME) != Allegiance::Independent }));
    }

    /// Com um terceiro império, quem toma a capital depois passa a ser o invasor, e o prazo não recomeça.
    #[test]
    fn aThirdEmpireInheritsTheInvasion() {
        let mut world = SimWorld::newMatchAmong(
            MapGrid::new(192, 192), GameData::loadDefault(), &["roma", "grecia", "egito"], &[(40, 40), (150, 40), (96, 150)], AiDifficulty::Passive,
        );
        world.units.clear();
        found(&mut world, FOE, (150, 90));
        world.transferCity(capital(FOE), ME);
        wait(&mut world, 1000);
        world.transferCity(capital(FOE), PlayerId(2));
        let d = state(&world, FOE);
        assert_eq!((d.invader, d.remaining), (PlayerId(2), 2 * DECADENCE_TICKS_PER_CITY - 1000));
        let left = d.remaining;
        wait(&mut world, left);
        assert_eq!(world.player(FOE).unwrap().defeatedBy, Some(PlayerId(2)));
        assert_eq!(world.winner, None);
        // O invasor também cai: o que tinha fica independente, e o que sobra em pé ainda precisa de tudo.
        world.spawnUnitInternal(PlayerId(2), "infantry", Vec2Fx::tileCenter(96, 80));
        world.transferCity(capital(PlayerId(2)), ME);
        assert!(world.player(PlayerId(2)).unwrap().decadence.is_some());
        let total = state(&world, PlayerId(2)).total;
        wait(&mut world, total);
        assert_eq!(world.city(capital(FOE)).unwrap().owner, PlayerId::NATIVE);
        assert_eq!(world.winner, None);
    }

    /// Só com o exército, o governo ainda pode voltar; sem ele, acabou.
    #[test]
    fn anArmyWithoutCitiesIsStillAnExile() {
        let mut world = empire(0);
        world.spawnUnitInternal(FOE, "infantry", Vec2Fx::tileCenter(96, 96));
        world.transferCity(capital(FOE), ME);
        wait(&mut world, 10);
        assert!(world.player(FOE).unwrap().decadence.is_some() && world.winner.is_none());
        world.units.retain(|u| u.owner != FOE || u.class.isCivilian());
        world.step(&[]);
        assert_eq!((world.player(FOE).unwrap().defeatedBy, world.winner), (Some(ME), Some(ME)));
    }

    /// Uma cidade que se separou é tomada só por soldados, sem Mercador.
    #[test]
    fn soldiersConquerABreakawayCity() {
        let mut world = empire(2);
        world.breakAway(CityId(2));
        let town = world.city(CityId(2)).unwrap().clone();
        assert!(world.territory.ownerAtTile(town.centerTile.0, town.centerTile.1).is_none());
        let caravan = world.spawnUnitInternal(ME, "citizen", Vec2Fx::tileCenter(town.centerTile.0 + 5, town.centerTile.1));
        wait(&mut world, 200);
        assert!(world.unit(caravan).is_some_and(|u| u.hp == u.maxHp), "deixa passar quem não é de guerra");
        let units: Vec<UnitId> = (0..24).map(|i| {
            world.spawnUnitInternal(ME, if i % 8 == 0 { "siege" } else { "infantry" }, Vec2Fx::tileCenter(town.centerTile.0 + 8 + i % 4, town.centerTile.1 + i / 4))
        }).collect();
        world.step(&[Command::AttackBuilding { owner: ME, units, target: town.buildingId }]);
        for _ in 0..3000 {
            world.step(&[]);
            if world.city(CityId(2)).unwrap().owner == ME {
                return;
            }
        }
        panic!("a cidade resistiu");
    }

    /// A IA que perde a capital junta o exército e a retoma.
    #[test]
    fn theAiRetakesItsCapital() {
        for diff in [AiDifficulty::Easy, AiDifficulty::Normal, AiDifficulty::Hard] {
            let mut world = empire(2);
            world.playerMut(FOE).unwrap().aiDifficulty = Some(diff);
            world.tick = 40_000;
            let (x, y) = world.city(CityId(2)).unwrap().centerTile;
            for i in 0..16u32 {
                let kind = ["infantry", "archer", "cavalry", "siege"][i as usize % 4];
                world.spawnUnitInternal(FOE, kind, Vec2Fx::tileCenter(x + 3 + i % 4, y + 3 + i / 4));
            }
            world.transferCity(capital(FOE), ME);
            while world.player(FOE).unwrap().decadence.is_some() {
                world.step(&[]);
            }
            assert_eq!(world.player(FOE).unwrap().defeatedBy, None, "{diff:?}: não retomou a capital");
        }
    }
}
