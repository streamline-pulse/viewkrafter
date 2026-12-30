//! What a browser refuses in a template once its changes are made: `compile.ts` of
//! `packages/templates`, step by step, so that both refuse the same.

use super::expressions::{self, is_blank, refused_name, runs_code};
use super::library::{Component, Components};
use super::near::closest;
use super::store::owner_of;
use super::tree::{At, Attribute, Element, Node};
use super::Code;

/// Written on what a change brings, so that what fails names who wrote it.
pub const BY: &str = "t-by";

/// Something a browser does not draw, or draws otherwise than who wrote it expects.
#[derive(Debug, Clone)]
pub struct Fault {
    pub code: Code,
    pub at: At,
    /// The owner whose change brings it, when it is known.
    pub by: Option<String>,
    pub message: String,
    pub near: Option<String>,
}

/// What is known around the template.
pub trait Around {
    /// `Ok` when the template is there, or when its owner is not known here; else its closest name.
    fn has(&self, template: &str) -> Result<(), Option<String>>;
    fn components(&self) -> &Components;
    fn prefix(&self) -> &str;
}

#[derive(Default)]
pub struct Read {
    /// What the browser refuses, in the order it meets it.
    pub faults: Vec<Fault>,
    /// What it draws without what was meant.
    pub doubts: Vec<Fault>,
}

/// Reads the template `name`.
pub fn read(root: &Element, name: &str, around: &dyn Around) -> Read {
    let mut reader = Reader {
        name,
        around,
        author: None,
        out: Read::default(),
    };
    match root.tag == "t" {
        true => reader.children(&root.children),
        false => reader.children(&[Node::Element(root.without(&["t-name"]))]),
    }
    reader.out
}

const STRUCTURE: [&str; 10] = [
    "t-if",
    "t-foreach",
    "t-key",
    "t-esc",
    "t-out",
    "t-call",
    "t-slot",
    "t-set",
    "t-value",
    "t-props",
];
const REFUSED_TAGS: [&str; 8] = [
    "script", "object", "embed", "applet", "base", "meta", "frame", "frameset",
];

fn plain_name(name: &str) -> String {
    name.rsplit(':').next().unwrap_or(name).to_lowercase()
}

/// What a browser itself sends: an event of this name is no mistake.
const NATIVE: [&str; 25] = [
    "blur",
    "change",
    "click",
    "close",
    "contextmenu",
    "copy",
    "cut",
    "dblclick",
    "drag",
    "drop",
    "focus",
    "focusin",
    "focusout",
    "input",
    "keydown",
    "keyup",
    "load",
    "paste",
    "pointerdown",
    "pointerup",
    "scroll",
    "select",
    "submit",
    "toggle",
    "wheel",
];

/// Attributes a component keeps on its tag as they are written; the others are its props.
fn is_plain(name: &str) -> bool {
    ["class", "style", "id", "slot", "xmlns"].contains(&name)
        || ["aria-", "data-", "xmlns:"]
            .iter()
            .any(|p| name.strip_prefix(p).is_some_and(|rest| !rest.is_empty()))
}

/// The way an attribute is given and the name it gives: `t-att-`, `title`.
fn way(name: &str) -> (&'static str, &str) {
    ["t-on-", "t-att-", "t-attf-", "t-prop-"]
        .into_iter()
        .find_map(|way| {
            name.strip_prefix(way)
                .filter(|set| !set.is_empty())
                .map(|set| (way, set))
        })
        .unwrap_or(("", name))
}

struct Reader<'a> {
    name: &'a str,
    around: &'a dyn Around,
    author: Option<String>,
    out: Read,
}

impl Reader<'_> {
    /// What `read` meets comes from `owner`, when one is named.
    fn written_by<T>(&mut self, owner: Option<&str>, read: impl FnOnce(&mut Self) -> T) -> T {
        let Some(owner) = owner.filter(|o| !o.is_empty()) else {
            return read(self);
        };
        let before = self.author.replace(owner.to_string());
        let out = read(self);
        self.author = before;
        out
    }

    fn fault(&mut self, code: Code, at: At, message: String) -> &mut Fault {
        self.out.faults.push(Fault {
            code,
            at,
            by: self.author.clone(),
            message,
            near: None,
        });
        self.out.faults.last_mut().expect("just written")
    }

    fn doubt(&mut self, code: Code, at: At, message: String, near: Option<String>) {
        self.out.doubts.push(Fault {
            code,
            at,
            by: self.author.clone(),
            message,
            near,
        });
    }

    fn expression(&mut self, source: &str, at: At) {
        if let Err(why) = expressions::read(source) {
            self.fault(Code::BadExpression, at, why);
        }
    }

    fn component(&self, tag: &str) -> Option<&Component> {
        self.around.components().get(tag)
    }

    fn children(&mut self, list: &[Node]) {
        let mut i = 0;
        while i < list.len() {
            if let Node::Element(el) = &list[i] {
                let by = el.get(BY).or_else(|| el.get("t-by-t-if"));
                i = self.written_by(by, |r| r.node(list, i, el));
            }
            i += 1;
        }
    }

    /// Reads the element at `at` with the branches that follow it, and gives the place of the last one.
    fn node(&mut self, list: &[Node], at: usize, el: &Element) -> usize {
        if let (Some(test), None) = (el.attribute("t-if"), el.get("t-foreach")) {
            self.branch(el, "t-if", Some(test));
            let mut last = at;
            for (i, next) in list.iter().enumerate().skip(at + 1) {
                if next.is_blank() {
                    continue;
                }
                let Some(next) = next.element() else { break };
                if let Some(test) = next.attribute("t-elif") {
                    self.branch(next, "t-elif", Some(test));
                    last = i;
                } else if next.get("t-else").is_some() {
                    self.branch(next, "t-else", None);
                    return i;
                } else {
                    break;
                }
            }
            return last;
        }
        let lone = ["t-elif", "t-else"].iter().find_map(|n| el.attribute(n));
        if let Some(lone) = lone {
            let what = format!("{}: t-elif or t-else without a t-if before it", self.name);
            self.fault(Code::BadTemplate, lone.at, what);
            // What it holds is read all the same.
            self.element(&el.without(&["t-elif", "t-else"]));
            return at;
        }
        let by = STRUCTURE
            .iter()
            .find_map(|n| el.get(&format!("{BY}-{n}")).filter(|by| !by.is_empty()));
        self.written_by(by, |r| r.element(el));
        at
    }

    fn branch(&mut self, el: &Element, word: &str, test: Option<&Attribute>) {
        self.written_by(el.get(BY), |r| {
            if let Some(test) = test {
                r.expression(&test.value, test.at);
            }
            r.children(&[Node::Element(el.without(&[word]))]);
        });
    }

    fn element(&mut self, el: &Element) {
        if let Some(each) = el.attribute("t-foreach") {
            self.expression(&each.value, each.at);
            if let Some(key) = el.attribute("t-key").filter(|k| !k.value.is_empty()) {
                self.expression(&key.value, key.at);
            }
            let one = el.without(&["t-foreach", "t-as", "t-key"]);
            return self.children(&[Node::Element(one)]);
        }
        if el.get("t-set").is_some() {
            return match el.attribute("t-value") {
                Some(value) => self.expression(&value.value, value.at),
                None => self.children(&el.children),
            };
        }
        if let Some(call) = el.attribute("t-call") {
            if let Err(near) = self.around.has(&call.value) {
                let what = format!("no template {}", call.value);
                self.fault(Code::NoTemplate, call.at, what).near = near;
            }
            return self.children(&el.children);
        }
        if el.tag == "t" {
            if el.get("t-slot").is_some() {
                self.children(&el.children);
                if let Some(props) = el.attribute("t-props").filter(|p| !p.value.is_empty()) {
                    self.expression(&props.value, props.at);
                }
            } else {
                self.content(el);
            }
            return;
        }
        self.check(el);
        if let Some(known) = self.component(&el.tag).cloned() {
            return self.drawn_by(el, &known);
        }
        self.unknown(el);
        for a in &el.attributes {
            self.attribute(el, a);
        }
        self.content(el);
    }

    /// Reads what `t-esc` or `t-out` gives, or what the element holds when it has neither.
    fn content(&mut self, el: &Element) {
        match (el.attribute("t-esc"), el.attribute("t-out")) {
            (None, None) => self.children(&el.children),
            // What the tag that calls the template holds.
            (None, Some(out)) if out.value.trim_matches(is_blank) == "0" => {}
            (Some(given), _) | (None, Some(given)) => self.expression(&given.value, given.at),
        }
    }

    /// Refuses what a template may not write on an element, whatever way it writes it.
    fn check(&mut self, el: &Element) {
        let tag = plain_name(&el.tag);
        let name = self.name;
        let refused = |what: &str| format!("{name}: a template cannot write {what}");
        if REFUSED_TAGS.contains(&&*tag) {
            self.fault(Code::CannotWrite, el.at, refused(&format!("<{}>", el.tag)));
        }
        let component = self.component(&el.tag).is_some();
        let mut page = false;
        for a in &el.attributes {
            let (way, set) = way(&a.name);
            let computed = !way.is_empty();
            if way == "t-on-" || (!computed && a.name.starts_with("t-")) {
                continue;
            }
            // The props of a component are its own: they reach no element.
            if !computed && component && !is_plain(&a.name) {
                continue;
            }
            let set = plain_name(set);
            let lower = a.value.to_lowercase();
            let what = if refused_name(&set) {
                a.name.clone()
            } else if !computed && runs_code(&a.value) {
                "a javascript: address".into()
            // An animation sets the attribute it names, an address or a handler too.
            } else if set == "attributename"
                && (computed || lower.contains("href") || lower.starts_with("on"))
            {
                format!("{}=\"{}\"", a.name, a.value)
            } else if set == "sandbox" && computed {
                format!("{}: a sandbox is written as it is", a.name)
            } else {
                page |= set == "srcdoc" && tag == "iframe";
                continue;
            };
            let by = el.get(&format!("{BY}-{}", a.name)).map(str::to_string);
            let fault = self.fault(Code::CannotWrite, a.at, refused(&what));
            fault.by = by.or(fault.by.take());
        }
        let sandbox = el.get("sandbox").map(str::to_lowercase);
        let apart = sandbox
            .is_some_and(|s| !(s.contains("allow-scripts") && s.contains("allow-same-origin")));
        if page && !apart {
            let what = refused("srcdoc without a sandbox that keeps its page apart");
            self.fault(Code::CannotWrite, el.at, what);
        }
    }

    fn attribute(&mut self, el: &Element, a: &Attribute) {
        let by = el.get(&format!("{BY}-{}", a.name));
        self.written_by(by, |r| r.own_attribute(el, a));
    }

    fn own_attribute(&mut self, el: &Element, a: &Attribute) {
        match way(&a.name) {
            ("t-attf-", _) => {
                let mut rest = a.value.as_str();
                while let Some(open) = rest.find("{{") {
                    let inside = &rest[open + 2..];
                    let Some(close) = inside.find("}}") else {
                        break;
                    };
                    self.expression(&inside[..close], a.at);
                    rest = &inside[close + 2..];
                }
            }
            // Nothing is written when only a modifier counts: `t-on-submit.prevent=""`.
            ("t-on-", _) if a.value.trim_matches(is_blank).is_empty() => {}
            ("", "t-model") => {
                if let Err(why) = expressions::read_place(&a.value) {
                    self.fault(Code::BadExpression, a.at, why);
                }
            }
            ("", "t-ref") => {}
            ("", "t-att") => {
                let what = format!("{}: t-att takes one name; write t-att-<name>", self.name);
                self.fault(Code::BadTemplate, a.at, what);
            }
            ("", name) if name.starts_with("t-") => self.idle(el, a),
            ("", _) => {}
            _ => self.expression(&a.value, a.at),
        }
    }

    /// Tells a `t-` word nothing reads.
    fn idle(&mut self, el: &Element, a: &Attribute) {
        const WORDS: [&str; 12] = [
            "t-if",
            "t-elif",
            "t-else",
            "t-foreach",
            "t-as",
            "t-key",
            "t-esc",
            "t-out",
            "t-model",
            "t-ref",
            "t-set-slot",
            "t-props",
        ];
        let elsewhere = STRUCTURE.contains(&&*a.name)
            || ["t-name", "t-as", "t-set-slot"].contains(&&*a.name)
            || a.name == BY
            || a.name.starts_with("t-by-");
        if elsewhere {
            return;
        }
        let near = closest(&a.name, WORDS);
        let what = format!("{}: {} does nothing on <{}>", self.name, a.name, el.tag);
        self.doubt(Code::IdleWord, a.at, what, near);
    }

    /// A tag that starts as those of the kit do, and that nothing defines.
    fn unknown(&mut self, el: &Element) {
        let kit = format!("{}-", self.around.prefix());
        let known = self.around.components();
        // Without the kit, nothing is known of what starts as it does.
        if !el.tag.starts_with(&kit) || !known.keys().any(|tag| tag.starts_with(&kit)) {
            return;
        }
        let near = closest(&el.tag, self.around.components().keys().map(String::as_str));
        let what = format!("{}: no component <{}>", self.name, el.tag);
        self.doubt(Code::UnknownComponent, el.at, what, near);
    }

    fn drawn_by(&mut self, el: &Element, known: &Component) {
        for a in &el.attributes {
            let (way, set) = way(&a.name);
            if is_plain(&a.name)
                || a.name == "t-ref"
                || matches!(way, "t-on-" | "t-att-" | "t-attf-")
            {
                self.attribute(el, a);
                if way == "t-on-" {
                    self.event(el, a, set, known);
                }
            } else if a.name == "t-props" || !a.name.starts_with("t-") {
                let by = el.get(&format!("{BY}-{}", a.name));
                self.written_by(by, |r| {
                    r.expression(&a.value, a.at);
                    r.prop(el, a, known);
                });
            } else {
                self.idle(el, a);
            }
        }
        let mut rest = vec![];
        for child in &el.children {
            let slot = child
                .element()
                .and_then(|e| Some((e, e.attribute("t-set-slot")?)));
            let Some((held, slot)) = slot else {
                rest.push(child.clone());
                continue;
            };
            self.written_by(held.get(BY), |r| {
                r.slot(el, &slot.value, slot.at, known);
                r.children(&[Node::Element(held.without(&["t-set-slot"]))]);
            });
        }
        if !rest.iter().all(Node::is_blank) {
            self.slot(el, "default", el.at, known);
            self.children(&rest);
        }
    }

    fn prop(&mut self, el: &Element, a: &Attribute, known: &Component) {
        let Some(props) = known.props.as_ref().filter(|_| a.name != "t-props") else {
            return;
        };
        // `name` is what the changes of others find an element by.
        if a.name == "name" || props.contains(&a.name) {
            return;
        }
        // `pageSize` is written `page-size`: XML keeps the case, the component reads both.
        let kebab = kebab(&a.name);
        if props.contains(&kebab) {
            return;
        }
        let near = closest(&kebab, props.iter().map(String::as_str));
        let what = format!("{}: <{}> has no property {}", self.name, el.tag, a.name);
        self.doubt(Code::UnknownProperty, a.at, what, near);
    }

    /// Any element may send any event: only what looks like a mistake is told.
    fn event(&mut self, el: &Element, a: &Attribute, set: &str, known: &Component) {
        let event = set.split('.').next().unwrap_or(set);
        let Some(events) = &known.events else { return };
        if NATIVE.contains(&event) || events.iter().any(|e| e == event) {
            return;
        }
        if let Some(near) = closest(event, events.iter().map(String::as_str)) {
            let what = format!("{}: <{}> tells no event {event}", self.name, el.tag);
            self.doubt(Code::UnknownEvent, a.at, what, Some(near));
        }
    }

    fn slot(&mut self, el: &Element, slot: &str, at: At, known: &Component) {
        let Some(slots) = &known.slots else { return };
        if slots.iter().any(|s| s == slot) {
            return;
        }
        let what = match slot {
            "default" => format!("{}: <{}> draws nothing of what it holds", self.name, el.tag),
            _ => format!("{}: <{}> has no slot {slot}", self.name, el.tag),
        };
        let near = closest(slot, slots.iter().map(String::as_str)).filter(|_| slot != "default");
        self.doubt(Code::UnknownSlot, at, what, near);
    }
}

/// Whether what is written in a template of `name` was brought by another owner.
/// `pageSize` as a template writes it: `page-size`.
pub fn kebab(name: &str) -> String {
    name.chars()
        .flat_map(|c| match c.is_ascii_uppercase() {
            true => vec!['-', c.to_ascii_lowercase()],
            false => vec![c],
        })
        .collect()
}

pub fn is_foreign(by: &str, name: &str) -> bool {
    by != owner_of(name)
}
