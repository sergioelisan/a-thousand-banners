//! O mapa das partidas do Mapa-múndi: o pedaço da Terra que junta o setor de onde sai o ataque e o atacado, com a fronteira
//! ou o mar entre eles. É o mesmo para os dois lados de cada par de vizinhos.

use super::sectors::{COASTS, COSINES, LAKES, REGIONS, RIDGES, RIVERS};
use super::{CELL, Globe, Point, climateAt, distances, fill, within};
use crate::map::Climate;
use crate::mapgen::{fbmFx, hundredths, over};
use crate::math::Fx;

pub(super) type Outline = &'static [Point];
pub(super) type Line = (i32, Outline);
type Patch = (i32, Point, Point);

/// O que há num setor e em volta dele, em centésimos de grau.
pub(super) struct Region {
    pub id: &'static str,
    /// O centro e quanto ela tem de latitude: dentro dela, o traçado do setor vale.
    pub view: (Point, i32),
    /// Os cantos sudoeste e nordeste da terra do setor.
    pub area: (Point, Point),
    /// De quanta latitude o mapa pode ser sem faltar terra no setor.
    pub widest: i32,
    pub capital: Point,
    /// O setor é a terra mais perto de uma destas sementes que das dos outros.
    pub seeds: &'static [Point],
    /// Vazia onde o traço grosso basta.
    pub land: &'static [Outline],
    pub lakes: &'static [Outline],
    pub climate: i32,
    pub climates: &'static [Patch],
    pub woods: &'static [Patch],
    pub highs: &'static [Patch],
}

/// Lado do mapa, em tiles e em unidades.
pub const FRONT_SIDE: u32 = 224;
const SIDE: i32 = 1024;
const CELLS: i32 = SIDE / CELL;
/// De tiles a unidades.
const fn units(tiles: i32) -> i32 {
    tiles * SIDE / FRONT_SIDE as i32
}

/// Os planos começam neste número, que os distingue de qualquer outro.
const FIRST: u64 = 4096;

/// Os dois setores de um mapa.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Front(usize, usize);

impl Front {
    /// O mapa entre dois setores, em qualquer ordem.
    pub fn between(a: &str, b: &str) -> Option<Self> {
        let find = |id: &str| REGIONS.iter().position(|r| r.id == id);
        let (a, b) = (find(a)?, find(b)?);
        (a != b).then_some(Self(a.min(b), a.max(b)))
    }

    /// O número dele, que vai no lugar da semente no plano do mapa.
    pub fn seed(self) -> u64 {
        FIRST + (self.0 * REGIONS.len() + self.1) as u64
    }

    pub(super) fn parse(seed: u64) -> Option<Self> {
        let pair = seed.checked_sub(FIRST)? as usize;
        let (a, b) = (pair / REGIONS.len(), pair % REGIONS.len());
        (a < b).then_some(Self(a, b))
    }

    /// Qual das duas capitais do mapa é a do setor: 0 ou 1.
    pub fn seat(self, sector: &str) -> usize {
        usize::from(REGIONS[self.1].id == sector)
    }
}

/// De quem é cada lugar do mapa, e onde ficam as capitais.
pub(super) struct Sides {
    pub seats: [Point; 2],
    /// 1 e 2 para os dois setores, 0 para os outros.
    pub owner: Vec<u8>,
    /// Se há mar entre as capitais.
    pub apart: bool,
}

/// A janela do mapa: de graus a unidades, com o norte em cima.
struct Frame {
    /// Longitude do meio, para dar a volta na Terra pelo lado certo.
    middle: i32,
    /// Trecho de oceano encurtado: onde começa, onde acaba e quanto dele some.
    cut: (i32, i32, i32),
    west: i32,
    north: i32,
    /// Centésimos de grau que o mapa tem em cada direção.
    across: i32,
    down: i32,
}

fn turned(lon: i32, middle: i32) -> i32 {
    lon - 36_000 * (lon - middle + 18_000).div_euclid(36_000)
}

fn cosine(lat: i32) -> i64 {
    COSINES[(lat.abs() / 100).min(88) as usize]
}

impl Frame {
    fn new(a: &Region, b: &Region) -> Self {
        /// Mar mais largo que isto entre os setores é encurtado, em centésimos de grau de latitude.
        const SEA: i64 = 500;
        let ((aw, as_), (ae, an)) = a.area;
        let middle = (aw + ae) / 2;
        let ((bw, bs), (be, bn)) = b.area;
        let shift = turned((bw + be) / 2, middle) - (bw + be) / 2;
        let (bw, be) = (bw + shift, be + shift);
        let cos = cosine((as_.min(bs) + an.max(bn)) / 2);
        let (from, to) = if aw < bw { (ae, bw) } else { (be, aw) };
        let less = i64::from(to - from) - SEA * 10_000 / cos;
        let mut frame = Self { middle: (aw.min(bw) + ae.max(be)) / 2, cut: (from, to, less.max(0) as i32), west: 0, north: 0, across: 0, down: 0 };

        let squeeze = |v: i32| frame.squeeze(v);
        let boxes = [(squeeze(aw), as_, squeeze(ae), an), (squeeze(bw), bs, squeeze(be), bn)];
        let flat = |lon: i32| (i64::from(lon) * cos / 10_000) as i32;
        let low = |i: usize, axis: usize| if axis == 0 { flat(boxes[i].0) } else { boxes[i].1 };
        let high = |i: usize, axis: usize| if axis == 0 { flat(boxes[i].2) } else { boxes[i].3 };
        let whole = (0..2).map(|axis| high(0, axis).max(high(1, axis)) - low(0, axis).min(low(1, axis))).max().unwrap_or(0) * 108 / 100;
        let span = whole.min(a.widest).min(b.widest);
        // Se os dois não cabem inteiros, o que pede o mapa mais fechado fica inteiro, e do outro entra a parte mais próxima.
        let (small, large) = if a.widest <= b.widest { (0, 1) } else { (1, 0) };
        let center = |axis: usize| {
            let (from, to) = (low(0, axis).min(low(1, axis)), high(0, axis).max(high(1, axis)));
            if to - from <= span {
                return (from + to) / 2;
            }
            let own = (low(small, axis) + high(small, axis)) / 2;
            let room = (span * 47 / 100 - (high(small, axis) - low(small, axis)) / 2).max(0);
            let other = (low(large, axis) + high(large, axis)) / 2;
            (own + (other - own).clamp(-room, room)).clamp(from + span / 2, to - span / 2)
        };
        let (x, y) = (center(0), center(1).min(8350 - span / 2).max(span / 2 - 5800));
        frame.across = (i64::from(span) * 10_000 / cos) as i32;
        frame.down = span;
        frame.west = (i64::from(x) * 10_000 / cos) as i32 - frame.across / 2;
        frame.north = y + span / 2;
        frame
    }

    /// Longitude sem o trecho de oceano que some.
    fn squeeze(&self, lon: i32) -> i32 {
        let (from, to, less) = self.cut;
        if less == 0 || lon <= from {
            lon
        } else if lon >= to {
            lon - less
        } else {
            lon - (i64::from(lon - from) * i64::from(less) / i64::from(to - from)) as i32
        }
    }

    fn unsqueeze(&self, x: i32) -> i32 {
        let (from, to, less) = self.cut;
        if less == 0 || x <= from {
            x
        } else if x >= to - less {
            x + less
        } else {
            from + (i64::from(x - from) * i64::from(to - from) / i64::from(to - from - less)) as i32
        }
    }

    fn put(&self, (lon, lat): Point, shift: i32) -> Point {
        let scale = |v: i32, length: i32| (i64::from(v) * i64::from(SIDE) / i64::from(length)) as i32;
        (scale(self.squeeze(lon + shift) - self.west, self.across), scale(self.north - lat, self.down))
    }

    fn at(&self, spot: Point) -> Point {
        self.put(spot, turned(spot.0, self.middle) - spot.0)
    }

    /// Uma linha inteira vai para o mesmo lado da Terra.
    fn line(&self, points: &[Point]) -> Vec<Point> {
        let (low, high) = points.iter().fold((i32::MAX, i32::MIN), |(l, h), p| (l.min(p.0), h.max(p.0)));
        let middle = (low + high) / 2;
        points.iter().map(|&p| self.put(p, turned(middle, self.middle) - middle)).collect()
    }

    fn patches(&self, list: &[Patch]) -> Vec<Patch> {
        let scale = |v: i32, length: i32| (v * SIDE / length).max(1);
        list.iter().map(|&(value, at, (rx, ry))| (value, self.at(at), (scale(rx, self.across), scale(ry, self.down)))).collect()
    }

    /// O lugar do meio de um quadrado, em graus.
    fn place(&self, i: i32) -> Point {
        let along = |v: i32, length: i32| ((v * CELL + CELL / 2) as i64 * i64::from(length) / i64::from(SIDE)) as i32;
        (self.unsqueeze(self.west + along(i % CELLS, self.across)), self.north - along(i / CELLS, self.down))
    }
}

/// Se algo da linha passa pela janela, com `room` de folga.
fn isSeen(points: &[Point], room: i32) -> bool {
    let range = |pick: fn(&Point) -> i32| (points.iter().map(pick).min().unwrap_or(0), points.iter().map(pick).max().unwrap_or(0));
    let ((west, east), (north, south)) = (range(|p| p.0), range(|p| p.1));
    east > -room && west < SIDE + room && south > -room && north < SIDE + room
}

/// Quanto um ponto está perto do meio da janela de uma região: 0 no meio, 1000 na borda.
fn depth(region: &Region, (lon, lat): Point) -> i32 {
    let ((x, y), span) = region.view;
    let dx = i64::from(turned(lon, x) - x).abs() * cosine(y) / 10_000;
    (dx.max(i64::from(lat - y).abs()) * 2000 / i64::from(span)) as i32
}

struct Local {
    index: usize,
    land: Vec<bool>,
    climates: Vec<Patch>,
    woods: Vec<Patch>,
    highs: Vec<Patch>,
}

pub(super) fn draw(front: Front) -> Globe {
    let (a, b) = (&REGIONS[front.0], &REGIONS[front.1]);
    let frame = Frame::new(a, b);
    let cells = (CELLS * CELLS) as usize;
    let places: Vec<Point> = (0..cells as i32).map(|i| frame.place(i)).collect();
    let paint = |land: &mut [bool], outlines: &[Outline], value: bool| {
        for outline in outlines.iter().map(|o| frame.line(o)).filter(|o| isSeen(o, 0)) {
            fill(land, CELLS, &outline, value);
        }
    };
    let mut coarse = vec![false; cells];
    paint(&mut coarse, COASTS, true);

    // As regiões que descrevem algum ponto do mapa.
    let nearby: Vec<Local> = (0..REGIONS.len())
        .filter(|&i| i == front.0 || i == front.1 || places.iter().step_by(37).any(|&p| depth(&REGIONS[i], p) < 1000))
        .map(|index| {
            let region = &REGIONS[index];
            let mut land = coarse.clone();
            if !region.land.is_empty() {
                land.fill(false);
                paint(&mut land, region.land, true);
            }
            paint(&mut land, LAKES, false);
            paint(&mut land, region.lakes, false);
            Local { index, land, climates: frame.patches(region.climates), woods: frame.patches(region.woods), highs: frame.patches(region.highs) }
        })
        .collect();
    paint(&mut coarse, LAKES, false);

    let (mut land, mut climate) = (Vec::with_capacity(cells), Vec::with_capacity(cells));
    let (mut wood, mut high) = (Vec::with_capacity(cells), Vec::with_capacity(cells));
    for (i, &place) in places.iter().enumerate() {
        let at = (i as i32 % CELLS * CELL + CELL / 2, i as i32 / CELLS * CELL + CELL / 2);
        // Os dois setores da partida valem mais que os vizinhos deles.
        let known: Vec<(&Local, i32)> = nearby
            .iter()
            .map(|l| (l, depth(&REGIONS[l.index], place)))
            .collect();
        let rank = |&&(l, depth): &&(&Local, i32)| if depth < 1000 && (l.index == front.0 || l.index == front.1) { depth - 1000 } else { depth };
        let Some(&(nearest, away)) = known.iter().min_by_key(rank) else { continue };
        land.push(if away < 1000 { nearest.land[i] } else { coarse[i] });

        // Clima, mata e relevo passam aos poucos de uma região à outra.
        let mut votes = [0; 4];
        let mut sums = [Fx::ZERO; 2];
        let mut total = 0;
        // A janela de uma região é um quadrado: o ruído desfaz a borda dela.
        let ragged = ((fbmFx(over(Fx::from_num(at.0), 90), over(Fx::from_num(at.1), 90), 3, 0xED6E) - hundredths(50)) * Fx::from_num(900)).to_num::<i32>();
        for &(local, depth) in known.iter().filter(|(l, depth)| *depth < 1000 || l.index == nearest.index) {
            let weight = (850 - depth + ragged).max(1);
            votes[climateAt(REGIONS[local.index].climate, &local.climates, at) as usize] += weight;
            for (sum, patches) in sums.iter_mut().zip([&local.woods, &local.highs]) {
                *sum += patch(patches, at) * Fx::from_num(weight);
            }
            total += weight;
        }
        let best = (0..4).max_by_key(|&c| (votes[c], c)).unwrap_or(0);
        climate.push([Climate::Temperate, Climate::Desert, Climate::Snow, Climate::Tropical][best]);
        let mean = sums.map(|sum| (sum / Fx::from_num(total)).to_num::<i32>().clamp(-40, 40) as i8);
        wood.push(mean[0]);
        high.push(mean[1]);
    }

    // As larguras de verdade sumiriam num mapa aberto, e tomariam um fechado.
    let lines = |list: &[Line], least: i32, most: i32| -> Vec<(i32, Vec<Point>)> {
        let drawn = list.iter().map(|&(wide, line)| ((wide * SIDE / frame.down).clamp(units(least) / 10, units(most) / 10), frame.line(line)));
        drawn.filter(|(_, line)| isSeen(line, units(50))).collect()
    };
    let (ridges, rivers) = (lines(RIDGES, 26, 80), lines(RIVERS, 21, 42));
    let sides = settle(front, &frame, &places, &land);
    let mut globe = Globe::raise(land, CELLS, &ridges, &rivers, wood, high, climate);
    globe.sides = Some(sides);
    globe
}

fn patch(patches: &[Patch], at: Point) -> Fx {
    patches.iter().map(|&(value, center, reach)| (within(center, reach, at) * Fx::from_num(2)).clamp(Fx::ZERO, Fx::ONE) * Fx::from_num(value)).sum()
}

/// Divide a terra entre os setores e acha lugar para as duas capitais: cada uma o mais perto que dá da de verdade.
fn settle(front: Front, frame: &Frame, places: &[Point], land: &[bool]) -> Sides {
    let cos = cosine(frame.north - frame.down / 2);
    let seeds: Vec<(usize, Point)> = REGIONS.iter().enumerate()
        .flat_map(|(i, r)| r.seeds.iter().map(move |&s| (i, (turned(s.0, frame.middle), s.1))))
        .collect();
    let owner: Vec<u8> = places.iter().zip(land).map(|(&(x, y), &dry)| {
        if !dry {
            return 0;
        }
        let near = seeds.iter().min_by_key(|(_, s)| (i64::from(s.0 - x) * cos / 10_000).pow(2) + i64::from(s.1 - y).pow(2));
        match near {
            Some(&(i, _)) if i == front.0 => 1,
            Some(&(i, _)) if i == front.1 => 2,
            _ => 0,
        }
    }).collect();

    // Terras separadas pelo mar, com o tamanho de cada uma.
    let (mut label, mut sizes) = (vec![0usize; land.len()], vec![0usize]);
    for start in 0..land.len() {
        if !land[start] || label[start] != 0 {
            continue;
        }
        sizes.push(0);
        let mine = sizes.len() - 1;
        label[start] = mine;
        let mut open = vec![start];
        while let Some(i) = open.pop() {
            sizes[mine] += 1;
            let (x, y) = (i as i32 % CELLS, i as i32 / CELLS);
            for (nx, ny) in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)] {
                if nx >= 0 && ny >= 0 && nx < CELLS && ny < CELLS {
                    let n = (ny * CELLS + nx) as usize;
                    if land[n] && label[n] == 0 {
                        label[n] = mine;
                        open.push(n);
                    }
                }
            }
        }
    }

    const STEP: i32 = 6;
    /// Longe da borda do mapa e da costa, em quadrados.
    const EDGE: i32 = 27;
    const SHORE: i32 = 9;
    let spots = |side: usize| -> Vec<(i64, usize)> {
        let region = &REGIONS[if side == 0 { front.0 } else { front.1 }];
        let home = frame.at(region.capital);
        let mut found = Vec::new();
        for (x, y) in (EDGE..CELLS - EDGE).step_by(STEP as usize).flat_map(|y| (EDGE..CELLS - EDGE).step_by(STEP as usize).map(move |x| (x, y))) {
            let i = (y * CELLS + x) as usize;
            if owner[i] != side as u8 + 1 {
                continue;
            }
            // Quanto do que há em volta é terra do próprio setor.
            let ours = (0..49).filter(|k| {
                let (dx, dy) = ((k % 7 - 3) * SHORE / 3, (k / 7 - 3) * SHORE / 3);
                owner[((y + dy) * CELLS + x + dx) as usize] == side as u8 + 1
            }).count() as i64;
            let (dx, dy) = (i64::from(x * CELL - home.0), i64::from(y * CELL - home.1));
            let islet = if sizes[label[i]] < 1500 { 400 } else { 0 };
            found.push(((dx * dx + dy * dy).isqrt() + 14 * (49 - ours) + islet, i));
        }
        found
    };
    let (ours, theirs) = (spots(0), spots(1));
    let away = |i: usize, j: usize| {
        let (dx, dy) = (i as i64 % 256 - j as i64 % 256, i as i64 / 256 - j as i64 / 256);
        (dx * dx + dy * dy).isqrt() * i64::from(CELL)
    };
    // Com mar no meio, cada um precisa de um porto.
    let coast = distances(land, CELLS, false);
    let port = |i: usize, j: usize| if label[i] == label[j] { 0 } else {
        [i, j].map(|i| i64::from((coast[i] / 10 - units(16)).max(0))).iter().sum::<i64>() * 4
    };
    let mut best = (i64::MAX, 0, 0);
    for &(p, i) in &ours {
        for &(q, j) in &theirs {
            // Perto demais, nenhum dos dois tem para onde crescer.
            let close = (i64::from(units(84)) - away(i, j)).max(0);
            best = best.min((p + q + 6 * close + port(i, j), i, j));
        }
    }
    let (_, i, j) = best;
    let spot = |i: usize| (i as i32 % CELLS * CELL + CELL / 2, i as i32 / CELLS * CELL + CELL / 2);
    Sides { seats: [spot(i), spot(j)], owner, apart: label[i] != label[j] }
}
