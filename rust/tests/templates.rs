//! A browser and this crate answer alike: the cases of `parity/templates.json` and `parity/kit.json`
//! are those `packages/templates` and `packages/kit` answer, in tests and in real browsers.

use std::collections::BTreeMap;

use serde_json::Value;
use viewkrafter::templates::{Code, Component, Finding, Level, Protection, Settings, Templates};

fn file(name: &str) -> Value {
    let path = format!("{}/../parity/{name}", env!("CARGO_MANIFEST_DIR"));
    serde_json::from_str(&std::fs::read_to_string(path).expect("parity file")).expect("json")
}

fn strings(v: &Value) -> Vec<String> {
    let list = v.as_array().into_iter().flatten();
    list.map(|s| s.as_str().expect("text").to_string())
        .collect()
}

fn settings(all: &Value) -> Settings {
    let rights = serde_json::from_value(all["rights"].clone()).expect("rights");
    let read = &all["read"]["components"];
    let components = strings(read).into_iter().map(|t| (t, Component::default()));
    Settings {
        rights: Some(rights),
        components: components.collect(),
        ..Settings::default()
    }
}

fn errors(screens: &Templates) -> Vec<Finding> {
    let found = screens.check().findings.into_iter();
    found.filter(|f| f.level == Level::Error).collect()
}

/// A template that holds `body`, alone.
fn holding(all: &Value, body: &str) -> Vec<Finding> {
    let mut screens = Templates::new(settings(all));
    screens.add("shop", "x.xml", &format!("<t t-name=\"shop.X\">{body}</t>"));
    errors(&screens)
}

fn all_well(wrong: &[String]) {
    assert!(wrong.is_empty(), "{}", wrong.join("\n\n"));
}

fn aside_of(findings: &[Finding]) -> Vec<(String, String, String)> {
    let mut out: Vec<_> = findings
        .iter()
        .filter_map(|f| Some((f.owner.clone(), f.template.clone()?, f.message.clone())))
        .collect();
    out.sort();
    out
}

fn wanted_aside(case: &Value) -> Vec<(String, String, String)> {
    let text = |v: &Value, k: &str| v[k].as_str().expect("text").to_string();
    let list = case["aside"].as_array().expect("aside");
    let mut out: Vec<_> = list
        .iter()
        .map(|a| (text(a, "owner"), text(a, "template"), text(a, "reason")))
        .collect();
    out.sort();
    out
}

fn same_aside(got: &[(String, String, String)], wanted: &[(String, String, String)]) -> bool {
    got.len() == wanted.len()
        && got
            .iter()
            .zip(wanted)
            .all(|(g, w)| g.0 == w.0 && g.1 == w.1 && g.2.contains(&w.2))
}

#[test]
fn changes_apply_as_they_do_in_a_browser() {
    let all = file("templates.json");
    let house = &all["house"];
    let mut wrong = vec![];
    for case in all["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let mut settings = settings(&all);
        let p = &house["protection"];
        let guarded = case["house"] == true;
        if guarded {
            let components: BTreeMap<String, String> =
                serde_json::from_value(p["components"].clone()).unwrap();
            for (tag, template) in components {
                let component = Component {
                    template: Some(template),
                    ..Component::default()
                };
                settings.components.insert(tag, component);
            }
            let protection = Protection {
                roots: strings(&p["roots"]),
                keep: strings(&p["keep"]),
            };
            settings.protections.insert("house".into(), protection);
        }
        let fill = |settings: Settings| {
            let mut screens = Templates::new(settings);
            if guarded {
                screens.add("house", "house.xml", house["templates"].as_str().unwrap());
            }
            for o in case["owners"].as_array().unwrap() {
                for (i, xml) in strings(&o["files"]).iter().enumerate() {
                    let owner = o["owner"].as_str().unwrap();
                    screens.add(owner, &format!("{owner}/{i}.xml"), xml);
                }
            }
            screens
        };
        let mut screens = fill(settings.clone());
        if let Some(root) = case["root"].as_str() {
            let (lost, _) = screens.lacks("house", root).unwrap();
            if lost != strings(&case["lacks"]) {
                wrong.push(format!("{name}: lacks {lost:?}"));
            }
            if lost.is_empty() {
                let house = settings.protections.get_mut("house").unwrap();
                house.roots.push(root.to_string());
                screens = fill(settings);
            }
        }
        for (template, wanted) in case["templates"].as_object().unwrap() {
            let got = screens.shown(template).unwrap_or_else(|why| why);
            if got != wanted.as_str().unwrap() {
                wrong.push(format!("{name}: {template} is\n{got}\nnot\n{wanted}"));
            }
        }
        let (files, rest): (Vec<_>, Vec<_>) = errors(&screens)
            .into_iter()
            .partition(|f| matches!(f.code, Code::BadFile | Code::BadName));
        let refused = case["refused"].as_array().cloned().unwrap_or_default();
        let same = refused.len() == files.len()
            && refused.iter().zip(&files).all(|(a, b)| {
                a["owner"] == *b.owner && b.message.contains(a["reason"].as_str().unwrap())
            });
        if !same {
            wrong.push(format!("{name}: refused {files:#?}"));
        }
        // A browser only warns that an owner has no right: nothing of it is set aside.
        let rest: Vec<_> = rest
            .into_iter()
            .filter(|f| f.code != Code::NoRight)
            .collect();
        let (got, wanted) = (aside_of(&rest), wanted_aside(case));
        if !same_aside(&got, &wanted) {
            wrong.push(format!("{name}: set aside {got:#?}\nnot {wanted:#?}"));
        }
    }
    all_well(&wrong);
}

#[test]
fn changes_that_cannot_be_drawn_are_laid_on_who_made_them() {
    let all = file("templates.json");
    let mut wrong = vec![];
    for case in all["faults"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let mut screens = Templates::new(settings(&all));
        for o in case["owners"].as_array().unwrap() {
            for xml in strings(&o["files"]) {
                let owner = o["owner"].as_str().unwrap();
                screens.add(owner, &format!("{owner}.xml"), &xml);
            }
        }
        let report = screens.check();
        let mut aside: Vec<(String, String)> = report
            .changes
            .iter()
            .filter(|c| c.status == viewkrafter::templates::Status::SetAside)
            .map(|c| (c.owner.clone(), c.template.clone()))
            .collect();
        aside.sort();
        let wanted = wanted_aside(case);
        let units: Vec<_> = wanted.iter().map(|w| (w.0.clone(), w.1.clone())).collect();
        let fails: BTreeMap<String, String> =
            serde_json::from_value(case["fails"].clone()).unwrap();
        let reasons: Vec<&String> = wanted.iter().map(|w| &w.2).chain(fails.values()).collect();
        let errors: Vec<_> = report
            .findings
            .iter()
            .filter(|f| f.level == Level::Error)
            .collect();
        let told = errors.len() >= reasons.len()
            && reasons
                .iter()
                .all(|r| errors.iter().any(|f| f.message.contains(*r)));
        if aside != units || !told {
            wrong.push(format!("{name}: {report:#?}"));
        }
    }
    all_well(&wrong);
}

#[test]
fn an_xpath_finds_what_it_finds_in_a_browser() {
    let all = file("templates.json");
    let template = all["xpath"]["template"].as_str().unwrap();
    let template = template.replacen("<t ", "<t t-name=\"shop.Doc\" ", 1);
    let mut wrong = vec![];
    for row in all["xpath"]["finds"].as_array().unwrap() {
        let expr = row[0].as_str().unwrap();
        let written = expr
            .replace('&', "&amp;")
            .replace('"', "&quot;")
            .replace('<', "&lt;");
        let mut screens = Templates::new(settings(&all));
        screens.add("shop", "shop.xml", &template);
        screens.add("alpha", "alpha.xml", &format!("<t t-inherit=\"shop.Doc\"><xpath expr=\"{written}\" position=\"attributes\"><attribute name=\"hit\">1</attribute></xpath></t>"));
        let answer = match errors(&screens).first() {
            Some(f) if f.code == Code::BadXpath => Value::from("invalid"),
            Some(_) => Value::Null,
            None => {
                let drawn = screens.shown("shop.Doc").unwrap();
                let at = drawn.find(" hit=\"1\"").expect("an element was hit");
                let id = drawn[at..].split("id=\"").nth(1).unwrap();
                Value::from(id.split('"').next().unwrap())
            }
        };
        if answer != row[1] {
            wrong.push(format!("{expr}: {answer}, a browser says {}", row[1]));
        }
    }
    all_well(&wrong);
}

#[test]
fn expressions_read_as_they_do_in_a_browser() {
    let all = file("templates.json");
    let e = &all["expressions"];
    let escaped = |s: &str| {
        s.replace('&', "&amp;")
            .replace('"', "&quot;")
            .replace('<', "&lt;")
    };
    let said = |source: &str| holding(&all, &format!("<p t-esc=\"{}\"/>", escaped(source)));
    let mut wrong = vec![];
    for source in strings(&e["invalid"]).iter().chain(&strings(&e["refused"])) {
        if !said(source).iter().any(|f| f.code == Code::BadExpression) {
            wrong.push(format!("{source} reads"));
        }
    }
    let gives = e["gives"].as_array().unwrap().iter();
    let gives = gives.map(|row| row[0].as_str().unwrap().to_string());
    for source in gives.chain(strings(&e["stopped"])) {
        for f in said(&source) {
            wrong.push(format!("{source}: {f}"));
        }
    }
    all_well(&wrong);
}

#[test]
fn files_read_as_they_do_in_a_browser() {
    let all = file("templates.json");
    let refused = |xml: &str| {
        let mut screens = Templates::new(settings(&all));
        screens.add("shop", "x.xml", xml);
        let mut found = errors(&screens);
        found.retain(|f| matches!(f.code, Code::BadFile | Code::BadName));
        !found.is_empty()
    };
    let mut wrong = vec![];
    for xml in strings(&all["files"]["refused"]) {
        if !refused(&xml) {
            wrong.push(format!("{xml:?} is read"));
        }
    }
    for xml in strings(&all["files"]["accepted"]) {
        if refused(&xml) {
            wrong.push(format!("{xml:?} is not read"));
        }
    }
    all_well(&wrong);
}

#[test]
fn what_stands_in_a_template_is_refused_as_in_a_browser() {
    let all = file("templates.json");
    let mut wrong = vec![];
    for row in all["read"]["refused"].as_array().unwrap() {
        let (body, reason) = (row[0].as_str().unwrap(), row[1].as_str().unwrap());
        let said = holding(&all, body);
        if !said.iter().any(|f| f.message.contains(reason)) {
            wrong.push(format!("{body}: {said:?}, not {reason}"));
        }
    }
    for body in strings(&all["written"]["refused"]) {
        if !holding(&all, &body)
            .iter()
            .any(|f| f.code == Code::CannotWrite)
        {
            wrong.push(format!("{body} is accepted"));
        }
    }
    let accepted = strings(&all["read"]["accepted"]).into_iter();
    for body in accepted.chain(strings(&all["written"]["accepted"])) {
        for f in holding(&all, &body) {
            wrong.push(format!("{body}: {f}"));
        }
    }
    for given in strings(&all["written"]["given"]) {
        let tag = match given.contains("sandbox") {
            true => "<iframe sandbox=\"\" src=\"/x\"/>",
            false => "<a href=\"\">x</a>",
        };
        let mut screens = Templates::new(settings(&all));
        screens.add(
            "shop",
            "shop.xml",
            &format!("<t t-name=\"shop.X\">{tag}</t>"),
        );
        screens.add("alpha", "alpha.xml", &format!("<t t-inherit=\"shop.X\"><xpath expr=\"/*/*\" position=\"attributes\">{given}</xpath></t>"));
        let found = errors(&screens);
        if found.is_empty() || found.iter().any(|f| f.owner != "alpha") {
            wrong.push(format!("{given}: {found:?}"));
        }
    }
    all_well(&wrong);
}

/// The place `at` of a browser, which counts as UTF-16 does.
fn spoiled(xml: &str, at: usize, cut: usize, put: &str) -> String {
    let units: Vec<u16> = xml.encode_utf16().collect();
    let text = |part: &[u16]| String::from_utf16(part).expect("whole characters");
    format!("{}{put}{}", text(&units[..at]), text(&units[at + cut..]))
}

#[test]
fn the_templates_of_the_kit_whole_and_spoiled() {
    let all = file("kit.json");
    let answer = |name: &str, xml: &str| {
        let mut screens = Templates::with_kit(Settings::default());
        let owner = name.split('.').next().unwrap();
        screens.add(owner, "tried.xml", xml);
        let found = errors(&screens);
        // The file may hold another template, and a browser looks for what is called when it draws.
        let mine = |f: &&Finding| {
            f.file == "tried.xml"
                && f.code != Code::NoTemplate
                && f.template.as_deref().is_none_or(|t| t == name)
        };
        let codes: Vec<Code> = found.iter().filter(mine).map(|f| f.code).collect();
        let unread = |c: &Code| matches!(c, Code::BadFile | Code::BadName);
        match codes.as_slice() {
            [] => (Value::Null, found),
            codes if codes.iter().any(unread) => (Value::from("file"), found),
            _ => (Value::from("template"), found),
        }
    };
    let mut wrong = vec![];
    let sources = all["sources"].as_object().unwrap();
    assert!(sources.len() >= 80);
    for (name, xml) in sources {
        let (said, found) = answer(name, xml.as_str().unwrap());
        if said != Value::Null {
            wrong.push(format!("{name}: {found:?}"));
        }
    }
    let ways = all["spoiled"].as_array().unwrap();
    assert!(ways.len() >= 600);
    for way in ways {
        let name = way[0].as_str().unwrap();
        let count = |v: &Value| v.as_u64().unwrap() as usize;
        let (at, cut, put) = (count(&way[1]), count(&way[2]), way[3].as_str().unwrap());
        let xml = spoiled(sources[name].as_str().unwrap(), at, cut, put);
        let (said, found) = answer(name, &xml);
        if said != way[4] {
            let near: String = xml.chars().skip(at.saturating_sub(40)).take(80).collect();
            wrong.push(format!(
                "{name} at {at}: {said}, a browser says {}\n{near}\n{found:?}",
                way[4]
            ));
        }
    }
    all_well(&wrong);
}

#[test]
fn nothing_is_doubted_in_what_the_kit_shows() {
    let all = file("kit.json");
    let mut screens = Templates::with_kit(Settings::default());
    for (name, xml) in all["sources"].as_object().unwrap() {
        if name.starts_with("example.") {
            screens.add("example", &format!("{name}.xml"), xml.as_str().unwrap());
        }
    }
    let found = screens.check().findings;
    all_well(&found.iter().map(ToString::to_string).collect::<Vec<_>>());
}

fn told(files: &[(&str, &str)]) -> Vec<String> {
    let mut screens = Templates::with_kit(Settings::default());
    for (owner, xml) in files {
        screens.add(owner, owner, xml);
    }
    let found = screens.check().findings;
    found.iter().map(ToString::to_string).collect()
}

#[test]
fn what_is_drawn_without_what_was_meant_is_a_warning() {
    let body = r#"<t t-name="shop.X">
  <vk-dialog titel="'a'"/>
  <vk-buton/>
  <vk-button t-on-clik="go"><b t-set-slot="icn"/></vk-button>
  <p t-iff="a" t-on-anything="b"/>
  <x-unknown any="a"/><vk-card name="here"/>
</t>"#;
    let said = told(&[("shop", body)]);
    let starts = [
        "shop:2:14: warning[unknown_property]: shop.X: <vk-dialog> has no property titel",
        "shop:3:3: warning[unknown_component]: shop.X: no component <vk-buton>; the closest is vk-button",
        "shop:4:32: warning[unknown_slot]: shop.X: <vk-button> has no slot icn",
        "shop:5:6: warning[idle_word]: shop.X: t-iff does nothing on <p>; the closest is t-if",
    ];
    assert_eq!(said.len(), starts.len(), "{said:#?}");
    for (line, start) in said.iter().zip(starts) {
        assert!(line.starts_with(start), "{line}");
    }
}

#[test]
fn two_owners_on_the_same_thing_are_told() {
    let shop = ("shop", r#"<t t-name="shop.X"><p title="a"/><b/></t>"#);
    let change = |expr: &str, rest: &str| {
        format!(r#"<t t-inherit="shop.X"><xpath expr="{expr}" {rest}</xpath></t>"#)
    };
    let put = change("//p", r#"position="after"><i/>"#);
    let write = change(
        "//p",
        r#"position="attributes"><attribute name="title">b</attribute>"#,
    );
    let take = change("//p", r#"position="replace">"#);
    let said = |first: &str, second: &str| told(&[shop, ("alpha", first), ("beta", second)]);

    assert_eq!(said(&put, &put), Vec::<String>::new());
    assert_eq!(
        said(&take, &put),
        ["beta:1:30: error[no_match]: beta changes shop.X: nothing matches //p, once alpha has made its own changes"]
    );
    assert_eq!(
        said(&write, &write),
        ["beta:1:30: warning[conflict]: shop.X: beta and alpha change the same thing (//p): beta has the last word"]
    );
    assert_eq!(
        said(&put, &change("//i", r#"position="replace">"#)),
        ["beta:1:30: warning[conflict]: shop.X: beta takes away what alpha brings (//i)"]
    );
    assert_eq!(
        said(&put, &change("//i", r#"position="after"><u/>"#)),
        ["beta:1:30: note[conflict]: shop.X: beta changes what alpha brings (//i): without alpha, it is left out"]
    );
}

#[test]
fn a_name_given_twice_and_an_owner_not_given_are_told() {
    let twice = "<templates>\n<t t-name=\"shop.X\"/>\n<t t-name=\"shop.X\"/>\n</templates>";
    assert_eq!(
        told(&[("shop", twice)]),
        ["shop:3:1: warning[given_twice]: shop.X is given twice, here and at shop:2: the last one is drawn"]
    );
    let copy = r#"<t t-name="shop.X" t-inherit="base.Y" t-inherit-mode="primary"/>"#;
    assert_eq!(
        told(&[("shop", copy)]),
        ["shop:1:20: note[not_given]: shop.X: not checked: the templates of base are not here"]
    );
}

#[test]
fn what_nests_without_end_is_refused_and_nothing_breaks() {
    let deep = |n: usize| {
        format!(
            "<t t-name=\"shop.X\">{}{}</t>",
            "<b>".repeat(n),
            "</b>".repeat(n)
        )
    };
    assert_eq!(told(&[("shop", &deep(150))]), Vec::<String>::new());
    assert!(told(&[("shop", &deep(5000))])[0].contains("deeper than"));
    let say = |e: String| {
        told(&[(
            "shop",
            &format!("<t t-name=\"shop.X\"><p t-esc=\"{e}\"/></t>"),
        )])
    };
    assert!(say("(".repeat(5000))[0].contains("nests too deep"));
    assert!(say("`${".repeat(2000))[0].contains("nests too deep"));
    assert!(say("(".repeat(90_000))[0].contains("at most 8000 characters"));
    let find = format!(
        "<t t-inherit=\"shop.X\"><xpath expr=\"{}\"/></t>",
        "a[".repeat(900)
    );
    assert!(told(&[("shop", "<t t-name=\"shop.X\"/>"), ("alpha", &find)])[0].contains("bad_xpath"));
}

#[test]
fn an_xpath_that_goes_through_too_much_stops() {
    let shop = format!("<t t-name=\"shop.X\">{}</t>", "<p/>".repeat(400));
    let inside = "//*[count(//*[count(//*[count(//*) > 0]) > 0]) > 0]";
    let find = format!(
        "<t t-inherit=\"shop.X\"><xpath expr=\"{}\"/></t>",
        inside.replace('>', "&gt;")
    );
    let said = told(&[("shop", &shop), ("alpha", &find)]);
    assert!(said[0].contains("goes through too much"), "{said:?}");
}
