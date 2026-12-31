use serde::{Deserialize, Serialize};

use crate::command::PlayerId;
use crate::data::UnitClass;
use crate::math::{Fx, Vec2Fx};

/// Evento visual determinístico emitido quando uma unidade ou torre dispara/golpeia.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CombatEvent {
    pub tick: u64,
    pub owner: PlayerId,
    /// Dono do alvo; ausente em saves antigos.
    #[serde(default)]
    pub victim: Option<PlayerId>,
    pub from: Vec2Fx,
    pub to: Vec2Fx,
    pub isRanged: bool,
    pub isSiege: bool,
}

/// O que uma unidade militar sem ordens faz com os inimigos por perto. Uma ordem direta vale em qualquer modo.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Stance {
    /// Ataca o que entrar no seu raio e o persegue.
    #[default]
    Attack,
    /// Ataca o que entrar no seu raio, sem se afastar muito, e volta para onde estava.
    Defend,
    /// Não sai do lugar: só ataca o que alcança dali.
    Hold,
}

/// Matriz de counters clássica de RTS em porcentagem (100 = neutro).
/// - Infantaria vence Cavalaria (160%), sofre contra Arqueiros (80%)
/// - Cavalaria vence Arqueiros (160%), Cerco e carruagens de suprimentos e de comércio (175%), sofre contra Infantaria (70%)
/// - Arqueiros vencem Infantaria (150%), sofrem contra Cavalaria (75%)
/// - Cerco é especialista contra construções (250%), vulnerável em combate direto
pub fn counterMultiplierPct(attacker: UnitClass, defender: UnitClass) -> i32 {
    use UnitClass::*;
    match (attacker, defender) {
        (Infantry, Cavalry) => 160,
        (Infantry, Archer) => 80,
        (Cavalry, Archer) => 160,
        (Cavalry, Siege) | (Cavalry, Supply | Trade | Merchant) => 175,
        (Cavalry, Infantry) => 70,
        (Archer, Infantry) => 150,
        (Archer, Cavalry) => 75,
        (Archer, Air) => 135,
        (Siege, Cavalry) => 65,
        (Naval, Infantry) | (Naval, Archer) => 125,
        (Air, Siege) | (Air, Naval) => 145,
        (Citizen, _) => 50,
        _ => 100,
    }
}

/// Multiplicador de dano contra construções e cidades.
pub fn buildingCounterMultiplierPct(attacker: UnitClass) -> i32 {
    match attacker {
        UnitClass::Siege => 250,
        UnitClass::Naval => 165,
        UnitClass::Air => 150,
        UnitClass::Citizen => 45,
        _ => 100,
    }
}

/// Quem conquista uma cidade sem vida: tropas a pé e a cavalo, incluídos o General e o Imperador. Cerco,
/// navios e aeronaves só a derrubam.
pub fn canCaptureCities(class: UnitClass) -> bool {
    matches!(class, UnitClass::Infantry | UnitClass::Archer | UnitClass::Cavalry)
}

/// Calcula dano efetivo em inteiros (sempre ao menos 1 ponto de dano).
pub fn computeDamage(rawAttack: i32, multiplierPct: i32, targetArmor: i32) -> i32 {
    let scaled = (rawAttack * multiplierPct) / 100;
    (scaled - targetArmor).max(1)
}

/// Quanto do dano calculado chega de fato às unidades, em %: é o que dá tempo à luta. Também o das torres e
/// cidades cai (`TOWER_PACE_PCT`): num cerco longo, o dano inteiro acabaria com qualquer exército antes da cidade.
const UNIT_PACE_PCT: i32 = 65;
/// Quem atira a pé ou a cavalo perde mais com a luta longa: os tiros que dá enquanto o inimigo chega passam a valer
/// uma parte menor da vida dele. Isto o compensa.
const SHOOTER_PACE_PCT: i32 = 77;
pub const TOWER_PACE_PCT: i32 = 55;
/// Quanto do dano chega às construções e aos centros das cidades, em %. Pouco, para um cerco pedir tempo, máquinas e
/// tropas que aguentem o fogo das defesas. As máquinas perdem menos: sem elas, o cerco se arrasta.
pub(crate) fn buildingPacePct(attacker: UnitClass) -> i32 {
    if attacker == UnitClass::Siege { 20 } else { 12 }
}

pub(crate) fn unitPacePct(isShooter: bool) -> i32 {
    if isShooter { SHOOTER_PACE_PCT } else { UNIT_PACE_PCT }
}

/// De cada tantos ataques, um é evitado: a esquiva escapa de todo o dano e a defesa, de metade. Na média, os dois
/// poupam o mesmo, para não favorecer nem quem atira nem quem luta de perto.
const DODGE_ONE_IN: u64 = 6;
const BLOCK_ONE_IN: u64 = 3;
/// O passo de lado da esquiva e o recuo da defesa, em centésimos de tile, e quantos ticks duram.
const DODGE_STEP: (i32, u8) = (42, 6);
const BLOCK_STEP: (i32, u8) = (15, 3);
/// Ticks que uma reação ocupa antes de outra igual poder começar.
const REACTION_TICKS: u64 = 8;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ReactionKind {
    /// Aparou o golpe.
    Block,
    /// Saiu da frente do tiro.
    Dodge,
    /// Levou o golpe inteiro.
    Hit,
}

/// O que uma unidade faz ao ser atacada.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Reaction {
    pub kind: ReactionKind,
    /// Tick em que começou.
    pub tick: u64,
    /// Quanto ainda se desloca a cada tick, e por quantos.
    pub step: Vec2Fx,
    pub left: u8,
    /// Depois do passo, volta para onde estava.
    pub returns: bool,
}

impl Reaction {
    pub(crate) fn still(kind: ReactionKind, tick: u64) -> Self {
        Self { kind, tick, step: Vec2Fx::ZERO, left: 0, returns: false }
    }

    /// Com um passo na direção dada, já normalizada.
    pub(crate) fn stepping(kind: ReactionKind, tick: u64, toward: Vec2Fx, returns: bool) -> Self {
        let (hundredths, left) = if kind == ReactionKind::Dodge { DODGE_STEP } else { BLOCK_STEP };
        let step = toward * (Fx::from_num(hundredths) / Fx::from_num(100 * i32::from(left)));
        Self { kind, tick, step, left, returns }
    }

    /// Se dá lugar a outra: um passo começado vai até o fim, e golpes seguidos não recomeçam o mesmo gesto.
    pub(crate) fn yieldsTo(&self, next: ReactionKind, tick: u64) -> bool {
        self.left == 0 && (tick >= self.tick + REACTION_TICKS || (self.kind == ReactionKind::Hit && next != ReactionKind::Hit))
    }
}

/// Como um ataque termina. Sem sorteio guardado: sai do tick e de quem ataca e é atacado, igual em todas as máquinas.
/// `agile` é quem sabe se defender; `rooted`, quem não sai do lugar, e por isso só apara.
pub(crate) fn reactionTo(tick: u64, attacker: u64, target: u64, isRanged: bool, agile: bool, rooted: bool) -> (ReactionKind, u64) {
    let mut roll = tick ^ attacker.rotate_left(24) ^ target.rotate_left(44);
    for factor in [0xbf58_476d_1ce4_e5b9, 0x94d0_49bb_1331_11eb] {
        roll = (roll ^ (roll >> 30)).wrapping_add(0x9e37_79b9_7f4a_7c15).wrapping_mul(factor);
    }
    roll ^= roll >> 31;
    let dodges = isRanged && !rooted;
    let kind = match (agile, dodges) {
        (true, true) if roll % DODGE_ONE_IN == 0 => ReactionKind::Dodge,
        (true, false) if roll % BLOCK_ONE_IN == 0 => ReactionKind::Block,
        _ => ReactionKind::Hit,
    };
    (kind, roll >> 32)
}

/// O dano que sobra de um ataque a uma unidade.
pub(crate) fn paced(damage: i32, pacePct: i32, kind: ReactionKind) -> i32 {
    let share = match kind {
        ReactionKind::Dodge => return 0,
        ReactionKind::Block => pacePct / 2,
        ReactionKind::Hit => pacePct,
    };
    ((damage * share + 50) / 100).max(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counterTriangleWorks() {
        assert!(counterMultiplierPct(UnitClass::Infantry, UnitClass::Cavalry) > 100);
        assert!(counterMultiplierPct(UnitClass::Cavalry, UnitClass::Archer) > 100);
        assert!(counterMultiplierPct(UnitClass::Archer, UnitClass::Infantry) > 100);
        assert!(buildingCounterMultiplierPct(UnitClass::Siege) >= 200);
    }

    #[test]
    fn damageIsAlwaysAtLeastOne() {
        assert_eq!(computeDamage(5, 50, 99), 1);
        assert_eq!(computeDamage(20, 150, 5), 25);
    }

    /// Defender-se poupa o mesmo de longe e de perto, e só quem sabe se defender o faz.
    #[test]
    fn reactionsAreFairAndDeterministic() {
        let total = |isRanged: bool, agile: bool, rooted: bool| -> i32 {
            (0..12_000u64).map(|i| paced(20, 100, reactionTo(i * 7, i % 40, 90 + i % 13, isRanged, agile, rooted).0)).sum()
        };
        assert_eq!(total(true, false, false), 240_000);
        for (isRanged, rooted) in [(true, false), (false, false), (true, true)] {
            let sum = total(isRanged, true, rooted);
            assert!((194_000..206_000).contains(&sum), "{isRanged} {rooted}: {sum}");
        }
        assert_eq!(reactionTo(5, 1, 2, true, true, false), reactionTo(5, 1, 2, true, true, false));
        assert_eq!(paced(1, 50, ReactionKind::Block), 1);
    }
}
