use super::*;
#[test]
fn profiles_and_machine_share_only_model_files() {
    let root = env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let profile = root.join("profiles/work");
    fs::create_dir_all(profile.join("models")).unwrap();
    fs::create_dir_all(root.join("models/assets")).unwrap();
    fs::write(profile.join("profile.yaml"), "").unwrap();
    for name in [
        "good.gguf",
        "assets/image.gguf",
        "mmproj-vision.gguf",
        "partial.gguf.part",
        "bad-00001-of-00002.gguf",
        "parts-00001-of-00002.gguf",
        "parts-00002-of-00002.gguf",
    ] {
        fs::write(root.join("models").join(name), "test").unwrap();
    }
    fs::write(profile.join("models/legacy.gguf"), "test").unwrap();
    let mut names = folders(vec![root.clone(), profile])
        .into_iter()
        .flat_map(|dir| staged(&dir))
        .map(|(_, n, p, size)| (n, p, size))
        .collect::<Vec<_>>();
    names.sort();
    assert_eq!(
        names,
        [
            ("good".into(), 1, 4),
            ("legacy".into(), 1, 4),
            ("parts".into(), 2, 8)
        ]
    );
    fs::remove_dir_all(root).unwrap();
}
#[test]
fn cached_ollama_rows_do_not_duplicate_live_tags() {
    let list = registry(
        &[(
            "one:a".to_string(),
            ollama::Details {
                context: Some(131072),
                ..Default::default()
            },
        )]
        .into(),
        [
            ("one:a".to_owned(), 4),
            ("two:b".to_owned(), 9),
            ("model:cloud".to_owned(), 7),
        ]
        .into(),
    );
    assert_eq!(list.len(), 2);
    assert_eq!(list[0].context, Some(131072));
    assert_eq!(list[0].size_mib, Some(4));
    assert_eq!(list[1].name, "two:b");
}
#[test]
fn alias_is_stable_and_only_generated_from_local_metadata() {
    assert_eq!(
        alias("Qwen (2)", "1234567890abcdef"),
        "atrium-qwen--2:1234567890abcdef"
    );
}
