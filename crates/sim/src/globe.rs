//! O globo terrestre da Grande partida: onde é terra, serra, mata e cada clima, e a capital de cada civilização. Os
//! contornos vêm de `packaging/globe.mjs`, já projetados; aqui viram grades, que o gerador consulta ponto a ponto.

mod shapes;

use std::sync::OnceLock;

use crate::map::Climate;
use crate::mapgen::{fbmFx, hundredths, over};
use crate::math::Fx;
use shapes::{CLIMATES, HEIGHT, HOMES, LAKES, LAND, RIDGES, TOWNS, WIDTH, WOODS};

/// Lado de um quadrado das grades, em unidades do globo.
const CELL: i32 = 4;
pub const COLUMNS: i32 = WIDTH / CELL;
pub const ROWS: i32 = HEIGHT / CELL;

/// Quantas vezes o mapa é mais largo que alto.
pub(crate) const ASPECT: u32 = (WIDTH / HEIGHT) as u32;

pub(crate) struct Globe {
    /// Distância até a costa, positiva em terra, em décimos de unidade.
    inland: Vec<i16>,
    /// Quanto o ponto está numa serra, de 0 a 100, no alto da crista.
    ridge: Vec<u8>,
    /// Centésimos de umidade a mais ou a menos.
    wood: Vec<i8>,
}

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

/// Uma elipse: 1 no centro, 0 na borda, negativo fora. Bem longe dela, só diz que é longe: medir custa caro.
fn within((cx, cy): (i32, i32), (rx, ry): (i32, i32), (x, y): (i32, i32)) -> Fx {
    if 2 * (x - cx).abs() > 3 * rx || 2 * (y - cy).abs() > 3 * ry {
        return -Fx::ONE;
    }
    let (u, v) = (over(Fx::from_num(x - cx), rx.max(1)), over(Fx::from_num(y - cy), ry.max(1)));
    Fx::ONE - (u * u + v * v).sqrt()
}

fn center(i: i32) -> (i32, i32) {
    (i % COLUMNS * CELL + CELL / 2, i / COLUMNS * CELL + CELL / 2)
}

impl Globe {
    pub(crate) fn get() -> &'static Self {
        static GLOBE: OnceLock<Globe> = OnceLock::new();
        GLOBE.get_or_init(Self::draw)
    }

    fn draw() -> Self {
        let mut land = vec![false; (COLUMNS * ROWS) as usize];
        LAND.iter().for_each(|outline| fill(&mut land, outline, true));
        LAKES.iter().for_each(|outline| fill(&mut land, outline, false));
        let (dry, wet) = (distances(&land, false), distances(&land, true));
        // Entre dois quadrados vizinhos, um de terra e um de mar, a costa passa no meio.
        let inland = dry.iter().zip(&wet).map(|(&d, &w)| if d > 0 { d - 5 * CELL } else { 5 * CELL - w });
        let inland = inland.map(|v| v.clamp(-30_000, 30_000) as i16).collect();

        let mut ridge = vec![0u8; land.len()];
        for &(wide, line) in RIDGES {
            for ends in line.windows(2) {
                let ((ax, ay), (bx, by)) = (ends[0], ends[1]);
                let reach = wide + CELL;
                let cells = |low: i32, high: i32, count: i32| (((low - reach) / CELL).max(0), ((high + reach) / CELL).min(count - 1));
                let (x0, x1) = cells(ax.min(bx), ax.max(bx), COLUMNS);
                let (y0, y1) = cells(ay.min(by), ay.max(by), ROWS);
                for i in (y0..=y1).flat_map(|y| (x0..=x1).map(move |x| y * COLUMNS + x)) {
                    let (x, y) = center(i);
                    let (ex, ey, px, py) = (bx - ax, by - ay, x - ax, y - ay);
                    let along = (Fx::from_num(px * ex + py * ey) / Fx::from_num((ex * ex + ey * ey).max(1))).clamp(Fx::ZERO, Fx::ONE);
                    let (dx, dy) = (Fx::from_num(px) - along * Fx::from_num(ex), Fx::from_num(py) - along * Fx::from_num(ey));
                    let height = 100 - ((dx * dx + dy * dy).sqrt() * Fx::from_num(100) / Fx::from_num(wide)).to_num::<i32>();
                    let old = &mut ridge[i as usize];
                    *old = (*old).max(height.max(0) as u8);
                }
            }
        }
        let wood = (0..COLUMNS * ROWS)
            .map(|i| {
                let bias = |&(value, at, reach): &(i32, (i32, i32), (i32, i32))| {
                    // Cheia até o meio da mancha, e some na borda.
                    (within(at, reach, center(i)) * Fx::from_num(2)).clamp(Fx::ZERO, Fx::ONE) * Fx::from_num(value)
                };
                WOODS.iter().map(bias).sum::<Fx>().to_num::<i32>().clamp(-40, 40) as i8
            })
            .collect();
        Self { inland, ridge, wood }
    }

    /// Lê uma grade num ponto do mapa, em tiles, entre os quatro quadrados em volta.
    fn sample<T: Copy + Into<i32>>(grid: &[T], (x, y): (Fx, Fx), side: i32) -> Fx {
        let place = |v: Fx, count: i32| {
            // Em 64 bits, porque se faz milhões de vezes.
            let v = Fx::from_bits(v.to_bits() * i64::from(ROWS) / i64::from(side)) - hundredths(50);
            v.clamp(Fx::ZERO, Fx::from_num(count - 1) - hundredths(1))
        };
        let (u, v) = (place(x, COLUMNS), place(y, ROWS));
        let (i, j) = (u.to_num::<i32>(), v.to_num::<i32>());
        let (fu, fv) = (u - Fx::from_num(i), v - Fx::from_num(j));
        let value = |i: i32, j: i32| Fx::from_num(grid[(j * COLUMNS + i) as usize].into());
        let row = |j: i32| value(i, j) + (value(i + 1, j) - value(i, j)) * fu;
        row(j) + (row(j + 1) - row(j)) * fv
    }

    /// Quantos tiles o ponto está terra adentro; negativo no mar.
    pub(crate) fn inland(&self, at: (Fx, Fx), side: i32) -> Fx {
        over(Self::sample(&self.inland, at, side) * Fx::from_num(side), 10 * HEIGHT)
    }

    /// Quanto o ponto está numa serra, de 0 a 1.
    pub(crate) fn ridge(&self, at: (Fx, Fx), side: i32) -> Fx {
        over(Self::sample(&self.ridge, at, side), 100)
    }

    /// Umidade a mais ou a menos.
    pub(crate) fn wood(&self, at: (Fx, Fx), side: i32) -> Fx {
        over(Self::sample(&self.wood, at, side), 100)
    }
}

/// Marca com `value` os quadrados cujo centro está dentro do contorno.
fn fill(grid: &mut [bool], outline: &[(i32, i32)], value: bool) {
    let mut crossings: Vec<i32> = Vec::new();
    for row in 0..ROWS {
        let y = row * CELL + CELL / 2;
        crossings.clear();
        for (i, &(ax, ay)) in outline.iter().enumerate() {
            let (bx, by) = outline[(i + 1) % outline.len()];
            if (ay > y) != (by > y) {
                crossings.push(ax + (bx - ax) * (y - ay) / (by - ay));
            }
        }
        crossings.sort_unstable();
        for pair in crossings.chunks_exact(2) {
            let column = |x: i32| ((x + CELL / 2 - 1).div_euclid(CELL)).clamp(0, COLUMNS);
            for x in column(pair[0])..column(pair[1]) {
                grid[(row * COLUMNS + x) as usize] = value;
            }
        }
    }
}

/// Distância de cada quadrado até o mais próximo que vale `to`, em décimos de unidade, em duas passadas (chanfro).
fn distances(grid: &[bool], to: bool) -> Vec<i32> {
    const FAR: i32 = 1 << 24;
    let (side, diagonal) = (10 * CELL, 14 * CELL);
    let mut away: Vec<i32> = grid.iter().map(|&v| if v == to { 0 } else { FAR }).collect();
    for step in [-1, 1] {
        for n in 0..COLUMNS * ROWS {
            let i = if step < 0 { n } else { COLUMNS * ROWS - 1 - n };
            let (x, y) = (i % COLUMNS, i / COLUMNS);
            for (dx, dy, cost) in [(step, 0, side), (0, step, side), (step, step, diagonal), (-step, step, diagonal)] {
                let (nx, ny) = (x + dx, y + dy);
                if nx >= 0 && ny >= 0 && nx < COLUMNS && ny < ROWS {
                    let near = away[(ny * COLUMNS + nx) as usize] + cost;
                    let here = &mut away[i as usize];
                    *here = (*here).min(near);
                }
            }
        }
    }
    away
}

/// O clima de cada quadrado do globo, em `COLUMNS` por `ROWS`. Só muda a aparência.
pub fn climates() -> &'static [Climate] {
    static CLIMATE: OnceLock<Vec<Climate>> = OnceLock::new();
    CLIMATE.get_or_init(|| (0..COLUMNS * ROWS).map(|i| climateAt(center(i))).collect())
}

fn climateAt((x, y): (i32, i32)) -> Climate {
    // A fronteira entre dois climas não é uma linha reta: o ruído a empurra até 0,3 para cada lado.
    let mut ragged = None;
    let patch = CLIMATES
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
    match patch {
        Some((_, 1)) => Climate::Desert,
        Some((_, 2)) => Climate::Snow,
        Some((_, 3)) => Climate::Tropical,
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
