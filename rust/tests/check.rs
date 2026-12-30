//! The command, on the project of `tests/project`.

use std::path::{Path, PathBuf};
use std::process::Command;

struct Said {
    code: i32,
    out: String,
    err: String,
}

fn run(folder: &Path, args: &[&str]) -> Said {
    let mut command = Command::new(env!("CARGO_BIN_EXE_viewkrafter"));
    let done = command
        .current_dir(folder)
        .args(args)
        .output()
        .expect("it runs");
    let text = |bytes| String::from_utf8(bytes).expect("text").replace('\\', "/");
    Said {
        code: done.status.code().expect("it ends"),
        out: text(done.stdout),
        err: text(done.stderr),
    }
}

fn project() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/project")
}

/// A folder of its own, that goes with the test.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str, files: &[(&str, &str)]) -> Self {
        let folder =
            std::env::temp_dir().join(format!("viewkrafter-{name}-{}", std::process::id()));
        for (path, text) in files {
            let path = folder.join(path);
            std::fs::create_dir_all(path.parent().expect("a folder")).expect("made");
            std::fs::write(path, text).expect("written");
        }
        Self(folder)
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

const GIFTS: &str = "gifts/basket.xml:7:12: error[no_match]: gifts changes shop.Basket: nothing matches //vk-buton; the closest is //vk-button\n";

#[test]
fn every_mistake_is_told_with_its_file_and_its_line() {
    let said = run(&project(), &["check"]);
    let wanted = format!(
        "\
shop/basket.xml:4:58: warning[unknown_property]: shop.Basket: <shop-row> has no property itm; the closest is item
shop/basket.xml:4:68: warning[unknown_event]: shop.Basket: <shop-row> tells no event remove; the closest is removed
shop/basket.xml:5:31: warning[unknown_property]: shop.Basket: <vk-button> has no property varient; the closest is variant
shop/basket.xml:6:8: error[bad_expression]: shop.Basket: unexpected end of rows.lenght +
shop/basket.xml:13:8: error[no_template]: shop.Total: no template shop.Mony; the closest is shop.Money
shop/broken.xml:3:1: error[bad_file]: shop: expected 'p' tag, not 't'
{GIFTS}\
stock/row.xml:1:4: error[no_right]: stock may not change shop.Row: it has no right over shop
5 errors, 3 warnings (4 templates, 3 changes)
"
    );
    assert_eq!(said.out, wanted);
    assert_eq!((said.code, said.err.as_str()), (1, ""));
}

#[test]
fn what_is_asked_about_is_told_alone() {
    for path in ["gifts", "gifts/basket.xml", "./gifts/../gifts"] {
        let said = run(&project(), &["check", path]);
        assert_eq!(
            said.out,
            format!("{GIFTS}1 error (4 templates, 3 changes)\n")
        );
        assert_eq!(said.code, 1);
    }
    // The settings are found from elsewhere, and the paths they hold follow them.
    let said = run(
        project().parent().expect("tests"),
        &[
            "check",
            "--config",
            "project/viewkrafter.json",
            "project/gifts",
        ],
    );
    assert!(
        said.out.starts_with(&format!("project/{GIFTS}")),
        "{}",
        said.out
    );
}

#[test]
fn the_report_comes_in_json_too() {
    let said = run(&project(), &["check", "--json", "gifts"]);
    let report: serde_json::Value = serde_json::from_str(&said.out).expect("json");
    let wanted = serde_json::json!({
        "level": "error",
        "code": "no_match",
        "file": "gifts/basket.xml",
        "line": 7,
        "column": 12,
        "owner": "gifts",
        "template": "shop.Basket",
        "message": "gifts changes shop.Basket: nothing matches //vk-buton",
        "expr": "//vk-buton",
        "near": "//vk-button",
    });
    assert_eq!(report["findings"], serde_json::json!([wanted]));
    assert_eq!(report["templates"], 4);
    let status: Vec<_> = report["changes"]
        .as_array()
        .expect("changes")
        .iter()
        .map(|c| &c["status"])
        .collect();
    assert_eq!(status, ["applies", "set_aside", "set_aside"]);
    assert_eq!(said.code, 1);
}

#[test]
fn without_settings_a_file_belongs_to_the_owner_it_names() {
    let folder = Folder::new(
        "names",
        &[
            ("shop/a.xml", r#"<t t-name="shop.A"><p/></t>"#),
            ("shop/pom.xml", "<project/>"),
            (
                "extras/a.xml",
                r#"<t t-inherit="shop.A"><xpath expr="//q"/></t>"#,
            ),
            ("extras/b.xml", r#"<t t-name="gifts.B"/>"#),
            (
                "stock/a.xml",
                r#"<t t-inherit="shop.A"><xpath expr="//p"><b/></xpath></t>"#,
            ),
            (
                "shop/cards.xml",
                r#"<t t-inherit="shop.A"><xpath expr="//p"><i/></xpath></t>"#,
            ),
            ("node_modules/x/x.xml", r#"<t t-name="shop.X"><p></t>"#),
        ],
    );
    let said = run(&folder.0, &["check"]);
    assert_eq!(
        said.out,
        "extras/a.xml:1:30: error[no_match]: gifts changes shop.A: nothing matches //q\n1 error (2 templates, 3 changes)\n"
    );
    let said = run(&folder.0, &["check", "--json"]);
    let report: serde_json::Value = serde_json::from_str(&said.out).expect("json");
    let changes = report["changes"].as_array().expect("changes").iter();
    let owners: Vec<_> = changes
        .map(|c| c["owner"].as_str().expect("a name"))
        .collect();
    assert_eq!(owners, ["gifts", "cards", "stock"]);
    let said = run(&folder.0, &["check", "stock"]);
    let note = "stock/a.xml:1:4: note[not_given]: shop.A: not checked: the templates of shop are not here\n";
    assert_eq!(said.out, format!("{note}1 note (0 templates, 1 change)\n"));
    assert_eq!(said.code, 0);
}

#[test]
fn a_warning_fails_when_it_is_asked_to() {
    let folder = Folder::new(
        "strict",
        &[
            (
                "a.xml",
                r#"<t t-name="shop.A"><pu-button txt="'x'"/><shop-b/><vk-old/></t>"#,
            ),
            (
                "viewkrafter.json",
                r#"{ "prefix": "pu", "components": { "shop-b": { "props": [] } } }"#,
            ),
            ("none.json", r#"{ "kit": false }"#),
            (
                "kit.json",
                r#"{ "prefix": "pu", "components": "reference.json" }"#,
            ),
            (
                "reference.json",
                r#"{ "components": { "vk-button": { "props": { "txt": {} } } } }"#,
            ),
        ],
    );
    let said = run(&folder.0, &["check"]);
    assert!(
        said.out.contains(
            "a.xml:1:31: warning[unknown_property]: shop.A: <pu-button> has no property txt"
        ),
        "{}",
        said.out
    );
    assert_eq!(said.code, 0);
    assert_eq!(run(&folder.0, &["check", "--strict"]).code, 1);
    // Another version of the kit may have what this one has not.
    assert_eq!(
        run(&folder.0, &["check", "--strict", "--config", "kit.json"]).code,
        0
    );
    let said = run(&folder.0, &["check", "--strict", "--config", "none.json"]);
    assert_eq!(
        (said.code, said.out.as_str()),
        (0, "nothing wrong (1 template, 0 changes)\n")
    );
}

#[test]
fn what_cannot_be_checked_is_no_success() {
    let folder = Folder::new(
        "usage",
        &[
            ("unknown.json", r#"{ "owner": {} }"#),
            ("prefix.json", r#"{ "prefix": "Vk" }"#),
            ("nowhere.json", r#"{ "owners": { "shop": "shop" } }"#),
            ("component.json", r#"{ "components": { "row": {} } }"#),
        ],
    );
    let fails: [(&[&str], &str); 9] = [
        (&[], "a command is missing"),
        (&["verify"], "unknown command verify"),
        (&["check", "--all"], "unknown option --all"),
        (&["check", "--config"], "--config needs a file"),
        (&["check"], "no template here"),
        (
            &["check", "--config", "unknown.json"],
            "unknown field `owner`",
        ),
        (
            &["check", "--config", "prefix.json"],
            "Vk cannot start the name of an element",
        ),
        (&["check", "--config", "nowhere.json"], "shop: "),
        (&["check", "--config", "component.json"], "no template here"),
    ];
    for (args, why) in fails {
        let said = run(&folder.0, args);
        assert_eq!((said.code, said.out.as_str()), (2, ""), "{args:?}");
        assert!(said.err.contains(why), "{args:?}: {}", said.err);
    }
    assert!(run(&folder.0, &["--help"])
        .out
        .contains("Usage: viewkrafter check"));
    assert_eq!(run(&folder.0, &["check", "--help"]).code, 0);
    let version = format!("viewkrafter {}\n", env!("CARGO_PKG_VERSION"));
    assert_eq!(run(&folder.0, &["--version"]).out, version);
}

#[test]
fn documents_are_checked_beside_the_pages() {
    let folder = Folder::new(
        "documents",
        &[
            ("shop/basket.xml", r#"<t t-name="shop.Basket"><p/></t>"#),
            (
                "shop/receipt.xml",
                "<document pagee=\"A5\">\n  <t t-call=\"shop.frame\"><p t-out=\"fetch(x)\"/></t>\n</document>",
            ),
            ("shop/frame.xml", r#"<t><main t-out="0"/><p t-iff="x"/></t>"#),
            ("shop/other.xml", r#"<t><p t-iff="x"/></t>"#),
            (
                "gifts/receipt.xml",
                r#"<t t-inherit="shop.receipt"><xpath expr="//main"/></t>"#,
            ),
            (
                "viewkrafter.json",
                r#"{ "documents": { "shop": ["shop/receipt.xml", "shop/frame.xml"] }, "rights": {} }"#,
            ),
        ],
    );
    let found = "\
shop/frame.xml:1:24: error[idle_word]: shop.frame: t-iff is no directive of documents; the closest is t-if
shop/receipt.xml:1:11: error[bad_template]: shop.receipt: <document> takes no attribute pagee
shop/receipt.xml:2:29: error[bad_expression]: shop.receipt: in \"fetch(x)\": fetch is not a function of documents: ";
    std::fs::rename(
        folder.0.join("viewkrafter.json"),
        folder.0.join("other.json"),
    )
    .unwrap();
    let said = run(&folder.0, &["check"]);
    let first = "gifts/receipt.xml:1:36: error[no_match]: gifts changes shop.receipt: nothing matches //main\n";
    assert!(
        said.out.starts_with(&format!("{first}{found}")),
        "{}",
        said.out
    );
    assert!(
        said.out.ends_with("4 errors (3 templates, 1 change)\n"),
        "{}",
        said.out
    );
    assert_eq!(said.code, 1);
    // What the settings list is read alone.
    let said = run(&folder.0, &["check", "--config", "other.json"]);
    assert!(
        found.lines().all(|line| said.out.contains(line)),
        "{}",
        said.out
    );
    assert!(
        said.out.ends_with("3 errors (2 templates, 0 changes)\n"),
        "{}",
        said.out
    );
    let said = run(&folder.0, &["check", "shop/basket.xml"]);
    assert_eq!(said.out, "nothing wrong (1 template, 0 changes)\n");
}
