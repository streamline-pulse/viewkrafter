//! Pages written in JSON: their check, and the changes other parts of an application make to them.
//! What a page may hold stands in `page.json`, which the JavaScript package writes.

use std::collections::HashSet;
use std::fmt;
use std::sync::LazyLock;

use serde::de::{Deserializer, MapAccess, Visitor};
use serde::Deserialize;
use serde_json::{Map, Value};

use crate::names::closest;
use crate::validate::{is_filled, validate_view};
use crate::ViewError;

type Json = Map<String, Value>;

/// An object read in the order it is written: errors are told in that order.
struct Ordered<T>(Vec<(String, T)>);

impl<T> Ordered<T> {
    fn get(&self, name: &str) -> Option<&T> {
        self.0.iter().find(|(n, _)| n == name).map(|(_, v)| v)
    }
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for Ordered<T> {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        struct Pairs<T>(std::marker::PhantomData<T>);
        impl<'de, T: Deserialize<'de>> Visitor<'de> for Pairs<T> {
            type Value = Ordered<T>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an object")
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Ordered<T>, A::Error> {
                let mut out = Vec::new();
                while let Some(pair) = map.next_entry()? {
                    out.push(pair);
                }
                Ok(Ordered(out))
            }
        }
        from.deserialize_map(Pairs(std::marker::PhantomData))
    }
}

#[derive(Deserialize)]
struct Format {
    parts: Ordered<Ordered<String>>,
    blocks: Ordered<Ordered<String>>,
    names: Ordered<String>,
}

static FORMAT: LazyLock<Format> =
    LazyLock::new(|| serde_json::from_str(include_str!("page.json")).expect("the page format"));

/// The kinds of blocks every page may hold.
#[cfg(feature = "templates")]
pub(crate) static KINDS: LazyLock<Vec<String>> = LazyLock::new(|| {
    FORMAT
        .blocks
        .0
        .iter()
        .map(|(kind, _)| kind.clone())
        .collect()
});

/// Blocks, tabs, steps and sections have one name each in the whole page: a change aims at them.
const PLACES: [&str; 4] = ["block", "tab", "step", "section"];

/// What a property holds: `list:block!` is a list of blocks that cannot be left out.
#[derive(Clone, Copy)]
pub(crate) struct Rule {
    pub kind: &'static str,
    pub of: &'static str,
    pub required: bool,
}

fn rule_of(rule: &'static str) -> Rule {
    let bare = rule.strip_suffix('!');
    let required = bare.is_some();
    let (kind, of) = bare
        .unwrap_or(rule)
        .split_once(':')
        .unwrap_or((bare.unwrap_or(rule), ""));
    Rule { kind, of, required }
}

/// The rules of a part, those of its kind too when it is a block; false when its kind is not of the
/// format. A column or a cell has none: its view checks it.
pub(crate) fn rules_of(part: &str, value: &Json) -> (Vec<(&'static str, Rule)>, bool) {
    let read = |rules: Option<&'static Ordered<String>>| -> Vec<(&'static str, Rule)> {
        rules
            .into_iter()
            .flat_map(|r| r.0.iter().map(|(n, r)| (n.as_str(), rule_of(r))))
            .collect()
    };
    let mut rules = read(FORMAT.parts.get(part));
    if part != "block" {
        return (rules, true);
    }
    let own = value
        .get("kind")
        .and_then(Value::as_str)
        .and_then(|kind| FORMAT.blocks.get(kind));
    for (name, rule) in read(own) {
        match rules.iter_mut().find(|(n, _)| *n == name) {
            Some(known) => known.1 = rule,
            None => rules.push((name, rule)),
        }
    }
    (rules, own.is_some())
}

fn name_of_parts(part: &str) -> &'static str {
    FORMAT.names.get(part).map_or("key", String::as_str)
}

/// Says what is wrong in an expression, and nothing when it reads.
pub type ExpressionCheck = dyn Fn(&str) -> Option<String>;

/// What a check of a page may be told of the application.
#[derive(Default, Clone, Copy)]
pub struct PageOptions<'a> {
    /// The kinds of blocks the application draws itself.
    pub kinds: &'a [String],
    /// Says what is wrong in an expression; without it, any text is one. With the feature
    /// `templates`, `templates::check_expression` reads them as a browser does.
    pub expression: Option<&'a ExpressionCheck>,
}

/// Checks a page: the same errors, in the same order, as `validatePage` in JavaScript. What the
/// format does not know is kept, and not told.
pub fn validate_page(spec: &Value, options: &PageOptions) -> Result<(), Vec<ViewError>> {
    let mut check = Check {
        options,
        errors: Vec::new(),
        keys: HashSet::new(),
    };
    if spec
        .get("v")
        .is_some_and(|v| v.as_f64() != Some(crate::SUPPORTED_VERSION as f64))
    {
        check.push(
            "vk.unsupported_version",
            "$.v",
            "only spec version 1 is supported",
        );
    }
    check.part("page", spec, "$");
    if check.errors.is_empty() {
        Ok(())
    } else {
        Err(check.errors)
    }
}

const TAG_MESSAGE: &str =
    "an element block requires a custom element `tag` (lowercase, with a hyphen)";
const BLOCKS_MESSAGE: &str = "a non-empty `blocks` array is required";

struct Check<'a> {
    options: &'a PageOptions<'a>,
    errors: Vec<ViewError>,
    keys: HashSet<String>,
}

fn is_key(text: &str) -> bool {
    !text.is_empty()
        && text
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))
}

/// A custom element name: lowercase, starting with a letter, with a hyphen.
fn is_tag(tag: &str) -> bool {
    tag.starts_with(|c: char| c.is_ascii_lowercase())
        && tag.contains('-')
        && tag
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '-' | '.' | '_'))
}

fn is_template(name: &str) -> bool {
    name.split_once('.').is_some_and(|(owner, rest)| {
        is_key(owner)
            && !rest.is_empty()
            && rest
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.'))
    })
}

/// An address of the application, or of the web: never one that runs code.
fn is_address(to: &str) -> bool {
    ["/", "#", "?", "http://", "https://", "mailto:", "tel:"]
        .iter()
        .any(|start| to.starts_with(start))
}

impl Check<'_> {
    fn push(&mut self, code: &'static str, path: &str, message: impl Into<String>) {
        self.errors.push(ViewError::new(code, path, message));
    }

    fn part(&mut self, part: &str, value: &Value, path: &str) {
        let Some(object) = value.as_object() else {
            return self.push("vk.not_object", path, format!("a {part} is an object"));
        };
        let kind = object.get("kind");
        if part == "block" && !is_filled(kind) {
            return self.push(
                "vk.missing_kind",
                &format!("{path}.kind"),
                "a block requires a non-empty `kind`",
            );
        }
        let (rules, known) = rules_of(part, object);
        if !known {
            let kind = kind.and_then(Value::as_str).unwrap_or_default();
            if !self.options.kinds.iter().any(|k| k == kind) {
                self.push(
                    "vk.unknown_block_kind",
                    &format!("{path}.kind"),
                    format!("unknown kind of block: {kind}"),
                );
            }
        }
        if let (true, Some(key)) = (
            PLACES.contains(&part),
            object.get("key").and_then(Value::as_str),
        ) {
            if !self.keys.insert(key.to_string()) {
                self.push(
                    "vk.duplicate_key",
                    &format!("{path}.key"),
                    format!("the key {key} is used twice in the page"),
                );
            }
        }
        // In the order of the format, whatever the page has.
        for (name, rule) in rules {
            self.property(rule, object.get(name), name, &format!("{path}.{name}"));
        }
        // A block of the application may bind expressions, as those of the format do.
        if !known {
            let bind = rule_of("bind");
            self.property(bind, object.get("bind"), "bind", &format!("{path}.bind"));
        }
        let given = |name: &str| object.get(name).is_some_and(|v| !v.is_null());
        if part == "action" && given("blocked") && !given("why") {
            self.push(
                "vk.missing_property",
                &format!("{path}.why"),
                "an action that may be blocked says `why`",
            );
        }
    }

    fn property(&mut self, rule: Rule, value: Option<&Value>, name: &str, path: &str) {
        let Some(value) = value.filter(|v| !v.is_null()) else {
            if !rule.required {
                return;
            }
            return match (rule.kind, rule.of) {
                ("tag", _) => self.push("vk.invalid_element_tag", path, TAG_MESSAGE),
                ("list", "block") => self.push("vk.missing_blocks", path, BLOCKS_MESSAGE),
                _ => self.push("vk.missing_property", path, format!("`{name}` is required")),
            };
        };
        let text = value.as_str();
        let holds = |test: fn(&str) -> bool| text.is_some_and(test);
        let wrong = match rule.kind {
            "text" => (!is_filled(Some(value))).then(|| {
                (
                    "vk.invalid_property",
                    format!("`{name}` is a non-empty string"),
                )
            }),
            "key" => (!holds(is_key)).then(|| {
                (
                    "vk.invalid_property",
                    "a key is made of letters, digits, `-` and `_`".into(),
                )
            }),
            "label" => (!value
                .as_object()
                .is_some_and(|l| !l.is_empty() && l.values().all(Value::is_string)))
            .then(|| {
                (
                    "vk.invalid_label",
                    "a label is a non-empty map of locale to string".into(),
                )
            }),
            "flag" => (!value.is_boolean())
                .then(|| ("vk.invalid_property", format!("`{name}` is a boolean"))),
            "texts" => (!value
                .as_array()
                .is_some_and(|a| !a.is_empty() && a.iter().all(|v| is_filled(Some(v)))))
            .then(|| {
                (
                    "vk.invalid_property",
                    format!("`{name}` is a non-empty array of names"),
                )
            }),
            "object" => (!value.is_object())
                .then(|| ("vk.invalid_property", format!("`{name}` is an object"))),
            "props" => (!value.is_object()).then(|| {
                (
                    "vk.invalid_element_props",
                    "the `props` of a block is an object".into(),
                )
            }),
            "route" => (!holds(|t| t.starts_with('/')))
                .then(|| ("vk.invalid_route", "a `route` starts with `/`".into())),
            "address" => (!holds(is_address)).then(|| {
                (
                    "vk.invalid_property",
                    "an address starts with `/`, `#`, `?`, `http://`, `https://`, `mailto:` or `tel:`"
                        .into(),
                )
            }),
            "tag" => (!holds(is_tag)).then(|| ("vk.invalid_element_tag", TAG_MESSAGE.into())),
            "template" => (!holds(is_template)).then(|| {
                (
                    "vk.invalid_property",
                    "a name is written `<owner>.<name>`".into(),
                )
            }),
            "one" => {
                let choices: Vec<&str> = rule.of.split('|').collect();
                (!text.is_some_and(|t| choices.contains(&t))).then(|| {
                    (
                        "vk.invalid_property",
                        format!("`{name}` is one of {}", choices.join(", ")),
                    )
                })
            }
            "options" => {
                let option = |o: &Value| {
                    is_filled(Some(o)) || o.get("value").is_some_and(Value::is_string)
                };
                (!value
                    .as_array()
                    .is_some_and(|a| !a.is_empty() && a.iter().all(option)))
                .then(|| {
                    (
                        "vk.invalid_property",
                        "`options` is a non-empty array of values, or of `{ value, label }`".into(),
                    )
                })
            }
            "expression" => return self.expression(value, path),
            "bind" => match value.as_object() {
                None => Some((
                    "vk.invalid_property",
                    "`bind` is an object of expressions".into(),
                )),
                Some(bound) => {
                    let mut names: Vec<&String> = bound.keys().collect();
                    names.sort();
                    for key in names {
                        self.expression(&bound[key], &format!("{path}.{key}"));
                    }
                    None
                }
            },
            "view" => {
                for error in validate_view(rule.of, value).err().unwrap_or_default() {
                    self.errors.push(ViewError {
                        path: format!("{path}{}", &error.path[1..]),
                        ..error
                    });
                }
                None
            }
            "part" => return self.part(rule.of, value, path),
            "list" => return self.list(rule, value, path),
            _ => None,
        };
        if let Some((code, message)) = wrong {
            self.push(code, path, message);
        }
    }

    fn expression(&mut self, value: &Value, path: &str) {
        let Some(source) = value.as_str().filter(|s| !s.trim().is_empty()) else {
            return self.push(
                "vk.invalid_expression",
                path,
                "an expression is a non-empty string",
            );
        };
        if let Some(wrong) = self.options.expression.and_then(|check| check(source)) {
            self.push("vk.invalid_expression", path, wrong);
        }
    }

    fn list(&mut self, rule: Rule, value: &Value, path: &str) {
        let part = rule.of;
        let blocks = part == "block" && rule.required;
        let Some(items) = value
            .as_array()
            .filter(|items| !(rule.required && items.is_empty()))
        else {
            return if blocks {
                self.push("vk.missing_blocks", path, BLOCKS_MESSAGE)
            } else {
                let many = if rule.required { "a non-empty" } else { "an" };
                self.push(
                    "vk.invalid_property",
                    path,
                    format!("{many} array of {part} is expected"),
                )
            };
        };
        let by = name_of_parts(part);
        let mut names = HashSet::new();
        for (i, item) in items.iter().enumerate() {
            let at = format!("{path}[{i}]");
            self.part(part, item, &at);
            if PLACES.contains(&part) {
                continue;
            }
            if let Some(name) = item.get(by).and_then(Value::as_str) {
                if !names.insert(name) {
                    self.push(
                        "vk.duplicate_key",
                        &format!("{at}.{by}"),
                        format!("the {part} {name} is there twice"),
                    );
                }
            }
        }
    }
}

// ---- Changes ----

/// What changes are made to: a whole page, or one block of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PagePart {
    Page,
    Block,
}

/// Why changes do not apply.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PageChangeError {
    /// `bad_change`, `not_found`, `ambiguous`, `duplicate` or `invalid`.
    pub code: &'static str,
    pub message: String,
    /// Which change, from 0; none when each one applies and the page they give is not one.
    pub at: Option<usize>,
    /// The closest name there is, when one looks like a typo.
    pub near: Option<String>,
}

impl fmt::Display for PageChangeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}
impl std::error::Error for PageChangeError {}

/// The changes made to a page, or to one block of it: whole or not at all. The same as
/// `applyChanges` in JavaScript.
pub fn apply_changes(
    root: &Value,
    changes: &[Value],
    part: PagePart,
) -> Result<Value, PageChangeError> {
    let mut out = root.clone();
    for (at, change) in changes.iter().enumerate() {
        Change::apply(&mut out, part, change).map_err(|fault| fault.at(at))?;
    }
    Ok(out)
}

/// [`apply_changes`], then the check of what it gives: what does not make a page is refused whole.
pub fn changed_page(
    page: &Value,
    changes: &[Value],
    options: &PageOptions,
) -> Result<Value, PageChangeError> {
    let out = apply_changes(page, changes, PagePart::Page)?;
    match validate_page(&out, options) {
        Ok(()) => Ok(out),
        Err(errors) => Err(PageChangeError {
            code: "invalid",
            message: format!("{}: {}", errors[0].path, errors[0].message),
            at: None,
            near: None,
        }),
    }
}

struct Fault {
    code: &'static str,
    message: String,
    near: Option<String>,
}

impl Fault {
    fn at(self, at: usize) -> PageChangeError {
        let message = match &self.near {
            Some(near) => format!("{} (the closest is {near})", self.message),
            None => self.message,
        };
        PageChangeError {
            code: self.code,
            message,
            at: Some(at),
            near: self.near,
        }
    }
}

fn fault<T>(code: &'static str, message: impl Into<String>) -> Result<T, Fault> {
    Err(Fault {
        code,
        message: message.into(),
        near: None,
    })
}

#[derive(Clone, PartialEq)]
enum Step {
    Name(&'static str),
    At(usize),
}

/// A list of parts, where it stands.
struct Held {
    /// The key of what holds it; that of the page is empty.
    owner: String,
    place: &'static str,
    part: &'static str,
    /// The way to what holds it.
    way: Vec<Step>,
}

fn view_list(view: &str) -> Option<(&'static str, &'static str)> {
    match view {
        "list" => Some(("columns", "column")),
        "dashboard" => Some(("cells", "cell")),
        _ => None,
    }
}

fn joined(way: &[Step], step: Step) -> Vec<Step> {
    let mut out = way.to_vec();
    out.push(step);
    out
}

/// The lists of parts a part may hold, whether they are there or not, and those of what they hold.
fn lists_of(part: &str, value: &Json, owner: &str, way: &[Step]) -> Vec<Held> {
    let (mut out, mut inside, mut later) = (Vec::new(), Vec::new(), Vec::new());
    for (place, rule) in rules_of(part, value).0 {
        let held = value.get(place);
        match rule.kind {
            "view" => {
                if let (Some((property, part)), Some(Value::Object(_))) = (view_list(rule.of), held)
                {
                    inside.push(Held {
                        owner: owner.into(),
                        place: property,
                        part,
                        way: joined(way, Step::Name(place)),
                    });
                }
            }
            "part" => {
                if let Some(Value::Object(held)) = held {
                    inside.extend(lists_of(
                        rule.of,
                        held,
                        owner,
                        &joined(way, Step::Name(place)),
                    ));
                }
            }
            "list" => {
                out.push(Held {
                    owner: owner.into(),
                    place,
                    part: rule.of,
                    way: way.to_vec(),
                });
                let items = held.and_then(Value::as_array).into_iter().flatten();
                for (i, item) in items.enumerate() {
                    let Some(object) = item.as_object() else {
                        continue;
                    };
                    let own = match object.get("key") {
                        _ if !PLACES.contains(&rule.of) => owner.to_string(),
                        None | Some(Value::Null) => String::new(),
                        Some(Value::String(key)) => key.clone(),
                        Some(other) => other.to_string(),
                    };
                    let at = joined(&joined(way, Step::Name(place)), Step::At(i));
                    later.extend(lists_of(rule.of, object, &own, &at));
                }
            }
            _ => {}
        }
    }
    out.extend(inside);
    out.extend(later);
    out
}

fn reached<'v>(root: &'v mut Value, way: &[Step]) -> &'v mut Json {
    way.iter()
        .fold(root, |at, step| match step {
            Step::Name(name) => &mut at[*name],
            Step::At(i) => &mut at[*i],
        })
        .as_object_mut()
        .expect("what holds a list is an object")
}

fn items_of<'v>(root: &'v Value, held: &Held) -> &'v [Value] {
    held.way
        .iter()
        .fold(root, |at, step| match step {
            Step::Name(name) => &at[*name],
            Step::At(i) => &at[*i],
        })
        .get(held.place)
        .and_then(Value::as_array)
        .map_or(&[], Vec::as_slice)
}

/// The list to change, made when it is not there yet.
fn items_mut<'v>(root: &'v mut Value, held: &Held) -> &'v mut Vec<Value> {
    let list = reached(root, &held.way)
        .entry(held.place)
        .or_insert_with(|| Value::Array(Vec::new()));
    if !list.is_array() {
        *list = Value::Array(Vec::new());
    }
    list.as_array_mut().expect("a list")
}

fn name_of<'v>(part: &str, value: &'v Value) -> Option<&'v str> {
    value.get(name_of_parts(part)).and_then(Value::as_str)
}

fn shown(value: &Value) -> String {
    value
        .as_str()
        .map_or_else(|| value.to_string(), str::to_string)
}

struct Change<'a> {
    root_part: &'static str,
    /// The name of what is changed, when it is one block.
    home: String,
    part: &'a str,
    key: Option<&'a str>,
    beside: Option<(&'a str, bool)>,
    into: Option<&'a str>,
    place: Option<&'a str>,
}

impl<'a> Change<'a> {
    fn apply(root: &mut Value, root_part: PagePart, change: &'a Value) -> Result<(), Fault> {
        const VERBS: [&str; 4] = ["add", "remove", "move", "set"];
        let bad = |message: String| fault("bad_change", message);
        let Some(object) = change.as_object() else {
            return bad("a change is an object".into());
        };
        let verbs: Vec<&str> = VERBS
            .into_iter()
            .filter(|v| object.contains_key(*v))
            .collect();
        let [verb] = verbs[..] else {
            return bad("give exactly one of add, remove, move, set".into());
        };
        let part = match object[verb].as_str() {
            Some(part) if part == "page" || FORMAT.names.get(part).is_some() => part,
            _ => return bad(format!("a page holds no {}", shown(&object[verb]))),
        };
        let (before, after) = (object.get("before"), object.get("after"));
        if before.is_some() && after.is_some() {
            return bad("give one of before, after".into());
        }
        let placed = before.or(after).is_some();
        let value = object.get("value");
        let key = object.get("key");
        let into = object.get("into");
        if verb == "set" {
            if placed {
                return bad("set changes in place: no before nor after".into());
            }
            if !value.is_some_and(Value::is_object) {
                return bad("set needs a `value` that is an object".into());
            }
        } else if part == "page" {
            return bad("the page itself is only set".into());
        }
        if verb == "add" {
            if key.is_some() {
                return bad("add takes its name from its `value`, not `key`".into());
            }
            if value.and_then(|v| name_of(part, v)).is_none() {
                return bad(format!("the {part} it adds has no {}", name_of_parts(part)));
            }
        } else if value.is_some() && verb != "set" {
            return bad(format!("{verb} takes no `value`"));
        }
        let root_part = match root_part {
            PagePart::Page => "page",
            PagePart::Block => "block",
        };
        if part == "page" {
            if key.is_some() || into.is_some() {
                return bad("set on the page takes no `key` nor `into`".into());
            }
            let on = root
                .as_object_mut()
                .expect("a page is an object once it is set");
            return assign(on, root_part, value.and_then(Value::as_object), None);
        }
        if verb != "add" && !key.is_some_and(Value::is_string) {
            return bad(format!("{verb} needs the `key` it aims at"));
        }
        if verb == "remove" && placed {
            return bad("remove goes nowhere: no before nor after".into());
        }
        if verb == "move" && !placed && into.is_none() {
            return bad("move needs before, after or into".into());
        }
        let home = match root.get("key").and_then(Value::as_str) {
            Some(key) if root_part == "block" => key.to_string(),
            _ => String::new(),
        };
        // What is no text is the name of nothing.
        let text = |value: Option<&'a Value>| value.map(|v| v.as_str().unwrap_or("\u{0}"));
        let this = Change {
            root_part,
            home,
            part,
            key: text(key),
            beside: text(before)
                .map(|name| (name, false))
                .or(text(after).map(|name| (name, true))),
            into: text(into),
            place: text(object.get("place")),
        };
        match verb {
            "add" => this.insert(root, value.cloned().unwrap_or_default()),
            "remove" => {
                let (held, at) = this.find(root, this.key.unwrap_or_default())?;
                items_mut(root, &held).remove(at);
                Ok(())
            }
            "move" => this.shift(root),
            _ => {
                let (held, at) = this.find(root, this.key.unwrap_or_default())?;
                let on = items_mut(root, &held)[at]
                    .as_object_mut()
                    .expect("a named part is an object");
                let by = Some(name_of_parts(part));
                assign(on, part, value.and_then(Value::as_object), by)
            }
        }
    }

    fn every(&self, root: &Value) -> Vec<Held> {
        root.as_object()
            .map(|r| lists_of(self.root_part, r, &self.home, &[]))
            .unwrap_or_default()
    }

    /// The names a change may aim at to go into: blocks, tabs, steps and sections.
    fn keys(&self, root: &Value) -> Vec<String> {
        let held = self.every(root);
        let named = held
            .iter()
            .filter(|l| PLACES.contains(&l.part))
            .flat_map(|l| items_of(root, l).iter().filter_map(|i| name_of(l.part, i)))
            .map(str::to_string);
        std::iter::once(self.home.clone())
            .chain(named)
            .filter(|n| !n.is_empty())
            .collect()
    }

    /// Where parts of this kind stand, in `into` when it is said.
    fn lists(&self, root: &Value) -> Result<Vec<Held>, Fault> {
        let mut own = self.every(root);
        own.retain(|l| l.part == self.part && self.place.is_none_or(|p| p == l.place));
        let Some(within) = self.into else {
            return Ok(own);
        };
        let known = self.keys(root);
        if !known.iter().any(|k| k == within) {
            return Err(Fault {
                code: "not_found",
                message: format!("nothing is named {within}"),
                near: closest(within, known.iter().map(String::as_str)),
            });
        }
        own.retain(|l| l.owner == within);
        if own.is_empty() {
            let what = self.place.unwrap_or(self.part);
            return fault("bad_change", format!("{within} holds no {what}"));
        }
        Ok(own)
    }

    fn found(&self, root: &Value, among: &[Held], name: &str) -> Vec<(usize, usize)> {
        let all = among.iter().enumerate();
        all.flat_map(|(l, held)| {
            let items = items_of(root, held).iter().enumerate();
            items
                .filter(|(_, item)| name_of(self.part, item) == Some(name))
                .map(move |(i, _)| (l, i))
                .collect::<Vec<_>>()
        })
        .collect()
    }

    fn missing(&self, root: &Value, among: &[Held], name: &str) -> Fault {
        let names = among
            .iter()
            .flat_map(|l| items_of(root, l).iter().filter_map(|i| name_of(l.part, i)));
        Fault {
            code: "not_found",
            message: format!("no {} {name}", self.part),
            near: closest(name, names),
        }
    }

    fn several<T>(&self, name: &str) -> Result<T, Fault> {
        let part = self.part;
        fault(
            "ambiguous",
            format!("several {part}s are named {name}: say into which"),
        )
    }

    /// The part of that name, and where it stands.
    fn find(&self, root: &Value, name: &str) -> Result<(Held, usize), Fault> {
        let mut among = self.lists(root)?;
        match self.found(root, &among, name)[..] {
            [] => Err(self.missing(root, &among, name)),
            [(held, at)] => Ok((among.swap_remove(held), at)),
            _ => self.several(name),
        }
    }

    /// The list the part goes in, and at which index.
    fn target(&self, root: &Value) -> Result<(Held, usize), Fault> {
        if let Some((name, after)) = self.beside {
            let (held, at) = self.find(root, name)?;
            return Ok((held, at + usize::from(after)));
        }
        let among = self.lists(root)?;
        // Without `into`: that of the page or of the block itself first, else the only one there is.
        let (mut own, others): (Vec<Held>, Vec<Held>) = among
            .into_iter()
            .partition(|l| self.into.is_some() || l.way.is_empty());
        let part = self.part;
        if own.is_empty() {
            if others.is_empty() {
                return fault("not_found", format!("the page has no place for a {part}"));
            }
            if others.len() > 1 {
                return fault(
                    "ambiguous",
                    format!("several places hold a {part}: say into which"),
                );
            }
            own = others;
        }
        let held = own.swap_remove(0);
        let end = items_of(root, &held).len();
        Ok((held, end))
    }

    fn insert(&self, root: &mut Value, item: Value) -> Result<(), Fault> {
        let (held, at) = self.target(root)?;
        let part = self.part;
        let name = name_of(part, &item).unwrap_or_default().to_string();
        let taken = if PLACES.contains(&part) {
            self.keys(root).contains(&name)
        } else {
            items_of(root, &held)
                .iter()
                .any(|other| name_of(part, other) == Some(&name))
        };
        if taken {
            return fault("duplicate", format!("there is a {part} {name} already"));
        }
        items_mut(root, &held).insert(at, item);
        Ok(())
    }

    /// Sought in the whole page: `into` and `place` say where it goes.
    fn shift(&self, root: &mut Value) -> Result<(), Fault> {
        let name = self.key.unwrap_or_default();
        let mut every = self.every(root);
        every.retain(|l| l.part == self.part);
        let found = self.found(root, &every, name);
        let near: Vec<_> = found
            .iter()
            .filter(|(l, _)| self.into.is_none_or(|into| every[*l].owner == into))
            .collect();
        let &(held, at) = match (&near[..], &found[..]) {
            (_, []) => return Err(self.missing(root, &every, name)),
            ([one], _) => *one,
            (_, [one]) => one,
            _ => return self.several(name),
        };
        let item = items_mut(root, &every[held]).remove(at);
        self.insert(root, item)
    }
}

fn assign(on: &mut Json, of: &str, next: Option<&Json>, name: Option<&str>) -> Result<(), Fault> {
    let rules = rules_of(of, on).0;
    let mut given: Vec<(&String, &Value)> = next.into_iter().flatten().collect();
    given.sort_by_key(|(property, _)| *property);
    for (property, value) in given {
        if Some(property.as_str()) == name || (of == "block" && property == "kind") {
            return fault(
                "bad_change",
                format!("set does not change the {property} of a {of}"),
            );
        }
        if rules
            .iter()
            .any(|(n, rule)| n == property && rule.kind == "list")
        {
            return fault(
                "bad_change",
                format!("`{property}` holds parts: add, remove or move them"),
            );
        }
        if value.is_null() {
            on.remove(property);
        } else {
            on.insert(property.clone(), value.clone());
        }
    }
    Ok(())
}
