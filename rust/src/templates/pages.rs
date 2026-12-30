//! Pages written in JSON, and the files that change them: `orders.page.json`, `orders.changes.json`.

use std::collections::HashMap;
use std::iter::Peekable;
use std::str::Chars;

use serde_json::Value;

use super::near::closest;
use super::store::owner_of;
use super::tree::At;
use super::{Change, Check, Code, Finding, Level, Status};
use crate::page::{rules_of, KINDS};
use crate::{changed_page, validate_page, PageOptions};

/// Where each value of a JSON file is written, and the name of each property.
#[derive(Default)]
struct Spots {
    values: HashMap<String, (u32, u32)>,
    names: HashMap<String, (u32, u32)>,
}

struct Scan<'t> {
    text: Peekable<Chars<'t>>,
    line: u32,
    column: u32,
    spots: Spots,
}

impl Scan<'_> {
    /// The places of a text that reads as JSON.
    fn spots(text: &str) -> Spots {
        let mut scan = Scan {
            text: text.chars().peekable(),
            line: 1,
            column: 1,
            spots: Spots::default(),
        };
        scan.value("$");
        scan.spots
    }

    fn next(&mut self) -> Option<char> {
        let c = self.text.next()?;
        if c == '\n' {
            (self.line, self.column) = (self.line + 1, 1);
        } else {
            self.column += 1;
        }
        Some(c)
    }

    /// The next character that is no blank, and where it is.
    fn peek(&mut self) -> Option<char> {
        while self.text.peek().is_some_and(|c| c.is_ascii_whitespace()) {
            self.next();
        }
        self.text.peek().copied()
    }

    fn string(&mut self) -> String {
        let mut raw = String::from('"');
        self.next();
        while let Some(c) = self.next() {
            raw.push(c);
            match c {
                '\\' => raw.extend(self.next()),
                '"' => break,
                _ => {}
            }
        }
        serde_json::from_str(&raw).unwrap_or_default()
    }

    fn value(&mut self, path: &str) {
        let first = self.peek();
        let at = (self.line, self.column);
        self.spots.values.insert(path.to_string(), at);
        match first {
            Some('"') => {
                self.string();
            }
            Some(open @ ('{' | '[')) => {
                self.next();
                let mut index = 0;
                loop {
                    match self.peek() {
                        None => return,
                        Some('}' | ']') => {
                            self.next();
                            return;
                        }
                        Some(',') => {
                            self.next();
                        }
                        Some('"') if open == '{' => {
                            let at = (self.line, self.column);
                            let inside = format!("{path}.{}", self.string());
                            self.spots.names.insert(inside.clone(), at);
                            self.peek();
                            self.next();
                            self.value(&inside);
                        }
                        Some(_) => {
                            self.value(&format!("{path}[{index}]"));
                            index += 1;
                        }
                    }
                }
            }
            _ => {
                let ends = |c: &char| matches!(c, ',' | '}' | ']') || c.is_ascii_whitespace();
                while self.text.peek().is_some_and(|c| !ends(c)) {
                    self.next();
                }
            }
        }
    }
}

impl Spots {
    /// The place of a value, or of what should hold it when it is missing.
    fn at(&self, path: &str) -> (u32, u32) {
        let mut path = path;
        loop {
            if let Some(at) = self.values.get(path) {
                return *at;
            }
            match path.rfind(['.', '[']) {
                Some(end) => path = &path[..end],
                None => return (1, 1),
            }
        }
    }
}

/// A file that reads as JSON.
pub struct Written {
    owner: String,
    file: usize,
    spots: Spots,
    value: Value,
}

impl Written {
    fn at(&self, path: &str) -> At {
        self.on(self.spots.at(path))
    }

    fn on(&self, (line, column): (u32, u32)) -> At {
        At {
            file: self.file,
            line,
            column,
        }
    }

    /// The page it holds, or the one it changes.
    fn name(&self, key: &str) -> Option<&str> {
        self.value.get(key)?.as_str()
    }
}

#[derive(Default)]
pub struct Pages {
    pages: Vec<Written>,
    changes: Vec<Written>,
    refused: Vec<(At, String)>,
}

impl Pages {
    pub fn add(&mut self, owner: &str, file: usize, json: &str, changes: bool) {
        match serde_json::from_str(json) {
            Ok(value) => {
                let to = if changes {
                    &mut self.changes
                } else {
                    &mut self.pages
                };
                to.push(Written {
                    owner: owner.to_string(),
                    file,
                    spots: Scan::spots(json),
                    value,
                });
            }
            Err(e) => {
                let at = At {
                    file,
                    line: e.line().max(1) as u32,
                    column: e.column().max(1) as u32,
                };
                let why = e.to_string();
                let why = why.rsplit_once(" at line ").map_or(&*why, |(why, _)| why);
                self.refused.push((at, format!("{owner}: {why}")));
            }
        }
    }

    pub fn count(&self) -> usize {
        self.pages.len()
    }
}

impl Check<'_> {
    /// Reads every page and what changes it; the verdict on each change.
    pub(super) fn pages(&mut self) -> Vec<Change> {
        let pages = self.pages;
        for (at, why) in &pages.refused {
            self.say(Level::Error, Code::BadFile, *at, None, why.clone());
        }
        let mut whole = HashMap::new();
        for page in &pages.pages {
            let name = page.name("name").unwrap_or("this page");
            let right = self.page(page, name);
            if whole.insert(name, (page, right)).is_some() && name != "this page" {
                let what = format!("{name} is given twice: the last one is drawn");
                self.say(
                    Level::Warning,
                    Code::GivenTwice,
                    page.at("$.name"),
                    Some(name),
                    what,
                );
            }
        }
        let mut out: Vec<Change> = vec![];
        let mut now: HashMap<&str, Value> = HashMap::new();
        for change in &pages.changes {
            let list = change.value.get("changes").and_then(Value::as_array);
            let (Some(name), Some(list)) = (change.name("page"), list) else {
                let what = format!(
                    "{}: a file of changes holds the name of a `page`, and `changes`, a list",
                    change.owner
                );
                self.say(Level::Error, Code::BadChange, change.at("$"), None, what);
                continue;
            };
            for (i, one) in list.iter().enumerate() {
                self.doubts_of_change(change, name, one, &format!("$.changes[{i}]"));
            }
            let status = match whole.get(name) {
                Some((page, right)) => {
                    let on = now.entry(name).or_insert_with(|| page.value.clone());
                    self.change(change, name, list, on, *right)
                }
                None => self.no_page(change, name, whole.keys().copied()),
            };
            out.push(Change {
                owner: change.owner.clone(),
                template: name.to_string(),
                files: vec![self.store.files[change.file].1.clone()],
                count: list.len(),
                status,
            });
        }
        out
    }

    fn judged<T>(&self, by: impl FnOnce(&PageOptions) -> T) -> T {
        by(&PageOptions {
            kinds: &self.settings.kinds,
            expression: Some(&super::check_expression),
        })
    }

    /// What is wrong in a page as it is written; whether it is drawn.
    fn page(&mut self, page: &Written, name: &str) -> bool {
        let errors = self.judged(|options| validate_page(&page.value, options));
        let errors = errors.err().unwrap_or_default();
        for error in &errors {
            let code = match error.code {
                "vk.invalid_expression" => Code::BadExpression,
                _ => Code::BadPage,
            };
            let place = error.path.trim_start_matches('$').trim_start_matches('.');
            let place = match place {
                "" => String::new(),
                place => format!("{place}: "),
            };
            let what = format!("{name}: {place}{}", error.message);
            self.say(Level::Error, code, page.at(&error.path), Some(name), what);
            if error.code == "vk.unknown_block_kind" {
                let kind = page.value.pointer(&pointer(&error.path));
                let own = self.settings.kinds.iter().map(String::as_str);
                self.near(
                    kind.and_then(Value::as_str).and_then(|kind| {
                        closest(kind, KINDS.iter().map(String::as_str).chain(own))
                    }),
                );
            }
        }
        self.doubts(page, name, "page", &page.value, "$");
        errors.is_empty()
    }

    fn near(&mut self, near: Option<String>) {
        if let Some((_, Finding { near: told, .. })) = self.findings.last_mut() {
            *told = near;
        }
    }

    /// What a part of a page holds that a browser leaves out without a word.
    fn doubts(&mut self, page: &Written, name: &str, part: &str, value: &Value, path: &str) {
        let Some(object) = value.as_object() else {
            return;
        };
        let (rules, known) = rules_of(part, object);
        for key in object.keys().filter(|_| known) {
            if rules.iter().any(|(n, _)| n == key) || (part == "block" && key == "kind") {
                continue;
            }
            // Any other name is kept for who wrote it: only what looks like a mistake is told.
            if let Some(near) = closest(key, rules.iter().map(|(n, _)| *n)) {
                let path = format!("{path}.{key}");
                let at = page.spots.names.get(&path).copied();
                let at = page.on(at.unwrap_or_else(|| page.spots.at(&path)));
                let of = object.get("kind").and_then(Value::as_str).unwrap_or(part);
                let what = format!("{name}: {of} has no property {key}");
                self.say(Level::Warning, Code::UnknownProperty, at, Some(name), what);
                self.near(Some(near));
            }
        }
        for (property, rule) in rules {
            let Some(held) = object.get(property) else {
                continue;
            };
            let path = format!("{path}.{property}");
            match (rule.kind, held) {
                ("part", _) => self.doubts(page, name, rule.of, held, &path),
                ("list", Value::Array(items)) => {
                    for (i, item) in items.iter().enumerate() {
                        self.doubts(page, name, rule.of, item, &format!("{path}[{i}]"));
                    }
                }
                ("template", Value::String(drawn)) if part == "block" => {
                    let known = self.store.entries.contains_key(drawn.as_str());
                    if !known && self.store.knows(owner_of(drawn)) {
                        let mut reason = self.store.no_template(drawn, page.at(&path));
                        reason.message = format!("{name}: {}", reason.message);
                        self.tell(Level::Error, &reason, Some(name));
                    }
                }
                ("tag", Value::String(tag)) => self.element(page, name, tag, object, &path),
                _ => {}
            }
        }
        if part == "block" && object.get("kind").is_some_and(|k| k == "document") {
            self.document(page, name, object, path);
        }
    }

    /// The document a block of `viewkrafter-documents` shows.
    fn document(
        &mut self,
        page: &Written,
        name: &str,
        block: &serde_json::Map<String, Value>,
        path: &str,
    ) {
        let settings = self.settings;
        let Some(known) = &settings.documents else {
            return;
        };
        let at = page.at(&format!("{path}.document"));
        let Some(shown) = block.get("document").and_then(Value::as_str) else {
            let what = format!("{name}: a block document names its `document`");
            return self.say(Level::Error, Code::BadPage, at, Some(name), what);
        };
        if !known.contains(shown) {
            let what = format!("{name}: no document {shown}");
            self.say(Level::Error, Code::NoTemplate, at, Some(name), what);
            self.near(closest(shown, known.iter().map(String::as_str)));
        }
    }

    /// The element a block names, and what it gives it.
    fn element(
        &mut self,
        page: &Written,
        name: &str,
        tag: &str,
        block: &serde_json::Map<String, Value>,
        path: &str,
    ) {
        let settings = self.settings;
        let Some(component) = settings.components.get(tag) else {
            let kit = format!("{}-", settings.prefix);
            let known = || settings.components.keys().map(String::as_str);
            if tag.starts_with(&kit) && known().any(|t| t.starts_with(&kit)) {
                let what = format!("{name}: no component <{tag}>");
                let at = page.at(path);
                self.say(Level::Warning, Code::UnknownComponent, at, Some(name), what);
                self.near(closest(tag, known()));
            }
            return;
        };
        let Some(props) = &component.props else {
            return;
        };
        let around = path.trim_end_matches(".tag");
        for given in ["props", "bind"] {
            for key in block
                .get(given)
                .and_then(Value::as_object)
                .into_iter()
                .flat_map(|g| g.keys())
            {
                let kebab = super::reading::kebab(key);
                if props.contains(&kebab) {
                    continue;
                }
                let path = format!("{around}.{given}.{key}");
                let at = page.spots.names.get(&path).copied();
                let at = page.on(at.unwrap_or_else(|| page.spots.at(&path)));
                let what = format!("{name}: <{tag}> has no property {key}");
                self.say(Level::Warning, Code::UnknownProperty, at, Some(name), what);
                self.near(closest(&kebab, props.iter().map(String::as_str)));
            }
        }
    }

    fn doubts_of_change(&mut self, change: &Written, name: &str, one: &Value, path: &str) {
        let verb = ["add", "set"].iter().find_map(|v| one.get(v)?.as_str());
        if let (Some(part), Some(value)) = (verb, one.get("value")) {
            // What a block takes depends on its kind, which `set` does not say.
            if part != "block" || value.get("kind").is_some() {
                self.doubts(change, name, part, value, &format!("{path}.value"));
            }
        }
    }

    /// Changes a page: whole or not at all.
    fn change(
        &mut self,
        change: &Written,
        name: &str,
        list: &[Value],
        on: &mut Value,
        right: bool,
    ) -> Status {
        let (owner, of) = (&change.owner, owner_of(name));
        if !self.settings.may_change(owner, of) {
            let what = format!("{owner} may not change {name}: it has no right over {of}");
            self.say(
                Level::Error,
                Code::NoRight,
                change.at("$.page"),
                Some(name),
                what,
            );
            return Status::SetAside;
        }
        // What is wrong in the page itself is told already.
        if !right {
            return Status::SetAside;
        }
        let refused = match self.judged(|options| changed_page(on, list, options)) {
            Ok(changed) => {
                *on = changed;
                return Status::Applies;
            }
            Err(refused) => refused,
        };
        let code = match refused.code {
            "not_found" => Code::NoMatch,
            "invalid" => Code::BadPage,
            _ => Code::BadChange,
        };
        let path = match refused.at {
            None => "$.changes".to_string(),
            Some(at) => {
                let aimed = ["key", "before", "after", "into"].iter().find(|k| {
                    let named = list[at].get(k).and_then(Value::as_str);
                    code == Code::NoMatch
                        && named.is_some_and(|n| refused.message.contains(&format!(" {n}")))
                });
                match aimed {
                    Some(key) => format!("$.changes[{at}].{key}"),
                    None => format!("$.changes[{at}]"),
                }
            }
        };
        let near = refused.near.clone();
        let ending = near.as_ref().map(|n| format!(" (the closest is {n})"));
        let why = refused.message.as_str();
        let why = ending.and_then(|e| why.strip_suffix(&*e)).unwrap_or(why);
        let what = format!("{owner} changes {name}: {why}");
        self.say(Level::Error, code, change.at(&path), Some(name), what);
        self.near(near);
        Status::SetAside
    }

    /// No page has that name: a typo, or a page this check was not given.
    fn no_page<'n>(
        &mut self,
        change: &Written,
        name: &str,
        known: impl Iterator<Item = &'n str>,
    ) -> Status {
        let at = change.at("$.page");
        if let Some(near) = closest(name, known.filter(|n| owner_of(n) == owner_of(name))) {
            let what = format!("{} changes {name}: no such page", change.owner);
            self.say(Level::Error, Code::NoPage, at, Some(name), what);
            self.near(Some(near));
            return Status::SetAside;
        }
        // A template may give that name to a page it draws.
        let what = format!("{name}: not checked: that page is not here");
        self.say(Level::Note, Code::NotGiven, at, Some(name), what);
        Status::Waiting
    }
}

/// `$.blocks[1].kind` as serde_json reads it: `/blocks/1/kind`.
fn pointer(path: &str) -> String {
    path.trim_start_matches('$')
        .replace(['.', '['], "/")
        .replace(']', "")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_value_has_its_line_and_its_column() {
        let spots = Scan::spots(
            "{\n  \"a\": [1, {\"b\\\"\": \"é]\"}, [ ]],\n  \"c\" : { \"d\": -1.5e3 }, \"e\": null\n}",
        );
        let at = |path: &str| spots.at(path);
        assert_eq!(at("$"), (1, 1));
        assert_eq!(
            (at("$.a"), at("$.a[0]"), at("$.a[1]")),
            ((2, 8), (2, 9), (2, 12))
        );
        assert_eq!((at("$.a[1].b\""), at("$.a[2]")), ((2, 20), (2, 27)));
        assert_eq!((at("$.c.d"), at("$.e")), ((3, 16), (3, 31)));
        assert_eq!(spots.names["$.c.d"], (3, 11));
        // What is missing is told where it should be.
        assert_eq!((at("$.c.z.y"), at("$.a[7].x")), ((3, 9), (2, 8)));
    }
}
