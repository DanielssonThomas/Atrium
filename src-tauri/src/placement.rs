use serde::Deserialize;

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Tile {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
    pub viewport: Option<u32>,
}

#[derive(Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Pane {
    A,
    B,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Overlap,
    Anchored,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Placement {
    pub a: Option<Tile>,
    pub b: Option<Tile>,
    pub front: Pane,
    mode: Mode,
    pub zoom: f64,
}

pub struct Change {
    pub name: &'static str,
    pub tile: Option<Tile>,
    pub resize: bool,
    pub visibility: bool,
    pub zoom: bool,
}

impl Placement {
    pub fn changes(&self, before: Option<&Self>, dpi_changed: bool) -> [Change; 2] {
        let diff = |name, tile: Option<Tile>, old: Option<Tile>| Change {
            name,
            tile,
            resize: tile.is_some() && (dpi_changed || tile != old),
            visibility: before.is_none() || tile.is_some() != old.is_some(),
            zoom: tile.is_some() && (old.is_none() || before.map(|p| p.zoom) != Some(self.zoom)),
        };
        let old_a = before.and_then(|p| p.a);
        let mut order = [
            diff("a", self.a, old_a),
            diff("b", self.b, before.and_then(|p| p.b)),
        ];
        // Shrink the neighbor before growing the left browser into its space.
        if self.b.is_none()
            || old_a
                .zip(self.a)
                .is_some_and(|(old, a)| a.width > old.width)
        {
            order.swap(0, 1);
        }
        order
    }

    pub fn validate(&self, width: u32, height: u32) -> Result<(), &'static str> {
        if !(0.5..=2.0).contains(&self.zoom) {
            return Err("Zoom outside lab range");
        }
        for tile in [self.a, self.b].into_iter().flatten() {
            if let Some(viewport) = tile.viewport {
                if !matches!(self.mode, Mode::Anchored)
                    || self.a.is_none()
                    || self.b.is_none()
                    || viewport < tile.width
                    || viewport > width
                {
                    return Err("Invalid moving browser viewport");
                }
            }
            if tile.y < 64
                || tile.width == 0
                || tile.height == 0
                || tile.x.checked_add(tile.width).is_none_or(|x| x > width)
                || tile.y.checked_add(tile.height).is_none_or(|y| y > height)
            {
                return Err("Browser bounds outside the workspace");
            }
        }
        if let (Mode::Anchored, Some(a), Some(b)) = (&self.mode, self.a, self.b) {
            if a.x < b.x + b.width
                && b.x < a.x + a.width
                && a.y < b.y + b.height
                && b.y < a.y + a.height
            {
                return Err("Anchored browsers intersect");
            }
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "placement_tests.rs"]
mod tests;
