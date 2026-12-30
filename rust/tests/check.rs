//! The command, on the projects of `tests/project` and `tests/pages`.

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
fn pages_written_in_json_are_checked_with_what_changes_them() {
    let folder = project().with_file_name("pages");
    let said = run(&folder, &["check"]);
    let wanted = "\
shop/broken.page.json:4:5: error[bad_file]: shop: expected `,` or `]`
shop/card.xml:2:57: warning[unknown_property]: shop.Card: <vk-list-page> has no property serch; the closest is search
shop/card.xml:3:30: warning[unknown_property]: shop.Card: <vk-list> has no property max-colums; the closest is max-columns
shop/orders.page.json:9:7: warning[unknown_property]: shop.orders: list has no property serach; the closest is search
shop/orders.page.json:10:19: error[bad_page]: shop.orders: blocks[0].actions[0].label: `label` is required
shop/orders.page.json:12:39: error[no_template]: shop.orders: no template shop.Crad; the closest is shop.Card
shop/orders.page.json:13:84: warning[unknown_property]: shop.orders: <shop-map> has no property place
shop/orders.page.json:13:93: error[bad_expression]: shop.orders: blocks[2].bind.place: unexpected end of params.place +
shop/orders.page.json:14:15: error[bad_page]: shop.orders: blocks[3].kind: unknown kind of block: traking; the closest is tracking
gifts/cards.changes.json:5:34: error[no_match]: gifts changes shop.clients: no column twn; the closest is town
gifts/town.changes.json:2:11: error[no_page]: gifts changes shop.client: no such page; the closest is shop.clients
stock/clients.changes.json:1:11: error[no_right]: stock may not change shop.clients: it has no right over shop
8 errors, 4 warnings (1 template, 2 pages, 3 changes)
";
    assert_eq!(said.out, wanted);
    assert_eq!((said.code, said.err.as_str()), (1, ""));
}

#[test]
fn the_example_of_the_pages_has_nothing_wrong() {
    let example = Path::new(env!("CARGO_MANIFEST_DIR")).join("../packages/pages/example");
    // The published crate comes without it.
    if !example.exists() {
        return;
    }
    let said = run(&example, &["check"]);
    assert_eq!((said.code, said.err.as_str()), (0, ""), "{}", said.out);
    assert!(
        said.out.contains("4 templates, 6 pages, 2 changes"),
        "{}",
        said.out
    );
}

#[test]
fn screens_pages_and_documents_of_one_folder_are_told_apart() {
    let folder = Folder::new(
        "all-three",
        &[
            (
                "shop/screens.xml",
                r#"<templates><t t-name="shop.Home"><p t-esc="a b"/></t></templates>"#,
            ),
            (
                "shop/home.page.json",
                r#"{ "name": "shop.home", "blocks": [{ "kind": "txt", "key": "z" }] }"#,
            ),
            (
                "shop/receipt.xml",
                r#"<document><t t-call="shop.frame"><p t-out="amount(total)"/></t></document>"#,
            ),
            (
                "shop/news.page.json",
                r#"{ "name": "shop.news", "blocks": [{ "kind": "zone", "key": "z" }] }"#,
            ),
            ("shop/frame.xml", r#"<t><html><body t-out="0"/></html></t>"#),
            (
                "gifts/receipt.xml",
                r#"<t t-inherit="shop.receipt"><xpath expr="//absent" position="after"><p/></xpath></t>"#,
            ),
            (
                "gifts/news.changes.json",
                r#"{ "page": "shop.news", "changes": [{ "remove": "block", "key": "zz" }] }"#,
            ),
        ],
    );
    let said = run(&folder.0, &["check"]);
    let with = |file: &str| said.out.lines().filter(|l| l.starts_with(file)).count();
    for file in [
        "shop/screens.xml",
        "shop/home.page.json",
        "shop/receipt.xml",
        "gifts/receipt.xml",
        "gifts/news.changes.json",
    ] {
        assert_eq!(with(file), 1, "{file} in {}", said.out);
    }
    for file in ["shop/frame.xml", "shop/news.page.json"] {
        assert_eq!(with(file), 0, "{file} in {}", said.out);
    }
    assert_eq!(said.code, 1);
}

#[test]
fn a_page_belongs_to_the_owner_it_names_and_may_be_changed_twice() {
    let folder = Folder::new(
        "own-pages",
        &[
            (
                "shop/a.page.json",
                r#"{ "name": "shop.a", "blocks": [{ "kind": "zone", "key": "z" }] }"#,
            ),
            (
                "gifts/a.changes.json",
                r#"{ "page": "shop.a", "changes": [{ "add": "block", "into": "z", "value": { "kind": "text", "key": "t", "text": { "en": "Hi" } } }] }"#,
            ),
            (
                "stock/a.changes.json",
                r#"{ "page": "shop.a", "changes": [{ "remove": "block", "key": "t" }] }"#,
            ),
            (
                "stock/b.changes.json",
                r#"{ "page": "other.b", "changes": [] }"#,
            ),
        ],
    );
    let said = run(&folder.0, &["check"]);
    assert_eq!(
        said.out,
        "stock/b.changes.json:1:11: note[not_given]: other.b: not checked: that page is not here\n1 note (0 templates, 1 page, 3 changes)\n"
    );
    let said = run(&folder.0, &["check", "--json"]);
    let report: serde_json::Value = serde_json::from_str(&said.out).expect("json");
    let changes = report["changes"].as_array().expect("changes").iter();
    let told: Vec<_> = changes
        .map(|c| (c["owner"].as_str(), c["status"].as_str()))
        .collect();
    assert_eq!(
        told,
        [
            (Some("gifts"), Some("applies")),
            (Some("stock"), Some("applies")),
            (Some("stock"), Some("waiting"))
        ]
    );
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
        (&["check"], "nothing to check here"),
        (
            &["check", "--config", "unknown.json"],
            "unknown field `owner`",
        ),
        (
            &["check", "--config", "prefix.json"],
            "Vk cannot start the name of an element",
        ),
        (&["check", "--config", "nowhere.json"], "shop: "),
        (
            &["check", "--config", "component.json"],
            "nothing to check here",
        ),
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

/// Asks the command as a program without a disk does: again, until it has all it looks for.
fn run_given(folder: &Path, args: &[&str]) -> (Said, usize) {
    use std::collections::BTreeMap;
    use viewkrafter::project::{run, Given};
    let (mut files, mut folders, mut absent) = (BTreeMap::new(), BTreeMap::new(), vec![]);
    for turn in 1..20 {
        let disk = Given::new(files.clone(), folders.clone(), absent.clone());
        let said = run(&disk, args.iter().map(ToString::to_string));
        let wanted = disk.wanted();
        if wanted.is_empty() {
            let (code, out, err) = (said.code.into(), said.out, said.err);
            return (Said { code, out, err }, turn);
        }
        for path in wanted {
            let real = folder.join(&path);
            if real.is_dir() {
                let entries = std::fs::read_dir(&real).expect("read").flatten();
                let names = entries.map(|e| {
                    let end = if e.path().is_dir() { "/" } else { "" };
                    format!("{}{end}", e.file_name().to_string_lossy())
                });
                folders.insert(path, names.collect());
            } else if let Ok(text) = std::fs::read_to_string(&real) {
                files.insert(path, text);
            } else {
                absent.push(path);
            }
        }
    }
    panic!("it never has enough");
}

#[test]
fn files_given_one_by_one_get_the_same_answer_as_a_disk() {
    let pages = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/pages");
    for (folder, args) in [
        (project(), &["check"][..]),
        (project(), &["check", "--json", "./gifts"]),
        (pages, &["check", "--strict"]),
    ] {
        let there = run(&folder, args);
        let (given, turns) = run_given(&folder, args);
        assert_eq!(
            (given.code, given.out, given.err),
            (there.code, there.out, there.err)
        );
        // All that is missing is asked for at once, not file by file.
        assert!(turns < 8, "{turns}");
    }
    let (nothing, _) = run_given(&project(), &["check", "nowhere"]);
    assert_eq!((nothing.code, nothing.out.as_str()), (2, ""));
}

#[test]
fn the_templates_of_a_program_are_read_where_they_stand() {
    let folder = Folder::new(
        "programs",
        &[
            (
                "src/basket.ts",
                "class Basket extends Component {\n  static override xml = `<t t-name=\"shop.Basket\">\n    <vk-button txt=\"'Order'\"/>\n  </t>`\n}\naddTemplates('gifts', `<t t-inherit=\"shop.Basket\"><xpath expr=\"//absent\" position=\"after\"><p/></xpath></t>`)\n",
            ),
            ("src/basket.test.ts", "const xml = `<t t-name=\"shop.Bad\"><p t-esc=\"a b\"/></t>`\n"),
            ("src/other.ts", "export const one = `<p>`\n"),
        ],
    );
    let said = run(&folder.0, &["check"]);
    let told: Vec<_> = said.out.lines().collect();
    assert_eq!(told.len(), 3, "{}", said.out);
    assert!(
        told[0].starts_with("src/basket.ts:3:16: warning[unknown_property]"),
        "{}",
        told[0]
    );
    let column = "addTemplates('gifts', `<t t-inherit=\"shop.Basket\"><xpath ".len() + 1;
    let wanted = format!("src/basket.ts:6:{column}: error[no_match]: gifts changes shop.Basket");
    assert!(told[1].starts_with(&wanted), "{}", told[1]);
    assert_eq!(told[2], "1 error, 1 warning (1 template, 1 change)");
}

#[test]
fn a_block_shows_a_document_of_the_project() {
    let page = |shown: &str| {
        format!(
            r#"{{ "name": "shop.counter", "blocks": [{{ "kind": "document", "key": "paper", {shown} }}] }}"#
        )
    };
    let (right, wrong, none) = (
        page(r#""document": "shop.receipt""#),
        page(r#""document": "shop.reciept""#),
        page(r#""bind": {}"#),
    );
    let folder = Folder::new(
        "shown",
        &[
            (
                "viewkrafter.json",
                r#"{ "owners": { "shop": "pages" }, "documents": { "shop": "papers" }, "kinds": ["document"] }"#,
            ),
            ("papers/receipt.xml", "<document><p>Paid</p></document>"),
            ("pages/right.page.json", &right),
        ],
    );
    let said = run(&folder.0, &["check"]);
    assert_eq!(said.code, 0, "{}", said.out);
    let told = |text: &str| {
        std::fs::write(folder.0.join("pages/right.page.json"), text).expect("written");
        run(&folder.0, &["check"]).out
    };
    assert!(told(&wrong).contains(
        "error[no_template]: shop.counter: no document shop.reciept; the closest is shop.receipt"
    ));
    assert!(told(&none)
        .contains("error[bad_page]: shop.counter: a block document names its `document`"));
}
