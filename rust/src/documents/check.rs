//! What a document would stop on, told before any data is given.

use std::collections::{BTreeMap, BTreeSet};

use super::draw::{format_parts, is_strict, refusal, CALLS};
use super::page::Page;
use super::values::{self, names, walk};
use super::{Library, Work};
use crate::names::closest;
use crate::templates::expressions::{is_name, Expr};
use crate::templates::reading::BY;
use crate::templates::store::{owner_of, Reason};
use crate::templates::tree::{At, Attribute, Element, Node};
use crate::templates::{Change, Code, Finding, Level, Report, Status};

/// What `<document>` takes.
const ROOT: [&str; 7] = [
    "page",
    "orientation",
    "margin",
    "strict",
    "lang",
    "t-filename",
    "t-foot",
];
const DIRECTIVES: [&str; 14] = [
    "t-if",
    "t-elif",
    "t-else",
    "t-foreach",
    "t-as",
    "t-key",
    "t-set",
    "t-value",
    "t-out",
    "t-esc",
    "t-call",
    "t-name",
    "t-inherit",
    "t-inherit-mode",
];

/// The attributes whose value is an expression.
fn is_expression(name: &str) -> bool {
    name.starts_with("t-att-")
        || [
            "t-if",
            "t-elif",
            "t-foreach",
            "t-value",
            "t-out",
            "t-esc",
            "t-filename",
            "t-foot",
        ]
        .contains(&name)
}

/// What is written on what a change brings, to tell who wrote it.
fn is_mark(name: &str) -> bool {
    name == BY || name.strip_prefix(BY).is_some_and(|r| r.starts_with('-'))
}

pub fn check(lib: &Library) -> Report {
    let mut check = Check {
        lib,
        findings: lib.refused.clone(),
        calls: BTreeMap::new(),
        aside: BTreeSet::new(),
    };
    for name in lib.names() {
        check.template(name);
    }
    check.loops();
    for change in &lib.changes {
        if !lib.has(&change.name) {
            check.unknown(&change.name, change.element.at_of("t-inherit"), None);
        }
    }
    let mut findings = check.findings;
    let file = |f: &Finding| {
        let known = |(by, file): &(String, String)| *by == f.owner && *file == f.file;
        lib.files.iter().position(known)
    };
    findings.sort_by_key(|f| (file(f), f.line, f.column, f.level));
    let mut seen = BTreeSet::new();
    // What a change brings to several templates is told once.
    findings.retain(|f| seen.insert((file(f), f.line, f.column, f.code)));
    let changes = lib.changes.iter().map(|change| {
        let at = change.element.at;
        let status = if !lib.has(&change.name) {
            match lib.owners.contains(owner_of(&change.name)) {
                true => Status::SetAside,
                false => Status::Waiting,
            }
        } else if check.aside.contains(&(change.name.clone(), at)) {
            Status::SetAside
        } else {
            Status::Applies
        };
        Change {
            owner: change.by.clone(),
            template: change.name.clone(),
            files: vec![lib.files[at.file].1.clone()],
            count: change.element.elements().count(),
            status,
        }
    });
    Report {
        templates: lib.names().len(),
        changes: changes.collect(),
        findings,
        ..Report::default()
    }
}

struct Check<'l> {
    lib: &'l Library,
    findings: Vec<Finding>,
    /// The parts each template calls, and where.
    calls: BTreeMap<String, Vec<(String, At)>>,
    /// The changes left out: what they change, and where they are.
    aside: BTreeSet<(String, At)>,
}

impl Check<'_> {
    fn say(&mut self, level: Level, name: &str, code: Code, at: At, what: String) {
        let what = match what.starts_with(name) {
            true => what,
            false => format!("{name}: {what}"),
        };
        let why = Reason::new(code, at, what);
        let told = self.lib.finding(level, &why, Some(name));
        self.findings.push(told);
    }

    fn error(&mut self, name: &str, code: Code, at: At, what: String) {
        self.say(Level::Error, name, code, at, what);
    }

    /// Something is called or changed that is not here.
    fn unknown(&mut self, wanted: &str, at: At, by: Option<&str>) {
        let of = owner_of(wanted);
        let known = of.is_empty() || self.lib.owners.contains(of);
        let mut why = self.lib.no_template(wanted, at);
        let level = match known {
            true => Level::Error,
            false => {
                why.code = Code::NotGiven;
                why.message = format!("not checked: the templates of {of} are not here");
                Level::Note
            }
        };
        why.message = format!("{}: {}", by.unwrap_or(wanted), why.message);
        let told = self.lib.finding(level, &why, Some(by.unwrap_or(wanted)));
        self.findings.push(told);
    }

    fn template(&mut self, name: &str) {
        let mut work = Work::new(self.lib);
        let root = work.template(name);
        self.findings.append(&mut work.aside);
        self.aside.append(&mut work.left_out);
        let root = match root {
            Ok(root) => root,
            Err(why) => {
                let from = self.lib.base(name).and_then(|b| b.from.as_deref());
                match from.filter(|_| why.code == Code::NoTemplate) {
                    Some(from) => self.unknown(from, why.at, Some(name)),
                    None => self.error(name, why.code, why.at, why.message),
                }
                return;
            }
        };
        self.root(name, &root);
        for el in root.all() {
            self.element(name, el, el.id == root.id);
        }
    }

    fn root(&mut self, name: &str, root: &Element) {
        if let Err((attribute, why)) = Page::of(root) {
            self.error(name, Code::BadTemplate, root.at_of(attribute), why);
        }
        if let Err(why) = is_strict(root) {
            self.error(name, Code::BadTemplate, root.at_of("strict"), why);
        }
        let own = |a: &&Attribute| {
            let known = ROOT.contains(&&*a.name) || DIRECTIVES.contains(&&*a.name);
            !known && !a.name.starts_with("t-") && !is_mark(&a.name)
        };
        for a in root.attributes.iter().filter(own) {
            let what = format!("<{}> takes no attribute {}", root.tag, a.name);
            self.error(name, Code::BadTemplate, a.at, what);
        }
    }

    fn element(&mut self, name: &str, el: &Element, is_root: bool) {
        if el.tag == "xpath" {
            let what = "<xpath> belongs in a change (t-inherit), not in a template";
            self.error(name, Code::BadTemplate, el.at, what.into());
        }
        if !is_root {
            if let Some((at, why)) = refusal(el) {
                self.error(name, Code::CannotWrite, at, why);
            }
        }
        let of_t = |a: &&Attribute| a.name.starts_with("t-") && !is_mark(&a.name);
        for a in el.attributes.iter().filter(of_t) {
            self.directive(name, el, a, is_root);
        }
        for (word, needs) in [("t-as", "t-foreach"), ("t-value", "t-set")] {
            if let Some(a) = el.attribute(word).filter(|_| el.get(needs).is_none()) {
                let what = format!("{word} goes with {needs}");
                self.error(name, Code::BadTemplate, a.at, what);
            }
        }
        let mut open = false;
        for child in el.children.iter().filter(|c| !c.is_blank()) {
            let Node::Element(child) = child else {
                open = false;
                continue;
            };
            let follows = ["t-elif", "t-else"].iter().find_map(|n| child.attribute(n));
            if let Some(lone) = follows.filter(|_| !open) {
                let what = "t-elif or t-else without a t-if before it".into();
                self.error(name, Code::BadTemplate, lone.at, what);
            }
            let starts = child.get("t-if").is_some() && child.get("t-foreach").is_none();
            open = starts || child.get("t-elif").is_some();
        }
    }

    fn directive(&mut self, name: &str, el: &Element, a: &Attribute, is_root: bool) {
        let word = a.name.as_str();
        if is_root && (word.starts_with("t-att-") || word.starts_with("t-attf-")) {
            let what = format!("{word} does nothing on <{}>: it is not drawn", el.tag);
            return self.say(Level::Warning, name, Code::IdleWord, a.at, what);
        }
        if !is_root && ["t-filename", "t-foot"].contains(&word) {
            let what = format!("{word} belongs on <document>");
            return self.error(name, Code::BadTemplate, a.at, what);
        }
        if is_expression(word) {
            // What the tag that calls the part holds.
            if word == "t-out" && a.value.trim() == "0" {
                return;
            }
            if let Err(why) = values::read(&a.value) {
                self.error(name, Code::BadExpression, a.at, why);
            }
        } else if word.starts_with("t-attf-") {
            if let Err(why) = format_parts(&a.value) {
                self.error(name, Code::BadExpression, a.at, why);
            }
        } else if word == "t-call" {
            let calls = self.calls.entry(name.to_string()).or_default();
            calls.push((a.value.clone(), a.at));
            if !self.lib.has(&a.value) {
                self.unknown(&a.value, a.at, Some(name));
            }
        } else if ["t-as", "t-set"].contains(&word) {
            if !is_name(&a.value) {
                let what = format!("{word}=\"{}\" is not a name", a.value);
                self.error(name, Code::BadTemplate, a.at, what);
            }
        } else if !DIRECTIVES.contains(&word) {
            let of_pages = [
                "t-on-",
                "t-prop-",
                "t-model",
                "t-ref",
                "t-slot",
                "t-set-slot",
                "t-props",
            ];
            if of_pages.iter().any(|p| word.starts_with(p)) {
                let what = format!("{word} is for pages: nothing happens on a document");
                return self.error(name, Code::IdleWord, a.at, what);
            }
            let what = format!("{word} is no directive of documents");
            self.error(name, Code::IdleWord, a.at, what);
            self.findings.last_mut().expect("just said").near = closest(word, DIRECTIVES);
        }
    }

    /// The templates that call themselves, or one that does: nothing would end them.
    fn loops(&mut self) {
        let calls = std::mem::take(&mut self.calls);
        for (name, called) in &calls {
            for (first, at) in called {
                let mut seen = BTreeSet::new();
                let mut left = vec![(first, 1)];
                while let Some((part, depth)) = left.pop() {
                    if part == name || depth > CALLS {
                        let what = match part == name {
                            true => format!("{name} calls itself through {first}"),
                            false => format!("t-call goes deeper than {CALLS}"),
                        };
                        self.error(name, Code::BadTemplate, *at, what);
                        break;
                    }
                    if seen.insert(part) {
                        let next = calls.get(part).into_iter().flatten();
                        left.extend(next.map(|(part, _)| (part, depth + 1)));
                    }
                }
            }
        }
    }
}

/// What a template takes from its data, and what it makes itself.
#[derive(Default)]
pub struct Reads {
    pub names: BTreeSet<String>,
    pub set: BTreeSet<String>,
    pub pictures: BTreeSet<String>,
    met: BTreeSet<String>,
}

pub fn reads(work: &mut Work, name: &str, out: &mut Reads) -> Result<(), Reason> {
    if !out.met.insert(name.to_string()) {
        return Ok(());
    }
    let root = work.template(name)?;
    for el in root.all() {
        for a in &el.attributes {
            let refused = |why: String| Reason::new(Code::BadExpression, a.at, why);
            let read = if is_expression(&a.name) {
                match a.name == "t-out" && a.value.trim() == "0" {
                    true => vec![],
                    false => vec![values::read(&a.value).map_err(refused)?],
                }
            } else if a.name.starts_with("t-attf-") {
                format_parts(&a.value).map_err(refused)?
            } else {
                vec![]
            };
            for expr in &read {
                out.names.extend(names(expr).into_iter().map(String::from));
                walk(expr, &mut |e| match e {
                    Expr::Call(callee, args, _) if **callee == Expr::Name("image".into()) => {
                        let named = args.iter().flat_map(names);
                        out.pictures.extend(named.map(String::from));
                    }
                    _ => {}
                });
            }
        }
        if let Some(set) = el.get("t-set") {
            out.set.insert(set.to_string());
        }
        if el.get("t-foreach").is_some() {
            let name = el.get("t-as").unwrap_or("item");
            let own = ["", "_index", "_first", "_last"].map(|s| format!("{name}{s}"));
            out.set.extend(own);
        }
    }
    for called in root.all().into_iter().filter_map(|el| el.get("t-call")) {
        let known = work.lib.has(called) || work.lib.owners.contains(owner_of(called));
        if known {
            reads(work, called, out)?;
        }
    }
    Ok(())
}
