//! Mapas planejados: os lugares das capitais, as montanhas de ferro e os lugares reservados são escolhidos antes do
//! relevo miúdo. Os pré-definidos são sempre os mesmos em cada tamanho, sem depender da semente nem de quantos
//! impérios jogam; os aleatórios com ilhas seguem o mesmo plano, sorteado pela semente.

use std::sync::{Arc, Mutex};

use crate::coasts::{self, Coast};
use crate::globe::{self, Globe};
use crate::map::{Climate, MapSite, SiteKind, TerrainType, lerpFx};
use crate::mapgen::{
    Draft, Level, MapKind, MapOptions, PEAK_RADIUS, WOODS, fbmFx, hashUnitFx, hundredths, length, outward, over, raisePeaks, ramp, rawElevation, shapeElevation,
};
use crate::math::Fx;

type Spot = (i32, i32);

/// Chão livre em volta de um recurso exclusivo e de uma cidade independente, em tiles.
const RESOURCE_ROOM: i32 = 3;
const TOWN_ROOM: i32 = 8;

/// Os lugares das capitais numa partida de `players` impérios: os mais afastados entre os que o mapa tem.
pub(crate) fn plannedSites(relief: &Relief, players: usize) -> Vec<(u32, u32)> {
    let seats: Vec<Spot> = Layout::seats(relief).iter().map(|s| s.at).collect();
    if relief.globe.is_some() {
        return seats.into_iter().map(|(x, y)| (x as u32, y as u32)).collect();
    }
    let players = players.clamp(1, seats.len());
    let apart = |a: Spot, b: Spot| (a.0 - b.0).pow(2) + (a.1 - b.1).pow(2);
    let best = (0u32..1 << seats.len())
        .filter(|chosen| chosen.count_ones() as usize == players)
        .max_by_key(|chosen| {
            let picked: Vec<Spot> = (0..seats.len()).filter(|i| chosen >> i & 1 == 1).map(|i| seats[i]).collect();
            let gaps = (0..picked.len()).flat_map(|i| (0..i).map(move |j| (i, j))).map(|(i, j)| apart(picked[i], picked[j]));
            let (least, total) = gaps.fold((i32::MAX, 0i64), |(least, total), gap| (least.min(gap), total + i64::from(gap)));
            // No empate, sempre o mesmo grupo.
            (least, total, std::cmp::Reverse(*chosen))
        })
        .unwrap_or(1);
    (0..seats.len()).filter(|i| best >> i & 1 == 1).map(|i| (seats[i].0 as u32, seats[i].1 as u32)).collect()
}

impl MapKind {
    /// Se o mapa é pré-definido, e não sorteado pela semente.
    pub fn isPreset(self) -> bool {
        matches!(self, Self::World | Self::Sector) || Self::PRESETS.contains(&self)
    }

    pub fn climate(self) -> Climate {
        match self {
            Self::Desert => Climate::Desert,
            Self::Tundra => Climate::Snow,
            Self::Tropical => Climate::Tropical,
            _ => Climate::Temperate,
        }
    }

    /// Mapas em que o mar separa terras: o gerador não abre estradas sobre ele.
    pub(crate) fn keepsSea(self) -> bool {
        matches!(self, Self::Continent | Self::Archipelago | Self::Colonial | Self::World | Self::Sector)
    }

    /// A semente dos pré-definidos.
    fn presetSeed(self) -> u64 {
        1500 + self as u64
    }

    /// Umidade acima da qual há mata.
    fn woods(self) -> i32 {
        match self {
            Self::Desert => 84,
            Self::Tropical => 53,
            Self::Tundra => 63,
            _ => 65,
        }
    }
}

/// Lugares para capitais: um para cada império que o tamanho comporta (ver `MapSize::maxOpponents`).
fn seatCount(size: i32) -> i32 {
    match size {
        ..=128 => 4,
        ..=256 => 6,
        ..=512 => 8,
        _ => 10,
    }
}

/// Lugar de uma capital, com o que há em volta dela.
struct Seat {
    at: Spot,
    /// Montanha de ferro e bosques, a partir da capital.
    peak: Spot,
    woods: Vec<Spot>,
    /// Para que lado fica o mar, a uns 12 tiles, onde cabe um Estaleiro.
    harbor: Option<(Fx, Fx)>,
}

#[derive(Clone)]
struct Island {
    at: Spot,
    /// O raio, ou o de um círculo da mesma área se ela tem contorno próprio.
    radius: i32,
    /// Sem ele, a ilha é redonda.
    coast: Option<Coast>,
    /// Nas ilhas com contorno próprio que recebem um império: a capital, para onde fica o mar e o lado da montanha.
    seat: Option<(Spot, (Fx, Fx), i32)>,
}

impl Island {
    /// Quanto o ruído empurra a costa, entre um extremo e outro, em tiles.
    fn roughness(&self) -> i32 {
        (self.radius * 40 / 100).clamp(3, 20)
    }

    /// Distância planejada até a costa, positiva em terra, sem o ruído.
    fn plan(&self, at: (Fx, Fx)) -> Fx {
        let away = (at.0 - Fx::from_num(self.at.0), at.1 - Fx::from_num(self.at.1));
        let radius = Fx::from_num(self.radius);
        self.coast.map_or_else(|| radius - length(away.0, away.1), |coast| coast.inland(radius, away))
    }

    /// A distância até a costa já recortada.
    fn inland(&self, seed: u64, at: (Fx, Fx)) -> Fx {
        let plan = self.plan(at);
        let rough = Fx::from_num(self.roughness());
        if plan.abs() > rough {
            return plan;
        }
        let scale = (self.radius / 3).max(6);
        plan + (fbmFx(over(at.0, scale), over(at.1, scale), 4, seed ^ 0xC0A6) - hundredths(50)) * rough
    }
}

/// O relevo de um mapa planejado: o que `rawElevation` é para os outros.
pub(crate) struct Relief {
    pub(crate) kind: MapKind,
    size: i32,
    /// Só no globo é diferente de `size`.
    width: i32,
    pub(crate) seed: u64,
    options: MapOptions,
    islands: Vec<Island>,
    /// As ilhas que alcançam cada quadrado de `CELL` tiles, para não medir todas em cada ponto.
    cells: Vec<Vec<usize>>,
    /// Capitais do Colonial, e quanto o golfo de cada uma avança terra adentro: perto delas a costa não se afasta do
    /// planejado.
    ports: Vec<(Spot, i32)>,
    /// A Terra, no globo e nos setores do Mapa-múndi.
    globe: Option<Arc<Globe>>,
}

const CELL: i32 = 32;
/// Lado do mapa das partidas do Mapa-múndi.
const SECTOR: i32 = globe::FRONT_SIDE as i32;
const DEEP: i32 = 12;

impl Relief {
    pub(crate) fn new(kind: MapKind, width: u32, height: u32, seed: u64, options: MapOptions) -> Self {
        let size = width.min(height) as i32;
        let globe = match kind {
            MapKind::World => Some(Globe::get().clone()),
            MapKind::Sector => Globe::front(seed),
            _ => None,
        };
        // Cada par de setores tem o próprio relevo miúdo.
        let sector = if kind == MapKind::Sector { seed } else { 0 };
        let (seed, options) = if kind.isPreset() { (kind.presetSeed() + 101 * sector, MapOptions::default()) } else { (seed, options) };
        let islands = match kind {
            MapKind::Archipelago => knownArchipelago(size, seed, Level::Normal, 0),
            _ if kind.isPreset() => Vec::new(),
            // Nos aleatórios a semente também gira a roda das capitais.
            _ if options.coasts => knownArchipelago(size, seed, options.water, 1 + seed as usize % 15),
            _ => islands(size, seed, options.water),
        };
        let side = size / CELL + 1;
        let cells = (0..side * side)
            .map(|cell| {
                let center = ((cell % side) * CELL + CELL / 2, (cell / side) * CELL + CELL / 2);
                // Meia diagonal do quadrado e o tanto que a costa se afasta do planejado.
                let reach = |island: &Island| Fx::from_num(-23 - island.roughness().max(8));
                let at = (Fx::from_num(center.0), Fx::from_num(center.1));
                (0..islands.len()).filter(|&i| islands[i].plan(at) > reach(&islands[i])).collect()
            })
            .collect();
        let ports = if kind == MapKind::Colonial { (0..seatCount(size)).map(|i| port(size, seed, i)).collect() } else { Vec::new() };
        Self { kind, size, width: width as i32, seed, options, islands, cells, ports, globe }
    }

    /// Se as ilhas têm contorno próprio.
    fn hasCoasts(&self) -> bool {
        self.islands.first().is_some_and(|island| island.coast.is_some())
    }

    /// Umidade acima da qual há mata.
    fn woods(&self) -> i32 {
        if self.kind.isPreset() { self.kind.woods() } else { WOODS + self.options.woodShift() }
    }

    /// Ruído de -0,5 a 0,5.
    fn noise(&self, (x, y): (Fx, Fx), scale: i32, octaves: u32, salt: u64) -> Fx {
        fbmFx(over(x, scale), over(y, scale), octaves, self.seed ^ salt) - hundredths(50)
    }

    /// Quanto o ponto está terra adentro, em tiles; negativo no mar. `None` nos mapas sem mar.
    fn inland(&self, at: (Fx, Fx)) -> Option<Fx> {
        let size = Fx::from_num(self.size);
        // O contorno da costa cresce com o mapa, até um limite: as distâncias entre as terras são planejadas.
        let wobble = |reach: Fx, scale: i32| self.noise(at, scale, 3, 0xC0A5) * reach;
        if !self.islands.is_empty() {
            let cell = |v: Fx| v.to_num::<i32>() / CELL;
            let near = &self.cells[(cell(at.1) * (self.size / CELL + 1) + cell(at.0)) as usize];
            if self.hasCoasts() {
                // A praia só sai da água uns tiles depois da costa planejada.
                let beach = Fx::from_num(2);
                return Some(near.iter().map(|&i| self.islands[i].inland(self.seed, at) + beach).fold(Fx::from_num(-9), Fx::max));
            }
            let wobble = if near.is_empty() { Fx::ZERO } else { wobble(Fx::ONE, 13) };
            let inland = near.iter().map(|&i| {
                let island = &self.islands[i];
                let away = length(at.0 - Fx::from_num(island.at.0), at.1 - Fx::from_num(island.at.1));
                let radius = Fx::from_num(island.radius);
                radius - away + wobble * (radius * hundredths(40)).min(Fx::from_num(12))
            });
            return Some(inland.fold(Fx::from_num(-9), Fx::max));
        }
        match self.kind {
            MapKind::Continent => {
                let half = size / Fx::from_num(2);
                let (u, v) = ((at.0 - half) / half, (at.1 - half) / half);
                let square = |v: Fx| v * v;
                // Entre um círculo e um quadrado.
                let round = (square(square(u)) + square(square(v))).sqrt().sqrt();
                Some((hundredths(83) - round) * half + wobble(size * hundredths(16), (self.size / 7).max(14)))
            }
            // Dois continentes que vão até a borda do mapa, com um mar no meio.
            MapKind::Colonial => {
                let old = size * hundredths(oldWorld(self.size)) + sweep(self.size, self.seed, at.1, 0);
                let new = (size * hundredths(newWorld(self.size)) + sweep(self.size, self.seed, at.1, 1)).max(old + size * hundredths(33));
                let (west, east) = (old - at.0, at.0 - new);
                // No meio há sempre um canal: nenhuma ponta de terra une os dois.
                let channel = (at.0 - (old + new) / Fx::from_num(2)).abs() - (new - old) * hundredths(40);
                let point = |v: i32| Fx::from_num(v);
                let port = self.ports.iter().map(|&((x, y), _)| length(at.0 - point(x), at.1 - point(y))).fold(size, Fx::min);
                let tame = (size * hundredths(6)).min(point(14));
                let reach = lerpFx(tame, size * hundredths(13), ramp(port, point(26), point(28 + self.size / 14)));
                let coast = (west.max(east) + wobble(reach, (self.size / 9).clamp(13, 80))).min(channel);
                // Um golfo leva o mar até perto de cada capital do interior, e se abre na direção dele.
                // Ele faz curvas e muda de largura, mais quanto mais longe dela.
                let shore = self.ports.iter().filter(|(_, depth)| *depth > 0).map(|&((x, y), depth)| {
                    let along = at.0 - point(x + 13);
                    let out = (along / point(depth)).clamp(Fx::ZERO, Fx::ONE);
                    let scale = (depth / 2).max(9);
                    let bends = self.noise(at, scale, 3, 0x601F) * point(depth) * hundredths(75) * out.min(hundredths(70));
                    let banks = self.noise(at, (depth / 5).max(6), 2, 0xBA4C) * point(3 + depth / 9) * ramp(out, Fx::ZERO, hundredths(40));
                    let off = (at.1 - point(y) + bends).abs() - point(4) - out * out * point(3 + self.size / 50) + banks;
                    if along < Fx::ZERO { length(along, off.max(Fx::ZERO)) } else { off }
                });
                let gulfs = shore.fold(size, Fx::min);
                // Só a terra a oeste tem golfos: do outro lado do mar eles não chegam.
                Some(if west > -size * hundredths(5) { coast.min(gulfs) } else { coast })
            }
            _ => {
                let plan = self.globe.as_ref()?.inland(at, self.size);
                // Nos setores, a praia que o mar cobre faria falta às terras estreitas.
                let (scale, bays, beach) = if self.kind == MapKind::World { (15, 10, 0) } else { (9, 6, 2) };
                let plan = plan + Fx::from_num(beach);
                // O ruído recorta baías e pontas, mas não fecha os estreitos.
                Some(if plan.abs() > Fx::from_num(6) { plan } else { plan + self.noise(at, scale, 4, 0xC0A6) * Fx::from_num(bays) })
            }
        }
    }

    /// Distância ao rio mais próximo, já descontada a largura dele: negativa dentro.
    fn river(&self, (x, y): (Fx, Fx)) -> Option<Fx> {
        if let Some(globe) = self.globe.as_ref().filter(|_| self.kind == MapKind::Sector) {
            // O curso traçado tem poucos pontos: o ruído lhe dá as curvas.
            let bend = |salt: u64| self.noise((x, y), 14, 2, salt) * Fx::from_num(9);
            return Some(globe.river((x + bend(0xA1), y + bend(0xB2)), self.size));
        }
        if self.kind != MapKind::Tropical {
            return None;
        }
        let half = Fx::from_num(self.size) / Fx::from_num(2);
        // Nos mapas maiores os rios são mais largos e mais espaçados.
        let growth = match self.size { ..=128 => 100, ..=256 => 120, ..=512 => 145, _ => 180 };
        let course = |across: Fx, along: Fx, period: i32, width: i32, salt: u64| {
            let bends = self.noise((x, y), 34 * growth / 100, 2, salt) * Fx::from_num(44 * growth / 100);
            let period = Fx::from_num(period * growth / 100);
            let width = width + (growth - 100) / 2;
            let t = across - half + (along - half) * hundredths(22) + bends + period / Fx::from_num(2);
            (t.rem_euclid(period) - period / Fx::from_num(2)).abs() - hundredths(width)
        };
        Some(course(x, y, 104, 190, 0xA1).min(course(y, x, 150, 160, 0xB2)))
    }

    fn at(&self, at: (Fx, Fx)) -> Fx {
        let base = self.noise(at, 22, 4, 0x1A2B_3C4D_5E6F_7081);
        // Regiões mais altas e mais baixas, para um mapa grande não ser todo igual.
        let broad = if self.size > 128 { self.noise(at, 90, 2, 0x3C6E_F372) * hundredths(40) } else { Fx::ZERO };
        let base = base + broad;
        // Sem lagoas nem areais no meio da terra, fora da Tundra.
        let dry = |level: i32, relief: i32| (hundredths(level) + base * hundredths(relief)).max(hundredths(38));
        match self.kind {
            kind if !kind.isPreset() => {
                let size = self.size as u32;
                let land = rawElevation(kind, size, size, self.seed, at.0, at.1).max(hundredths(37));
                self.inland(at).map_or(land, |inland| lerpFx(hundredths(DEEP), land, ramp(inland, -Fx::ONE, Fx::from_num(5))))
            }
            MapKind::Tundra => hundredths(44) + base * hundredths(64),
            MapKind::Desert => dry(44, 56),
            MapKind::Tropical => {
                let bank = ramp(self.river(at).unwrap_or(Fx::ONE), Fx::ZERO, Fx::from_num(5));
                lerpFx(hundredths(335) / Fx::from_num(10), dry(44, 52), bank)
            }
            MapKind::World | MapKind::Sector => {
                let Some(globe) = &self.globe else { return hundredths(DEEP) };
                let inland = self.inland(at).unwrap_or(Fx::ZERO);
                if inland < -Fx::ONE {
                    return hundredths(DEEP);
                }
                // A serra sobe até a rocha, com passos onde o ruído a rebaixa.
                let ridge = (globe.ridge(at, self.size) * hundredths(170)).min(Fx::ONE);
                let crest = if self.kind == MapKind::World { 17 } else { 23 };
                let rise = if ridge > Fx::ZERO { ridge * (hundredths(crest) + self.noise(at, 26, 2, 0x5E44) * hundredths(38)) } else { Fx::ZERO };
                let mut land = dry(44, 50) + rise.max(Fx::ZERO);
                if self.kind == MapKind::Sector {
                    land += globe.high(at, self.size);
                    // Vale baixo em volta do rio, mesmo quando ele corta uma serra.
                    land = lerpFx(hundredths(35), land, ramp(self.river(at).unwrap_or(Fx::ONE), Fx::ZERO, Fx::from_num(4)));
                }
                lerpFx(hundredths(DEEP), land, ramp(inland, -Fx::ONE, Fx::from_num(5)))
            }
            _ => {
                let land = dry(44, 50);
                self.inland(at).map_or(land, |inland| lerpFx(hundredths(DEEP), land, ramp(inland, -Fx::ONE, Fx::from_num(5))))
            }
        }
    }

    fn atTile(&self, (x, y): Spot) -> Fx {
        self.at((Fx::from_num(x), Fx::from_num(y)))
    }

    /// Se em volta do ponto, até `room`, há campo ou colina baixa, longe do mar e dos rios.
    fn isOpen(&self, (x, y): Spot, room: i32) -> bool {
        (0..25).all(|i| {
            let spot = (x + (i % 5 - 2) * room / 2, y + (i / 5 - 2) * room / 2);
            spot.0 > 3 && spot.1 > 3 && spot.0 < self.width - 3 && spot.1 < self.size - 3
                && (hundredths(37)..hundredths(60)).contains(&self.atTile(spot))
        })
    }

    /// O lugar aberto mais próximo de `at`, até `reach` tiles.
    fn openNear(&self, at: Spot, room: i32, reach: i32) -> Option<Spot> {
        let mut spots: Vec<Spot> = (-reach / 3..=reach / 3).flat_map(|dy| (-reach / 3..=reach / 3).map(move |dx| (at.0 + 3 * dx, at.1 + 3 * dy))).collect();
        spots.sort_by_key(|&spot| (gap(spot, at), spot));
        spots.into_iter().find(|&spot| gap(spot, at) <= reach && self.isOpen(spot, room))
    }

    fn random(&self, i: i32, salt: i32) -> Fx {
        hashUnitFx(i, salt, self.seed)
    }
}

/// `count` pontos espalhados por igual numa volta ao mapa, num quadrado de lado `side`.
fn around(size: i32, side: i32, count: i32) -> Vec<Spot> {
    let (low, high) = ((size - side) / 2, (size + side) / 2);
    (0..count)
        .map(|i| {
            let walked = i * 4 * side / count;
            let along = walked % side;
            match walked / side {
                0 => (low + along, high),
                1 => (high, high - along),
                2 => (high - along, low),
                _ => (low, low + along),
            }
        })
        .collect()
}

fn gap(a: Spot, b: Spot) -> i32 {
    ((a.0 - b.0).pow(2) + (a.1 - b.1).pow(2)).isqrt()
}

/// Uma ilha para cada capital, todas do mesmo tamanho, e as outras, sem dono, nos espaços entre elas.
fn islands(size: i32, seed: u64, water: Level) -> Vec<Island> {
    let homes = around(size, size * 56 / 100, seatCount(size));
    let nearest = (0..homes.len()).flat_map(|i| (0..i).map(move |j| (i, j))).map(|(i, j)| gap(homes[i], homes[j])).min().unwrap_or(size);
    let radius = ((nearest - 14) / 2).min(size * 22 / 100 - 5);
    let shrink = match water { Level::Low => 100, Level::Normal => 96, Level::High => 80 };
    let radius = radius * shrink / 100;
    let mut islands: Vec<Island> = homes.into_iter().map(|at| Island { at, radius, coast: None, seat: None }).collect();
    let place = |i: i32, salt: i32| (hashUnitFx(i, salt, seed) * Fx::from_num(size)).to_num::<i32>();
    // Das maiores às menores: as pequenas ocupam o que sobra.
    let smallest = 8;
    let largest = (size / 14).max(18) * shrink / 100;
    // Com pouca água, mais ilhas nos espaços vazios.
    let attempts = match water { Level::Low => 120, Level::Normal => 60, Level::High => 25 } * (size / 128).max(1);
    for i in 0..attempts {
        let at = if i == 0 { (size / 2, size / 2) } else { (place(i, 1), place(i, 2)) };
        let edge = at.0.min(at.1).min(size - at.0).min(size - at.1) - 4;
        let room = islands.iter().map(|o| gap(o.at, at) - o.radius - 9).min().unwrap_or(size).min(edge);
        let wanted = largest - (largest - smallest) * i / attempts;
        if room >= smallest {
            islands.push(Island { at, radius: room.min(wanted.max(smallest)), coast: None, seat: None });
        }
    }
    islands
}

/// `archipelago`, guardado: os lugares das capitais e o terreno pedem as mesmas ilhas, uma vez depois da outra.
fn knownArchipelago(size: i32, seed: u64, water: Level, turn: usize) -> Vec<Island> {
    type Key = (i32, u64, Level, usize);
    static LAST: Mutex<Option<(Key, Vec<Island>)>> = Mutex::new(None);
    let key = (size, seed, water, turn);
    let mut last = LAST.lock().unwrap_or_else(|broken| broken.into_inner());
    if let Some((_, islands)) = last.as_ref().filter(|(known, _)| *known == key) {
        return islands.clone();
    }
    let islands = archipelago(size, seed, water, turn);
    *last = Some((key, islands.clone()));
    islands
}

/// As ilhas do Arquipélago, com contornos de ilhas de verdade. As das capitais têm todas a mesma área e formas
/// diferentes; as outras vão de terras grandes a rochedos. `turn` gira a roda das capitais, em dezesseis avos de volta.
fn archipelago(size: i32, seed: u64, water: Level, turn: usize) -> Vec<Island> {
    // Quatro ficam nos quadrantes; mais que isso, num círculo, a distâncias iguais dos vizinhos.
    let compass: &[Spot] = match seatCount(size) {
        4 => &[(74, 74), (-74, 74), (-74, -74), (74, -74)],
        6 => &[(100, 0), (50, 87), (-50, 87), (-100, 0), (-50, -87), (50, -87)],
        8 => &[(100, 0), (71, 71), (0, 100), (-71, 71), (-100, 0), (-71, -71), (0, -100), (71, -71)],
        _ => &[(100, 0), (81, 59), (31, 95), (-31, 95), (-81, 59), (-100, 0), (-81, -59), (-31, -95), (31, -95), (81, -59)],
    };
    // Com quatro não há o que girar: os quadrantes são o melhor uso do mapa.
    let turn = if compass.len() == 4 { 0 } else { turn };
    let (cos, sin) = coasts::direction(turn);
    let homes: Vec<Spot> = compass
        .iter()
        .map(|&(x, y)| {
            if turn == 0 {
                return (size / 2 + size * x * 34 / 10_000, size / 2 + size * y * 34 / 10_000);
            }
            let (px, py) = (Fx::from_num(size * x * 34) / Fx::from_num(10_000), Fx::from_num(size * y * 34) / Fx::from_num(10_000));
            (size / 2 + (px * cos - py * sin).to_num::<i32>(), size / 2 + (px * sin + py * cos).to_num::<i32>())
        })
        .collect();
    let nearest = (0..homes.len()).flat_map(|i| (0..i).map(move |j| (i, j))).map(|(i, j)| gap(homes[i], homes[j])).min().unwrap_or(size);
    let widest = ((nearest - 14) / 2).min(size * 22 / 100 - 5);
    let widest = if water == Level::High { widest * 84 / 100 } else { widest };
    // Um pouco menores, se com esse tamanho alguma não couber no lugar dela.
    let Some(mut islands) = (0..15).find_map(|less| homeIslands(&homes, widest * (106 - 4 * less) / 100, size, seed)) else {
        return islands(size, seed, water);
    };

    let random = |i: i32, salt: i32| hashUnitFx(i, salt, seed);
    let pick = |i: i32, salt: i32, count: usize| (random(i, salt) * Fx::from_num(count as i32)).to_num::<usize>();
    let largest = if water == Level::High { size / 16 } else { size / 11 };
    let (smallest, largest) = (4, largest.max(16));
    // Com pouca água, mais ilhas nos espaços vazios.
    let attempts = match water { Level::Low => 300, Level::Normal => 150, Level::High => 60 } * (size / 128).max(1);
    for i in 0..attempts {
        let place = |salt: i32| (random(i, salt) * Fx::from_num(size)).to_num::<i32>();
        // Primeiro uma no meio do mapa, à mesma distância de todos.
        let center = (size / 2, size / 2);
        let central = i < 40 && islands.len() == homes.len();
        let at = if central { center } else { (place(1), place(2)) };
        let coast = Some(Coast::new(pick(i, 3, coasts::COUNT), pick(i, 4, coasts::POSES)));
        // Das maiores às menores: as pequenas ocupam o que sobra.
        let wanted = if central { largest } else { smallest + (largest - smallest) * (attempts - i) / attempts };
        let found = [100, 75, 55, 40]
            .map(|pct| Island { at, radius: (wanted * pct / 100).max(smallest), coast, seat: None })
            .into_iter()
            .find(|island| hasSeaAround(island, &islands, size));
        islands.extend(found.filter(|island| !central || island.radius >= 11));
    }
    islands
}

/// Pontos da costa planejada: os vértices e o meio de cada trecho.
fn shoreline(island: &Island) -> Vec<(Fx, Fx)> {
    let (x, y) = (Fx::from_num(island.at.0), Fx::from_num(island.at.1));
    let points: Vec<(Fx, Fx)> = island.coast.iter().flat_map(|c| c.outline(Fx::from_num(island.radius))).map(|p| (p.0 + x, p.1 + y)).collect();
    let middle = |i: usize| {
        let (a, b) = (points[i], points[(i + 1) % points.len()]);
        ((a.0 + b.0) / Fx::from_num(2), (a.1 + b.1) / Fx::from_num(2))
    };
    (0..points.len()).flat_map(|i| [points[i], middle(i)]).collect()
}

/// Se a ilha cabe entre as outras com um canal navegável em volta, e sem encostar na borda do mapa.
fn hasSeaAround(island: &Island, others: &[Island], size: i32) -> bool {
    let shore = shoreline(island);
    let edge = Fx::from_num(3 + island.roughness() / 3);
    let far = Fx::from_num(size) - edge;
    shore.iter().all(|&(x, y)| x > edge && y > edge && x < far && y < far)
        && others.iter().all(|other| {
            // O ruído quase nunca chega ao extremo: um terço dele para cada lado, e o canal.
            let channel = -Fx::from_num(5 + (island.roughness() + other.roughness()) / 3);
            let at = (Fx::from_num(island.at.0), Fx::from_num(island.at.1));
            other.plan(at) < channel - Fx::from_num(island.radius * 4)
                || (shore.iter().all(|&p| other.plan(p) < channel) && shoreline(other).iter().all(|&p| island.plan(p) < channel))
        })
}

/// Uma ilha para cada capital, todas com o raio dado e cada uma com um contorno diferente. `None` se não couberem.
fn homeIslands(homes: &[Spot], radius: i32, size: i32, seed: u64) -> Option<Vec<Island>> {
    let mut islands: Vec<Island> = Vec::new();
    for (i, &at) in homes.iter().enumerate() {
        // Uma ordem sorteada das formas e dos lados para onde elas viram.
        let mut choices: Vec<(Fx, usize, usize)> = (0..coasts::ROOMY)
            .flat_map(|shape| (0..coasts::POSES).map(move |pose| (shape, pose)))
            .map(|(shape, pose)| (hashUnitFx((shape * coasts::POSES + pose) as i32, 70 + i as i32, seed), shape, pose))
            .collect();
        choices.sort();
        let found = choices.into_iter().find_map(|(_, shape, pose)| {
            if islands.iter().any(|o| o.coast.is_some_and(|c| c.shape == shape)) {
                return None;
            }
            let coast = Coast::new(shape, pose);
            // O contorno, e não o centro de massa dele, fica no meio do lugar.
            let bounds = coast.outline(Fx::from_num(radius)).fold([Fx::ZERO; 4], |[l, t, r, b], (x, y)| [l.min(x), t.min(y), r.max(x), b.max(y)]);
            let shift = |low: Fx, high: Fx| ((low + high) / Fx::from_num(2)).round().to_num::<i32>();
            let spot = (at.0 - shift(bounds[0], bounds[2]), at.1 - shift(bounds[1], bounds[3]));
            let mut island = Island { at: spot, radius, coast: Some(coast), seat: None };
            // Cada uma fica do lado dela da linha entre dois lugares vizinhos, para a seguinte também caber.
            let own = |&(x, y): &(Fx, Fx)| {
                // No mapa pequeno o meio, que sobraria estreito, fica para uma ilha sem dono.
                let middle = Fx::from_num(size / 2);
                let clear = size > 128 || length(x - middle, y - middle) > Fx::from_num(18);
                clear && homes.iter().filter(|&&other| other != at).all(|&(ox, oy)| {
                    let (dx, dy) = (Fx::from_num(ox - at.0), Fx::from_num(oy - at.1));
                    let away = length(dx, dy);
                    let along = ((x - Fx::from_num(at.0)) * dx + (y - Fx::from_num(at.1)) * dy) / away;
                    along < away / Fx::from_num(2) - Fx::from_num(3 + island.roughness() / 3)
                })
            };
            if !shoreline(&island).iter().all(own) || !hasSeaAround(&island, &[], size) {
                return None;
            }
            // A costa recortada não pode dar a um império bem mais terra que aos outros.
            let reach = 3 * radius;
            let area = (-reach..=reach)
                .flat_map(|dy| (-reach..=reach).map(move |dx| (Fx::from_num(spot.0 + dx), Fx::from_num(spot.1 + dy))))
                .filter(|&at| island.inland(seed, at) > hundredths(60))
                .count() as i32;
            // A faixa de praia que o mar cobre pesa mais nas ilhas pequenas.
            let expected = 314 - 500 / radius;
            if (area * 100 / (radius * radius) - expected).abs() > expected * 6 / 100 {
                return None;
            }
            let taken: Vec<Spot> = islands.iter().filter_map(|o| Some(o.seat?.0)).collect();
            island.seat = Some(harborSeat(&island, &taken, size, seed)?);
            Some(island)
        });
        islands.push(found?);
    }
    Some(islands)
}

/// O melhor lugar da ilha para uma capital: com o mar aberto logo à frente, terra para a montanha e os bosques dela, e
/// de preferência virado para o centro do mapa.
fn harborSeat(island: &Island, taken: &[Spot], size: i32, seed: u64) -> Option<(Spot, (Fx, Fx), i32)> {
    let step = (island.radius / 14).max(1);
    let reach = 2 * island.radius / step;
    let point = |v: i32| Fx::from_num(v);
    let inland = |at: (Fx, Fx)| island.inland(seed, at);
    let (cx, cy) = (point(size / 2 - island.at.0), point(size / 2 - island.at.1));
    let away = length(cx, cy).max(Fx::ONE);
    let mut best: Option<(Fx, (Spot, (Fx, Fx), i32))> = None;
    for (dx, dy) in (-reach..=reach).flat_map(|dy| (-reach..=reach).map(move |dx| (dx * step, dy * step))) {
        let spot = (island.at.0 + dx, island.at.1 + dy);
        let at = (point(spot.0), point(spot.1));
        let apart = match size { ..=128 => 40, ..=256 => 54, ..=512 => 94, _ => 140 };
        if taken.iter().any(|&other| gap(other, spot) < apart) || !(point(10)..point(17)).contains(&inland(at)) {
            continue;
        }
        for (ax, ay) in (0..16).map(coasts::direction) {
            // Os mesmos lugares que `coastal` dá à montanha e aos bosques.
            let offset = |ahead: i32, aside: i32| (at.0 + ax * point(ahead) - ay * point(aside), at.1 + ay * point(ahead) + ax * point(aside));
            let open = [18, 22, 27, 33].into_iter().all(|ahead| [-4, 0, 4].into_iter().all(|aside| inland(offset(ahead, aside)) < -Fx::ONE));
            if !open {
                continue;
            }
            for side in [1, -1] {
                let kit = [offset(-10, 10 * side), offset(-3, -11 * side), offset(3, 11 * side)].map(inland);
                let tightest = kit.into_iter().fold(point(9), Fx::min);
                if tightest < point(4) {
                    continue;
                }
                let score = tightest / Fx::from_num(3) + (ax * cx + ay * cy) / away * Fx::from_num(4);
                if best.as_ref().is_none_or(|(known, _)| score > *known) {
                    best = Some((score, (spot, (ax, ay), side)));
                }
            }
        }
    }
    best.map(|(_, seat)| seat)
}

/// O melhor lugar para uma capital do globo perto de onde ela ficou de verdade, com o mar à frente se houver.
fn worldSeat(relief: &Relief, home: Spot, seat: usize) -> Seat {
    const REACH: i32 = 8;
    const STEP: i32 = 3;
    let sector = relief.kind == MapKind::Sector;
    let point = |v: i32| Fx::from_num(v);
    let inland = |at: (Fx, Fx)| relief.inland(at).unwrap_or(Fx::ZERO);
    let mut best: Option<(Fx, Seat)> = None;
    // Onde só se chega ao rival pelo mar, o porto vale mais que a distância.
    let harbor = point(if !sector { 8 } else if relief.globe.as_ref().is_some_and(|g| g.isApart()) { 14 } else { 4 });
    for (dx, dy) in (-REACH..=REACH).flat_map(|dy| (-REACH..=REACH).map(move |dx| (dx * STEP, dy * STEP))) {
        let spot = (home.0 + dx, home.1 + dy);
        let at = (point(spot.0), point(spot.1));
        let room = inland(at);
        let edge = if sector { (18, 18) } else { (40, 30) };
        if room < point(10) || spot.0 < edge.0 || spot.1 < edge.1 || (sector && spot.0.max(spot.1) > relief.size - 18) {
            continue;
        }
        // Nem sai do próprio setor.
        if relief.globe.as_ref().is_some_and(|g| !g.isOwn(spot, relief.size, seat)) {
            continue;
        }
        // A cidade não fica dentro do rio nem encostada nele.
        if sector && relief.river(at).is_some_and(|bank| bank < point(11)) {
            continue;
        }
        for (ax, ay) in (0..16).map(coasts::direction) {
            let offset = |ahead: i32, aside: i32| (ax * point(ahead) - ay * point(aside), ay * point(ahead) + ax * point(aside));
            let depth = |ahead: i32, aside: i32| {
                let (ox, oy) = offset(ahead, aside);
                inland((at.0 + ox, at.1 + oy))
            };
            let sea = room < point(17) && [18, 22, 27].into_iter().all(|ahead| [-4, 0, 4].into_iter().all(|aside| depth(ahead, aside) < -Fx::ONE));
            for side in [1, -1] {
                let kit = [(-10, 10 * side), (-3, -11 * side), (3, 11 * side)];
                let tightest = kit.into_iter().map(|(ahead, aside)| depth(ahead, aside)).fold(point(9), Fx::min);
                if tightest < point(4) {
                    continue;
                }
                let port = if sea { harbor } else { Fx::ZERO };
                let score = tightest / point(3) + port - length(point(dx), point(dy)) / point(4);
                if best.as_ref().is_none_or(|(known, _)| score > *known) {
                    let spots = kit.map(|(ahead, aside)| offset(ahead, aside)).map(|(x, y)| (x.round().to_num::<i32>(), y.round().to_num::<i32>()));
                    best = Some((score, Seat { at: spot, peak: spots[0], woods: spots[1..].to_vec(), harbor: sea.then_some((ax, ay)) }));
                }
            }
        }
    }
    best.map_or_else(|| Seat { at: home, peak: (10, 10), woods: vec![(-10, -5), (5, -11)], harbor: None }, |(_, seat)| seat)
}

/// Onde acaba o continente das metrópoles e onde começa o outro, maior, em % da largura do mapa.
fn oldWorld(size: i32) -> i32 {
    if size <= 128 { 23 } else { 27 }
}
fn newWorld(size: i32) -> i32 {
    if size <= 128 { 65 } else { 64 }
}

/// Quanto o litoral de um dos continentes se afasta para leste na altura `y`: a curva larga dele, sem os recortes.
fn sweep(size: i32, seed: u64, y: Fx, continent: i32) -> Fx {
    let curve = fbmFx(y / Fx::from_num(size) * Fx::from_num(4), Fx::from_num(continent * 10), 2, seed ^ 0x5EA) - hundredths(50);
    curve * Fx::from_num(size) * hundredths(if continent == 0 { 12 } else { 20 })
}

/// Lugar de uma capital do Colonial e quanto o mar precisa avançar terra adentro até ela, em zigue-zague: uma no
/// litoral, a seguinte no fundo de um golfo.
fn port(size: i32, seed: u64, i: i32) -> (Spot, i32) {
    let y = size * (2 * i + 1) / (2 * seatCount(size));
    let beach = size * oldWorld(size) / 100 + sweep(size, seed, Fx::from_num(y), 0).to_num::<i32>() - 13;
    // Nenhum golfo é igual ao outro.
    let depth = size * 15 / 100 * (85 + (hashUnitFx(i, 91, seed) * Fx::from_num(40)).to_num::<i32>()) / 100;
    // O mapa pequeno não tem fundo para golfos: ali todas ficam no litoral.
    let depth = if i % 2 == 0 || size <= 128 { 0 } else { depth.min(170) };
    let beach = beach.max(15);
    ((beach - depth, y), depth)
}

struct Layout {
    seats: Vec<Seat>,
    peaks: Vec<Spot>,
    /// Bosques fora das capitais: centro e raio.
    groves: Vec<(Spot, i32)>,
    /// Lagoas do Deserto: centro e raio.
    ponds: Vec<(Spot, i32)>,
    resources: Vec<Spot>,
    towns: Vec<Spot>,
}

impl Layout {
    fn seats(relief: &Relief) -> Vec<Seat> {
        let (kind, size) = (relief.kind, relief.size);
        let count = seatCount(size);
        // Montanha para trás, bosques dos lados e o mar à frente.
        let coastal = |at: Spot, (dx, dy): (Fx, Fx), side: i32| {
            let side = Fx::from_num(side);
            let offset = |ahead: i32, aside: i32| {
                let (ahead, aside) = (Fx::from_num(ahead), Fx::from_num(aside) * side);
                ((dx * ahead - dy * aside).round().to_num(), (dy * ahead + dx * aside).round().to_num())
            };
            Seat { at, peak: offset(-10, 10), woods: vec![offset(-3, -11), offset(3, 11)], harbor: Some((dx, dy)) }
        };
        match kind {
            MapKind::Sector => relief.globe.iter().flat_map(|g| g.seats(size)).enumerate().map(|(i, home)| worldSeat(relief, home, i)).collect(),
            MapKind::World => globe::homes(size).map(|(_, home)| worldSeat(relief, home, 0)).collect(),
            _ if !relief.islands.is_empty() => relief.islands[..count as usize]
                .iter()
                .map(|island| {
                    if let Some((at, sea, side)) = island.seat {
                        return coastal(at, sea, side);
                    }
                    let half = Fx::from_num(size / 2);
                    let (dx, dy) = (half - Fx::from_num(island.at.0), half - Fx::from_num(island.at.1));
                    let away = length(dx, dy);
                    let ahead = (dx / away, dy / away);
                    // Na praia de frente para o centro do mapa.
                    let walk = Fx::from_num(island.radius - 13);
                    let at = |v: i32, d: Fx| v + (d * walk).round().to_num::<i32>();
                    coastal((at(island.at.0, ahead.0), at(island.at.1, ahead.1)), ahead, 1)
                })
                .collect(),
            MapKind::Colonial => (0..count)
                .map(|i| {
                    let (at, _) = port(size, relief.seed, i);
                    // A montanha fica do lado do meio do mapa, longe do canto.
                    coastal(at, (Fx::ONE, Fx::ZERO), if at.1 < size / 2 { 1 } else { -1 })
                })
                .collect(),
            _ => {
                let side = if kind == MapKind::Continent { size / 2 } else { size * 6 / 10 };
                let nudge = (size / 48).max(1);
                around(size, side, count)
                    .into_iter()
                    .map(|(x, y)| {
                        // O terreno mais aberto ali perto.
                        let open = |spot: Spot| {
                            (0..81)
                                .map(|i| (spot.0 + (i % 9 - 4) * 4, spot.1 + (i / 9 - 4) * 4))
                                .filter(|&spot| (hundredths(37)..hundredths(56)).contains(&relief.atTile(spot)))
                                .count() as i32
                        };
                        let (dx, dy) = (-3..=3)
                            .flat_map(|dy| (-3..=3).map(move |dx| (dx, dy)))
                            .max_by_key(|&(dx, dy)| (open((x + dx * nudge, y + dy * nudge)) * 3 - dx * dx - dy * dy, dx, dy))
                            .unwrap_or((0, 0));
                        let at = (x + dx * nudge, y + dy * nudge);
                        let (sx, sy) = outward(size as u32, size as u32, (at.0 as u32, at.1 as u32));
                        // Do lado oposto ao da montanha.
                        let mut woods = vec![(-10 * sx, -5 * sy), (5 * sx, -11 * sy)];
                        if kind == MapKind::Desert {
                            woods.truncate(1);
                        }
                        Seat { at, peak: (10 * sx, 10 * sy), woods, harbor: None }
                    })
                    .collect()
            }
        }
    }

    fn new(relief: &Relief) -> Self {
        let (kind, size) = (relief.kind, relief.size);
        let seats = Self::seats(relief);
        let mut layout = Self { seats, peaks: Vec::new(), groves: Vec::new(), ponds: Vec::new(), resources: Vec::new(), towns: Vec::new() };
        // Muito mais no Colonial, onde o continente maior existe para eles.
        let count = seatCount(size);
        let colonial = kind == MapKind::Colonial;
        let towns = if colonial { count * 3 / 2 } else if kind == MapKind::Sector { 3 } else { count / 3 };
        let resources = if kind == MapKind::World { 44 } else if kind == MapKind::Sector { 9 } else if colonial { count * 3 } else { count + 2 };
        // Nos aleatórios quem escolhe esses lugares é o mesmo código que serve aos mapas sem plano.
        if kind.isPreset() {
            layout.towns = if kind == MapKind::World {
                // Onde cada uma ficava; as que o relevo não deixa caber ficam de fora.
                globe::towns(size).filter_map(|(_, at)| relief.openNear(at, TOWN_ROOM + 2, 30)).filter(|&at| layout.clearance(at) >= TOWN_ROOM + 2).collect()
            } else {
                layout.spread(relief, towns, TOWN_ROOM + 2, 21)
            };
            // Os setores do Mapa-múndi têm terras estreitas, em que sobra pouco espaço.
            layout.resources = layout.spread(relief, resources, RESOURCE_ROOM + if kind == MapKind::Sector { 1 } else { 2 }, 31);
        }
        layout.scatterPeaks(relief);
        if matches!(kind, MapKind::Desert | MapKind::Sector) {
            layout.addOases(relief);
        }
        layout
    }

    /// Distância livre de um ponto até as capitais e o que já tem lugar.
    fn clearance(&self, at: Spot) -> i32 {
        let seats = self.seats.iter().map(|s| gap(s.at, at) - 16);
        let towns = self.towns.iter().map(|&t| gap(t, at) - TOWN_ROOM);
        let resources = self.resources.iter().map(|&t| gap(t, at) - RESOURCE_ROOM);
        let peaks = self.peaks.iter().map(|&t| gap(t, at) - PEAK_RADIUS - 3);
        let homes = self.seats.iter().map(|s| gap((s.at.0 + s.peak.0, s.at.1 + s.peak.1), at) - PEAK_RADIUS - 3);
        let ponds = self.ponds.iter().map(|&(t, radius)| gap(t, at) - radius - 4);
        seats.chain(towns).chain(resources).chain(peaks).chain(homes).chain(ponds).min().unwrap_or(i32::MAX)
    }

    /// Até `count` lugares com chão livre a `room` tiles em volta, longe uns dos outros e das capitais.
    fn spread(&self, relief: &Relief, count: i32, room: i32, salt: i32) -> Vec<Spot> {
        let size = relief.size;
        let mut chosen: Vec<Spot> = Vec::new();
        // Uma cidade independente não pode ficar à porta de um império.
        let fromSeats = if room > TOWN_ROOM { 32 } else if self.seats[0].harbor.is_some() { 18 } else { 20 };
        // No Colonial pequeno, com o mar largo, os recursos ficam mais perto das cidades.
        let tight = relief.kind == MapKind::Colonial && size <= 128 && room < TOWN_ROOM;
        let spare = if tight { RESOURCE_ROOM + 1 } else { room + 2 };
        let candidates: Vec<Spot> = (0..240 * count)
            .map(|i| {
                let pick = |salt: i32, side: i32| (relief.random(i, salt) * Fx::from_num(side)).to_num::<i32>();
                (pick(salt, relief.width), pick(salt + 1, size))
            })
            .filter(|&(x, _)| relief.kind != MapKind::Colonial || x > size * newWorld(size) / 100)
            // Nada no Ártico, onde ninguém passa.
            .filter(|&(_, y)| relief.kind != MapKind::World || y > size * 14 / 100)
            .filter(|&at| self.seats.iter().all(|s| gap(s.at, at) >= fromSeats))
            .filter(|&at| self.clearance(at) >= spare && relief.isOpen(at, room))
            .collect();
        for _ in 0..count {
            // O mais afastado de tudo que já tem lugar.
            let edge = |(x, y): Spot| 2 * x.min(y).min(relief.width - x).min(size - y);
            let away = |at: Spot| chosen.iter().map(|&o| gap(o, at) - room).min().unwrap_or(size).min(self.clearance(at)).min(edge(at));
            let Some(&best) = candidates.iter().max_by_key(|&&at| (away(at), at)) else { break };
            if away(best) < room {
                break;
            }
            chosen.push(best);
        }
        if relief.kind == MapKind::Colonial && (chosen.len() as i32) < count {
            // Escolher sempre o mais longe desperdiça espaço: tenta encaixá-los em outras ordens.
            for start in (0..candidates.len()).step_by((candidates.len() / 40).max(1)) {
                let mut packed: Vec<Spot> = Vec::new();
                for &at in candidates.iter().cycle().skip(start).take(candidates.len()) {
                    let (x, y) = at;
                    let free = packed.iter().all(|&o| gap(o, at) >= 2 * room) && 2 * x.min(y).min(size - x).min(size - y) >= room;
                    if free && (packed.len() as i32) < count {
                        packed.push(at);
                    }
                }
                if packed.len() > chosen.len() {
                    chosen = packed;
                }
            }
        }
        chosen
    }

    /// Ferro por todo o mapa: cada quadrado sem serra própria ganha uma montanha.
    fn scatterPeaks(&mut self, relief: &Relief) {
        let size = relief.size;
        let square = match size { ..=128 => 42, SECTOR => 40, _ => 56 };
        let columns = relief.width / square;
        for cell in 0..columns * (size / square) {
            let (x0, y0) = (cell % columns * square, cell / columns * square);
            let rocky = (0..49).filter(|i| relief.atTile((x0 + 3 + i % 7 * 7, y0 + 3 + i / 7 * 7)) >= hundredths(65)).count() >= 2;
            let homes = self.seats.iter().any(|s| {
                let (x, y) = (s.at.0 + s.peak.0 - x0, s.at.1 + s.peak.1 - y0);
                (0..square).contains(&x) && (0..square).contains(&y)
            });
            // Um sorteio decide quais ficam sem ferro, se ele deve ser raro.
            let skipped = relief.options.iron == Level::Low && relief.random(cell, 47) < hundredths(60);
            if rocky || homes || skipped {
                continue;
            }
            let spot = (0..30)
                .map(|i| {
                    let pick = |salt: i32| 5 + (relief.random(cell * 30 + i, salt) * Fx::from_num(square - 10)).to_num::<i32>();
                    (x0 + pick(41), y0 + pick(43))
                })
                .find(|&at| self.clearance(at) >= PEAK_RADIUS + 5 && relief.isOpen(at, 7));
            self.peaks.extend(spot);
            if relief.options.iron == Level::High {
                let second = (0..30)
                    .map(|i| {
                        let pick = |salt: i32| 5 + (relief.random(cell * 30 + i, salt) * Fx::from_num(square - 10)).to_num::<i32>();
                        (x0 + pick(61), y0 + pick(63))
                    })
                    .find(|&at| self.clearance(at) >= PEAK_RADIUS + 5 && relief.isOpen(at, 7));
                self.peaks.extend(second);
            }
        }
    }

    /// No Deserto a madeira está nos oásis: uma lagoa com mata em volta em cada região.
    fn addOases(&mut self, relief: &Relief) {
        let size = relief.size;
        let square = match size { ..=128 => 42, SECTOR => 40, _ => 64 };
        let columns = size / square;
        for cell in 0..columns * columns {
            let (x0, y0) = (cell % columns * square, cell / columns * square);
            let spot = (0..30)
                .map(|i| {
                    let pick = |salt: i32| 6 + (relief.random(cell * 30 + i, salt) * Fx::from_num(square - 12)).to_num::<i32>();
                    (x0 + pick(51), y0 + pick(53))
                })
                .filter(|&at| relief.globe.as_ref().is_none_or(|g| g.climate(at, size) == Climate::Desert))
                .find(|&at| self.clearance(at) >= 9 && relief.isOpen(at, 7));
            if let Some(at) = spot {
                self.ponds.push((at, 2));
                let (dx, dy) = [(4, 1), (-4, 2), (1, -4), (-1, 4)][(cell % 4) as usize];
                self.groves.push(((at.0 + dx, at.1 + dy), 2));
                self.groves.push(((at.0 - dy, at.1 + dx), 1));
            }
        }
    }
}

impl Draft {
    /// O rascunho de um mapa planejado, antes de abrir estradas.
    pub(crate) fn planned(relief: &Relief, width: u32, height: u32) -> Self {
        let kind = relief.kind;
        let layout = Layout::new(relief);
        let point = |v: i32| Fx::from_num(v);
        let columns = width as usize + 1;
        let mut heights: Vec<Fx> = (0..(width + 1) * (height + 1))
            .map(|i| shapeElevation(relief.at((Fx::from_num(i % (width + 1)), Fx::from_num(i / (width + 1))))))
            .collect();
        // Aplica `shape(altura, dx, dy)` aos vértices a até `reach` de um ponto.
        let mut reshape = |(cx, cy): Spot, reach: i32, shape: &dyn Fn(Fx, Fx, Fx) -> Fx| {
            for y in (cy - reach).max(0)..=(cy + reach).min(height as i32) {
                for x in (cx - reach).max(0)..=(cx + reach).min(width as i32) {
                    let level = &mut heights[y as usize * columns + x as usize];
                    *level = shape(*level, point(x - cx), point(y - cy));
                }
            }
        };
        let flat = hundredths(60);
        let mut flatten = |at: Spot, inner: i32, outer: i32| {
            reshape(at, outer, &|h, dx, dy| lerpFx(flat, h, ramp(length(dx, dy), point(inner), point(outer))));
        };
        layout.seats.iter().for_each(|s| flatten(s.at, 9, 17));
        layout.towns.iter().for_each(|&at| flatten(at, TOWN_ROOM + 1, TOWN_ROOM + 5));
        layout.resources.iter().for_each(|&at| flatten(at, RESOURCE_ROOM + 1, RESOURCE_ROOM + 5));
        for &(at, radius) in &layout.ponds {
            reshape(at, radius + 4, &|h, dx, dy| {
                lerpFx(-hundredths(45), h, ramp(length(dx, dy), point(radius) - Fx::ONE, point(radius + 2)))
            });
        }
        for seat in &layout.seats {
            let Some((ahead, aside)) = seat.harbor else { continue };
            // A enseada: mar aberto a partir de 12 tiles da capital.
            reshape(seat.at, 28, &|h, dx, dy| {
                let (out, off) = (dx * ahead + dy * aside, (dx * aside - dy * ahead).abs());
                // Só até o mar: mais longe, cortaria a ilha da frente.
                let far = if kind == MapKind::Colonial { 25 } else { 19 };
                let sea = ramp(out, point(11), point(14)) * (Fx::ONE - ramp(off, point(4), point(8))) * (Fx::ONE - ramp(out, point(far), point(far + 3)));
                h.min(lerpFx(h, -hundredths(90), sea))
            });
        }
        let homePeaks: Vec<Spot> = layout.seats.iter().map(|s| (s.at.0 + s.peak.0, s.at.1 + s.peak.1)).collect();
        let peaks: Vec<Spot> = homePeaks.iter().chain(&layout.peaks).copied().collect();
        raisePeaks(&mut heights, width, height, relief.seed, &peaks);

        let tiles = (width * height) as usize;
        let mut moisture: Vec<Fx> = (0..width * height)
            .map(|i| {
                let at = (Fx::from_num(i % width), Fx::from_num(i / width));
                let wet = fbmFx(over(at.0, 10), over(at.1, 10), 3, relief.seed ^ 0x517C);
                let Some(globe) = &relief.globe else { return wet };
                let climate = match globe.climate(((i % width) as i32, (i / width) as i32), relief.size) {
                    _ if kind == MapKind::World => 0,
                    // Quanto a umidade que faz uma mata, em `MapKind::woods`, muda de um clima para outro.
                    Climate::Desert => -19,
                    Climate::Tropical => 10,
                    Climate::Snow => 2,
                    Climate::Temperate => 0,
                };
                wet + globe.wood(at, relief.size) + hundredths(climate)
            })
            .collect();
        let mut cleared = vec![false; tiles];
        let disc = |(cx, cy): Spot, radius: i32| {
            let (w, h) = (width as i32, height as i32);
            ((cy - radius).max(0)..=(cy + radius).min(h - 1))
                .flat_map(move |y| ((cx - radius).max(0)..=(cx + radius).min(w - 1)).map(move |x| (x, y)))
                .filter(move |&(x, y)| (x - cx).pow(2) + (y - cy).pow(2) <= radius * radius)
                .map(move |(x, y)| (y * w + x) as usize)
        };
        layout.seats.iter().flat_map(|s| disc(s.at, 8)).for_each(|i| cleared[i] = true);
        homePeaks.iter().flat_map(|&p| disc(p, 8)).for_each(|i| cleared[i] = true);
        if relief.hasCoasts() || matches!(kind, MapKind::Colonial | MapKind::World | MapKind::Sector) {
            // Praia livre na enseada, para o Estaleiro.
            for seat in &layout.seats {
                let Some((ahead, aside)) = seat.harbor else { continue };
                let quay = |v: i32, d: Fx| v + (d * point(11)).round().to_num::<i32>();
                disc((quay(seat.at.0, ahead), quay(seat.at.1, aside)), 5).for_each(|i| cleared[i] = true);
            }
        }
        layout.towns.iter().flat_map(|&t| disc(t, TOWN_ROOM)).for_each(|i| cleared[i] = true);
        layout.resources.iter().flat_map(|&t| disc(t, RESOURCE_ROOM)).for_each(|i| cleared[i] = true);
        for seat in &layout.seats {
            for &(dx, dy) in &seat.woods {
                disc((seat.at.0 + dx, seat.at.1 + dy), 3).for_each(|i| moisture[i] = Fx::ONE);
            }
        }
        layout.groves.iter().flat_map(|&(at, radius)| disc(at, radius)).for_each(|i| moisture[i] = Fx::ONE);

        let reserve = |list: &[Spot], kind: SiteKind| -> Vec<MapSite> {
            list.iter().map(|&(x, y)| MapSite { tile: (x as u32, y as u32), kind }).collect()
        };
        let sites = [reserve(&layout.towns, SiteKind::City), reserve(&layout.resources, SiteKind::Resource)].concat();
        let half = hundredths(50);
        let river: Vec<bool> = if matches!(kind, MapKind::Tropical | MapKind::Sector) {
            let dry: Vec<bool> = {
                let mut dry = vec![false; tiles];
                layout.seats.iter().flat_map(|s| disc(s.at, 9)).for_each(|i| dry[i] = true);
                layout.towns.iter().flat_map(|&t| disc(t, TOWN_ROOM)).for_each(|i| dry[i] = true);
                layout.resources.iter().flat_map(|&t| disc(t, RESOURCE_ROOM)).for_each(|i| dry[i] = true);
                peaks.iter().flat_map(|&t| disc(t, PEAK_RADIUS + 3)).for_each(|i| dry[i] = true);
                dry
            };
            (0..width * height)
                .map(|i| {
                    let at = (Fx::from_num(i % width) + half, Fx::from_num(i / width) + half);
                    !dry[i as usize] && relief.river(at).is_some_and(|away| away < Fx::ZERO)
                        // No mar e nos lagos ele acaba.
                        && relief.inland(at).is_none_or(|inland| inland > Fx::ZERO)
                })
                .collect()
        } else {
            Vec::new()
        };
        Self {
            width,
            height,
            heights,
            moisture,
            woods: hundredths(relief.woods()),
            cleared,
            homePeaks,
            start: (layout.seats[0].at.0 as u32, layout.seats[0].at.1 as u32),
            keepsSea: kind.keepsSea() || !relief.islands.is_empty(),
            river,
            sites,
            tiles: Vec::new(),
        }
    }

    /// Escava o leito dos rios, depois de o terreno de cada tile já estar decidido.
    pub(crate) fn digRivers(&mut self) {
        for i in (0..self.tiles.len()).filter(|&i| self.tiles[i] == TerrainType::River) {
            for corner in self.corners(i as u32 % self.width, i as u32 / self.width) {
                self.heights[corner] = self.heights[corner].min(-hundredths(16));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::map::MapGrid;
    use crate::mapgen::{MapPlan, MapSize};

    fn draw(plan: MapPlan, players: usize, name: &str, folder: &std::path::Path) {
        let started = std::time::Instant::now();
        let seats = plan.startSites(players);
        let sited = started.elapsed();
        let map = plan.generate(&seats);
        println!("{name}: lugares em {sited:?}, tudo em {:?}", started.elapsed());
        let n = plan.width();
        let climates = globe::climates(&plan).filter(|_| plan.kind == MapKind::Sector);
        let climate = |i: usize| climates.as_ref().map_or(Climate::Temperate, |grid| {
            let columns = grid.len().isqrt();
            grid[i / n as usize * columns / n as usize * columns + i % n as usize * columns / n as usize]
        });
        let mut pixels: Vec<[u8; 3]> = map.tiles().iter().enumerate().map(|(i, t)| match t {
            TerrainType::Water => [70, 110, 160],
            TerrainType::Sand => [225, 205, 150],
            TerrainType::Grass => match climate(i) {
                Climate::Temperate => [150, 180, 100],
                Climate::Desert => [235, 200, 130],
                Climate::Snow => [235, 240, 245],
                Climate::Tropical => [100, 170, 70],
            },
            TerrainType::Forest => [40, 90, 40],
            TerrainType::Hill => [175, 160, 100],
            TerrainType::Mountain => [90, 90, 95],
            TerrainType::River => [90, 200, 230],
        }).collect();
        let mut mark = |(x, y): (u32, u32), color: [u8; 3], r: u32| {
            for (dx, dy) in (0..=2 * r).flat_map(|dy| (0..=2 * r).map(move |dx| (dx, dy))) {
                pixels[((y + dy - r) * n + x + dx - r) as usize] = color;
            }
        };
        seats.into_iter().for_each(|s| mark(s, [255, 0, 0], n / 100));
        for site in &map.sites {
            mark(site.tile, if site.kind == SiteKind::City { [255, 0, 255] } else { [255, 255, 0] }, n / 128);
        }
        let mut out = format!("P6 {n} {} 255\n", plan.side).into_bytes();
        pixels.iter().for_each(|p| out.extend(p));
        std::fs::write(folder.join(format!("{name}.ppm")), out).unwrap();
    }

    /// `ROE_DUMP_MAPS=pasta cargo test -p roeSim dumpMaps` grava cada mapa em PPM; com `ROE_ONLY_SECTORS=1`, só os
    /// dos setores do Mapa-múndi.
    #[test]
    fn dumpMaps() {
        let Some(folder) = std::env::var_os("ROE_DUMP_MAPS").map(std::path::PathBuf::from) else { return };
        for (i, (a, b)) in crate::data::GameData::loadDefault().world.pairs().into_iter().enumerate() {
            let seed = globe::Front::between(a, b).unwrap().seed();
            draw(MapPlan { kind: MapKind::Sector, side: globe::FRONT_SIDE, seed, ..Default::default() }, 2, &format!("s-{i:02}-{a}-{b}"), &folder);
        }
        if std::env::var_os("ROE_ONLY_SECTORS").is_some() {
            return;
        }
        draw(MapPlan { kind: MapKind::World, side: 1024, ..Default::default() }, 15, "globe", &folder);
        if std::env::var_os("ROE_ONLY_GLOBE").is_some() {
            return;
        }
        for size in MapSize::ALL {
            let side = size.tiles();
            for kind in MapKind::PRESETS {
                let plan = MapPlan { kind, side, ..Default::default() };
                draw(plan, size.maxOpponents() + 1, &format!("p-{side}-{kind:?}"), &folder);
            }
            for (i, kind) in MapKind::RANDOM.into_iter().enumerate() {
                draw(MapPlan { kind, side, seed: 5, ..Default::default() }, size.maxOpponents() + 1, &format!("r-{side}-{kind:?}"), &folder);
                let level = |n: usize| [Level::Low, Level::High][(i + n) % 2];
                let options = MapOptions { water: level(0), wood: level(1), iron: level(0), ocean: i % 3 != 2, islands: i % 3 == 2, coasts: true };
                draw(MapPlan { kind, side, seed: 5, options }, 2 + i, &format!("o-{side}-{kind:?}"), &folder);
            }
        }
    }

    /// Cada mapa planejado, com os lugares de todas as capitais: os pré-definidos e alguns de ilhas.
    fn everyPlan(check: impl Fn(&MapGrid, &[(u32, u32)], MapKind, &str) + Sync) {
        let check = &check;
        std::thread::scope(|scope| {
            for size in MapSize::ALL {
                let islands = [Level::Low, Level::Normal, Level::High].into_iter().enumerate().map(|(i, water)| MapPlan {
                    kind: MapKind::RANDOM[i * 2],
                    seed: 7 + i as u64,
                    options: MapOptions { water, islands: true, coasts: i != 1, ..Default::default() },
                    side: size.tiles(),
                });
                let presets = MapKind::PRESETS.into_iter().map(|kind| MapPlan { kind, side: size.tiles(), ..Default::default() });
                for plan in presets.chain(islands) {
                    scope.spawn(move || {
                        let sites = plan.startSites(size.maxOpponents() + 1);
                        check(&plan.generate(&sites), &sites, plan.kind, &format!("{:?} {size:?}", plan.kind));
                    });
                }
            }
        });
    }

    fn near(map: &MapGrid, (x, y): (u32, u32), reach: u32) -> impl Iterator<Item = (u32, u32)> {
        let (w, h) = (map.width, map.height);
        (y.saturating_sub(reach)..(y + reach + 1).min(h))
            .flat_map(move |ty| (x.saturating_sub(reach)..(x + reach + 1).min(w)).map(move |tx| (tx, ty)))
            .filter(move |&(tx, ty)| tx.abs_diff(x).pow(2) + ty.abs_diff(y).pow(2) <= reach * reach)
    }

    /// Todo império começa com espaço, mata, ferro e, nos mapas com mar no meio, um porto; e longe dos outros.
    #[test]
    fn everyCapitalStartsWithWhatItNeeds() {
        everyPlan(|map, sites, kind, name| {
            assert_eq!(sites.len(), seatCount(map.width as i32) as usize, "{name}");
            for (i, &at) in sites.iter().enumerate() {
                let is = |tile: (u32, u32), wanted| map.tile(tile.0, tile.1) == Some(wanted);
                assert!(near(map, at, 7).all(|t| map.isPassableTile(t.0, t.1) && !is(t, TerrainType::River)), "{name} {at:?}: sem espaço");
                let beside = |wanted: TerrainType, reach: u32| {
                    near(map, at, reach)
                        .filter(|&(x, y)| (0..4).all(|i| map.isPassableTile(x + i % 2, y + i / 2)))
                        .filter(|&(x, y)| (0..36).any(|i| map.tile((x + i % 6).wrapping_sub(2), (y + i / 6).wrapping_sub(2)) == Some(wanted)))
                        .count()
                };
                let camps = beside(TerrainType::Forest, 14);
                assert!(camps >= if kind == MapKind::Desert { 12 } else { 40 }, "{name} {at:?}: {camps} lugares para madeireiras");
                let mines = beside(TerrainType::Mountain, 16);
                assert!(mines >= 20, "{name} {at:?}: {mines} lugares para minas");
                if map.hasOverseas() && kind != MapKind::Continent {
                    let docks = beside(TerrainType::Water, 15);
                    assert!(docks >= 6, "{name} {at:?}: {docks} lugares para estaleiros");
                }
                for &other in &sites[..i] {
                    let away = gap((at.0 as i32, at.1 as i32), (other.0 as i32, other.1 as i32));
                    assert!(away >= match map.width { 128 => 32, 256 => 46, 512 => 90, _ => 130 }, "{name}: capitais a {away} tiles");
                }
            }
        });
    }

    /// Qualquer semente encontra lugar para uma ilha irregular por império, sem recorrer às redondas.
    #[test]
    fn randomIslandsAlwaysHaveCoasts() {
        std::thread::scope(|scope| {
            for (k, size) in MapSize::ALL.into_iter().enumerate() {
                scope.spawn(move || {
                    let mut smallest = i32::MAX;
                    for seed in 0..[60, 24, 16, 12][k] {
                        let water = [Level::Normal, Level::Low, Level::High][seed as usize % 3];
                        let options = MapOptions { water, islands: true, coasts: true, ..Default::default() };
                        let relief = Relief::new(MapKind::RANDOM[seed as usize % 6], size.tiles(), size.tiles(), seed * 7919 + 1, options);
                        assert!(relief.hasCoasts(), "{size:?} semente {seed}: ilhas redondas");
                        smallest = smallest.min(relief.islands[0].radius);
                    }
                    println!("{size:?}: a menor ilha de império tem raio {smallest}");
                });
            }
        });
    }

    /// Nada de círculos: as ilhas do Arquipélago têm baías e pontas, e as dos impérios têm terra parecida.
    #[test]
    fn archipelagoIslandsAreIrregularAndFair() {
        everyPlan(|map, sites, kind, name| {
            if kind != MapKind::Archipelago {
                return;
            }
            let mut lands: std::collections::BTreeMap<u16, Vec<(i32, i32)>> = Default::default();
            for i in 0..map.tiles().len() as u32 {
                let (x, y) = (i % map.width, i / map.width);
                if let Some(land) = map.landAt(x, y) {
                    lands.entry(land).or_default().push((x as i32, y as i32));
                }
            }
            // Quanto do menor círculo em volta do centro da ilha ela enche, em %.
            let fullness = |tiles: &[(i32, i32)]| {
                let n = tiles.len() as i32;
                let center = (tiles.iter().map(|t| t.0).sum::<i32>() / n, tiles.iter().map(|t| t.1).sum::<i32>() / n);
                let reach = tiles.iter().map(|&t| gap(t, center)).max().unwrap() + 1;
                n * 700 / (22 * reach * reach)
            };
            let homes: Vec<&Vec<(i32, i32)>> = sites.iter().map(|s| &lands[&map.landAt(s.0, s.1).unwrap()]).collect();
            for (home, site) in homes.iter().zip(sites) {
                assert!(fullness(home) < 72, "{name}: a ilha de {site:?} enche {}% do círculo", fullness(home));
            }
            let (small, large) = (homes.iter().map(|h| h.len()).min().unwrap(), homes.iter().map(|h| h.len()).max().unwrap());
            assert!(small * 100 >= large * 80, "{name}: ilhas de {small} a {large} tiles");
            let others: Vec<i32> = lands.values().filter(|l| l.len() >= 150).map(|l| fullness(l)).collect();
            let average = others.iter().sum::<i32>() / others.len() as i32;
            println!("{name}: impérios de {small} a {large} tiles, {} ilhas, enchem {average}% do círculo", lands.len());
            assert!(average < 62, "{name}: {average}%");
        });
    }

    #[test]
    fn everyMapKeepsItsCharacter() {
        everyPlan(|map, sites, kind, name| {
            let count = |t| map.countTerrain(t);
            let tiles = map.tiles().len();
            let land = tiles - count(TerrainType::Water);
            let woods = count(TerrainType::Forest) * 1000 / land;
            let coast = (0..map.width).flat_map(|i| [(i, 0), (i, map.height - 1), (0, i), (map.width - 1, i)]);
            let drowned = coast.clone().filter(|&(x, y)| map.tile(x, y) == Some(TerrainType::Water)).count();
            assert_eq!(count(TerrainType::River) > 0, kind == MapKind::Tropical, "{name}");
            match kind {
                MapKind::GreatPlain => assert_eq!(count(TerrainType::Water) + count(TerrainType::River), 0, "{name}"),
                MapKind::Continent => {
                    assert_eq!(drowned, coast.count(), "{name}: o oceano cerca tudo");
                    assert!(sites.iter().all(|&s| map.sameLand(s, sites[0])), "{name}");
                    assert!(land * 100 > tiles * 45, "{name}");
                }
                MapKind::Desert => assert!((4..40).contains(&woods), "{name}: {woods} por mil de mata"),
                MapKind::Tropical => assert!(woods > 220, "{name}: {woods} por mil de mata"),
                MapKind::Colonial => {
                    assert!(sites.iter().all(|&s| map.sameLand(s, sites[0])), "{name}: impérios na mesma terra");
                    let ours = map.landAt(sites[0].0, sites[0].1);
                    let size = |wanted: &dyn Fn(Option<u16>) -> bool| {
                        (0..tiles as u32).filter(|i| wanted(map.landAt(i % map.width, i / map.width))).count()
                    };
                    let (old, new) = (size(&|l| l == ours), size(&|l| l.is_some() && l != ours));
                    assert!(new * 100 > old * 130 && new * 100 < old * 180, "{name}: {old} e {new}");
                    assert!(map.sites.iter().all(|s| !map.sameLand(s.tile, sites[0])), "{name}: reservados na terra maior");
                    // Um mar de verdade, e não um rio: quase um terço do mapa, e largo em toda a extensão.
                    let sea: Vec<usize> = (0..map.height)
                        .map(|y| (0..map.width).filter(|&x| map.tile(x, y) == Some(TerrainType::Water)).count() * 100 / map.width as usize)
                        .collect();
                    let average = sea.iter().sum::<usize>() / sea.len();
                    assert!(average >= 37 && sea.iter().all(|&w| w >= 26), "{name}: mar de {average}%, {:?}% no mais estreito", sea.iter().min());
                    // Sem oceano em volta: os continentes vão até a borda, e só o mar do meio a toca, em cima e embaixo.
                    let edge = |x: u32| (0..map.height).filter(|&y| map.tile(x, y) == Some(TerrainType::Water)).count();
                    assert_eq!((edge(0), edge(map.width - 1)), (0, 0), "{name}: mar na borda");
                    assert!(drowned * 100 < 2 * map.width as usize * 50, "{name}: {drowned} tiles de mar na borda");
                }
                _ if map.hasOverseas() => {
                    for (i, &site) in sites.iter().enumerate() {
                        assert!(sites[..i].iter().all(|&other| !map.sameLand(site, other)), "{name}: cada um na sua ilha");
                    }
                }
                _ => {}
            }
            // Só os mapas de ilhas têm outra terra a alcançar.
            let isles = matches!(kind, MapKind::Archipelago | MapKind::Colonial) || !kind.isPreset();
            assert!(!isles || map.hasOverseas(), "{name}");
        });
    }

    /// Dentro de cada terra, todo tile pisável se liga aos outros.
    #[test]
    fn eachLandIsOnePiece() {
        everyPlan(|map, _, _, name| {
            let w = map.width;
            let mut seen = vec![false; map.tiles().len()];
            let mut pieces = std::collections::BTreeMap::new();
            for start in 0..seen.len() as u32 {
                let at = (start % w, start / w);
                if seen[start as usize] || !map.isPassableTile(at.0, at.1) {
                    continue;
                }
                seen[start as usize] = true;
                let mut open = vec![at];
                while let Some((x, y)) = open.pop() {
                    for (nx, ny) in [(x + 1, y), (x.wrapping_sub(1), y), (x, y + 1), (x, y.wrapping_sub(1))] {
                        if map.isPassableTile(nx, ny) && !std::mem::replace(&mut seen[(ny * w + nx) as usize], true) {
                            open.push((nx, ny));
                        }
                    }
                }
                *pieces.entry(map.landAt(at.0, at.1)).or_insert(0) += 1;
            }
            assert!(pieces.values().all(|&n| n == 1), "{name}: {pieces:?}");
        });
    }

    #[test]
    fn reservedSitesAreOpenAndFarFromCapitals() {
        everyPlan(|map, sites, kind, name| {
            if !kind.isPreset() {
                return;
            }
            let count = |wanted: SiteKind| map.sites.iter().filter(|s| s.kind == wanted).count();
            let (resources, cities) = (count(SiteKind::Resource), count(SiteKind::City));
            let small = kind == MapKind::Archipelago && map.width <= 256;
            assert!(resources >= if small { map.width as usize / 128 } else { sites.len() } && (small || cities >= 1), "{name}: {resources} e {cities}");
            assert!(kind != MapKind::Colonial || (resources >= if map.width == 128 { 8 } else { 3 * sites.len() - 1 } && cities * 2 >= 3 * sites.len() - 2), "{name}: {resources} e {cities}");
            for site in &map.sites {
                let (room, away) = if site.kind == SiteKind::City { (6, 30) } else { (2, 18) };
                let open = near(map, site.tile, room).all(|(x, y)| map.isPassableTile(x, y) && map.tile(x, y) != Some(TerrainType::River));
                assert!(open, "{name}: {site:?} fechado: {:?}", near(map, site.tile, room + 1).map(|(x, y)| map.tile(x, y).unwrap()).collect::<Vec<_>>());
                assert!(sites.iter().all(|&(x, y)| x.abs_diff(site.tile.0).pow(2) + y.abs_diff(site.tile.1).pow(2) >= away * away), "{name}: {site:?}");
            }
        });
    }

    /// O mapa pré-definido é o mesmo para qualquer semente e número de impérios; com menos deles, os lugares são
    /// alguns dos conhecidos.
    #[test]
    fn presetsNeverChange() {
        for kind in MapKind::PRESETS {
            let plan = |seed| MapPlan { kind, side: 128, seed, options: MapOptions { islands: seed == 9, ..Default::default() } };
            let all = plan(1).startSites(4);
            let two = plan(9).startSites(2);
            assert!(two.iter().all(|s| all.contains(s)), "{kind:?}");
            let (a, b) = (plan(1).generate(&all), plan(9).generate(&two));
            assert!(a.tiles() == b.tiles() && a.heights() == b.heights() && a.sites == b.sites && a.seed == b.seed, "{kind:?}");
        }
    }
}
