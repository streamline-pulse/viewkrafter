//! Pages, judged and changed as JavaScript does: `parity/pages.json`.
#![cfg(feature = "templates")]

use serde_json::{json, Value};
use viewkrafter::{apply_changes, changed_page, validate_page, PageOptions, PagePart};

fn shared() -> Value {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../parity/pages.json");
    serde_json::from_str(&std::fs::read_to_string(path).expect("parity file")).expect("json")
}

/// The words of the reader of expressions are its own.
fn expression(source: &str) -> Option<String> {
    viewkrafter::templates::check_expression(source).map(|_| "?".into())
}

fn options() -> PageOptions<'static> {
    PageOptions {
        kinds: &[],
        expression: Some(&expression),
    }
}

fn told(page: &Value) -> Value {
    let errors = validate_page(page, &options()).err().unwrap_or_default();
    errors
        .iter()
        .map(|e| json!([e.code, e.path, e.message]))
        .collect()
}

#[test]
fn a_page_is_judged_as_in_javascript() {
    let shared = shared();
    assert_eq!(told(&shared["page"]), json!([]));
    let spoiled = shared["spoiled"].as_array().expect("spoiled");
    assert!(spoiled.len() > 500, "{} ways", spoiled.len());
    for case in spoiled {
        let mut page = shared["page"].clone();
        let mut at = &mut page;
        for step in case[0].as_array().expect("way") {
            at = match step {
                Value::String(name) => &mut at[name.as_str()],
                _ => &mut at[step.as_u64().expect("index") as usize],
            };
        }
        *at = case[1].clone();
        assert_eq!(told(&page), case[2], "{} <- {}", case[0], case[1]);
    }
}

#[test]
fn a_page_is_changed_as_in_javascript() {
    let shared = shared();
    let changes = shared["changes"].as_array().expect("changes");
    assert!(changes.len() > 20);
    for case in changes {
        let (on, list) = (&case[1], case[2].as_array().expect("changes"));
        let came = match on.get("blocks") {
            Some(_) => changed_page(on, list, &PageOptions::default()),
            None => apply_changes(on, list, PagePart::Block),
        };
        let came = came.unwrap_or_else(|e| {
            json!({ "error": e.code, "at": e.at.map_or(-1, |at| at as i64), "message": e.message })
        });
        assert_eq!(came, case[3], "{}", case[0]);
    }
}

#[test]
fn an_application_names_its_own_blocks() {
    let page = json!({ "blocks": [{ "kind": "map", "key": "where" }] });
    assert_eq!(told(&page)[0][0], "vk.unknown_block_kind");
    let kinds = ["map".to_string()];
    let own = PageOptions {
        kinds: &kinds,
        expression: None,
    };
    assert_eq!(validate_page(&page, &own), Ok(()));
}
