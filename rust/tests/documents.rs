use std::path::Path;

use serde_json::{json, Value};
use time::macros::datetime;
use viewkrafter::documents::{join, Kind, Language, Library, Options, Rights};
use viewkrafter::templates::{Finding, Level};

fn parity() -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../parity/documents.json");
    serde_json::from_str(&std::fs::read_to_string(path).expect("parity file")).expect("parity json")
}

fn list<'v>(of: &'v Value, key: &str) -> &'v [Value] {
    of[key].as_array().map_or(&[], Vec::as_slice)
}

fn said(value: &Value) -> &str {
    value.as_str().expect("a text")
}

fn options(locale: &str) -> Options {
    Options {
        locale: locale.into(),
        currency: "XOF".into(),
        ..Options::at(datetime!(2026-03-01 9:30 UTC))
    }
}

fn body(html: &str) -> &str {
    let start = html.find("<body>").expect("a body") + 6;
    &html[start..html.rfind("</body>").expect("its end")]
}

fn one(xml: &str) -> Library {
    let mut library = Library::new();
    library.add("shop", "shop/a.xml", xml);
    library
}

/// What an expression gives, told as JSON by the document itself.
fn given(expr: &str, data: &Value) -> Value {
    let expr = expr
        .replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;");
    let xml = format!("<document><t t-out=\"html(json({expr}))\"/></document>");
    let drawn = one(&xml).draw("shop.a", data, &options("en"));
    let html = drawn.unwrap_or_else(|e| panic!("{expr}: {e}")).html;
    serde_json::from_str(body(&html)).expect("json")
}

#[test]
fn an_expression_gives_what_a_page_gives_or_what_is_told_apart() {
    let parity = parity();
    let scope = &parity["scope"];
    let same = |a: &Value, b: &Value| a == b || (a.is_number() && a.as_f64() == b.as_f64());
    for case in list(&parity, "alike") {
        let got = given(said(&case[0]), scope);
        assert!(same(&got, &case[1]), "{case}: {got}");
    }
    for case in list(&parity, "apart") {
        let got = given(said(&case[0]), scope);
        assert!(same(&got, &case[2]), "{case}: {got}");
    }
}

#[test]
fn an_expression_of_pages_alone_is_refused() {
    let parity = parity();
    for case in list(&parity, "refused") {
        let xml = format!(
            "<document><p t-out=\"{}\"/></document>",
            said(&case[0]).replace('>', "&gt;")
        );
        let library = one(&xml);
        let told = library.check().findings;
        assert!(
            told.len() == 1 && told[0].message.contains(said(&case[1])),
            "{case}: {told:?}"
        );
        assert!(library
            .draw("shop.a", &parity["scope"], &options("en"))
            .is_err());
    }
}

#[test]
fn functions_write_as_the_language_does() {
    let parity = parity();
    let draw = |expr: &Value, locale: &str| {
        let xml = format!("<document><t t-out=\"html({})\"/></document>", said(expr));
        one(&xml).draw("shop.a", &parity["scope"], &options(locale))
    };
    for case in list(&parity, "gives") {
        let drawn = draw(&case[0], said(&case[1])).unwrap_or_else(|e| panic!("{case}: {e}"));
        assert_eq!(body(&drawn.html), said(&case[2]), "{case}");
    }
    for case in list(&parity, "fails") {
        let failure = draw(&case[0], "en").expect_err(&case.to_string());
        assert_eq!(
            failure.missing.as_deref(),
            case[1].as_str(),
            "{case}: {failure}"
        );
    }
    for (code, scale) in parity["currencies"].as_object().expect("currencies") {
        let shown = given(&format!("currency(0, '{code}')"), &json!({}));
        let digits = said(&shown)
            .split_once('.')
            .map_or(0, |(_, rest)| rest.find('\u{a0}').unwrap_or(0));
        assert_eq!(Some(digits as u64), scale.as_u64(), "{code}: {shown}");
    }
}

#[test]
fn every_document_is_drawn_as_it_is_told() {
    let parity = parity();
    for case in list(&parity, "documents") {
        let name = said(&case["name"]);
        let mut library = Library::new();
        for file in list(case, "files") {
            library.add(
                said(&file["owner"]),
                said(&file["file"]),
                said(&file["xml"]),
            );
        }
        for v in list(case, "versions") {
            let rank = v["rank"].as_u64().expect("a rank") as u8;
            library
                .add_version(said(&v["by"]), rank, said(&v["name"]), said(&v["xml"]))
                .expect(name);
        }
        let options = options(case["locale"].as_str().unwrap_or("en"));
        let drawn = library.draw(said(&case["draw"]), &case["data"], &options);
        if let Some(why) = case["fails"].as_str() {
            let failure = drawn.expect_err(name);
            assert!(failure.message.starts_with(why), "{name}: {failure}");
            assert_eq!(
                failure.missing.as_deref(),
                case["missing"].as_str(),
                "{name}"
            );
            assert_eq!(json!([failure.line, failure.column]), case["at"], "{name}");
            continue;
        }
        let drawn = drawn.unwrap_or_else(|e| panic!("{name}: {e}"));
        if let Some(html) = case["html"].as_str() {
            assert_eq!(drawn.html, html, "{name}");
        }
        if let Some(inside) = case["body"].as_str() {
            assert_eq!(body(&drawn.html), inside, "{name}");
        }
        assert_eq!(
            drawn.filename.as_deref(),
            case["filename"].as_str(),
            "{name}"
        );
        assert_eq!(drawn.page.foot.as_deref(), case["foot"].as_str(), "{name}");
        if let Some(page) = case["page"].as_array() {
            let (width, height) = drawn.page.millimetres();
            assert_eq!(
                [page[0].as_f64(), page[1].as_f64()],
                [Some(width), Some(height)],
                "{name}"
            );
        }
        let aside: Vec<&str> = drawn.set_aside.iter().map(|f| &*f.message).collect();
        let expected: Vec<&str> = list(case, "aside").iter().map(said).collect();
        assert_eq!(aside, expected, "{name}");
    }
}

#[test]
fn what_would_stop_a_document_is_told_before_any_data() {
    let parity = parity();
    for case in list(&parity, "checks") {
        let told = one(said(&case[0])).check().findings;
        assert_eq!(told.len(), 1, "{case}: {told:?}");
        assert_eq!(told[0].code.to_string(), said(&case[1]), "{case}: {told:?}");
        assert!(told[0].message.contains(said(&case[2])), "{case}: {told:?}");
        assert!(told[0].line >= 1, "{case}: {told:?}");
    }
}

const FRAME: &str = r#"<t><html><head><title t-out="title"/></head><body>
  <header><strong t-out="seller.name"/></header><main t-out="0"/><footer id="foot"/>
</body></html></t>"#;
const RECEIPT: &str = r#"<document page="A5" t-filename="'Receipt ' + number">
  <t t-call="base.frame"><t t-set="title" t-value="'Receipt ' + number"/>
    <h1>Receipt <t t-out="number"/></h1>
    <p class="amount" t-out="currency(amount, 'EUR')"/>
    <img t-if="photo" t-att-src="image(photo)"/>
  </t>
</document>"#;

fn library() -> Library {
    let mut library = Library::new();
    library.add("base", "base/frame.xml", FRAME);
    library.add("shop", "shop/receipt.xml", RECEIPT);
    library
}

fn data() -> Value {
    json!({ "number": "R-7", "amount": 25, "photo": null, "seller": { "name": "Shop & Co" } })
}

#[test]
fn an_owner_changes_what_it_has_a_right_over() {
    let change = r#"<templates>
      <t t-inherit="base.frame"><xpath expr="//footer[@id='foot']" position="inside"><p>See online</p></xpath></t>
      <t t-inherit="shop.receipt"><xpath expr="//h1" position="after"><p>Seal</p></xpath></t>
    </templates>"#;
    let mut rights = Rights::new();
    rights.insert("seals".into(), ["base".to_string()].into());
    let mut library = Library::with_rights(rights);
    library.add("base", "base/frame.xml", FRAME);
    library.add("shop", "shop/receipt.xml", RECEIPT);
    library.add("seals", "seals/marks.xml", change);
    let html = library
        .draw("shop.receipt", &data(), &options("en"))
        .unwrap()
        .html;
    assert!(
        html.contains("<p>See online</p>") && !html.contains("Seal"),
        "{html}"
    );
    let told = library.check().findings;
    assert_eq!(told.len(), 1, "{told:?}");
    assert_eq!(
        told[0].to_string(),
        "seals/marks.xml:3:10: error[no_right]: seals may not change shop.receipt: it has no right over shop"
    );
    assert_eq!(library.changed_by("base.frame"), ["seals"]);
}

#[test]
fn a_document_tells_what_it_was_drawn_from_and_what_it_reads() {
    let mut library = library();
    library
        .add_version("city", 2, "base.frame", r#"<t t-inherit="base.frame"><xpath expr="//header" position="inside"><i t-out="motto"/></xpath></t>"#)
        .unwrap();
    let mut data = data();
    data["motto"] = "Onward".into();
    let drawn = library.draw("shop.receipt", &data, &options("en")).unwrap();
    let used: Vec<_> = drawn
        .used
        .iter()
        .map(|u| (&*u.template, &*u.by, u.change))
        .collect();
    assert_eq!(
        used,
        [
            ("shop.receipt", "shop", false),
            ("base.frame", "base", false),
            ("base.frame", "city", true)
        ]
    );
    let reads = library.variables("shop.receipt").unwrap();
    assert_eq!(
        reads.iter().map(String::as_str).collect::<Vec<_>>(),
        ["amount", "motto", "number", "photo", "seller"]
    );
    assert_eq!(
        library.pictures("shop.receipt").unwrap(),
        ["photo".to_string()].into()
    );
    let (xml, aside) = library.composed("base.frame").unwrap();
    assert!(aside.is_empty());
    assert!(xml.contains(r#"<i t-out="motto"/></header>"#), "{xml}");
    assert_eq!(one(&xml).check().findings, []);
}

#[test]
fn a_page_waits_for_its_pictures_and_no_text_reads_as_one() {
    let library = one(
        r#"<document><img t-att-src="image(photo)" alt=""/><t t-out="image(photo)"/>
        <p t-foreach="more" t-as="one"><t t-out="image(one)"/></p><p t-out="name"/></document>"#,
    );
    let photo = json!({ "name": "me.png" });
    let data =
        json!({ "photo": photo, "more": ["home.png", ""], "name": "viewkrafter-image:0:0;" });
    let mut drawn = library.draw("shop.a", &data, &options("en")).unwrap();
    assert_eq!(drawn.pictures.asked(), [photo, json!("home.png")]);
    let refused = drawn.clone().fill(&["data:one".into()]).unwrap_err();
    assert!(refused.contains("was not given"), "{refused}");
    drawn
        .fill(&["data:\"one".into(), "data:two".into()])
        .unwrap();
    let html = &drawn.html;
    assert_eq!(html.matches("src=\"data:%22one\"").count(), 2, "{html}");
    assert_eq!(html.matches("src=\"data:two\"").count(), 1, "{html}");
    assert!(html.contains("<p>viewkrafter-image:0:0;</p>"), "{html}");
    let failure = library
        .draw("shop.a", &json!({}), &options("en"))
        .unwrap_err();
    assert_eq!(failure.missing.as_deref(), Some("photo"));
}

#[test]
fn the_application_adds_what_is_its_own() {
    let mut drawn = library()
        .draw("shop.receipt", &data(), &options("en"))
        .unwrap();
    drawn.put_first("<b>In liquidation</b>");
    drawn.put_last("<div class=\"seal\"></div>");
    drawn.add_style("@page { size: 80mm 200mm; }</style>");
    assert!(
        drawn.html.contains("<body><b>In liquidation</b>"),
        "{}",
        drawn.html
    );
    assert!(drawn
        .html
        .ends_with("<div class=\"seal\"></div></body></html>"));
    assert!(
        drawn.html.contains("200mm; }<\\/style></style></head>"),
        "{}",
        drawn.html
    );
    let joined = join(&[
        "<html><head>a</head><body class=\"x\"><p>1</p></body></html>",
        "<body><p>2</p></body>",
        "<p>3</p>",
    ]);
    assert_eq!(
        joined,
        "<html><head>a</head><body class=\"x\"><p>1</p><p>2</p><p>3</p></body></html>"
    );
    assert_eq!(join(&[] as &[&str]), "");
}

#[test]
fn an_application_gives_a_language_whole() {
    let mut german = Language::of("en");
    german.group = ".".into();
    german.decimal = ",".into();
    german.months[2] = "März".into();
    german.short = "DD.MM.YYYY".into();
    german.long = "D. MMMM YYYY".into();
    let options = Options {
        language: Some(german),
        ..options("de")
    };
    let xml = r#"<document><p t-out="currency(1234.5, 'EUR')"/><p t-out="date(day)"/><p t-out="date(day, 'long')"/></document>"#;
    let html = one(xml)
        .draw("shop.a", &json!({ "day": "2026-03-01" }), &options)
        .unwrap()
        .html;
    assert!(
        html.starts_with("<!DOCTYPE html><html lang=\"de\">"),
        "{html}"
    );
    assert_eq!(
        body(&html),
        "<p>1.234,50\u{a0}EUR</p><p>01.03.2026</p><p>1. März 2026</p>"
    );
}

#[test]
fn what_is_changed_of_an_owner_that_is_not_here_is_only_noted() {
    let mut library = Library::new();
    library.add(
        "shop",
        "shop/a.xml",
        "<document><t t-call=\"base.frame\"/></document>",
    );
    library.add(
        "shop",
        "shop/b.xml",
        "<t t-inherit=\"base.frame\"><xpath expr=\"//p\"/></t>",
    );
    let levels = |told: Vec<Finding>| told.iter().map(|f| f.level).collect::<Vec<_>>();
    assert_eq!(levels(library.check().findings), [Level::Note, Level::Note]);
    library.owner("base");
    assert_eq!(
        levels(library.check().findings),
        [Level::Error, Level::Error]
    );
}

#[test]
fn what_is_made_to_exhaust_who_draws_it_is_refused() {
    let draw = |xml: &str| one(xml).draw("shop.a", &json!({ "n": 1 }), &options("en"));
    let long = format!(
        "<document><p t-out=\"{}n\"/></document>",
        "n + ".repeat(1000)
    );
    assert_eq!(body(&draw(&long).unwrap().html), "<p>1001</p>");
    let dots = format!(
        "<document strict=\"false\"><p t-out=\"n{}\"/></document>",
        ".a".repeat(2000)
    );
    assert!(draw(&dots).is_ok());
    let heavy = format!(
        "<document><p t-out=\"{}n\"/></document>",
        "n + ".repeat(2000)
    );
    assert!(draw(&heavy)
        .unwrap_err()
        .message
        .contains("at most 4096 bytes"));
    let deep = format!(
        "<document>{}{}</document>",
        "<b>".repeat(190),
        "</b>".repeat(190)
    );
    assert!(draw(&deep).is_ok());
    let looped = format!(
        "<document>{}<t t-call=\"shop.a\"/>{}</document>",
        "<b>".repeat(100),
        "</b>".repeat(100)
    );
    assert!(draw(&looped).unwrap_err().message.contains("deeper than"));
    assert!(draw("<document><p t-foreach=\"100000\"/></document>")
        .unwrap_err()
        .message
        .contains("at most 10000 times"));
    let big = format!("<document>{}</document>", " ".repeat(300 * 1024));
    assert!(one(&big).check().findings[0]
        .message
        .contains("at most 262144 bytes"));
}

#[test]
fn a_file_says_what_it_is() {
    let kind = |xml: &str| Kind::of(xml).map_err(|f| f.message);
    assert_eq!(kind("<document/>"), Ok(Kind::Templates(vec![None])));
    assert_eq!(
        kind("<t t-name=\"a.b\"/>"),
        Ok(Kind::Templates(vec![Some("a.b".into())]))
    );
    assert_eq!(
        kind("<t t-inherit=\"a.b\"/>"),
        Ok(Kind::Changes(vec!["a.b".into()]))
    );
    assert!(kind("<templates><t t-inherit=\"a.b\"/><t t-name=\"a.c\"/></templates>").is_err());
    assert!(kind("<p/>").is_err());
}

#[test]
fn a_document_is_changed_as_it_is_written() {
    use viewkrafter::templates::{Piece, Source};
    let xml = "<!DOCTYPE html>\n<document  page='A5'>\n  <!-- note -->\n  <p class = \"a\">&eacute;&#233; <![CDATA[<b>]]> x</p><hr />\n  <?keep it?>\n</document>\n";
    let mut source = Source::document(xml).unwrap();
    let Piece::Element { children, line, .. } = source.tree() else {
        panic!("a document")
    };
    assert_eq!((children.len(), line), (8, 2));
    let Piece::Element {
        children: inside,
        column,
        ..
    } = &children[3]
    else {
        panic!("a paragraph")
    };
    assert_eq!(
        inside[..],
        [Piece::Text {
            text: "éé <b> x".into()
        }]
    );
    assert_eq!(*column, 3);
    source.set_attribute(&[3], "class", Some("a")).unwrap();
    source.set_text(&[3, 0], "éé <b> x").unwrap();
    assert_eq!(source.xml(), xml, "nothing changes when nothing is changed");
    source.set_attribute(&[3], "class", Some("\"<\n")).unwrap();
    source.set_attribute(&[], "page", Some("it's")).unwrap();
    source.set_attribute(&[4], "id", Some("line")).unwrap();
    source.insert(&[4], 0, "<b/>").unwrap();
    source.insert(&[], 1, "<h1>&nbsp;</h1>").unwrap();
    assert_eq!(
        source.xml(),
        "<!DOCTYPE html>\n<document  page='it&apos;s'>\n  <h1>&nbsp;</h1><!-- note -->\n  <p class = \"&quot;&lt;&#10;\">&eacute;&#233; <![CDATA[<b>]]> x</p><hr id=\"line\"><b/></hr>\n  <?keep it?>\n</document>\n"
    );
    source.move_to(&[1], &[5], 1).unwrap();
    source.remove(&[1]).unwrap();
    source.set_attribute(&[2], "id", None).unwrap();
    assert!(
        source.xml().contains("<hr><b/><h1>&nbsp;</h1></hr>"),
        "{}",
        source.xml()
    );
    let before = source.xml().to_string();
    for refused in [
        source.insert(&[1], 0, "</p><p>"),
        source.insert(&[1], 0, "<b>"),
        source.move_to(&[1], &[1], 0),
        source.set_attribute(&[1], "a b", Some("x")),
        source.set_attribute(&[1], "class2=\"\" x", Some("x")),
        source.set_text(&[1], "x"),
        source.remove(&[]),
        source.remove(&[99]),
    ] {
        assert!(refused.is_err());
    }
    assert_eq!(source.xml(), before);
}
