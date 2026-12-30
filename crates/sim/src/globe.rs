//! A Terra nos mapas: o globo inteiro da Grande partida, com a capital de cada civilização, e o pedaço dele que junta
//! dois setores do Mapa-múndi (`front.rs`). Diz onde é terra, serra, rio, mata e cada clima. Os contornos vêm de `packaging/globe.mjs` e
//! `packaging/sectors.mjs`, já projetados; aqui viram grades, que o gerador consulta ponto a ponto.

mod front;
mod sectors;
mod shapes;

use std::sync::{Arc, Mutex, OnceLock};

use crate::map::Climate;
use crate::mapgen::{MapKind, MapPlan, fbmFx, hundredths, over};
use crate::math::Fx;
use front::Sides;
pub use front::{FRONT_SIDE, Front};
use shapes::{CLIMATES, HEIGHT, HOMES, LAKES, LAND, RIDGES, TOWNS, WIDTH, WOODS};

/// Lado de um quadrado das grades, em unidades do globo.
const CELL: i32 = 4;

type Point = (i32, i32);

/// Quantas vezes o mapa é mais largo que alto.
pub(crate) const ASPECT: u32 = (WIDTH / HEIGHT) as u32;

pub(crate) struct Globe {
    /// Distância até a costa, positiva em terra, em décimos de unidade.
    inland: Vec<i16>,
    /// Quanto o ponto está numa serra, de 0 a 100, no alto da crista.
    ridge: Vec<u8>,
    /// Centésimos de umidade a mais ou a menos.
    wood: Vec<i8>,
    /// Distância até a margem do rio mais próximo, negativa dentro dele, em décimos de unidade.
    river: Vec<i16>,
    /// Centésimos de relevo a mais, nos planaltos.
    high: Vec<i8>,
    climate: Vec<Climate>,
    /// Só nas partidas do Mapa-múndi.
    sides: Option<Sides>,
    columns: i32,
    rows: i32,
}

/// Até onde se mede a distância de um rio, em unidades.
const RIVERSIDE: i32 = 200;
/// Faixa verde das margens de um rio que cruza o deserto, em décimos de unidade: uns 5 tiles.
const GREEN: i16 = 320;

/// De `(x, y)` do globo a tiles, num mapa com `side` tiles de altura.
fn toTile((x, y): (i32, i32), side: i32) -> (i32, i32) {
    (x * side / HEIGHT, y * side / HEIGHT)
}

/// Onde a capital de uma civilização deve ficar, num mapa com `side` tiles de altura.
pub(crate) fn homes(side: i32) -> impl Iterator<Item = (&'static str, (i32, i32))> {
    HOMES.iter().map(move |&(nation, at)| (nation, toTile(at, side)))
}

/// A posição da civilização na lista de capitais.
pub(crate) fn homeIndex(nation: &str) -> Option<usize> {
    HOMES.iter().position(|(id, _)| *id == nation)
}

/// As cidades independentes, com o `id` delas em `data/sites.ron`.
pub(crate) fn towns(side: i32) -> impl Iterator<Item = (&'static str, (i32, i32))> {
    TOWNS.iter().map(move |&(id, at)| (id, toTile(at, side)))
}

/// Quanto o ponto se afasta de um segmento.
fn off((ax, ay): Point, (bx, by): Point, (x, y): Point) -> Fx {
    let (ex, ey, px, py) = (bx - ax, by - ay, x - ax, y - ay);
    let along = (Fx::from_num(px * ex + py * ey) / Fx::from_num((ex * ex + ey * ey).max(1))).clamp(Fx::ZERO, Fx::ONE);
    let (dx, dy) = (Fx::from_num(px) - along * Fx::from_num(ex), Fx::from_num(py) - along * Fx::from_num(ey));
    (dx * dx + dy * dy).sqrt()
}

/// Uma elipse: 1 no centro, 0 na borda, negativo fora. Bem longe dela, só diz que é longe: medir custa caro.
fn within((cx, cy): (i32, i32), (rx, ry): (i32, i32), (x, y): (i32, i32)) -> Fx {
    if 2 * (x - cx).abs() > 3 * rx || 2 * (y - cy).abs() > 3 * ry {
        return -Fx::ONE;
    }
    let (u, v) = (over(Fx::from_num(x - cx), rx.max(1)), over(Fx::from_num(y - cy), ry.max(1)));
    Fx::ONE - (u * u + v * v).sqrt()
}

impl Globe {
    /// O globo inteiro.
    pub(crate) fn get() -> &'static Arc<Self> {
        static GLOBE: OnceLock<Arc<Globe>> = OnceLock::new();
        GLOBE.get_or_init(|| Arc::new(Self::draw()))
    }

    /// O mapa entre dois setores do Mapa-múndi, pela semente do plano. Fica guardado: os lugares das capitais, o terreno e os
    /// climas o pedem um depois do outro.
    pub(crate) fn front(seed: u64) -> Option<Arc<Self>> {
        static LAST: Mutex<Option<(u64, Arc<Globe>)>> = Mutex::new(None);
        let front = Front::parse(seed)?;
        let mut last = LAST.lock().unwrap_or_else(|broken| broken.into_inner());
        if let Some((_, globe)) = last.as_ref().filter(|(known, _)| *known == seed) {
            return Some(globe.clone());
        }
        let globe = Arc::new(front::draw(front));
        *last = Some((seed, globe.clone()));
        Some(globe)
    }

    /// Onde as capitais devem ficar no mapa entre dois setores.
    pub(crate) fn seats(&self, side: i32) -> Vec<Point> {
        let unit = CELL * self.rows;
        self.sides.iter().flat_map(|s| s.seats).map(|(x, y)| (x * side / unit, y * side / unit)).collect()
    }

    /// Se o tile é terra do setor da capital número `seat`.
    pub(crate) fn isOwn(&self, (x, y): Point, side: i32, seat: usize) -> bool {
        let place = |v: i32| (v * self.rows / side).clamp(0, self.rows - 1);
        self.sides.as_ref().is_none_or(|s| s.owner[(place(y) * self.columns + place(x)) as usize] == seat as u8 + 1)
    }

    /// Se há mar entre as duas capitais.
    pub(crate) fn isApart(&self) -> bool {
        self.sides.as_ref().is_some_and(|s| s.apart)
    }

    fn draw() -> Self {
        let (columns, rows) = (WIDTH / CELL, HEIGHT / CELL);
        let center = |i: i32| (i % columns * CELL + CELL / 2, i / columns * CELL + CELL / 2);
        let mut land = vec![false; (columns * rows) as usize];
        LAND.iter().for_each(|outline| fill(&mut land, columns, outline, true));
        LAKES.iter().for_each(|outline| fill(&mut land, columns, outline, false));
        // Soma das manchas: cada uma é cheia até o meio, e some na borda.
        let wood = (0..columns * rows)
            .map(|i| {
                let bias = |&(value, at, reach): &(i32, Point, Point)| {
                    (within(at, reach, center(i)) * Fx::from_num(2)).clamp(Fx::ZERO, Fx::ONE) * Fx::from_num(value)
                };
                WOODS.iter().map(bias).sum::<Fx>().to_num::<i32>().clamp(-40, 40) as i8
            })
            .collect();
        let climate = (0..columns * rows).map(|i| climateAt(0, CLIMATES, center(i))).collect();
        let high = vec![0; land.len()];
        Self::raise(land, columns, RIDGES, &[] as &[(i32, &[Point])], wood, high, climate)
    }

    /// As grades, a partir da terra e das linhas de serras e rios, com a largura de cada uma.
    fn raise<L: AsRef<[Point]>>(
        land: Vec<bool>,
        columns: i32,
        ridges: &[(i32, L)],
        rivers: &[(i32, impl AsRef<[Point]>)],
        wood: Vec<i8>,
        high: Vec<i8>,
        mut climate: Vec<Climate>,
    ) -> Self {
        let rows = land.len() as i32 / columns;
        let center = |i: i32| (i % columns * CELL + CELL / 2, i / columns * CELL + CELL / 2);
        let (dry, wet) = (distances(&land, columns, false), distances(&land, columns, true));
        // Entre dois quadrados vizinhos, um de terra e um de mar, a costa passa no meio.
        let inland = dry.iter().zip(&wet).map(|(&d, &w)| if d > 0 { d - 5 * CELL } else { 5 * CELL - w });
        let inland = inland.map(|v| v.clamp(-30_000, 30_000) as i16).collect();

        // Os quadrados a até `reach` de cada trecho de uma linha, com a distância deles até ela.
        let along = |line: &[Point], reach: i32, visit: &mut dyn FnMut(usize, Fx)| {
            for ends in line.windows(2) {
                let ((ax, ay), (bx, by)) = (ends[0], ends[1]);
                let cells = |low: i32, high: i32, count: i32| (((low - reach) / CELL).max(0), ((high + reach) / CELL).min(count - 1));
                let (x0, x1) = cells(ax.min(bx), ax.max(bx), columns);
                let (y0, y1) = cells(ay.min(by), ay.max(by), rows);
                for i in (y0..=y1).flat_map(|y| (x0..=x1).map(move |x| y * columns + x)) {
                    visit(i as usize, off((ax, ay), (bx, by), center(i)));
                }
            }
        };
        let mut ridge = vec![0u8; land.len()];
        for (wide, line) in ridges {
            along(line.as_ref(), wide + CELL, &mut |i, away| {
                let height = 100 - (away * Fx::from_num(100) / Fx::from_num(*wide)).to_num::<i32>();
                ridge[i] = ridge[i].max(height.max(0) as u8);
            });
        }
        let mut river = vec![(10 * RIVERSIDE) as i16; land.len()];
        for (wide, line) in rivers {
            along(line.as_ref(), RIVERSIDE, &mut |i, away| {
                let bank = (away * Fx::from_num(10)).to_num::<i32>() - 5 * wide;
                river[i] = river[i].min(bank.clamp(-10 * RIVERSIDE, 10 * RIVERSIDE) as i16);
            });
        }
        for (climate, bank) in climate.iter_mut().zip(&river) {
            if *climate == Climate::Desert && *bank < GREEN {
                *climate = Climate::Temperate;
            }
        }
        Self { inland, ridge, wood, river, high, climate, sides: None, columns, rows }
    }

    /// Lê uma grade num ponto do mapa, em tiles, entre os quatro quadrados em volta.
    fn sample<T: Copy + Into<i32>>(&self, grid: &[T], (x, y): (Fx, Fx), side: i32) -> Fx {
        let place = |v: Fx, count: i32| {
            // Em 64 bits, porque se faz milhões de vezes.
            let v = Fx::from_bits(v.to_bits() * i64::from(self.rows) / i64::from(side)) - hundredths(50);
            v.clamp(Fx::ZERO, Fx::from_num(count - 1) - hundredths(1))
        };
        let (u, v) = (place(x, self.columns), place(y, self.rows));
        let (i, j) = (u.to_num::<i32>(), v.to_num::<i32>());
        let (fu, fv) = (u - Fx::from_num(i), v - Fx::from_num(j));
        let value = |i: i32, j: i32| Fx::from_num(grid[(j * self.columns + i) as usize].into());
        let row = |j: i32| value(i, j) + (value(i + 1, j) - value(i, j)) * fu;
        row(j) + (row(j + 1) - row(j)) * fv
    }

    /// Uma distância guardada em décimos de unidade, em tiles.
    fn tiles(&self, grid: &[i16], at: (Fx, Fx), side: i32) -> Fx {
        over(self.sample(grid, at, side) * Fx::from_num(side), 10 * CELL * self.rows)
    }

    /// Quantos tiles o ponto está terra adentro; negativo no mar.
    pub(crate) fn inland(&self, at: (Fx, Fx), side: i32) -> Fx {
        self.tiles(&self.inland, at, side)
    }

    /// Quanto o ponto está numa serra, de 0 a 1.
    pub(crate) fn ridge(&self, at: (Fx, Fx), side: i32) -> Fx {
        over(self.sample(&self.ridge, at, side), 100)
    }

    /// Umidade a mais ou a menos.
    pub(crate) fn wood(&self, at: (Fx, Fx), side: i32) -> Fx {
        over(self.sample(&self.wood, at, side), 100)
    }

    /// Quantos tiles o ponto está da margem do rio mais próximo; negativo dentro dele.
    pub(crate) fn river(&self, at: (Fx, Fx), side: i32) -> Fx {
        self.tiles(&self.river, at, side)
    }

    /// Relevo a mais, nos planaltos.
    pub(crate) fn high(&self, at: (Fx, Fx), side: i32) -> Fx {
        over(self.sample(&self.high, at, side), 100)
    }

    /// O clima de um tile.
    pub(crate) fn climate(&self, (x, y): Point, side: i32) -> Climate {
        let place = |v: i32, count: i32| (v * self.rows / side).clamp(0, count - 1);
        self.climate[(place(y, self.rows) * self.columns + place(x, self.columns)) as usize]
    }
}

/// Marca com `value` os quadrados cujo centro está dentro do contorno.
fn fill(grid: &mut [bool], columns: i32, outline: &[Point], value: bool) {
    let mut crossings: Vec<i32> = Vec::new();
    for row in 0..grid.len() as i32 / columns {
        let y = row * CELL + CELL / 2;
        crossings.clear();
        for (i, &(ax, ay)) in outline.iter().enumerate() {
            let (bx, by) = outline[(i + 1) % outline.len()];
            if (ay > y) != (by > y) {
                crossings.push(ax + (i64::from(bx - ax) * i64::from(y - ay) / i64::from(by - ay)) as i32);
            }
        }
        crossings.sort_unstable();
        for pair in crossings.chunks_exact(2) {
            let column = |x: i32| ((x + CELL / 2 - 1).div_euclid(CELL)).clamp(0, columns);
            for x in column(pair[0])..column(pair[1]) {
                grid[(row * columns + x) as usize] = value;
            }
        }
    }
}

/// Distância de cada quadrado até o mais próximo que vale `to`, em décimos de unidade, em duas passadas (chanfro).
fn distances(grid: &[bool], columns: i32, to: bool) -> Vec<i32> {
    const FAR: i32 = 1 << 24;
    let rows = grid.len() as i32 / columns;
    let (side, diagonal) = (10 * CELL, 14 * CELL);
    let mut away: Vec<i32> = grid.iter().map(|&v| if v == to { 0 } else { FAR }).collect();
    for step in [-1, 1] {
        for n in 0..columns * rows {
            let i = if step < 0 { n } else { columns * rows - 1 - n };
            let (x, y) = (i % columns, i / columns);
            for (dx, dy, cost) in [(step, 0, side), (0, step, side), (step, step, diagonal), (-step, step, diagonal)] {
                let (nx, ny) = (x + dx, y + dy);
                if nx >= 0 && ny >= 0 && nx < columns && ny < rows {
                    let near = away[(ny * columns + nx) as usize] + cost;
                    let here = &mut away[i as usize];
                    *here = (*here).min(near);
                }
            }
        }
    }
    away
}

/// O clima de cada quadrado da grade do mapa, linha a linha, no globo e nos setores do Mapa-múndi, em que ele muda de uma
/// região para outra. Só muda a aparência.
pub fn climates(plan: &MapPlan) -> Option<Vec<Climate>> {
    match plan.kind {
        MapKind::World => Some(Globe::get().climate.clone()),
        MapKind::Sector => Some(Globe::front(plan.seed)?.climate.clone()),
        _ => None,
    }
}

fn climateAt(base: i32, patches: &[(i32, Point, Point)], (x, y): Point) -> Climate {
    // A fronteira entre dois climas não é uma linha reta: o ruído a empurra até 0,3 para cada lado.
    let mut ragged = None;
    let patch = patches
        .iter()
        .map(|&(code, at, reach)| (within(at, reach, (x, y)), code))
        .filter(|(depth, _)| *depth > -hundredths(30))
        .map(|(depth, code)| {
            let ragged = *ragged.get_or_insert_with(|| {
                (fbmFx(over(Fx::from_num(x), 60), over(Fx::from_num(y), 60), 3, 0xC11A) - hundredths(50)) * hundredths(60)
            });
            (depth + ragged, code)
        })
        .filter(|(depth, _)| *depth > Fx::ZERO)
        .max();
    match patch.map_or(base, |(_, code)| code) {
        1 => Climate::Desert,
        2 => Climate::Snow,
        3 => Climate::Tropical,
        _ => Climate::Temperate,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::*;
    use crate::data::{GameData, ResourceKind, UnitClass};

    fn plan() -> MapPlan {
        MapPlan { kind: MapKind::World, side: MapSize::World.tiles(), ..Default::default() }
    }

    /// Uma partida com todas as civilizações, `first` com o jogador.
    fn grandMatch(plan: MapPlan, first: &str, ai: AiDifficulty) -> SimWorld {
        let data = GameData::loadDefault();
        let mut nations = vec![first];
        nations.extend(HOMES.iter().map(|(id, _)| *id).filter(|id| *id != first));
        let sites = plan.startSites(nations.len());
        let seats = plan.seatsOf(&nations, &sites);
        SimWorld::newMatchAmong(plan.generate(&sites), data, &nations, &seats, ai)
    }

    #[test]
    fn everyNationHasAHomeAndEveryTownExists() {
        let data = GameData::loadDefault();
        let nations: Vec<&str> = data.nations.iter().map(|n| n.id.as_str()).collect();
        assert_eq!(HOMES.iter().map(|(id, _)| *id).collect::<Vec<_>>(), nations);
        for (id, _) in TOWNS {
            assert!(data.sites.cities.iter().any(|c| c.id == *id), "{id}");
        }
    }

    /// Nos dois tamanhos os continentes ficam separados pelo mar certo, e todos começam com terra, mata, ferro e espaço.
    #[test]
    fn theGlobeHasItsContinentsAndRoomForEveryone() {
        for size in [MapSize::World, MapSize::CompactWorld] {
            let plan = MapPlan { side: size.tiles(), ..plan() };
            let seats = plan.startSites(HOMES.len());
            let map = plan.generate(&seats);
            assert_eq!((map.width, map.height), (2 * size.tiles(), size.tiles()));
            let land = |nation: &str| {
                let (x, y) = seats[homeIndex(nation).unwrap()];
                map.landAt(x, y).unwrap_or_else(|| panic!("{nation} no mar"))
            };
            // Um continente só, da África à China, com a Escandinávia presa a ele pelo norte.
            for nation in ["egito", "grecia", "persia", "china", "vikings", "cartago", "india", "mongolia", "mali", "otomanos", "khmer"] {
                assert_eq!(land(nation), land("roma"), "{nation}");
            }
            let apart = [land("roma"), land("maias"), land("japao"), land("inglaterra")];
            assert!((0..4).all(|i| (0..i).all(|j| apart[i] != apart[j])), "{apart:?}");
            for (i, &(x, y)) in seats.iter().enumerate() {
                let name = HOMES[i].0;
                let near = |kind: TerrainType, reach: i32| (-reach..=reach)
                    .flat_map(|dy| (-reach..=reach).map(move |dx| (dx, dy)))
                    .filter(|&(dx, dy)| map.tile(x.wrapping_add_signed(dx), y.wrapping_add_signed(dy)) == Some(kind)).count();
                assert!(near(TerrainType::Forest, 16) >= 20, "{name} sem mata");
                assert!(near(TerrainType::Mountain, 18) >= 8, "{name} sem ferro");
                assert!(near(TerrainType::Grass, 8) >= 200, "{name} sem campo");
                let nearest = seats.iter().filter(|&&o| o != (x, y)).map(|&(ox, oy)| ox.abs_diff(x).pow(2) + oy.abs_diff(y).pow(2)).min().unwrap();
                assert!(nearest.isqrt() >= size.tiles() / 16, "{name} a {} tiles do vizinho", nearest.isqrt());
            }
            for nation in ["inglaterra", "japao"] {
                let (x, y) = seats[homeIndex(nation).unwrap()];
                let sea = (0..400).any(|i| map.tile(x + i % 20 * 2 - 19, y + i / 20 * 2 - 19) == Some(TerrainType::Water));
                assert!(sea, "{nation} sem porto");
            }
            let towns = map.sites.iter().filter(|s| s.kind == SiteKind::City).count();
            assert!(towns >= 15 && map.sites.len() >= towns + 35, "{towns} cidades, {} lugares", map.sites.len());
        }
    }

    /// Cada cidade independente é a do lugar, sem repetir, e a partida salva continua igual.
    #[test]
    fn theGrandMatchSavesAndLoads() {
        let mut world = grandMatch(MapPlan { side: MapSize::CompactWorld.tiles(), ..plan() }, "maias", AiDifficulty::Hard);
        let mut towns: Vec<&str> = world.sites.iter().filter(|s| s.kind == SiteKind::City).map(|s| s.def.as_str()).collect();
        assert!(towns.contains(&"cahokia") && towns.contains(&"budj_bim"));
        let count = towns.len();
        towns.sort_unstable();
        towns.dedup();
        assert_eq!(towns.len(), count);
        (0..300).for_each(|_| world.step(&[]));
        let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        for w in [&mut world, &mut loaded] {
            (0..200).for_each(|_| w.step(&[]));
        }
        assert_eq!(world.checksum(), loaded.checksum());
    }

    /// A IA não para na própria terra: funda várias cidades, coloniza uma terra do outro lado do mar e toma cidades
    /// independentes. A partida salva no meio disso continua igual.
    #[test]
    fn theAiSetsOutToConquerTheWorld() {
        const ME: PlayerId = PlayerId(10);
        let mut world = grandMatch(MapPlan { side: MapSize::CompactWorld.tiles(), ..plan() }, "roma", AiDifficulty::Passive);
        assert_eq!(world.player(ME).unwrap().nationId, "maias");
        world.playerMut(ME).unwrap().aiDifficulty = Some(AiDifficulty::Hard);
        let count = |world: &SimWorld| {
            let mine = world.cities.iter().filter(|c| c.owner == ME);
            let lands: std::collections::BTreeSet<_> = mine.clone().map(|c| world.map.landAt(c.centerTile.0, c.centerTile.1)).collect();
            let towns = world.sites.iter().filter(|s| s.kind == SiteKind::City && s.holder == Some(ME)).count();
            (mine.count(), lands.len(), towns)
        };
        while world.tick < 40_000 && !matches!(count(&world), (8.., 2.., 1..)) {
            if world.tick % 400 == 0 {
                world.playerMut(ME).unwrap().resources = data::ResourceBundle { food: 600, wood: 600, metal: 600, wealth: 600, knowledge: 600 };
            }
            world.step(&[]);
        }
        let (cities, lands, towns) = count(&world);
        assert!(cities >= 8 && lands >= 2 && towns >= 1, "{cities} cidades em {lands} terras, {towns} independentes, tick {}", world.tick);
        let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        for w in [&mut world, &mut loaded] {
            (0..300).for_each(|_| w.step(&[]));
        }
        assert_eq!(world.checksum(), loaded.checksum());
    }

    fn frontPlan(a: &str, b: &str) -> MapPlan {
        MapPlan { kind: MapKind::Sector, side: FRONT_SIDE, seed: Front::between(a, b).unwrap().seed(), ..Default::default() }
    }

    /// `check` recebe os dois setores, o mapa e a capital de cada um, em todos os pares de vizinhos.
    fn everyFront(check: impl Fn([&str; 2], MapGrid, [(u32, u32); 2]) + Sync) {
        let data = GameData::loadDefault();
        let pairs = data.world.pairs();
        let next = std::sync::atomic::AtomicUsize::new(0);
        std::thread::scope(|scope| (0..8).for_each(|_| {
            scope.spawn(|| while let Some(&(a, b)) = pairs.get(next.fetch_add(1, std::sync::atomic::Ordering::Relaxed)) {
                let (plan, front) = (frontPlan(a, b), Front::between(a, b).unwrap());
                let seats = plan.startSites(2);
                check([a, b], plan.generate(&seats), [a, b].map(|id| seats[front.seat(id)]));
            });
        }));
    }

    /// Os dois setores aparecem no mapa, cada um com terra para um império, e a capital de cada um fica na dele.
    #[test]
    fn bothSectorsAreOnTheMap() {
        let data = GameData::loadDefault();
        let mut problems = Vec::new();
        for (a, b) in data.world.pairs() {
            let front = Front::between(a, b).unwrap();
            assert_eq!(Front::between(b, a), Some(front));
            assert_eq!(Front::parse(front.seed()), Some(front));
            let globe = Globe::front(front.seed()).unwrap();
            let sides = globe.sides.as_ref().unwrap();
            for id in [a, b] {
                let seat = front.seat(id);
                let share = sides.owner.iter().filter(|o| **o == seat as u8 + 1).count() * 1000 / sides.owner.len();
                if share < 45 {
                    problems.push(format!("{a} x {b}: {id} só tem {share} por mil do mapa"));
                }
                let (x, y) = frontPlan(a, b).startSites(2)[seat];
                if !globe.isOwn((x as i32, y as i32), FRONT_SIDE as i32, seat) {
                    problems.push(format!("{a} x {b}: a capital de {id} caiu fora dele"));
                }
            }
        }
        assert!(problems.is_empty(), "{problems:#?}");
        assert!(Front::between("egito", "egito").is_none() && Globe::front(21).is_none());
        // O que se espera ver em cada lugar.
        let share = |a: &str, b: &str, climate: Climate| {
            let grid = super::climates(&frontPlan(a, b)).unwrap();
            grid.iter().filter(|c| **c == climate).count() * 100 / grid.len()
        };
        for (a, b, climate, least) in [
            ("egito", "arabia", Climate::Desert, 45), ("brasil", "colombia", Climate::Tropical, 45),
            ("siberia_ocidental", "siberia_oriental", Climate::Snow, 30), ("galia", "germania", Climate::Temperate, 99),
        ] {
            assert!(share(a, b, climate) >= least, "{a} x {b}: {climate:?} em {}%", share(a, b, climate));
        }
    }

    /// Em todos os pares de vizinhos os dois lados começam com espaço, mata e ferro, longe um do outro, e se alcançam por
    /// terra ou, com porto, por mar.
    #[test]
    fn everyFrontIsPlayable() {
        let problems = Mutex::new(Vec::new());
        let expect = |fine: bool, what: String| if !fine { problems.lock().unwrap().push(what) };
        everyFront(|pair, map, seats| {
            let id = pair.join(" x ");
            let near = |(x, y): (u32, u32), reach: i32| {
                (-reach..=reach).flat_map(move |dy| (-reach..=reach).map(move |dx| (dx, dy)))
                    .filter(move |(dx, dy)| dx * dx + dy * dy <= reach * reach)
                    .map(move |(dx, dy)| (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy)))
            };
            let away = seats[0].0.abs_diff(seats[1].0).pow(2) + seats[0].1.abs_diff(seats[1].1).pow(2);
            expect(away >= 56 * 56, format!("{id}: capitais a {} tiles", away.isqrt()));
            let overseas = !map.sameLand(seats[0], seats[1]);
            for (at, id) in seats.into_iter().zip(pair.map(|side| format!("{id}, {side}"))) {
                expect(near(at, 7).all(|(x, y)| map.isPassableTile(x, y) && map.tile(x, y) != Some(TerrainType::River)), format!("{id} {at:?}: sem espaço"));
                let beside = |wanted: TerrainType, reach: i32| {
                    near(at, reach)
                        .filter(|&(x, y)| (0..4).all(|i| map.isPassableTile(x.wrapping_add(i % 2), y.wrapping_add(i / 2))))
                        .filter(|&(x, y)| (0..36).any(|i| map.tile(x.wrapping_add(i % 6).wrapping_sub(2), y.wrapping_add(i / 6).wrapping_sub(2)) == Some(wanted)))
                        .count()
                };
                let (camps, mines, docks) = (beside(TerrainType::Forest, 14), beside(TerrainType::Mountain, 16), beside(TerrainType::Water, 30));
                expect(camps >= 40, format!("{id} {at:?}: {camps} lugares para madeireiras"));
                expect(mines >= 20, format!("{id} {at:?}: {mines} lugares para minas"));
                expect(!overseas || docks >= 6, format!("{id} {at:?}: {docks} lugares para estaleiros"));
                // Lugar para crescer: cidades com campo em volta, sem fronteiras sobrepostas, na própria terra.
                let mut cities = vec![at];
                for (x, y) in near(at, 60).filter(|&(x, y)| x > 4 && y > 4 && x < map.width - 4 && y < map.height - 4) {
                    let land = (0..81).filter(|k| map.isPassableTile(x + k % 9 - 4, y + k / 9 - 4)).count();
                    if land >= 55 && map.sameLand(at, (x, y)) && cities.iter().all(|c| c.0.abs_diff(x).pow(2) + c.1.abs_diff(y).pow(2) >= 16 * 16) {
                        cities.push((x, y));
                    }
                }
                expect(cities.len() >= 4, format!("{id} {at:?}: {} cidades", cities.len()));
            }
            expect(map.sites.len() >= 4, format!("{id}: {} lugares reservados", map.sites.len()));
            // De qualquer tile pisável se chega aos outros da mesma terra.
            let mut seen = vec![false; map.tiles().len()];
            let mut lands = std::collections::BTreeSet::new();
            for start in 0..seen.len() as u32 {
                let at = (start % map.width, start / map.width);
                if seen[start as usize] || !map.isPassableTile(at.0, at.1) {
                    continue;
                }
                expect(lands.insert(map.landAt(at.0, at.1)), format!("{id} {at:?}: terra partida"));
                let mut open = vec![at];
                while let Some((x, y)) = open.pop() {
                    if map.isPassableTile(x, y) && !std::mem::replace(&mut seen[(y * map.width + x) as usize], true) {
                        open.extend([(x + 1, y), (x.wrapping_sub(1), y), (x, y + 1), (x, y.wrapping_sub(1))]);
                    }
                }
            }
        });
        let problems = problems.into_inner().unwrap();
        assert!(problems.is_empty(), "{problems:#?}");
    }

    /// `ROE_DUELS=1 cargo test --release -p roeSim frontDuels -- --nocapture` põe duas IAs iguais em cada par de vizinhos por até
    /// `ROE_MINUTES` minutos de jogo.
    #[test]
    fn frontDuels() {
        if std::env::var_os("ROE_DUELS").is_none() {
            return;
        }
        let data = GameData::loadDefault();
        let pairs = data.world.pairs();
        let minutes: u64 = std::env::var("ROE_MINUTES").ok().and_then(|v| v.parse().ok()).unwrap_or(40);
        let next = std::sync::atomic::AtomicUsize::new(0);
        let threads = std::thread::available_parallelism().map_or(4, |n| n.get() * 3 / 4);
        std::thread::scope(|scope| (0..threads).for_each(|_| {
            scope.spawn(|| while let Some(&(a, b)) = pairs.get(next.fetch_add(1, std::sync::atomic::Ordering::Relaxed)) {
                let plan = frontPlan(a, b);
                let sites = plan.startSites(2);
                let mut world = SimWorld::newMatchAmong(plan.generate(&sites), GameData::loadDefault(), &["roma", "grecia"], &sites, AiDifficulty::Normal);
                world.players[0].aiDifficulty = Some(AiDifficulty::Normal);
                let (mut fights, start) = (0, std::time::Instant::now());
                while world.winner.is_none() && world.tick < minutes * 1200 {
                    let before = world.units.len();
                    world.step(&[]);
                    fights += before.saturating_sub(world.units.len());
                }
                let cities = [0, 1].map(|p| world.cityCount(PlayerId(p)));
                let apart = if world.map.sameLand(sites[0], sites[1]) { "terra" } else { "mar" };
                println!("{a} x {b} ({apart}) {:?} em {:>2} min, cidades {cities:?}, baixas {fights}, {} us por tick", world.winner.map(|w| w.0), world.tick / 1200, start.elapsed().as_micros() as u64 / world.tick.max(1));
            });
        }));
    }

    /// `ROE_BENCH=1 cargo test --release -p roeSim grandMatchSpeed -- --nocapture` mede a Grande partida, por
    /// `ROE_MINUTES` minutos de jogo.
    #[test]
    fn grandMatchSpeed() {
        if std::env::var_os("ROE_BENCH").is_none() {
            return;
        }
        let number = |name: &str, usual: u32| std::env::var(name).ok().and_then(|v| v.parse().ok()).unwrap_or(usual);
        let level = [AiDifficulty::Easy, AiDifficulty::Normal, AiDifficulty::Hard][number("ROE_LEVEL", 1) as usize];
        let mut world = grandMatch(MapPlan { side: number("ROE_SIDE", 1024), ..plan() }, "roma", level);
        world.players[0].aiDifficulty = Some(level);
        // Continua de uma partida guardada por `ROE_SAVE_TO`, para medir só o fim.
        if let Ok(path) = std::env::var("ROE_FROM") {
            world = deserializeWorld(&std::fs::read_to_string(path).unwrap(), GameData::loadDefault()).unwrap();
        }
        for _ in 0..number("ROE_MINUTES", 60) / 10 {
            let (mut worst, start) = (0, std::time::Instant::now());
            for _ in 0..12_000 {
                let tick = std::time::Instant::now();
                world.step(&[]);
                let spent = tick.elapsed();
                worst = worst.max(spent.as_micros());
                if spent.as_millis() > 60 {
                    let ordered: Vec<String> = world.players.iter().flat_map(|p| {
                        let begun = std::time::Instant::now();
                        let count = crate::ai::decideAiCommands(&world, p.id, level).len();
                        (begun.elapsed().as_millis() > 10).then(|| format!("{} {count} em {:?}", p.nationId, begun.elapsed()))
                    }).collect();
                    println!("  tick {}: {spent:?}, IA {ordered:?}", world.tick);
                }
            }
            println!(
                "{:>3} min: {:>5} us por tick, pior {worst:>6} us, {} unidades, {} construções, {} rotas, save {} KB",
                world.tick / 1200, start.elapsed().as_micros() / 12_000, world.units.len(), world.buildings.len(), world.roads.len(),
                serializeWorld(&world).unwrap().len() / 1024,
            );
            if let Ok(path) = std::env::var("ROE_SAVE_TO") {
                std::fs::write(format!("{path}-{}", world.tick / 1200), serializeWorld(&world).unwrap()).unwrap();
            }
            for p in &world.players {
                let count = |kind: &str| world.buildings.iter().filter(|b| b.owner == p.id && b.kind == kind).count();
                println!(
                    "      {:<10} era {} cidades {} independentes {} estaleiros {} obras {} unidades {} (cidadãos {}) tem {:?} no mar {} terras {}",
                    p.nationId, p.age, world.cityCount(p.id), world.sites.iter().filter(|s| s.holder == Some(p.id) && s.kind == SiteKind::City).count(),
                    count("dock"), world.buildings.iter().filter(|b| b.owner == p.id).count(),
                    world.units.iter().filter(|u| u.owner == p.id).count(),
                    world.units.iter().filter(|u| u.owner == p.id && u.class == UnitClass::Citizen).count(),
                    ResourceKind::ALL.map(|k| p.resources.get(k)), world.units.iter().filter(|u| u.owner == p.id && world.isAfloat(u)).count(),
                    world.cities.iter().filter(|c| c.owner == p.id).filter_map(|c| world.map.landAt(c.centerTile.0, c.centerTile.1)).collect::<std::collections::BTreeSet<_>>().len(),
                );
            }
        }
    }
}
