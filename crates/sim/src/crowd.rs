//! Quem está perto de quem: as posições das unidades separadas em quadrados do mapa, para ninguém comparar cada uma com
//! todas as outras. Com os 27 impérios da Grande partida são mais de mil e quinhentas.

use crate::math::{Fx, Vec2Fx};

/// Lado de um quadrado, em tiles.
const SIDE: i32 = 8;

pub(crate) struct Crowd {
    columns: i32,
    rows: i32,
    /// Onde começa cada quadrado em `members`; o último número é o total.
    starts: Vec<u32>,
    /// Índices das unidades, um quadrado depois do outro.
    members: Vec<u32>,
}

impl Crowd {
    pub(crate) fn new(width: u32, height: u32, positions: impl Iterator<Item = Vec2Fx> + Clone) -> Self {
        let (columns, rows) = (width as i32 / SIDE + 1, height as i32 / SIDE + 1);
        let mut crowd = Self { columns, rows, starts: vec![0; (columns * rows) as usize + 1], members: Vec::new() };
        for pos in positions.clone() {
            let cell = crowd.cell(pos);
            crowd.starts[cell + 1] += 1;
        }
        for i in 1..crowd.starts.len() {
            crowd.starts[i] += crowd.starts[i - 1];
        }
        let mut next = crowd.starts.clone();
        crowd.members = vec![0; *crowd.starts.last().unwrap() as usize];
        for (i, pos) in (0u32..).zip(positions) {
            let slot = &mut next[crowd.cell(pos)];
            crowd.members[*slot as usize] = i;
            *slot += 1;
        }
        crowd
    }

    fn column(&self, x: Fx) -> i32 {
        (x.to_num::<i32>().div_euclid(SIDE)).clamp(0, self.columns - 1)
    }

    fn row(&self, y: Fx) -> i32 {
        (y.to_num::<i32>().div_euclid(SIDE)).clamp(0, self.rows - 1)
    }

    fn cell(&self, pos: Vec2Fx) -> usize {
        (self.row(pos.y) * self.columns + self.column(pos.x)) as usize
    }

    /// Os índices de todos a até `reach` de `center`, e de alguns um pouco além, sem ordem certa.
    pub(crate) fn near(&self, center: Vec2Fx, reach: Fx) -> impl Iterator<Item = usize> {
        let (left, right) = (self.column(center.x - reach), self.column(center.x + reach));
        (self.row(center.y - reach)..=self.row(center.y + reach)).flat_map(move |row| {
            let at = |column: i32| (row * self.columns + column) as usize;
            let (from, to) = (self.starts[at(left)] as usize, self.starts[at(right) + 1] as usize);
            self.members[from..to].iter().map(|&i| i as usize)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everyoneWithinReachIsFoundOnce() {
        let at = |i: i32| Vec2Fx::new(Fx::from_num(i * 37 % 200) / Fx::from_num(2), Fx::from_num(i * 53 % 160) / Fx::from_num(2));
        let positions: Vec<Vec2Fx> = (0..400).map(at).collect();
        let crowd = Crowd::new(100, 80, positions.iter().copied());
        for (center, reach) in [(at(3), 1), (at(9), 7), (at(120), 25), (Vec2Fx::ZERO, 200)] {
            let reach = Fx::from_num(reach);
            let isNear = |i: &usize| (positions[*i].x - center.x).abs() <= reach && (positions[*i].y - center.y).abs() <= reach;
            let mut found: Vec<usize> = crowd.near(center, reach).filter(isNear).collect();
            found.sort_unstable();
            assert_eq!(found, (0..400).filter(isNear).collect::<Vec<_>>());
        }
    }
}
