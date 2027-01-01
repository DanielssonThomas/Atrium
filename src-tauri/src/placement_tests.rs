use super::*;

fn tile(x: u32) -> Tile {
    Tile {
        x,
        y: 120,
        width: 300,
        height: 310,
        viewport: None,
    }
}

fn placement() -> Placement {
    Placement {
        a: Some(tile(10)),
        b: Some(tile(310)),
        front: Pane::A,
        mode: Mode::Anchored,
        zoom: 1.0,
    }
}

#[test]
fn unchanged_pose_does_not_issue_native_updates() {
    let before = placement();
    let mut next = placement();
    let plan = next.changes(Some(&before), false);
    assert!(plan
        .iter()
        .all(|op| !op.resize && !op.visibility && !op.zoom));
    assert!(next.changes(Some(&before), true).iter().all(|op| op.resize));
    next.a.as_mut().unwrap().width += 20;
    next.b.as_mut().unwrap().x += 20;
    let plan = next.changes(Some(&before), false);
    assert_eq!(plan[0].name, "b");
    assert!(plan
        .iter()
        .all(|op| op.resize && !op.visibility && !op.zoom));
}

#[test]
fn restored_view_reapplies_the_current_zoom_and_bounds() {
    let mut hidden = placement();
    hidden.a = None;
    let next = placement();
    let plan = next.changes(Some(&hidden), false);
    let a = plan.iter().find(|op| op.name == "a").unwrap();
    assert!(a.resize && a.visibility && a.zoom);
    let retry = next.changes(None, false);
    assert!(retry.iter().all(|op| op.visibility && op.resize && op.zoom));
}

#[test]
fn same_bounds_can_only_cross_in_overlap() {
    let mut scene = placement();
    assert!(scene.validate(800, 600).is_ok());
    scene.b = Some(tile(309));
    assert!(scene.validate(800, 600).is_err());
    scene.mode = Mode::Overlap;
    assert!(scene.validate(800, 600).is_ok());
}

#[test]
fn reserve_the_toolbar_even_in_full_view() {
    let mut scene = placement();
    scene.b = None;
    scene.a = Some(Tile {
        x: 0,
        y: 64,
        width: 800,
        height: 536,
        viewport: None,
    });
    assert!(scene.validate(800, 600).is_ok());
    scene.a.as_mut().unwrap().y = 63;
    assert!(scene.validate(800, 600).is_err());
}

#[test]
fn clipping_is_confined_to_anchored_motion_and_settles_even_at_the_same_width() {
    let mut scene = placement();
    for viewport in [299, 801] {
        scene.a.as_mut().unwrap().viewport = Some(viewport);
        assert!(scene.validate(800, 600).is_err());
    }
    scene.a.as_mut().unwrap().viewport = Some(450);
    assert!(scene.validate(800, 600).is_ok());
    assert!(placement().changes(Some(&scene), false)[0].resize);
    scene.mode = Mode::Overlap;
    assert!(scene.validate(800, 600).is_err());
}

#[test]
fn reject_overflow_empty_and_invalid_zoom() {
    for x in [501, u32::MAX] {
        let mut scene = placement();
        scene.b = Some(tile(x));
        assert!(scene.validate(800, 600).is_err());
    }
    let mut scene = placement();
    scene.b.as_mut().unwrap().height = 0;
    assert!(scene.validate(800, 600).is_err());
    scene.a = None;
    scene.b = None;
    assert!(scene.validate(800, 600).is_ok());
    for zoom in [0.0, f64::NAN, 4.0] {
        scene.zoom = zoom;
        assert!(scene.validate(800, 600).is_err());
    }
}
