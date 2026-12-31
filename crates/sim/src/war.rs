//! Como a IA luta: responde a quem a ataca no meio do caminho, defende as cidades com o bastante para vencer, leva a
//! ofensiva até o fim ou recua quando ela está perdida. Nada fica guardado: cada decisão olha só o que está no mapa.

use crate::command::{CityId, Command, PlayerId, UnitId};
use crate::combat::{canCaptureCities, counterMultiplierPct};
use crate::conquest::away;
use crate::data::{FormationKind, MovementDomain, UnitClass};
use crate::math::{Fx, Vec2Fx};
use crate::territory::City;
use crate::world::{Building, SimWorld, Unit, UnitOrder};

type Tile = (u32, u32);

/// De quão perto um soldado inimigo já é um combate, em tiles: o raio em que as tropas lutam sozinhas.
const CONTACT: i32 = 7;
/// O que conta como um mesmo grupo, e como a defesa de uma cidade.
const GROUP: i32 = 12;
/// Com menos que esta parte da força dos defensores, em %, a ofensiva recua.
const RETREAT: i64 = 45;
/// A que distância das cidades e das carruagens de comércio um inimigo já é um invasor.
const DOORSTEP: i32 = 9;

/// Força de um grupo: a vida e o dano por segundo somados. Dobrar o grupo quadruplica a força, como numa luta de fato.
#[derive(Clone, Copy, Default)]
struct Force {
    hp: i64,
    damage: i64,
}

impl Force {
    fn add(&mut self, u: &Unit) {
        self.hp += i64::from(u.hp);
        self.damage += i64::from(u.attack) * 100 / i64::from(u.attackCooldownMax.max(1));
    }

    fn of<'a>(units: impl IntoIterator<Item = &'a Unit>) -> Self {
        let mut force = Self::default();
        units.into_iter().for_each(|u| force.add(u));
        force
    }

    /// Se tem ao menos `pct`% da força do outro.
    fn matches(self, other: Self, pct: i64) -> bool {
        self.hp * self.damage * 100 >= other.hp * other.damage * pct
    }
}

pub(crate) fn isSoldier(u: &Unit) -> bool {
    !u.class.isCivilian() && u.class != UnitClass::Supply && u.hp > 0
}

/// O que a IA vê da guerra nesta decisão.
pub(crate) struct Front<'a> {
    world: &'a SimWorld,
    pid: PlayerId,
    /// Os próprios soldados.
    ours: Vec<(&'a Unit, Tile)>,
    /// Os soldados rivais que podem lutar agora; quem está a bordo só conta depois de desembarcar.
    foes: Vec<(&'a Unit, Tile)>,
}

impl<'a> Front<'a> {
    pub(crate) fn new(world: &'a SimWorld, pid: PlayerId) -> Self {
        let (mut ours, mut foes) = (Vec::new(), Vec::new());
        for u in world.units.iter().filter(|u| isSoldier(u) && u.owner != PlayerId::NATIVE && !world.isAfloat(u)) {
            if u.owner == pid { &mut ours } else { &mut foes }.push((u, world.posToTile(u.pos)));
        }
        // A guarda das cidades que se separaram de um império luta por elas; a das outras é com o Mercador.
        let free: Vec<Tile> = world.cities.iter().filter(|c| c.owner == PlayerId::NATIVE).map(|c| c.centerTile).collect();
        if !free.is_empty() {
            let guards = world.units.iter().filter(|u| isSoldier(u) && u.owner == PlayerId::NATIVE).map(|u| (u, world.posToTile(u.pos)));
            foes.extend(guards.filter(|(_, at)| free.iter().any(|c| away(*c, *at) <= GROUP)));
        }
        Self { world, pid, ours, foes }
    }

    fn isHome(&self, (x, y): Tile) -> bool {
        self.world.territory.ownerAtTile(x, y) == Some(self.pid)
    }

    /// O melhor alvo ao alcance de uma tropa: o mais próximo, com preferência pelo que ela vence com facilidade.
    fn rival(&self, u: &Unit, at: Tile) -> Option<UnitId> {
        let radius = CONTACT.max(u.range.to_num::<i32>());
        self.foes
            .iter()
            .filter(|(foe, t)| away(*t, at) <= radius && canFight(u, foe))
            .min_by_key(|(foe, _)| {
                let far = (u.pos.distance(foe.pos) * Fx::from_num(100)).to_num::<i32>();
                ((far + 200) * 100 / counterMultiplierPct(u.class, foe.class), foe.id)
            })
            .map(|(foe, _)| foe.id)
    }

    /// Quem marcha, cerca uma construção ou caça um civil e tem soldados inimigos em cima vira-se contra eles.
    pub(crate) fn respond(&self) -> Vec<Command> {
        let mut orders: Vec<(UnitId, Vec<UnitId>)> = Vec::new();
        for &(u, at) in &self.ours {
            let distracted = match &u.order {
                // As máquinas que já alcançam a cidade continuam: é para protegê-las que os outros lutam.
                UnitOrder::AttackBuilding(id) => {
                    !u.isRaiding() && !(u.class == UnitClass::Siege && self.world.building(*id).is_some_and(|b| b.edgeDistance(u.pos) <= u.range))
                }
                UnitOrder::AttackUnit(id) => self.world.unit(*id).is_some_and(|t| !isSoldier(t) || u.pos.distance(t.pos) > Fx::from_num(CONTACT).max(u.range) + Fx::ONE),
                // Quem recua não para, a não ser já em casa.
                UnitOrder::Move { target } => !self.isHome(self.world.posToTile(*target)) || self.isHome(at),
                _ => false,
            };
            if !distracted {
                continue;
            }
            let Some(target) = self.rival(u, at) else { continue };
            match orders.iter_mut().find(|o| o.0 == target) {
                Some(order) => order.1.push(u.id),
                None => orders.push((target, vec![u.id])),
            }
        }
        orders.into_iter().map(|(target, units)| Command::AttackUnit { owner: self.pid, units, target }).collect()
    }

    /// Os inimigos dentro do império ou à porta dele, por grupos, do mais forte ao mais fraco.
    fn invasions(&self) -> Vec<Vec<(&'a Unit, Tile)>> {
        let doors: Vec<Tile> = self.world.cities.iter().filter(|c| c.owner == self.pid).map(|c| c.centerTile)
            .chain(self.world.units.iter().filter(|u| u.owner == self.pid && u.class == UnitClass::Trade).map(|u| self.world.posToTile(u.pos)))
            .collect();
        let mut groups: Vec<Vec<(&Unit, Tile)>> = Vec::new();
        // Uma guarda não sai do lugar: não invade ninguém.
        for &(foe, at) in self.foes.iter().filter(|(foe, _)| foe.owner != PlayerId::NATIVE).filter(|(_, at)| self.isHome(*at) || doors.iter().any(|&d| away(d, *at) <= DOORSTEP)) {
            match groups.iter_mut().find(|g| g[0].0.domain == foe.domain && away(g[0].1, at) <= GROUP) {
                Some(group) => group.push((foe, at)),
                None => groups.push(vec![(foe, at)]),
            }
        }
        // A capital primeiro: perdê-la custa o império.
        let capital = self.world.capitalOf(self.pid).map(|c| c.centerTile);
        groups.sort_by_key(|g| (!capital.is_some_and(|c| away(c, g[0].1) <= 2 * GROUP), std::cmp::Reverse(g.len()), g[0].0.id));
        groups
    }

    /// Se há soldados inimigos no império, e quantos.
    pub(crate) fn threat(&self) -> usize {
        self.invasions().iter().map(Vec::len).sum()
    }

    /// Manda contra cada invasão o bastante para vencê-la: primeiro as tropas livres e, se não bastarem, as que
    /// marcham para longe. Quem não basta espera junto à cidade, que também atira. As que saem somem de `free`.
    /// A guarnição da capital, `keepers`, só entra na defesa dela.
    pub(crate) fn defend(&self, free: &mut Vec<UnitId>, keepers: &[UnitId], reach: i32) -> Vec<Command> {
        let mut out = Vec::new();
        let mut keepers = keepers.to_vec();
        let capital = self.world.capitalOf(self.pid).map(|c| c.centerTile);
        for group in self.invasions() {
            let (lead, at) = group[0];
            if capital.is_some_and(|c| away(c, at) <= GROUP + CONTACT) {
                free.append(&mut keepers);
            }
            let danger = Force::of(group.iter().map(|g| g.0));
            // Quem já luta ali conta.
            let mut force = Force::of(self.ours.iter().filter(|(u, t)| away(*t, at) <= GROUP && !free.contains(&u.id)).map(|o| o.0));
            let mut helpers: Vec<(bool, i32, &Unit)> = self
                .ours
                .iter()
                .filter(|(u, t)| canFight(u, lead) && away(*t, at) <= reach && self.world.canReach(self.pid, *t, at))
                .filter(|(u, _)| free.contains(&u.id) || matches!(u.order, UnitOrder::AttackBuilding(_) | UnitOrder::Move { .. }))
                .map(|(u, t)| (!free.contains(&u.id), away(*t, at), *u))
                .collect();
            helpers.sort_by_key(|&(busy, far, u)| (busy, far, u.id));
            let mut sent: Vec<&Unit> = Vec::new();
            for (busy, far, u) in helpers {
                if force.matches(danger, 220) {
                    break;
                }
                // Quem já está às portas do inimigo não volta.
                if busy && far > GROUP && !self.isWorthRecalling(u) {
                    continue;
                }
                force.add(u);
                sent.push(u);
            }
            if sent.is_empty() {
                continue;
            }
            let units: Vec<UnitId> = sent.iter().map(|u| u.id).collect();
            free.retain(|id| !units.contains(id));
            let shelter = self.world.nearestCity(self.pid, at).map(|c| c.centerTile);
            let outmatched = !force.matches(danger, 45) && shelter.is_some_and(|s| away(s, at) > GROUP);
            if let Some((x, y)) = shelter.filter(|_| outmatched) {
                let units: Vec<UnitId> = sent.iter().filter(|u| away(self.world.posToTile(u.pos), (x, y)) > 5).map(|u| u.id).collect();
                if !units.is_empty() {
                    out.push(Command::MoveUnits { owner: self.pid, units, target: Vec2Fx::tileCenter(x + 3, y + 3), formation: FormationKind::Box, facing: None });
                }
                continue;
            }
            // Cada uma contra o invasor mais próximo dela.
            let mut orders: Vec<(UnitId, Vec<UnitId>)> = Vec::new();
            for u in sent {
                let from = self.world.posToTile(u.pos);
                let Some(target) = group.iter().min_by_key(|(foe, t)| (away(*t, from), foe.id)).map(|g| g.0.id) else { continue };
                match orders.iter_mut().find(|o| o.0 == target) {
                    Some(order) => order.1.push(u.id),
                    None => orders.push((target, vec![u.id])),
                }
            }
            out.extend(orders.into_iter().map(|(target, units)| Command::AttackUnit { owner: self.pid, units, target }));
        }
        out.extend(self.police(free));
        out
    }

    /// As tropas que guardam a capital: as livres mais próximas dela, contando as que já foram chamadas. O General e as
    /// máquinas vão com o exército.
    pub(crate) fn keepers(&self, count: usize) -> Vec<UnitId> {
        let Some(home) = self.world.capitalOf(self.pid).map(|c| c.centerTile) else { return Vec::new() };
        // Quem já volta para ela vale como se estivesse lá: senão, a cada decisão outros seriam chamados no lugar.
        let place = |u: &Unit, at: Tile| match u.order {
            UnitOrder::Move { target } => Some(away(self.world.posToTile(target), home)).filter(|&far| far <= GROUP),
            _ => u.isAvailable().then(|| away(at, home)),
        };
        let mut near: Vec<(i32, UnitId)> = self.ours.iter()
            .filter(|(u, at)| canCaptureCities(u.class) && self.world.data.unit(&u.kind).is_none_or(|d| d.command.is_none()) && self.world.canReach(self.pid, *at, home))
            .filter_map(|(u, at)| Some((place(u, *at)?, u.id))).collect();
        near.sort_unstable();
        near.into_iter().take(count).map(|n| n.1).collect()
    }

    /// Chama para perto da capital quem a guarda e está longe dela.
    pub(crate) fn garrison(&self, keepers: &[UnitId]) -> Option<Command> {
        let home = self.world.capitalOf(self.pid)?.centerTile;
        let units: Vec<UnitId> = self.ours.iter().filter(|(u, at)| keepers.contains(&u.id) && u.isAvailable() && away(*at, home) > GROUP).map(|(u, _)| u.id).collect();
        if units.is_empty() {
            return None;
        }
        // Fora das ruas e estradas: paradas nelas, as tropas prenderiam as carruagens de comércio.
        let paved: Vec<Tile> = self.world.streets.iter().flat_map(|s| s.tiles.iter().copied())
            .chain(self.world.roads.iter().flat_map(|r| r.tiles.iter().map(|t| t.at))).filter(|t| away(*t, home) <= GROUP).collect();
        let isOpen = |t: &Tile| self.world.isTileWalkable(t.0, t.1) && self.world.buildingAtTile(t.0, t.1).is_none() && paved.iter().all(|p| away(*p, *t) > 2);
        let (x, y) = (4..=9i32).flat_map(|r| (-r..=r).flat_map(move |i| [(i, r), (r, i), (i, -r), (-r, i)]))
            .map(|(dx, dy)| (home.0.saturating_add_signed(dx), home.1.saturating_add_signed(dy)))
            .find(|t| self.world.map.sameLand(*t, home) && isOpen(t)).unwrap_or((home.0 + 3, home.1 + 3));
        Some(Command::MoveUnits { owner: self.pid, units, target: Vec2Fx::tileCenter(x, y), formation: FormationKind::Box, facing: None })
    }

    /// Se vale a pena chamar de volta uma tropa em marcha: não, se ela já chegou à cidade que vai tomar.
    fn isWorthRecalling(&self, u: &Unit) -> bool {
        let UnitOrder::AttackBuilding(id) = u.order else { return true };
        self.world.building(id).is_none_or(|b| away(b.centerTile(), self.world.posToTile(u.pos)) > 2 * GROUP)
    }

    /// Civis rivais dentro do império são caso para duas tropas de perto, e não para o exército.
    fn police(&self, free: &mut Vec<UnitId>) -> Vec<Command> {
        const BEAT: i32 = 25;
        let mut out = Vec::new();
        let strangers = self.world.units.iter().filter(|u| {
            u.owner != self.pid && u.owner != PlayerId::NATIVE && !isSoldier(u) && !self.world.isAfloat(u) && self.isHome(self.world.posToTile(u.pos))
        });
        for stranger in strangers.take(3) {
            if self.ours.iter().any(|(u, _)| u.order == UnitOrder::AttackUnit(stranger.id)) {
                continue;
            }
            let at = self.world.posToTile(stranger.pos);
            let mut near: Vec<(i32, UnitId)> = self.ours.iter().filter(|(u, _)| free.contains(&u.id) && canFight(u, stranger))
                .map(|(u, t)| (away(*t, at), u.id)).filter(|n| n.0 <= BEAT).collect();
            near.sort_unstable();
            let units: Vec<UnitId> = near.into_iter().take(2).map(|n| n.1).collect();
            if !units.is_empty() {
                free.retain(|id| !units.contains(id));
                out.push(Command::AttackUnit { owner: self.pid, units, target: stranger.id });
            }
        }
        out
    }

    /// As tropas que estão num lugar ou a caminho dele.
    pub(crate) fn around(&self, place: Vec2Fx) -> Vec<UnitId> {
        let near = |p: Vec2Fx| p.distance(place) <= Fx::from_num(GROUP);
        let goes = |u: &Unit| match &u.order {
            UnitOrder::Move { target } => near(*target),
            UnitOrder::AttackUnit(id) => self.world.unit(*id).is_some_and(|t| near(t.pos)),
            _ => false,
        };
        self.ours.iter().filter(|(u, _)| near(u.pos) || goes(u)).map(|(u, _)| u.id).collect()
    }

    fn nearestRival(&self, at: Tile) -> Option<CityId> {
        self.world.cities.iter().filter(|c| c.owner != self.pid).min_by_key(|c| (away(c.centerTile, at), c.id)).map(|c| c.id)
    }

    /// O que está à espera junto a uma cidade rival depois de uma luta: retoma o cerco ou, se perdeu a maior parte,
    /// volta para casa. As que recebem ordem somem de `free`.
    pub(crate) fn pressOn(&self, free: &mut Vec<UnitId>) -> Vec<Command> {
        const FIELD: i32 = 26;
        let mut out = Vec::new();
        for city in self.world.cities.iter().filter(|c| c.owner != self.pid) {
            let field: Vec<&(&Unit, Tile)> = self.ours.iter()
                .filter(|(u, t)| free.contains(&u.id) && !self.isHome(*t) && away(*t, city.centerTile) <= FIELD && self.nearestRival(*t) == Some(city.id))
                .collect();
            if field.is_empty() {
                continue;
            }
            let all = Force::of(self.ours.iter().filter(|(_, t)| !self.isHome(*t) && away(*t, city.centerTile) <= FIELD).map(|o| o.0));
            let units: Vec<UnitId> = field.iter().map(|(u, _)| u.id).collect();
            free.retain(|id| !units.contains(id));
            out.extend(if self.isWinnable(city, all, RETREAT) { self.storm(city, units) } else { self.goHome(units) });
        }
        out
    }

    /// Manda à capital perdida as tropas livres e as que cercavam outras cidades, se bastarem ou se for `desperate`. As
    /// que já lutam ficam na luta. As que recebem ordem somem de `free`.
    pub(crate) fn retake(&self, capital: &City, desperate: bool, free: &mut Vec<UnitId>) -> Vec<Command> {
        let troops: Vec<&Unit> = self.ours.iter().map(|o| o.0).filter(|u| match u.order {
            UnitOrder::AttackBuilding(id) => id != capital.buildingId,
            _ => u.isAvailable(),
        }).filter(|u| u.domain != MovementDomain::Land || self.world.canReach(self.pid, self.world.posToTile(u.pos), capital.centerTile)).collect();
        // Quem já está a caminho conta.
        let going = self.ours.iter().map(|o| o.0).filter(|u| u.order == UnitOrder::AttackBuilding(capital.buildingId));
        if troops.is_empty() || !desperate && !self.isWinnable(capital, Force::of(troops.iter().copied().chain(going)), 110) {
            return Vec::new();
        }
        let units: Vec<UnitId> = troops.iter().map(|u| u.id).collect();
        free.retain(|id| !units.contains(id));
        let command = Command::AssignCommand { owner: self.pid, units: units.clone() };
        [Some(command), self.storm(capital, units)].into_iter().flatten().collect()
    }

    /// Se uma força vence quem defende a cidade, com `pct`% de folga.
    fn isWinnable(&self, city: &City, force: Force, pct: i64) -> bool {
        let mut guards = Force::of(self.foes.iter().filter(|(u, t)| u.owner == city.owner && away(*t, city.centerTile) <= 16).map(|f| f.0));
        for b in self.world.buildings.iter().filter(|b| b.owner == city.owner && b.isActive() && away(b.centerTile(), city.centerTile) <= GROUP) {
            let Some(def) = self.world.data.building(&b.kind).filter(|d| d.attack > 0) else { continue };
            guards.damage += i64::from(def.attack) * 100 / i64::from(def.attackCooldownTicks.max(1));
            guards.hp += i64::from(b.hp) / 2;
        }
        force.matches(guards, pct)
    }

    /// Se estas tropas bastam para uma ofensiva contra a cidade.
    pub(crate) fn canTake(&self, city: &City, units: &[UnitId]) -> bool {
        self.isWinnable(city, Force::of(units.iter().filter_map(|&id| self.world.unit(id))), 130)
    }

    /// Ataca o centro da cidade ou, se ele já caiu, manda quem pode ocupá-lo.
    fn storm(&self, city: &City, units: Vec<UnitId>) -> Option<Command> {
        let down = self.world.building(city.buildingId).is_some_and(|b| b.hp <= 0);
        let units: Vec<UnitId> = units.into_iter().filter(|&id| !down || self.world.unit(id).is_some_and(|u| canCaptureCities(u.class))).collect();
        (!units.is_empty()).then(|| Command::AttackBuilding { owner: self.pid, units, target: city.buildingId })
    }

    fn goHome(&self, units: Vec<UnitId>) -> Option<Command> {
        let at = self.world.posToTile(self.world.unit(*units.first()?)?.pos);
        let (x, y) = self.world.nearestCity(self.pid, at)?.centerTile;
        Some(Command::MoveUnits { owner: self.pid, units, target: Vec2Fx::tileCenter(x + 4, y + 4), formation: FormationKind::Box, facing: None })
    }

    /// Se um ponto está ao alcance de um grupo inimigo.
    fn isExposed(&self, at: Tile) -> bool {
        self.foes.iter().any(|(_, t)| away(*t, at) <= CONTACT + 1)
    }

    /// Tira os cidadãos da frente dos soldados inimigos, para o centro da cidade, e não manda ninguém trabalhar ali
    /// enquanto o perigo não passa. `orders` são as ordens já dadas nesta decisão.
    pub(crate) fn shelter(&self, orders: &mut Vec<Command>) {
        if self.foes.is_empty() {
            return;
        }
        orders.retain(|c| !matches!(c, Command::GatherAt { tile, .. } if self.isExposed(*tile)));
        let mut parties: Vec<(Tile, Vec<UnitId>)> = Vec::new();
        for u in self.world.units.iter().filter(|u| u.owner == self.pid && u.class == UnitClass::Citizen && !self.world.isAfloat(u)) {
            let at = self.world.posToTile(u.pos);
            if matches!(u.order, UnitOrder::Move { .. }) || !self.isExposed(at) {
                continue;
            }
            // Só um abrigo que fique mais longe do inimigo do que onde ele está.
            let Some(home) = self.world.nearestCity(self.pid, at).map(|c| c.centerTile).filter(|h| away(*h, at) > 4 && !self.isExposed(*h)) else { continue };
            match parties.iter_mut().find(|p| p.0 == home) {
                Some(party) => party.1.push(u.id),
                None => parties.push((home, vec![u.id])),
            }
        }
        orders.extend(parties.into_iter().map(|((x, y), units)| {
            Command::MoveUnits { owner: self.pid, units, target: Vec2Fx::tileCenter(x + 1, y + 4), formation: FormationKind::Box, facing: None }
        }));
    }

    /// Passado o perigo, três cidadãos de perto consertam a construção mais danificada: sem isso, a cidade espera o
    /// próximo ataque já meio derrubada.
    pub(crate) fn mend(&self) -> Option<Command> {
        const WALK: i32 = 25;
        let hurt = |b: &&Building| b.owner == self.pid && b.isComplete() && b.hp * 100 < b.maxHp * 85 && b.demolition.is_none();
        let ruin = self.world.buildings.iter().filter(hurt)
            .filter(|b| !self.foes.iter().any(|(_, t)| away(*t, b.centerTile()) <= GROUP))
            .filter(|b| !self.world.units.iter().any(|u| u.order == UnitOrder::Repair(b.id)))
            .min_by_key(|b| (b.cityId.is_none(), b.hp * 100 / b.maxHp.max(1), b.id))?;
        let at = ruin.centerTile();
        let mut near: Vec<(i32, UnitId)> = self.world.units.iter()
            .filter(|u| u.owner == self.pid && u.class == UnitClass::Citizen && !matches!(u.order, UnitOrder::Build(_) | UnitOrder::Repair(_)))
            .map(|u| (u, self.world.posToTile(u.pos)))
            .filter(|(_, t)| self.world.map.sameLand(*t, at))
            .map(|(u, t)| (away(t, at), u.id)).filter(|n| n.0 <= WALK).collect();
        near.sort_unstable();
        let builders: Vec<UnitId> = near.into_iter().take(3).map(|n| n.1).collect();
        (!builders.is_empty()).then(|| Command::RepairBuilding { owner: self.pid, builders, target: ruin.id })
    }

    /// Quem persegue alguém que já fugiu do império volta para ele, menos quem tem outra missão, em `busy`.
    pub(crate) fn callOff(&self, busy: &[UnitId]) -> Option<Command> {
        let units: Vec<UnitId> = self.ours.iter().filter(|(u, _)| {
            let UnitOrder::AttackUnit(id) = u.order else { return false };
            !busy.contains(&u.id) && self.world.unit(id).is_some_and(|t| {
                let there = self.world.posToTile(t.pos);
                t.owner != PlayerId::NATIVE && !self.isHome(there) && away(there, self.world.posToTile(u.pos)) > 2 * CONTACT
            })
        }).map(|(u, _)| u.id).collect();
        if units.is_empty() { None } else { self.goHome(units) }
    }
}

/// Se uma tropa consegue lutar com a outra: a pé, ninguém alcança um navio, a não ser com uma arma de longo alcance.
pub(crate) fn canFight(u: &Unit, foe: &Unit) -> bool {
    u.domain == MovementDomain::Air || u.domain == foe.domain || u.range >= Fx::from_num(4) && u.pos.distance(foe.pos) <= u.range + Fx::from_num(3)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::data::GameData;
    use crate::map::MapGrid;
    use crate::mapgen::MapKind;

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);
    const LEVELS: [AiDifficulty; 3] = [AiDifficulty::Easy, AiDifficulty::Normal, AiDifficulty::Hard];

    /// Uma partida depois da fase de crescimento, ainda sem soldados.
    fn field(diff: AiDifficulty) -> SimWorld {
        let map = MapGrid::generate(MapKind::Plains, 96, 96, 1);
        let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", diff);
        world.units.retain(|u| !isSoldier(u));
        world.tick = 40_000;
        world
    }

    fn home(world: &SimWorld, owner: PlayerId) -> Tile {
        world.cities.iter().find(|c| c.owner == owner).unwrap().centerTile
    }

    fn army(world: &mut SimWorld, owner: PlayerId, at: Tile, count: u32) -> Vec<UnitId> {
        (0..count).map(|i| {
            let pos = world.openGroundNear(Vec2Fx::tileCenter(at.0 + i % 5, at.1 + i / 5));
            world.spawnUnitInternal(owner, ["infantry", "archer", "cavalry"][i as usize % 3], pos)
        }).collect()
    }

    fn alive(world: &SimWorld, owner: PlayerId) -> usize {
        world.units.iter().filter(|u| u.owner == owner && isSoldier(u)).count()
    }

    /// Mandada tomar uma cidade, a IA enfrenta os soldados que a defendem em vez de passar por eles.
    #[test]
    fn invadersFightTheDefendersFirst() {
        for diff in LEVELS {
            let mut world = field(diff);
            let (mine, theirs) = (home(&world, ME), home(&world, FOE));
            army(&mut world, FOE, (theirs.0 + 4, theirs.1 + 4), 15);
            army(&mut world, ME, (mine.0 + 4, mine.1 + 4), 9);
            while world.tick < 44_000 && alive(&world, ME) > 0 {
                world.step(&[]);
            }
            assert_eq!(alive(&world, ME), 0, "{diff:?}: a defesa sobreviveu, com {} invasores vivos", alive(&world, FOE));
        }
    }

    /// Invadida com o exército já a caminho do rival, a IA o chama de volta e vence.
    #[test]
    fn marchingTroopsComeBackToDefend() {
        for diff in LEVELS {
            let mut world = field(diff);
            let theirs = home(&world, FOE);
            let units = army(&mut world, FOE, (theirs.0 + 4, theirs.1 + 4), 12);
            let target = world.cities.iter().find(|c| c.owner == ME).unwrap().buildingId;
            world.step(&[Command::AttackBuilding { owner: FOE, units, target }]);
            let units = army(&mut world, ME, (theirs.0 - 14, theirs.1 - 12), 10);
            let target = Vec2Fx::tileCenter(theirs.0 - 5, theirs.1 - 3);
            world.step(&[Command::MoveUnits { owner: ME, units, target, formation: FormationKind::Box, facing: None }]);
            while world.tick < 42_400 && alive(&world, ME) > 0 {
                world.step(&[]);
            }
            assert_eq!(alive(&world, ME), 0, "{diff:?}: os invasores ficaram");
            assert_eq!(world.cityCount(FOE), 1);
        }
    }

    /// Na ofensiva, uma parte do exército fica guardando a capital, e volta para ela se estiver longe.
    #[test]
    fn someTroopsStayToGuardTheCapital() {
        for diff in LEVELS {
            let mut world = field(diff);
            let (x, y) = home(&world, FOE);
            army(&mut world, FOE, (x + 4, y + 4), 25);
            let mut marched = false;
            for _ in 0..600 {
                world.step(&[]);
                let soldiers = || world.units.iter().filter(|u| u.owner == FOE && isSoldier(u));
                let attacking = soldiers().filter(|u| matches!(u.order, UnitOrder::AttackBuilding(_)) && !u.isRaiding()).count();
                marched |= attacking >= 10;
                assert!(soldiers().filter(|u| away(world.posToTile(u.pos), (x, y)) <= GROUP).count() >= 3, "{diff:?}: a capital ficou sozinha");
            }
            assert!(marched, "{diff:?}: a ofensiva não saiu");
        }
        let mut world = field(AiDifficulty::Normal);
        let (x, y) = home(&world, FOE);
        let units = army(&mut world, FOE, (x - 20, y - 20), 5);
        let front = Front::new(&world, FOE);
        let keepers = front.keepers(3);
        assert_eq!(keepers.len(), 3);
        assert!(matches!(front.garrison(&keepers), Some(Command::MoveUnits { units: called, .. }) if called.iter().all(|u| units.contains(u))));
    }

    /// Os cidadãos saem da frente dos soldados e, passado o perigo, consertam a cidade.
    #[test]
    fn citizensHideAndThenRepairTheCity() {
        let mut world = field(AiDifficulty::Normal);
        let (x, y) = home(&world, FOE);
        let citizen = world.spawnUnitInternal(FOE, "citizen", world.openGroundNear(Vec2Fx::tileCenter(x - 16, y)));
        let at = world.unit(citizen).unwrap().pos;
        world.spawnUnitInternal(ME, "infantry", world.openGroundNear(at - Vec2Fx::fromInts(5, 0)));
        let mut orders = Vec::new();
        Front::new(&world, FOE).shelter(&mut orders);
        assert!(matches!(&orders[..], [Command::MoveUnits { units, .. }] if units == &[citizen]), "{orders:?}");

        world.units.retain(|u| u.owner == FOE);
        let center = world.buildings.iter().position(|b| b.owner == FOE && b.cityId.is_some()).unwrap();
        world.buildings[center].hp /= 2;
        (0..900).for_each(|_| world.step(&[]));
        assert_eq!(world.buildings[center].hp, world.buildings[center].maxHp);
    }
}
