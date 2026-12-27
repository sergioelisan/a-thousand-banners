//! Contornos das ilhas do Arquipélago, tirados de ilhas de verdade: cada uma vira qualquer lado e muda de tamanho,
//! e o ruído do gerador recorta as baías e pontas menores.

use std::sync::OnceLock;

use crate::mapgen::hundredths;
use crate::math::Fx;

/// Vértices em centésimos do raio de um círculo da mesma área, a partir do centro. As primeiras `ROOMY` são largas o
/// bastante para receber uma capital.
const OUTLINES: [&[(i32, i32)]; 18] = [
    // Islândia
    &[(-108, 66), (-43, 88), (-4, 94), (53, 69), (102, 32), (128, -11), (102, -48), (97, -85), (61, -97), (27, -67), (-7, -73), (-46, -42), (-75, -29), (-101, -94), (-150, -42), (-95, -33), (-88, -8), (-142, 4), (-93, 26), (-85, 45)],
    // Irlanda
    &[(66, 10), (74, 58), (57, 85), (9, 105), (-32, 119), (-81, 133), (-85, 92), (-65, 58), (-61, 23), (-93, -4), (-85, -52), (-32, -58), (-24, -99), (17, -130), (70, -120), (94, -72), (70, -38)],
    // Bornéu
    &[(-117, -15), (-101, -26), (-67, -37), (-28, -53), (27, -101), (59, -138), (79, -122), (113, -99), (82, -74), (84, -35), (107, -3), (77, 10), (52, 54), (45, 108), (9, 111), (-23, 90), (-55, 97), (-92, 81), (-96, 49), (-117, 26)],
    // Terra Nova
    &[(-129, 57), (-94, -21), (-51, -122), (17, -176), (-31, -75), (5, -81), (40, -39), (99, -33), (95, 9), (119, 45), (131, 75), (95, 116), (80, 69), (9, 104), (20, 69), (-39, 63)],
    // Tasmânia
    &[(-112, -106), (-10, -75), (93, -91), (93, 2), (70, 78), (13, 117), (-38, 109), (-78, 25)],
    // Sicília
    &[(-154, -37), (-70, -61), (138, -73), (90, 34), (90, 117), (6, 70), (-154, 11)],
    // Hokkaido
    &[(-126, 120), (-78, 87), (-83, 57), (28, 87), (87, 20), (145, 1), (125, -59), (28, -72), (-35, -145), (-49, -6), (-107, 1), (-136, 60)],
    // Hispaniola
    &[(-215, 35), (-109, 49), (-29, 84), (45, 42), (178, 42), (185, 13), (118, -15), (85, -57), (-35, -71), (-142, -71), (-102, -22), (-95, 20)],
    // Ilha Sul
    &[(75, -164), (132, -135), (129, -100), (79, -31), (89, -2), (25, 23), (3, 102), (-57, 136), (-147, 106), (-111, 38), (-39, -17), (21, -76), (54, -145)],
    // Ilha Norte
    &[(-129, -224), (-60, -175), (-17, -103), (13, -54), (120, -43), (94, 39), (52, 55), (47, 110), (-17, 170), (-43, 148), (-26, 88), (-82, 50), (-47, -5), (-47, -92), (-107, -175)],
    // Madagascar
    &[(64, -190), (91, -97), (74, -89), (67, -35), (23, 106), (8, 145), (-36, 160), (-70, 132), (-82, 73), (-55, 16), (-65, -48), (-53, -82), (-9, -95), (30, -131), (54, -177)],
    // Sri Lanka
    &[(-62, -169), (43, -80), (99, 26), (43, 116), (-38, 132), (-70, 34), (-62, -80)],
    // Grã-Bretanha
    &[(-74, 157), (-21, 153), (18, 137), (70, 130), (99, 114), (82, 101), (106, 54), (74, 42), (67, 17), (55, -20), (28, -49), (14, -82), (-16, -86), (1, -101), (16, -152), (-33, -152), (-11, -194), (-57, -194), (-76, -148), (-86, -115), (-72, -59), (-52, -70), (-59, -37), (-18, -41), (-8, 21), (-45, 25), (-35, 66), (-62, 83), (-38, 95), (-3, 99), (-38, 112), (-57, 141)],
    // Honshu
    &[(-223, 101), (-175, 46), (-85, 34), (-57, 26), (-34, -30), (-18, -10), (23, -34), (55, -82), (68, -129), (78, -181), (113, -193), (132, -117), (100, -66), (97, -14), (94, 34), (62, 62), (30, 74), (-25, 78), (-66, 121), (-88, 86), (-140, 86), (-184, 105)],
    // Sulawesi
    &[(-61, -94), (-9, -146), (90, -130), (190, -160), (152, -104), (81, -108), (-23, -104), (-47, -47), (10, -42), (105, -42), (52, -9), (24, 10), (57, 67), (71, 124), (24, 133), (-4, 43), (-33, 57), (-33, 176), (-75, 171), (-70, 90), (-104, 53), (-85, -28), (-61, -52)],
    // Nova Guiné
    &[(-221, -100), (-155, -102), (-142, -56), (-124, -49), (-71, -85), (0, -62), (77, -34), (106, 0), (150, 13), (137, 33), (161, 71), (216, 109), (150, 102), (110, 69), (64, 53), (33, 84), (-40, 60), (-64, 64), (-51, 40), (-66, 2), (-128, -22), (-177, -29), (-159, -62), (-199, -73)],
    // Cuba
    &[(-328, -15), (-224, -80), (-92, -86), (77, -15), (176, 32), (258, 85), (66, 106), (99, 56), (23, 38), (-54, -3), (-169, -44), (-257, -33)],
    // Sardenha
    &[(-78, -104), (18, -142), (76, -54), (57, 109), (-1, 134), (-58, 134), (-58, -29)],
];
pub(crate) const ROOMY: usize = 12;
pub(crate) const COUNT: usize = OUTLINES.len();

/// Lado de um quadrado da grade de distâncias e a folga dela em volta do contorno, em centésimos do raio.
const STEP: i32 = 5;
const PAD: i32 = 40;

/// Distância de cada ponto de uma grade até o contorno, positiva em terra.
struct Shape {
    from: (i32, i32),
    columns: i32,
    rows: i32,
    inland: Vec<Fx>,
}

impl Shape {
    fn new(outline: &[(i32, i32)]) -> Self {
        let range = |pick: fn(&(i32, i32)) -> i32| {
            let (low, high) = (outline.iter().map(pick).min().unwrap_or(0) - PAD, outline.iter().map(pick).max().unwrap_or(0) + PAD);
            (low, (high - low) / STEP + 2)
        };
        let ((x0, columns), (y0, rows)) = (range(|p| p.0), range(|p| p.1));
        let inland = (0..columns * rows).map(|i| distance(outline, (x0 + i % columns * STEP, y0 + i / columns * STEP))).collect();
        Self { from: (x0, y0), columns, rows, inland }
    }

    fn at(&self, (x, y): (Fx, Fx)) -> Fx {
        let place = |v: Fx, from: i32| (v - Fx::from_num(from)) / Fx::from_num(STEP);
        let (u, v) = (place(x, self.from.0), place(y, self.from.1));
        let inside = |v: Fx, count: i32| v.clamp(Fx::ZERO, Fx::from_num(count - 1) - hundredths(1));
        let (cu, cv) = (inside(u, self.columns), inside(v, self.rows));
        let (i, j) = (cu.to_num::<i32>(), cv.to_num::<i32>());
        let (fu, fv) = (cu - Fx::from_num(i), cv - Fx::from_num(j));
        let value = |i: i32, j: i32| self.inland[(j * self.columns + i) as usize];
        let row = |j: i32| value(i, j) + (value(i + 1, j) - value(i, j)) * fu;
        // Fora da grade, mais longe ainda da costa.
        row(j) + (row(j + 1) - row(j)) * fv - ((u - cu).abs() + (v - cv).abs()) * Fx::from_num(STEP)
    }
}

/// Distância de um ponto ao contorno, positiva dentro dele.
fn distance(outline: &[(i32, i32)], (x, y): (i32, i32)) -> Fx {
    let mut nearest = Fx::from_num(10_000);
    let mut inside = false;
    for (i, &(ax, ay)) in outline.iter().enumerate() {
        let (bx, by) = outline[(i + 1) % outline.len()];
        let (ex, ey, px, py) = (bx - ax, by - ay, x - ax, y - ay);
        let along = (Fx::from_num(px * ex + py * ey) / Fx::from_num(ex * ex + ey * ey)).clamp(Fx::ZERO, Fx::ONE);
        let (dx, dy) = (Fx::from_num(px) - along * Fx::from_num(ex), Fx::from_num(py) - along * Fx::from_num(ey));
        nearest = nearest.min((dx * dx + dy * dy).sqrt());
        // Quantas bordas uma reta para a direita cruza.
        if (ay > y) != (by > y) && Fx::from_num(px) < Fx::from_num(ex) * Fx::from_num(py) / Fx::from_num(ey) {
            inside = !inside;
        }
    }
    if inside { nearest } else { -nearest }
}

fn shape(index: usize) -> &'static Shape {
    static SHAPES: OnceLock<Vec<Shape>> = OnceLock::new();
    &SHAPES.get_or_init(|| OUTLINES.iter().map(|o| Shape::new(o)).collect())[index]
}

/// Um contorno virado para algum lado.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Coast {
    pub shape: usize,
    /// Cosseno e seno do giro.
    turn: (Fx, Fx),
    mirrored: bool,
}

/// Giros possíveis, cada um com o espelhado.
pub(crate) const POSES: usize = 32;

impl Coast {
    pub fn new(shape: usize, pose: usize) -> Self {
        Self { shape, turn: direction(pose / 2), mirrored: pose % 2 == 1 }
    }

    /// Vértices do contorno, a partir do centro, com o raio dado em tiles.
    pub fn outline(&self, radius: Fx) -> impl Iterator<Item = (Fx, Fx)> {
        let Self { shape, turn: (cos, sin), mirrored } = *self;
        OUTLINES[shape].iter().map(move |&(x, y)| {
            let x = Fx::from_num(if mirrored { -x } else { x }) * radius / Fx::from_num(100);
            let y = Fx::from_num(y) * radius / Fx::from_num(100);
            (x * cos - y * sin, x * sin + y * cos)
        })
    }

    /// Quanto o ponto, a partir do centro, está terra adentro.
    pub fn inland(&self, radius: Fx, (dx, dy): (Fx, Fx)) -> Fx {
        let (cos, sin) = self.turn;
        let scale = Fx::from_num(100) / radius;
        let (x, y) = ((dx * cos + dy * sin) * scale, (dy * cos - dx * sin) * scale);
        shape(self.shape).at((if self.mirrored { -x } else { x }, y)) / scale
    }
}

/// Uma de dezesseis direções.
pub(crate) fn direction(i: usize) -> (Fx, Fx) {
    const QUARTER: [(i32, i32); 4] = [(10_000, 0), (9239, 3827), (7071, 7071), (3827, 9239)];
    let (x, y) = QUARTER[i % 4];
    let (x, y) = (Fx::from_num(x) / Fx::from_num(10_000), Fx::from_num(y) / Fx::from_num(10_000));
    match i / 4 % 4 {
        0 => (x, y),
        1 => (-y, x),
        2 => (-x, -y),
        _ => (y, -x),
    }
}
