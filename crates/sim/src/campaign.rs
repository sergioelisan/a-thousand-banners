//! A Conquista do Mundo no mapa-múndi: setores com dono, como no jogo de tabuleiro War, e um ataque por turno.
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
}

/// Chance de as tropas da IA tomarem um setor sem dono, em %.
const UNCLAIMED_ODDS: i32 = 30;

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
            playerNation: playerNation.into(), difficulty, goal, turn: 1, seed, owners,
            battle: None, threat: None, events: Vec::new(), winner: None,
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

    /// Se é a vez do jogador e o setor faz fronteira com um dele.
    pub fn canInvade(&self, data: &GameData, sector: &str) -> bool {
        self.threat.is_none() && !self.isLost() && data.world.sector(sector).is_some()
            && self.reaches(data, &self.playerNation, sector)
    }

    /// De quais setores uma civilização pode atacar outro: primeiro a terra de origem dela.
    pub fn origins<'a>(&self, data: &'a GameData, nation: &str, sector: &str) -> Vec<&'a str> {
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
        let from = known.or_else(|| self.origins(data, &battle.attacker, &battle.sector).first().map(|s| s.to_string()));
        let from = from.or_else(|| data.world.sectors.iter().find(|s| data.world.areNeighbors(&s.id, &battle.sector)).map(|s| s.id.clone()))?;
        Some((from, battle.sector.clone()))
    }

    /// Começa a invasão de um setor vizinho, a partir de `from` ou do primeiro que o alcança.
    pub fn invade(&mut self, data: &GameData, sector: &str, from: Option<&str>) -> Result<(), String> {
        if !self.canInvade(data, sector) {
            return Err("setor fora de alcance".into());
        }
        let origins = self.origins(data, &self.playerNation, sector);
        let from = match from {
            Some(from) if !origins.contains(&from) => return Err("o ataque nao pode sair desse setor".into()),
            Some(from) => Some(from),
            None => origins.first().copied(),
        };
        self.battle = Some(Invasion { attacker: self.playerNation.clone(), sector: sector.into(), from: from.map(String::from) });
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

    /// Encerra a partida em andamento e segue o turno. Devolve o setor disputado e se ele agora é do jogador.
    pub fn finishBattle(&mut self, data: &GameData, playerWon: bool) -> Option<(String, bool)> {
        let battle = self.battle.take()?;
        let sector = battle.sector.clone();
        if battle.attacker == self.playerNation {
            self.events.clear();
            self.resolve(battle, playerWon);
            self.othersMove(data);
        } else {
            self.threat = None;
            self.resolve(battle, !playerWon);
            self.endTurn();
        }
        Some((sector, playerWon))
    }

    /// Passa a vez sem invadir.
    pub fn pass(&mut self, data: &GameData) -> Result<(), String> {
        if self.threat.is_some() || self.isLost() {
            return Err("ainda nao e a vez do jogador".into());
        }
        self.events.clear();
        self.othersMove(data);
        Ok(())
    }

    /// Deixa a defesa com a guarnição, no dado. Devolve se ela resistiu.
    pub fn trustGarrison(&mut self, data: &GameData) -> Result<bool, String> {
        let threat = self.threat.take().ok_or("ninguem esta atacando")?;
        let taken = self.roll(&(&threat.attacker, "guarnicao"), 100) < self.odds(data, &threat) as u64;
        self.resolve(threat, taken);
        self.endTurn();
        Ok(!taken)
    }

    /// Chance, em %, de a invasão dar certo quando se decide no dado. Impérios maiores atacam e defendem melhor.
    pub fn odds(&self, data: &GameData, invasion: &Invasion) -> i32 {
        let Some(defender) = self.owner(&invasion.sector) else { return UNCLAIMED_ODDS };
        let lead = self.count(&invasion.attacker) as i32 - self.count(defender) as i32;
        // Na terra de origem, todo império resiste mais: sem isto, vários cairiam nos primeiros turnos.
        let home = data.world.sector(&invasion.sector).is_some_and(|s| s.home.as_deref() == Some(defender));
        (30 + 3 * lead - if home { 14 } else { 0 }).clamp(10, 50)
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

    fn resolve(&mut self, Invasion { attacker, sector, .. }: Invasion, won: bool) {
        let defender = self.owner(&sector).map(String::from);
        if won {
            self.owners.insert(sector.clone(), attacker.clone());
        }
        let fell = won && defender.as_ref().is_some_and(|d| self.count(d) == 0);
        // O jogador que já venceu e seguiu jogando ainda pode perder tudo.
        let fallen = fell && defender.as_ref() == Some(&self.playerNation);
        if fallen || (self.winner.is_none() && self.count(&attacker) >= self.goal) {
            self.winner = Some(attacker.clone());
        }
        self.events.push(CampaignEvent { attacker, sector, defender, won, fell });
    }

    /// Cada uma das outras civilizações escolhe um setor vizinho e o ataca. No máximo uma por turno ataca o jogador, e
    /// esse ataque fica para o fim, à espera da resposta dele.
    fn othersMove(&mut self, data: &GameData) {
        for nation in data.nations.iter().map(|n| n.id.clone()) {
            if self.isLost() {
                return;
            }
            if nation == self.playerNation {
                continue;
            }
            let targets: Vec<(&str, u64)> = data.world.sectors.iter()
                .filter(|s| self.reaches(data, &nation, &s.id))
                .filter_map(|s| {
                    let weight = match self.owner(&s.id) {
                        None => 3,
                        // No primeiro turno, o jogador só ataca.
                        Some(owner) if owner == self.playerNation => u64::from(self.turn > 1 && self.threat.is_none()),
                        Some(_) => 1,
                    };
                    (weight > 0).then_some((s.id.as_str(), weight))
                })
                .collect();
            let total: u64 = targets.iter().map(|t| t.1).sum();
            if total == 0 {
                continue;
            }
            let mut pick = self.roll(&(&nation, "alvo"), total);
            let sector = targets.iter().find(|(_, weight)| {
                let chosen = pick < *weight;
                pick = pick.saturating_sub(*weight);
                chosen
            });
            let Some(&(sector, _)) = sector else { continue };
            let from = self.origins(data, &nation, sector).first().map(|s| s.to_string());
            let invasion = Invasion { attacker: nation.clone(), sector: sector.into(), from };
            if self.owner(sector) == Some(&self.playerNation) {
                self.threat = Some(invasion);
                continue;
            }
            let won = self.roll(&(&nation, "ataque"), 100) < self.odds(data, &invasion) as u64;
            self.resolve(invasion, won);
        }
        // Quem ia atacar o jogador pode ter perdido, no mesmo turno, o setor de onde viria.
        if let Some(threat) = &self.threat
            && (self.isLost() || !self.reaches(data, &threat.attacker, &threat.sector))
        {
            self.threat = None;
        }
        if self.threat.is_none() {
            self.endTurn();
        }
    }

    fn endTurn(&mut self) {
        if !self.isLost() {
            self.turn += 1;
        }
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
                camp.battle = Some(Invasion { attacker: nation.id.clone(), sector: s.id.clone(), from: None });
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
        assert!(camp.invade(&data, "china", None).is_err());
        camp.invade(&data, "galia", None).unwrap();
        assert_eq!(camp.finishBattle(&data, true), Some(("galia".into(), true)));
        assert_eq!((camp.owner("galia"), camp.count("roma")), (Some("roma"), 2));
        assert_eq!(camp.events[0], CampaignEvent {
            attacker: "roma".into(), sector: "galia".into(), defender: Some("franca".into()), won: true, fell: true,
        });
        assert_eq!((camp.turn, &camp.threat), (2, &None), "ninguém ataca o jogador no primeiro turno");
        assert!(camp.canInvade(&data, "iberia"));
        let bonuses = camp.bonuses(&data, "roma");
        assert_eq!((bonuses.resources.food, bonuses.resources.wealth), (60, 50));
        camp.invade(&data, "germania", None).unwrap();
        camp.finishBattle(&data, false);
        assert_ne!(camp.owner("germania"), Some("roma"));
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
        camp.threat = Some(Invasion { attacker: "grecia".into(), sector: "italia".into(), from: None });
        camp.defend().unwrap();
        camp.finishBattle(&data, false);
        assert!(camp.isLost() && camp.events.last().unwrap().fell);
        assert_eq!(camp.winner.as_deref(), Some("grecia"));
        assert!(camp.pass(&data).is_err());
    }

    /// O mundo não pode acabar dividido antes que o jogador tenha tempo de avançar.
    #[test]
    fn aWinningPlayerConquersTheWorldInTime() {
        let mut turns = Vec::new();
        let data = GameData::loadDefault();
        for (nation, seed) in data.nations.iter().flat_map(|n| (0..12).map(move |seed| (n, seed))) {
            for &goal in &data.world.goals {
                let mut camp = CampaignState::new(&data, &nation.id, AiDifficulty::Normal, goal, seed).unwrap();
                while camp.winner.is_none() {
                    if camp.threat.is_some() {
                        camp.trustGarrison(&data).unwrap();
                        continue;
                    }
                    let target = data.world.sectors.iter()
                        .filter(|s| camp.canInvade(&data, &s.id))
                        .min_by_key(|s| camp.roll(&s.id, 1000))
                        .unwrap();
                    camp.invade(&data, &target.id, None).unwrap();
                    // Perde uma a cada cinco.
                    let won = camp.roll(&"jogador", 5) > 0;
                    camp.finishBattle(&data, won);
                }
                turns.push((camp.isLost(), camp.turn));
                if std::env::var("ROE_CAMPAIGN_LOG").is_ok() {
                    let mut sizes: Vec<_> = data.nations.iter().map(|n| camp.count(&n.id)).filter(|c| *c > 0).collect();
                    sizes.sort();
                    println!("{goal} {} {seed}: perdeu={} turno={} setores={sizes:?} livres={}", nation.id, camp.isLost(), camp.turn,
                        data.world.sectors.len() - camp.owners.len());
                }
            }
        }
        let lost = turns.iter().filter(|t| t.0).count();
        assert!(lost * 5 < turns.len(), "{lost} derrotas em {}", turns.len());
        assert!(turns.iter().all(|t| t.1 < 120), "{turns:?}");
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
        let old = r#"(playerNation: "roma", turn: 1, provinces: [], activeBattleProvince: None)"#;
        assert!(CampaignState::parse(old, &data).unwrap_err().contains("mapa antigo"));
    }
}
