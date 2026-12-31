//! A Conquista do Mundo no mapa-múndi: um tabuleiro de setores com dono, como no War, em que as peças são os exércitos.
//! Todo setor com dono tem ao menos uma peça, que não sai dele; as outras atacam ou marcham, uma vez por turno cada.
//! As invasões do jogador são partidas de verdade; as das outras civilizações se decidem no dado.

use std::collections::BTreeMap;
use std::hash::{Hash, Hasher};

use serde::{Deserialize, Serialize};

use crate::ai::AiDifficulty;
use crate::data::{GameData, ResourceBundle};
use crate::world::Fnv1a;

/// O que um setor dá ao dono dele no começo de cada partida da campanha.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum SectorBonus {
    StartingFood(i32),
    StartingWood(i32),
    StartingMetal(i32),
    StartingWealth(i32),
    ExtraInfantry(u32),
    ExtraCavalry(u32),
    ExtraCitizen(u32),
}

impl SectorBonus {
    pub fn label(&self) -> String {
        match self {
            Self::StartingFood(v) => format!("+{v} Alimento inicial"),
            Self::StartingWood(v) => format!("+{v} Madeira inicial"),
            Self::StartingMetal(v) => format!("+{v} Ferro inicial"),
            Self::StartingWealth(v) => format!("+{v} Riqueza inicial"),
            Self::ExtraInfantry(n) => format!("+{n} Infantaria inicial"),
            Self::ExtraCavalry(n) => format!("+{n} Cavalaria inicial"),
            Self::ExtraCitizen(n) => format!("+{n} Cidadão inicial"),
        }
    }
}

/// Civilização provisória: joga como uma das que existem, com nome, cidades e líderes próprios.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct People {
    pub name: String,
    /// Joga como a primeira que não for a do jogador.
    pub bases: Vec<String>,
    pub capital: String,
    pub cities: Vec<String>,
    pub leaders: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Sector {
    pub id: String,
    pub name: String,
    /// O terreno das partidas nele, para o jogador ler.
    pub terrain: String,
    pub bonus: SectorBonus,
    /// Cada par de vizinhos só aparece em um dos dois.
    pub neighbors: Vec<String>,
    /// A civilização que começa ali.
    #[serde(default)]
    pub home: Option<String>,
    /// Quem defende o setor enquanto ele não tem dono.
    #[serde(default)]
    pub people: Option<People>,
}

/// O mapa-múndi, lido de `data/world.ron`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct WorldMap {
    /// Quantos setores dão a vitória, conforme a duração escolhida.
    pub goals: Vec<usize>,
    pub sectors: Vec<Sector>,
}

impl WorldMap {
    pub fn sector(&self, id: &str) -> Option<&Sector> {
        self.sectors.iter().find(|s| s.id == id)
    }

    pub fn areNeighbors(&self, a: &str, b: &str) -> bool {
        let cites = |from: &str, to: &str| self.sector(from).is_some_and(|s| s.neighbors.iter().any(|n| n == to));
        cites(a, b) || cites(b, a)
    }
}

impl WorldMap {
    /// Todos os pares de vizinhos, uma vez cada.
    pub fn pairs(&self) -> Vec<(&str, &str)> {
        let ids = || self.sectors.iter().map(|s| s.id.as_str()).enumerate();
        ids().flat_map(|(i, a)| ids().skip(i + 1).map(move |(_, b)| (a, b))).filter(|(a, b)| self.areNeighbors(a, b)).collect()
    }
}

/// O que os setores de uma civilização somam no começo de uma partida.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct CampaignBonuses {
    pub resources: ResourceBundle,
    pub infantry: u32,
    pub cavalry: u32,
    pub citizens: u32,
}

/// Uma invasão: do jogador ou contra ele.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Invasion {
    pub attacker: String,
    pub sector: String,
    /// De que setor do invasor o ataque sai. Falta nas campanhas salvas até dez/2026.
    #[serde(default)]
    pub from: Option<String>,
    /// Quantas peças atacam.
    #[serde(default = "one")]
    pub pieces: u32,
}

fn one() -> u32 {
    1
}

/// O que aconteceu num ataque do último turno.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CampaignEvent {
    pub attacker: String,
    pub sector: String,
    /// Vazio num setor sem dono.
    pub defender: Option<String>,
    pub won: bool,
    /// O defensor perdeu o último setor.
    pub fell: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CampaignState {
    pub playerNation: String,
    pub difficulty: AiDifficulty,
    /// Quantos setores dão a vitória.
    pub goal: usize,
    pub turn: u32,
    /// De onde saem todos os dados: a mesma campanha, com as mesmas escolhas, corre sempre igual.
    pub seed: u64,
    /// Setor e dono; os que não têm dono não aparecem.
    pub owners: BTreeMap<String, String>,
    /// Partida em andamento.
    pub battle: Option<Invasion>,
    /// Ataque ao jogador que espera a resposta dele. O turno só termina depois dela.
    pub threat: Option<Invasion>,
    /// Os ataques desde a última vez que o jogador invadiu ou passou a vez, em ordem.
    pub events: Vec<CampaignEvent>,
    /// Quem chegou primeiro aos setores da vitória ou, se o jogador caiu, quem tomou o último dele.
    pub winner: Option<String>,
    /// As peças em cada setor com dono. Vazio só nas campanhas salvas antes das peças, que `parse` completa.
    #[serde(default)]
    pub pieces: BTreeMap<String, u32>,
    /// Quantas peças de cada setor já agiram neste turno.
    #[serde(default)]
    pub spent: BTreeMap<String, u32>,
    /// As peças de cada civilização que ainda não estão no mapa.
    #[serde(default)]
    pub reserves: BTreeMap<String, u32>,
    /// Os ataques do jogador no turno em andamento; passam a `events` quando ele o encerra.
    #[serde(default)]
    pub fought: Vec<CampaignEvent>,
}

/// Quantas peças, no máximo, participam de um ataque.
pub const MAX_ATTACK: u32 = 3;
/// Com quantas peças cada civilização começa, todas na terra de origem.
const FIRST_PIECES: u32 = 3;

/// Tropas de infantaria que as peças além da primeira dão a quem luta uma partida.
pub fn support(pieces: u32) -> u32 {
    pieces.clamp(1, MAX_ATTACK) - 1
}

/// Chance de as tropas da IA tomarem um setor sem dono, em %.
const UNCLAIMED_ODDS: i32 = 30;
/// A cada tantos setores, uma civilização da IA faz mais um ataque por turno.
const SECOND_FRONT: usize = 6;

impl CampaignState {
    pub fn new(data: &GameData, playerNation: &str, difficulty: AiDifficulty, goal: usize, seed: u64) -> Result<Self, String> {
        let owners: BTreeMap<String, String> =
            data.world.sectors.iter().filter_map(|s| Some((s.id.clone(), s.home.clone()?))).collect();
        if !owners.values().any(|n| n == playerNation) {
            return Err(format!("civilizacao sem setor no mapa: {playerNation}"));
        }
        if !data.world.goals.contains(&goal) {
            return Err(format!("duracao desconhecida: {goal}"));
        }
        Ok(Self {
            playerNation: playerNation.into(), difficulty, goal, turn: 1, seed,
            pieces: owners.keys().map(|s| (s.clone(), FIRST_PIECES)).collect(), owners,
            battle: None, threat: None, events: Vec::new(), winner: None,
            spent: BTreeMap::new(), reserves: BTreeMap::new(), fought: Vec::new(),
        })
    }

    /// Lê uma campanha salva. As de antes do mapa-múndi tinham outro mapa e não continuam nele.
    pub fn parse(ron: &str, data: &GameData) -> Result<Self, String> {
        if ron.contains("activeBattleProvince") {
            return Err("ela é do mapa antigo, de 8 províncias, que o mapa-múndi substituiu".into());
        }
        let mut camp: Self = ron::from_str(ron).map_err(|e| format!("parse campanha: {e}"))?;
        camp.owners.retain(|sector, nation| data.world.sector(sector).is_some() && data.nation(nation).is_some());
        // Numa campanha de antes de o setor ter civilização própria, ela aparece ali se ninguém o tomou.
        for (sector, home) in data.world.sectors.iter().filter_map(|s| Some((&s.id, s.home.as_ref()?))) {
            camp.owners.entry(sector.clone()).or_insert_with(|| home.clone());
        }
        if data.nation(&camp.playerNation).is_none() {
            return Err(format!("civilizacao desconhecida: {}", camp.playerNation));
        }
        let known = |i: &Invasion| data.world.sector(&i.sector).is_some() && data.nation(&i.attacker).is_some();
        camp.battle = camp.battle.filter(known);
        camp.threat = camp.threat.filter(known);
        camp.events.retain(|e| data.world.sector(&e.sector).is_some());
        camp.fought.retain(|e| data.world.sector(&e.sector).is_some());
        let before = camp.pieces.is_empty();
        camp.pieces.retain(|s, _| camp.owners.contains_key(s));
        for sector in camp.owners.keys() {
            let count = camp.pieces.entry(sector.clone()).or_insert(1);
            *count = (*count).max(1);
        }
        // Uma campanha de antes das peças recebe agora todas as que o tamanho de cada império dá.
        if before {
            for nation in camp.nations(data) {
                let missing = camp.limit(&nation).saturating_sub(camp.total(&nation));
                camp.reserves.insert(nation, missing);
            }
        }
        Ok(camp)
    }

    pub fn owner(&self, sector: &str) -> Option<&str> {
        self.owners.get(sector).map(String::as_str)
    }

    pub fn count(&self, nation: &str) -> usize {
        self.owners.values().filter(|n| *n == nation).count()
    }

    /// Derrotado, ou superado por outra civilização. Quem vence pode seguir até tomar o mundo inteiro.
    pub fn isLost(&self) -> bool {
        self.winner.as_ref().is_some_and(|w| *w != self.playerNation)
    }

    fn reaches(&self, data: &GameData, nation: &str, sector: &str) -> bool {
        self.owner(sector) != Some(nation)
            && self.owners.iter().any(|(id, n)| n == nation && data.world.areNeighbors(id, sector))
    }

    /// As civilizações que ainda têm setores.
    fn nations(&self, data: &GameData) -> Vec<String> {
        data.nations.iter().filter(|n| self.count(&n.id) > 0).map(|n| n.id.clone()).collect()
    }

    /// As peças que defendem um setor. O povo de um setor sem dono conta como uma.
    pub fn have(&self, sector: &str) -> u32 {
        self.pieces.get(sector).copied().unwrap_or(1)
    }

    /// Quantas peças de um setor ainda podem agir neste turno. Uma sempre fica de guarnição.
    pub fn ready(&self, sector: &str) -> u32 {
        let have = self.have(sector);
        have.saturating_sub(1).min(have.saturating_sub(self.spent.get(sector).copied().unwrap_or(0)))
    }

    pub fn reserve(&self, nation: &str) -> u32 {
        self.reserves.get(nation).copied().unwrap_or(0)
    }

    /// Todas as peças de uma civilização, no mapa e na reserva.
    pub fn total(&self, nation: &str) -> u32 {
        self.owners.iter().filter(|(_, n)| *n == nation).map(|(s, _)| self.have(s)).sum::<u32>() + self.reserve(nation)
    }

    /// Quantas peças o tamanho do império sustenta: uma por setor, uma a mais a cada três setores e duas livres.
    pub fn limit(&self, nation: &str) -> u32 {
        match self.count(nation) as u32 {
            0 => 0,
            sectors => sectors + sectors / 3 + 2,
        }
    }

    /// As peças que chegam no próximo turno: uma, e mais uma por setor conquistado neste, até o limite.
    fn recruits(&self, nation: &str, events: &[CampaignEvent]) -> u32 {
        let won = events.iter().filter(|e| e.won && e.attacker == nation).count() as u32;
        self.limit(nation).saturating_sub(self.total(nation)).min(1 + won)
    }

    /// As peças que o jogador recebe no próximo turno, se nada mais mudar.
    pub fn nextRecruits(&self) -> u32 {
        self.recruits(&self.playerNation, if self.threat.is_some() { &self.events } else { &self.fought })
    }

    /// Se é a vez do jogador mexer as peças dele.
    fn playerActs(&self) -> bool {
        self.threat.is_none() && self.battle.is_none() && !self.isLost()
    }

    /// Põe no mapa uma peça da reserva do jogador. Ela já pode agir neste turno.
    pub fn place(&mut self, sector: &str) -> Result<(), String> {
        if !self.playerActs() || self.owner(sector) != Some(&self.playerNation) {
            return Err("a peca so entra num setor seu, na sua vez".into());
        }
        let nation = self.playerNation.clone();
        if self.reserve(&nation) == 0 {
            return Err("nao ha pecas na reserva".into());
        }
        self.deploy(&nation, sector);
        Ok(())
    }

    fn deploy(&mut self, nation: &str, sector: &str) {
        *self.reserves.entry(nation.into()).or_insert(1) -= 1;
        *self.pieces.entry(sector.into()).or_insert(1) += 1;
    }

    /// Leva peças do jogador para um setor vizinho também dele.
    pub fn march(&mut self, data: &GameData, from: &str, to: &str, pieces: u32) -> Result<(), String> {
        let mine = |s: &str| self.owner(s) == Some(&self.playerNation);
        if !self.playerActs() || !mine(from) || !mine(to) || !data.world.areNeighbors(from, to) {
            return Err("as pecas so marcham entre setores seus que sejam vizinhos".into());
        }
        if pieces == 0 || pieces > self.ready(from) {
            return Err("nao ha tantas pecas prontas nesse setor".into());
        }
        self.shift(from, to, pieces);
        Ok(())
    }

    fn shift(&mut self, from: &str, to: &str, pieces: u32) {
        self.pieces.insert(from.into(), self.have(from) - pieces);
        self.pieces.insert(to.into(), self.have(to) + pieces);
        *self.spent.entry(to.into()).or_insert(0) += pieces;
    }

    /// Se é a vez do jogador e há peça pronta num setor dele que faz fronteira com esse.
    pub fn canInvade(&self, data: &GameData, sector: &str) -> bool {
        self.playerActs() && data.world.sector(sector).is_some() && self.reaches(data, &self.playerNation, sector)
            && !self.origins(data, &self.playerNation, sector).is_empty()
    }

    /// De quais setores uma civilização pode atacar outro agora: os vizinhos dele com peça pronta.
    pub fn origins<'a>(&self, data: &'a GameData, nation: &str, sector: &str) -> Vec<&'a str> {
        let mut near = self.bordersOf(data, nation, sector);
        near.retain(|s| self.ready(s) > 0);
        near
    }

    /// Os setores de uma civilização vizinhos de outro: primeiro a terra de origem dela.
    fn bordersOf<'a>(&self, data: &'a GameData, nation: &str, sector: &str) -> Vec<&'a str> {
        let near = data.world.sectors.iter().filter(|s| self.owner(&s.id) == Some(nation) && data.world.areNeighbors(&s.id, sector));
        let mut near: Vec<_> = near.map(|s| (s.home.as_deref() != Some(nation), s.id.as_str())).collect();
        near.sort_by_key(|(abroad, _)| *abroad);
        near.into_iter().map(|(_, id)| id).collect()
    }

    /// Os dois setores da partida em andamento: o de onde sai o ataque e o atacado.
    pub fn battlefield(&self, data: &GameData) -> Option<(String, String)> {
        let battle = self.battle.as_ref()?;
        let known = battle.from.clone().filter(|from| data.world.areNeighbors(from, &battle.sector));
        // Numa campanha antiga o setor de onde sai o ataque não foi guardado.
        let from = known.or_else(|| self.bordersOf(data, &battle.attacker, &battle.sector).first().map(|s| s.to_string()));
        let from = from.or_else(|| data.world.sectors.iter().find(|s| data.world.areNeighbors(&s.id, &battle.sector)).map(|s| s.id.clone()))?;
        Some((from, battle.sector.clone()))
    }

    /// Começa a invasão de um setor vizinho com `pieces` peças, a partir de `from` ou do primeiro que o alcança.
    pub fn invade(&mut self, data: &GameData, sector: &str, from: Option<&str>, pieces: u32) -> Result<(), String> {
        if !self.canInvade(data, sector) {
            return Err("setor fora de alcance".into());
        }
        let origins = self.origins(data, &self.playerNation, sector);
        let from = match from {
            Some(from) if !origins.contains(&from) => return Err("o ataque nao pode sair desse setor".into()),
            Some(from) => from,
            None => origins[0],
        };
        if pieces == 0 || pieces > self.ready(from).min(MAX_ATTACK) {
            return Err("nao ha tantas pecas prontas nesse setor".into());
        }
        self.battle = Some(Invasion { attacker: self.playerNation.clone(), sector: sector.into(), from: Some(from.into()), pieces });
        Ok(())
    }

    /// Vai a campo contra quem ataca o jogador.
    pub fn defend(&mut self) -> Result<(), String> {
        self.battle = Some(self.threat.clone().ok_or("ninguem esta atacando")?);
        Ok(())
    }

    /// Contra quem é a partida em andamento: a civilização que joga e o setor cujo povo ela representa, se for provisória.
    pub fn opponent(&self, data: &GameData) -> Option<(String, Option<String>)> {
        let battle = self.battle.as_ref()?;
        if battle.attacker != self.playerNation {
            return Some((battle.attacker.clone(), None));
        }
        if let Some(owner) = self.owner(&battle.sector) {
            return Some((owner.into(), None));
        }
        let people = data.world.sector(&battle.sector)?.people.as_ref()?;
        let base = people.bases.iter().find(|b| **b != self.playerNation)?;
        Some((base.clone(), Some(battle.sector.clone())))
    }

    /// Dificuldade da partida em andamento. Os povos sem império são um pouco mais fracos.
    pub fn battleDifficulty(&self) -> AiDifficulty {
        let unclaimed = self.battle.as_ref().is_some_and(|b| self.owner(&b.sector).is_none());
        match self.difficulty {
            AiDifficulty::Hard if unclaimed => AiDifficulty::Normal,
            AiDifficulty::Normal if unclaimed => AiDifficulty::Easy,
            other => other,
        }
    }

    /// Tropas de infantaria a mais na partida em andamento: as do jogador e as do rival.
    pub fn supports(&self) -> (u32, u32) {
        let Some(battle) = &self.battle else { return (0, 0) };
        let (attack, defense) = (support(battle.pieces), support(self.have(&battle.sector)));
        if battle.attacker == self.playerNation { (attack, defense) } else { (defense, attack) }
    }

    /// Encerra a partida em andamento. Depois de uma invasão, a vez continua com o jogador; depois de uma defesa, o turno
    /// acaba. Devolve o setor disputado e se ele agora é do jogador.
    pub fn finishBattle(&mut self, data: &GameData, playerWon: bool) -> Option<(String, bool)> {
        let battle = self.battle.take()?;
        let sector = battle.sector.clone();
        if battle.attacker == self.playerNation {
            let event = self.resolve(battle, playerWon);
            self.fought.push(event);
        } else {
            self.threat = None;
            let event = self.resolve(battle, !playerWon);
            self.events.push(event);
            self.endTurn(data);
        }
        Some((sector, playerWon))
    }

    /// O jogador encerra o turno, e as outras civilizações jogam.
    pub fn pass(&mut self, data: &GameData) -> Result<(), String> {
        if self.threat.is_some() || self.isLost() {
            return Err("ainda nao e a vez do jogador".into());
        }
        self.events = std::mem::take(&mut self.fought);
        self.othersMove(data);
        Ok(())
    }

    /// Deixa a defesa com a guarnição, no dado. Devolve se ela resistiu.
    pub fn trustGarrison(&mut self, data: &GameData) -> Result<bool, String> {
        let threat = self.threat.take().ok_or("ninguem esta atacando")?;
        let taken = self.roll(&(&threat.attacker, "guarnicao"), 100) < self.odds(data, &threat) as u64;
        let event = self.resolve(threat, taken);
        self.events.push(event);
        self.endTurn(data);
        Ok(!taken)
    }

    /// Chance, em %, de a invasão dar certo quando se decide no dado. Contam as peças dos dois lados e, menos, o tamanho
    /// dos impérios.
    pub fn odds(&self, data: &GameData, invasion: &Invasion) -> i32 {
        let Some(defender) = self.owner(&invasion.sector) else { return UNCLAIMED_ODDS };
        let lead = self.count(&invasion.attacker) as i32 - self.count(defender) as i32;
        // Na terra de origem, todo império resiste mais: sem isto, vários cairiam nos primeiros turnos.
        let home = data.world.sector(&invasion.sector).is_some_and(|s| s.home.as_deref() == Some(defender));
        let edge = support(invasion.pieces) as i32 - self.have(&invasion.sector) as i32 + 1;
        (32 + 9 * edge + 2 * lead.clamp(-6, 6) - if home { 10 } else { 0 }).clamp(5, 60)
    }

    pub fn bonuses(&self, data: &GameData, nation: &str) -> CampaignBonuses {
        let mut sum = CampaignBonuses::default();
        for sector in data.world.sectors.iter().filter(|s| self.owner(&s.id) == Some(nation)) {
            match sector.bonus {
                SectorBonus::StartingFood(v) => sum.resources.food += v,
                SectorBonus::StartingWood(v) => sum.resources.wood += v,
                SectorBonus::StartingMetal(v) => sum.resources.metal += v,
                SectorBonus::StartingWealth(v) => sum.resources.wealth += v,
                SectorBonus::ExtraInfantry(n) => sum.infantry += n,
                SectorBonus::ExtraCavalry(n) => sum.cavalry += n,
                SectorBonus::ExtraCitizen(n) => sum.citizens += n,
            }
        }
        sum
    }

    /// Um número de 0 a `sides - 1`, próprio deste turno e de `what`.
    fn roll(&self, what: &impl Hash, sides: u64) -> u64 {
        let mut hasher = Fnv1a::default();
        (self.seed, self.turn).hash(&mut hasher);
        what.hash(&mut hasher);
        // O FNV mistura pouco os últimos bytes.
        let mut value = hasher.finish();
        value = (value ^ (value >> 33)).wrapping_mul(0xff51_afd7_ed55_8ccd);
        (value ^ (value >> 33)) % sides
    }

    /// Aplica o resultado de um ataque ao mapa e às peças. Quem vence ocupa o setor com as peças que atacaram; quem perde
    /// fica sem uma delas.
    fn resolve(&mut self, Invasion { attacker, sector, from, pieces }: Invasion, won: bool) -> CampaignEvent {
        let defender = self.owner(&sector).map(String::from);
        let from = from.filter(|f| self.owner(f) == Some(&attacker));
        // Uma peça sempre fica no setor de onde sai o ataque.
        let moved = from.as_ref().map_or(0, |f| pieces.min(self.have(f).saturating_sub(1)));
        if won {
            self.owners.insert(sector.clone(), attacker.clone());
            self.pieces.insert(sector.clone(), moved.max(1));
            self.spent.insert(sector.clone(), moved.max(1));
            if let Some(from) = from {
                self.pieces.insert(from.clone(), self.have(&from) - moved);
            }
        } else if let Some(from) = from.filter(|_| moved > 0) {
            self.pieces.insert(from.clone(), self.have(&from) - 1);
            *self.spent.entry(from).or_insert(0) += moved - 1;
        }
        let fell = won && defender.as_ref().is_some_and(|d| self.count(d) == 0);
        if let Some(defender) = defender.as_ref().filter(|_| fell) {
            self.reserves.remove(defender);
        }
        // O jogador que já venceu e seguiu jogando ainda pode perder tudo.
        let fallen = fell && defender.as_ref() == Some(&self.playerNation);
        if fallen || (self.winner.is_none() && self.count(&attacker) >= self.goal) {
            self.winner = Some(attacker.clone());
        }
        CampaignEvent { attacker, sector, defender, won, fell }
    }

    /// A que distância cada setor de uma civilização está da fronteira dela; os da fronteira ficam em 0.
    fn depths<'a>(&self, data: &'a GameData, nation: &str) -> BTreeMap<&'a str, u32> {
        let own: Vec<&str> = data.world.sectors.iter().map(|s| s.id.as_str()).filter(|s| self.owner(s) == Some(nation)).collect();
        let foreign = |s: &str| data.world.sectors.iter().any(|o| self.owner(&o.id) != Some(nation) && data.world.areNeighbors(s, &o.id));
        let mut depths: BTreeMap<&str, u32> = own.iter().filter(|s| foreign(s)).map(|s| (*s, 0)).collect();
        for depth in 1.. {
            let next: Vec<&str> = own.iter().copied()
                .filter(|s| !depths.contains_key(s) && depths.iter().any(|(o, d)| *d == depth - 1 && data.world.areNeighbors(s, o)))
                .collect();
            if next.is_empty() {
                break;
            }
            depths.extend(next.into_iter().map(|s| (s, depth)));
        }
        depths
    }

    /// Uma civilização da IA leva as peças do interior para a fronteira e põe a reserva onde os vizinhos são mais fortes.
    fn rally(&mut self, data: &GameData, nation: &str) {
        let depths = self.depths(data, nation);
        for (&sector, &depth) in depths.iter().filter(|(_, depth)| **depth > 0) {
            let next = depths.iter().find(|(o, d)| **d + 1 == depth && data.world.areNeighbors(sector, o)).map(|(o, _)| *o);
            let ready = self.ready(sector);
            if let Some(next) = next.filter(|_| ready > 0) {
                self.shift(sector, next, ready);
            }
        }
        while self.reserve(nation) > 0 {
            let danger = |sector: &str| {
                data.world.sectors.iter()
                    .filter(|o| self.owner(&o.id).is_some_and(|n| n != nation) && data.world.areNeighbors(sector, &o.id))
                    .map(|o| self.have(&o.id) as i32)
                    .max().unwrap_or(0) - self.have(sector) as i32
            };
            let best = depths.iter().filter(|(_, depth)| **depth == 0).map(|(s, _)| *s)
                .max_by_key(|s| (danger(s), self.roll(&(nation, *s, "reserva"), 100)));
            // Quem não tem mais fronteira é dono do mundo.
            let Some(best) = best else { return };
            self.deploy(nation, best);
        }
    }

    /// Cada uma das outras civilizações arruma as peças e ataca um vizinho; as grandes abrem outra frente. No máximo uma por
    /// turno ataca o jogador, e esse ataque fica para o fim, à espera da resposta dele.
    fn othersMove(&mut self, data: &GameData) {
        for nation in data.nations.iter().map(|n| n.id.clone()) {
            if nation == self.playerNation || self.count(&nation) == 0 {
                continue;
            }
            self.rally(data, &nation);
            for front in 0..1 + self.count(&nation) / SECOND_FRONT {
                if self.isLost() {
                    return;
                }
                self.attackAsAi(data, &nation, front);
            }
        }
        // Quem ia atacar o jogador pode ter perdido, no mesmo turno, o setor de onde viria ou as peças que mandaria.
        if let Some(mut threat) = self.threat.take() {
            let from = threat.from.as_deref().filter(|f| self.owner(f) == Some(&threat.attacker));
            threat.pieces = threat.pieces.min(from.map_or(0, |f| self.have(f) - 1));
            if threat.pieces > 0 && !self.isLost() {
                self.threat = Some(threat);
            }
        }
        if self.threat.is_none() {
            self.endTurn(data);
        }
    }

    fn attackAsAi(&mut self, data: &GameData, nation: &str, front: usize) {
        let targets: Vec<(&str, &str, u64)> = data.world.sectors.iter()
            .filter(|s| self.owner(&s.id) != Some(nation))
            .filter_map(|s| {
                let from = self.origins(data, nation, &s.id).into_iter().max_by_key(|f| self.ready(f))?;
                let weight = match self.owner(&s.id) {
                    None => 6,
                    // No primeiro turno, o jogador só ataca.
                    Some(owner) if owner == self.playerNation && (self.turn == 1 || self.threat.is_some()) => 0,
                    // Setores mal guarnecidos atraem mais ataques.
                    Some(_) => match self.have(&s.id) {
                        1 => 3,
                        2 => 2,
                        _ => 1,
                    },
                };
                (weight > 0).then_some((s.id.as_str(), from, weight))
            })
            .collect();
        let total: u64 = targets.iter().map(|t| t.2).sum();
        if total == 0 {
            return;
        }
        let mut pick = self.roll(&(nation, front, "alvo"), total);
        let target = targets.iter().find(|(.., weight)| {
            let chosen = pick < *weight;
            pick = pick.saturating_sub(*weight);
            chosen
        });
        let Some(&(sector, from, _)) = target else { return };
        let pieces = self.ready(from).min(MAX_ATTACK);
        let invasion = Invasion { attacker: nation.into(), sector: sector.into(), from: Some(from.into()), pieces };
        if self.owner(sector) == Some(&self.playerNation) {
            self.threat = Some(invasion);
            return;
        }
        let won = self.roll(&(nation, front, "ataque"), 100) < self.odds(data, &invasion) as u64;
        let event = self.resolve(invasion, won);
        self.events.push(event);
    }

    /// Chegam as peças novas de todos, e as que agiram voltam a poder agir.
    fn endTurn(&mut self, data: &GameData) {
        if self.isLost() {
            return;
        }
        for nation in self.nations(data) {
            let recruits = self.recruits(&nation, &self.events);
            *self.reserves.entry(nation).or_insert(0) += recruits;
        }
        self.spent.clear();
        self.turn += 1;
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;

    fn campaign(nation: &str, seed: u64) -> (GameData, CampaignState) {
        let data = GameData::loadDefault();
        let camp = CampaignState::new(&data, nation, AiDifficulty::Normal, 24, seed).unwrap();
        (data, camp)
    }

    #[test]
    fn everyNationHasAHomeAndEverySectorIsWithinReach() {
        let (data, camp) = campaign("roma", 1);
        let world = &data.world;
        for nation in &data.nations {
            assert_eq!(camp.count(&nation.id), 1, "{}", nation.id);
        }
        let ids: BTreeSet<_> = world.sectors.iter().map(|s| &s.id).collect();
        assert_eq!(ids.len(), world.sectors.len());
        for s in &world.sectors {
            assert!(s.neighbors.iter().all(|n| ids.contains(n) && *n != s.id), "{}", s.id);
            assert!(s.home.is_some() != s.people.is_some(), "{}: ou tem dono ou tem povo", s.id);
        }
        let mut seen = BTreeSet::from(["italia"]);
        while let Some(next) = world.sectors.iter().find(|s| !seen.contains(s.id.as_str()) && seen.iter().any(|o| world.areNeighbors(o, &s.id))) {
            seen.insert(&next.id);
        }
        assert_eq!(seen.len(), world.sectors.len());
    }

    #[test]
    fn provisionalPeoplesAreCompleteAndNeverCopyThePlayer() {
        let data = GameData::loadDefault();
        for nation in &data.nations {
            let mut camp = CampaignState::new(&data, &nation.id, AiDifficulty::Hard, 24, 1).unwrap();
            for s in data.world.sectors.iter().filter(|s| s.people.is_some()) {
                camp.battle = Some(Invasion { attacker: nation.id.clone(), sector: s.id.clone(), from: None, pieces: 1 });
                let (base, people) = camp.opponent(&data).unwrap();
                assert!(base != nation.id && data.nation(&base).is_some(), "{}: {base}", s.id);
                assert_eq!(people.as_ref(), Some(&s.id));
                assert_eq!(camp.battleDifficulty(), AiDifficulty::Normal);
            }
        }
        let peoples: Vec<_> = data.world.sectors.iter().filter_map(|s| s.people.as_ref()).collect();
        assert_eq!(peoples.iter().map(|p| &p.name).collect::<BTreeSet<_>>().len(), peoples.len());
        for p in peoples {
            assert!(p.leaders.len() >= 2 && p.cities.len() >= 6 && !p.cities.contains(&p.capital), "{}", p.name);
            assert_eq!(p.cities.iter().collect::<BTreeSet<_>>().len(), p.cities.len(), "{}", p.name);
        }
    }

    #[test]
    fn onlyNeighborsAreInvadedAndVictoryAnnexes() {
        let (data, mut camp) = campaign("roma", 1);
        assert!(camp.canInvade(&data, "galia") && camp.canInvade(&data, "magrebe"));
        assert!(!camp.canInvade(&data, "italia") && !camp.canInvade(&data, "china"));
        assert!(camp.invade(&data, "china", None, 1).is_err());
        camp.invade(&data, "galia", None, 2).unwrap();
        assert_eq!(camp.supports(), (1, 2), "cada peça além da primeira dá uma tropa");
        assert_eq!(camp.finishBattle(&data, true), Some(("galia".into(), true)));
        assert_eq!((camp.have("galia"), camp.have("italia"), camp.turn), (2, 1, 1), "as peças ocupam o setor, e a vez continua");
        assert!(!camp.canInvade(&data, "iberia"), "quem atacou só age de novo no outro turno");
        camp.pass(&data).unwrap();
        assert_eq!((camp.owner("galia"), camp.count("roma")), (Some("roma"), 2));
        assert_eq!(camp.events[0], CampaignEvent {
            attacker: "roma".into(), sector: "galia".into(), defender: Some("franca".into()), won: true, fell: true,
        });
        assert_eq!((camp.turn, &camp.threat), (2, &None), "ninguém ataca o jogador no primeiro turno");
        assert!(camp.canInvade(&data, "iberia"));
        let bonuses = camp.bonuses(&data, "roma");
        assert_eq!((bonuses.resources.food, bonuses.resources.wealth), (60, 50));
        assert_eq!((camp.reserve("roma"), camp.total("roma"), camp.limit("roma")), (1, 4, 4), "a conquista rende uma peça");
        camp.place("galia").unwrap();
        assert!(camp.place("galia").is_err());
        camp.invade(&data, "germania", Some("galia"), 1).unwrap();
        camp.finishBattle(&data, false);
        assert_ne!(camp.owner("germania"), Some("roma"));
        assert_eq!((camp.have("galia"), camp.ready("galia"), camp.nextRecruits()), (2, 1, 1), "a derrota custa uma peça");
    }

    #[test]
    fn piecesMarchOncePerTurnAndOneAlwaysStays() {
        let (data, mut camp) = campaign("roma", 1);
        camp.owners.insert("galia".into(), "roma".into());
        camp.owners.insert("iberia".into(), "roma".into());
        camp.pieces.insert("galia".into(), 1);
        assert!(camp.march(&data, "italia", "galia", 3).is_err() && camp.march(&data, "italia", "iberia", 1).is_err());
        assert!(camp.march(&data, "italia", "grecia", 1).is_err() && camp.march(&data, "galia", "iberia", 1).is_err());
        camp.march(&data, "italia", "galia", 2).unwrap();
        assert_eq!((camp.have("italia"), camp.have("galia"), camp.ready("galia")), (1, 3, 1), "só a peça que já estava lá pode agir");
        camp.pass(&data).unwrap();
        assert_eq!(camp.ready("galia"), if camp.owner("galia") == Some("roma") { camp.have("galia") - 1 } else { 0 });
    }

    #[test]
    fn everySectorKeepsAPieceAndNoEmpireOutgrowsItsLimit() {
        for seed in 0..6 {
            let (data, mut camp) = campaign("mali", seed);
            for _ in 0..40 {
                if camp.isLost() {
                    break;
                }
                if camp.threat.is_some() {
                    camp.trustGarrison(&data).unwrap();
                    continue;
                }
                assert_eq!(camp.pieces.keys().collect::<Vec<_>>(), camp.owners.keys().collect::<Vec<_>>());
                assert!(camp.pieces.values().all(|p| *p > 0));
                for nation in camp.nations(&data) {
                    // Quem perde um setor não perde as peças dos outros, e pode passar um pouco do limite.
                    assert!(camp.total(&nation) <= camp.limit(&nation) + 4, "{nation}: {} de {}", camp.total(&nation), camp.limit(&nation));
                }
                while camp.reserve("mali") > 0 {
                    let sector = camp.owners.iter().find(|(_, n)| *n == "mali").unwrap().0.clone();
                    camp.place(&sector).unwrap();
                }
                camp.pass(&data).unwrap();
            }
        }
    }

    /// Guarnecer um setor tem de valer a pena.
    #[test]
    fn garrisonsHoldBetter() {
        let (data, mut camp) = campaign("roma", 1);
        let attack = Invasion { attacker: "franca".into(), sector: "italia".into(), from: Some("galia".into()), pieces: 2 };
        let odds: Vec<_> = (1..=4).map(|n| { camp.pieces.insert("italia".into(), n); camp.odds(&data, &attack) }).collect();
        assert!(odds.windows(2).all(|w| w[1] < w[0] || w[1] == 5), "{odds:?}");
    }

    #[test]
    fn attacksOnThePlayerWaitForAnAnswer() {
        let mut answers = BTreeSet::new();
        for seed in 0..40 {
            let (data, mut camp) = campaign("roma", seed);
            while camp.threat.is_none() && !camp.isLost() {
                camp.pass(&data).unwrap();
            }
            let threat = camp.threat.clone().expect("alguém ataca");
            let turn = camp.turn;
            assert!(camp.pass(&data).is_err() && !camp.canInvade(&data, "galia"));
            if seed % 2 == 0 {
                let held = camp.trustGarrison(&data).unwrap();
                assert_eq!(camp.owner(&threat.sector) == Some("roma"), held);
                answers.insert(held);
            } else {
                camp.defend().unwrap();
                assert_eq!(camp.opponent(&data), Some((threat.attacker.clone(), None)));
                camp.finishBattle(&data, true);
                assert_eq!((camp.owner(&threat.sector), camp.turn), (Some("roma"), turn + 1));
            }
            assert_eq!(camp.threat, None);
        }
        assert_eq!(answers.len(), 2, "a guarnição ora resiste, ora cai");
    }

    #[test]
    fn losingTheLastSectorEndsTheCampaign() {
        let (data, mut camp) = campaign("roma", 3);
        camp.threat = Some(Invasion { attacker: "grecia".into(), sector: "italia".into(), from: None, pieces: 1 });
        camp.defend().unwrap();
        camp.finishBattle(&data, false);
        assert!(camp.isLost() && camp.events.last().unwrap().fell);
        assert_eq!(camp.winner.as_deref(), Some("grecia"));
        assert!(camp.pass(&data).is_err());
    }

    /// Joga campanhas inteiras com todas as civilizações: `bold` faz todas as partidas que as peças deixam, e não uma por
    /// turno. Devolve se perdeu, o turno, a duração e quantas partidas jogou.
    fn playThrough(data: &GameData, goal: usize, bold: bool) -> Vec<(bool, u32, usize, usize)> {
        let mut results = Vec::new();
        for (nation, seed) in data.nations.iter().flat_map(|n| (0..6).map(move |seed| (n, seed))) {
            let mut camp = CampaignState::new(data, &nation.id, AiDifficulty::Normal, goal, seed).unwrap();
            let mut battles = 0;
            while camp.winner.is_none() {
                if camp.threat.is_some() {
                    camp.trustGarrison(data).unwrap();
                    continue;
                }
                while camp.reserve(&nation.id) > 0 {
                    let depths = camp.depths(data, &nation.id);
                    let weakest = depths.iter().filter(|(_, d)| **d == 0).map(|(s, _)| *s).min_by_key(|s| camp.have(s)).unwrap();
                    camp.place(weakest).unwrap();
                }
                let target = data.world.sectors.iter()
                    .filter(|s| camp.canInvade(data, &s.id))
                    .min_by_key(|s| camp.roll(&s.id, 1000));
                if let Some(target) = target.filter(|_| bold || camp.fought.is_empty()) {
                    camp.invade(data, &target.id, None, 1).unwrap();
                    // Perde uma a cada cinco.
                    let won = camp.roll(&(camp.fought.len(), "jogador"), 5) > 0;
                    camp.finishBattle(data, won);
                    battles += 1;
                } else {
                    camp.pass(data).unwrap();
                }
            }
            results.push((camp.isLost(), camp.turn, goal, battles));
        }
        results
    }

    /// O mundo não pode acabar dividido antes que o jogador tenha tempo de avançar.
    #[test]
    fn aWinningPlayerConquersTheWorldInTime() {
        let data = GameData::loadDefault();
        // São muitas campanhas: cada duração corre numa linha de execução.
        let results: Vec<_> = std::thread::scope(|scope| {
            let runs: Vec<_> = data.world.goals.iter().flat_map(|&goal| [(goal, false), (goal, true)])
                .map(|(goal, bold)| { let data = &data; scope.spawn(move || playThrough(data, goal, bold)) })
                .collect();
            runs.into_iter().flat_map(|run| run.join().unwrap()).collect()
        });
        let turns: Vec<_> = results.iter().map(|r| (r.0, r.1)).collect();
        let lost = turns.iter().filter(|t| t.0).count();
        assert!(lost * 5 < turns.len(), "{lost} derrotas em {}", turns.len());
        assert!(turns.iter().all(|t| t.1 < 120), "{turns:?}");
        assert!(results.iter().all(|(lost, _, goal, battles)| *lost || *battles < goal * 4), "{results:?}");
    }

    #[test]
    fn savesKeepTheCampaignAndRefuseTheOldMap() {
        let (data, mut camp) = campaign("khmer", 9);
        camp.pass(&data).unwrap();
        camp.pass(&data).unwrap();
        let ron = ron::ser::to_string_pretty(&camp, ron::ser::PrettyConfig::default()).unwrap();
        let back = CampaignState::parse(&ron, &data).unwrap();
        assert_eq!(format!("{back:?}"), format!("{camp:?}"));
        // Uma campanha de antes das doze civilizações novas as recebe nos setores que ninguém tomou.
        let (data, mut camp) = campaign("roma", 1);
        camp.owners.retain(|_, n| n != "franca" && n != "incas");
        camp.owners.insert("andes".into(), "maias".into());
        let back = CampaignState::parse(&ron::to_string(&camp).unwrap(), &data).unwrap();
        assert_eq!((back.owner("galia"), back.owner("andes")), (Some("franca"), Some("maias")));
        // Uma campanha de antes das peças ganha uma em cada setor e o resto na reserva.
        let (data, camp) = campaign("roma", 1);
        let ron = ron::to_string(&camp).unwrap();
        let old = ron.split(",pieces:").next().unwrap().to_string() + ")";
        let mut back = CampaignState::parse(&old, &data).unwrap();
        assert_eq!((back.have("italia"), back.reserve("roma"), back.total("grecia")), (1, 2, 3));
        back.place("italia").unwrap();
        assert!(back.canInvade(&data, "galia"));
        back.pass(&data).unwrap();
        assert!(back.reserve("grecia") < 2, "a IA põe a reserva dela no mapa");
        let old = r#"(playerNation: "roma", turn: 1, provinces: [], activeBattleProvince: None)"#;
        assert!(CampaignState::parse(old, &data).unwrap_err().contains("mapa antigo"));
    }
}
