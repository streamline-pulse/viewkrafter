use std::path::Path;

use serde_json::Value;
use viewkrafter::validate_view;

fn cases() -> Vec<Value> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../parity/cases.json");
    let file: Value = serde_json::from_str(&std::fs::read_to_string(&path).expect("parity file"))
        .expect("parity json");
    file["cases"].as_array().expect("cases").clone()
}

fn sorted_codes(codes: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut codes: Vec<String> = codes.into_iter().collect();
    codes.sort();
    codes
}

#[test]
fn every_case_gets_its_expected_verdict() {
    let cases = cases();
    assert!(cases.len() >= 20, "too few parity cases: {}", cases.len());
    for case in &cases {
        let name = case["name"].as_str().expect("name");
        let view_type = case["view_type"].as_str().expect("view_type");
        let verdict = validate_view(view_type, &case["spec"]);
        match &case["expect"] {
            Value::String(ok) if ok == "ok" => {
                assert!(verdict.is_ok(), "{name}: expected ok, got {verdict:?}")
            }
            Value::Array(expected) => {
                let errors = verdict.expect_err(name);
                let expected = sorted_codes(
                    expected
                        .iter()
                        .map(|code| code.as_str().expect("code").to_string()),
                );
                let actual = sorted_codes(errors.iter().map(|e| e.code.to_string()));
                assert_eq!(actual, expected, "{name}: {errors:?}");
            }
            other => panic!("{name}: bad expect {other}"),
        }
    }
}

#[test]
fn field_refs_cover_lists_and_forms() {
    let list = serde_json::json!({
        "model": "shop.product",
        "columns": [{ "field": "name" }, { "field": "price" }],
        "filters": [{ "field": "category", "operator": "eq" }],
        "default_order": [{ "field": "name", "dir": "asc" }],
    });
    assert_eq!(
        viewkrafter::spec_field_refs("list", &list),
        ["name", "price", "category"]
    );
    let form = serde_json::json!({
        "model": "shop.product",
        "layout": [{ "group": { "en": "Main" }, "fields": ["name", "price"] }, { "field": "notes" }],
    });
    assert_eq!(
        viewkrafter::spec_field_refs("form", &form),
        ["name", "price", "notes"]
    );
    assert!(viewkrafter::spec_field_refs("dashboard", &list).is_empty());
}
