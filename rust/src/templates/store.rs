//! What a browser does with the templates of the owners and their changes
//! (`packages/templates/lib/store.ts` and `inherit.ts`), step by step, so that the answer is the
//! same. `parity/templates.json` holds the two to each other.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::rc::Rc;

use super::near::{closest, nearest};
use super::reading::BY;
use super::tree::{self, At, Element, Node};
use super::xpath::locate;
use super::{Code, Settings};

/// Why a change does not apply, or a template is not there.
#[derive(Debug, Clone)]
pub struct Reason {
    pub code: Code,
    pub message: String,
    pub at: At,
    pub expr: Option<String>,
    pub near: Option<String>,
}

impl Reason {
    pub fn new(code: Code, at: At, message: String) -> Self {
        Self {
            code,
            message,
            at,
            expr: None,
            near: None,
        }
    }

    fn expr(mut self, expr: &str) -> Self {
        self.expr = Some(expr.to_string());
        self
    }
}

pub struct Entry {
    pub element: Rc<Element>,
    /// The template it is a copy of (`t-inherit-mode="primary"`).
    pub from: Option<String>,
}

pub struct Change {
    pub owner: String,
    pub template: String,
    pub element: Rc<Element>,
}

/// The owner of a template: what comes before its first dot.
pub fn owner_of(name: &str) -> &str {
    name.find('.').map_or("", |dot| &name[..dot])
}

#[derive(Default)]
pub struct Store {
    /// Whose file it is, and its name.
    pub files: Vec<(String, String)>,
    /// In the order they came; a name given again takes the place of the former.
    pub names: Vec<String>,
    pub entries: HashMap<String, Entry>,
    pub changes: Vec<Change>,
    /// The owners that change templates, in the order they came.
    pub arrivals: Vec<String>,
    /// The files not read to their end.
    pub refused: Vec<Reason>,
    /// The files that hold no template: pages, and what changes them.
    others: BTreeSet<usize>,
    /// Names given twice: where the first stood.
    pub again: Vec<(String, At, At)>,
}

impl Store {
    /// Adds a file of `owner`. What comes before an error stays.
    pub fn add(&mut self, owner: &str, file: &str, xml: &str) {
        let index = self.files.len();
        self.files.push((owner.to_string(), file.to_string()));
        if let Err(reason) = self.put(owner, index, xml) {
            self.refused.push(reason);
        }
    }

    /// Adds the name of a file that holds no template.
    pub fn add_other(&mut self, owner: &str, file: &str) -> usize {
        let index = self.files.len();
        self.files.push((owner.to_string(), file.to_string()));
        self.others.insert(index);
        index
    }

    fn put(&mut self, owner: &str, file: usize, xml: &str) -> Result<(), Reason> {
        let root = tree::read(xml, file)
            .map_err(|(at, why)| Reason::new(Code::BadFile, at, format!("{owner}: {why}")))?;
        if root.tag != "templates" {
            return self.place(owner, root);
        }
        for child in root.children {
            if let Node::Element(el) = child {
                self.place(owner, el)?;
            }
        }
        Ok(())
    }

    fn place(&mut self, owner: &str, element: Element) -> Result<(), Reason> {
        let given = |key: &str| {
            element
                .get(key)
                .filter(|v| !v.is_empty())
                .map(str::to_string)
        };
        let (name, from) = (given("t-name"), given("t-inherit"));
        let element = Rc::new(element);
        let from = match from {
            Some(target) if element.get("t-inherit-mode") != Some("primary") => {
                if !self.arrivals.iter().any(|o| o == owner) {
                    self.arrivals.push(owner.to_string());
                }
                self.changes.push(Change {
                    owner: owner.to_string(),
                    template: target,
                    element,
                });
                return Ok(());
            }
            from => from,
        };
        let Some(name) = name else {
            let what = from.map_or("a template".into(), |f| format!("a copy of {f}"));
            let what = format!("{owner}: {what} needs a t-name");
            return Err(Reason::new(Code::BadName, element.at, what));
        };
        if owner_of(&name) != owner {
            let of = Some(owner_of(&name)).filter(|o| !o.is_empty());
            let of = of.unwrap_or("nobody");
            let what = format!("{owner} cannot name a template {name}: it belongs to {of}");
            return Err(Reason::new(Code::BadName, element.at_of("t-name"), what));
        }
        match self.entries.get(&name) {
            Some(before) => self
                .again
                .push((name.clone(), before.element.at, element.at)),
            None => self.names.push(name.clone()),
        }
        self.entries.insert(name, Entry { element, from });
        Ok(())
    }

    /// The owners of whom templates are known here.
    pub fn knows(&self, owner: &str) -> bool {
        let mut files = self.files.iter().enumerate();
        files.any(|(i, (o, _))| o == owner && !self.others.contains(&i))
    }

    pub fn no_template(&self, name: &str, at: At) -> Reason {
        let mut reason = Reason::new(Code::NoTemplate, at, format!("no template {name}"));
        reason.near = self.closest(name);
        reason
    }

    pub fn closest(&self, name: &str) -> Option<String> {
        let of = owner_of(name);
        let own = |n: &&str| owner_of(n) == of;
        closest(name, self.names.iter().map(String::as_str).filter(own))
    }

    /// The template a component draws.
    fn drawn_by<'s>(&'s self, settings: &'s Settings, tag: &str) -> Option<&'s str> {
        settings.components.get(tag)?.template.as_deref()
    }

    /// Whether the component behind `name` is one nobody changes.
    fn is_protected(&self, settings: &Settings, name: &str) -> bool {
        settings.protections.get(owner_of(name)).is_some_and(|p| {
            p.keep
                .iter()
                .any(|t| self.drawn_by(settings, t) == Some(name))
        })
    }
}

/// What an owner did to an element.
#[derive(Debug, Clone)]
pub struct Touch {
    pub id: usize,
    pub expr: String,
    pub what: Hold,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Hold {
    /// Its place is taken, or it goes elsewhere.
    Taken,
    /// An attribute is written whole, or only added to and taken from.
    Attribute { key: String, whole: bool },
}

impl Hold {
    /// Whether the two cannot both have their way.
    pub fn against(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Taken, Self::Taken) => true,
            (Self::Attribute { key: a, whole: x }, Self::Attribute { key: b, whole: y }) => {
                a == b && (*x || *y)
            }
            _ => false,
        }
    }
}

/// What an owner changes of one template: it stands or falls as a whole.
pub type Unit = (String, String);

/// The templates built once, with the changes of every owner or of `only` some, without those in `out`.
pub struct Run<'s> {
    pub store: &'s Store,
    pub settings: &'s Settings,
    only: Option<BTreeSet<String>>,
    out: BTreeSet<Unit>,
    pub aside: BTreeMap<Unit, Reason>,
    built: HashMap<String, Rc<Element>>,
    settling: Option<String>,
}

impl<'s> Run<'s> {
    pub fn new(
        store: &'s Store,
        settings: &'s Settings,
        only: Option<BTreeSet<String>>,
        out: BTreeSet<Unit>,
    ) -> Self {
        Self {
            store,
            settings,
            only,
            out,
            aside: BTreeMap::new(),
            built: HashMap::new(),
            settling: None,
        }
    }

    fn set_aside(&mut self, owner: &str, name: &str, reason: Reason) {
        self.aside
            .entry((owner.to_string(), name.to_string()))
            .or_insert(reason);
    }

    fn is_aside(&self, owner: &str, name: &str) -> bool {
        let unit = (owner.to_string(), name.to_string());
        self.aside.contains_key(&unit) || self.out.contains(&unit)
    }

    /// The template `name` as a page draws it.
    pub fn template(&mut self, name: &str) -> Result<Rc<Element>, Reason> {
        if let Some(known) = self.built.get(name) {
            return Ok(known.clone());
        }
        let target = owner_of(name).to_string();
        let entry = self.store.entries.contains_key(name);
        if entry && self.settings.protections.contains_key(&target) {
            // A template of another owner copied from this one, met on the way: read as it was given.
            if self.settling.as_ref() == Some(&target) {
                return self.pristine(name, &mut BTreeSet::new()).map(Rc::new);
            }
            let before: BTreeSet<String> = self.built.keys().cloned().collect();
            let outer = self.settling.replace(target.clone());
            let settled = self.settle(&target);
            self.settling = outer;
            self.built
                .retain(|n, _| before.contains(n) || owner_of(n) == target);
            settled?;
            if let Some(settled) = self.built.get(name) {
                return Ok(settled.clone());
            }
        }
        let built = Rc::new(self.build(name, &mut BTreeSet::new())?);
        self.built.insert(name.to_string(), built.clone());
        Ok(built)
    }

    fn build(&mut self, name: &str, seen: &mut BTreeSet<String>) -> Result<Element, Reason> {
        let store = self.store;
        let Some(entry) = store.entries.get(name) else {
            return Err(store.no_template(name, At::default()));
        };
        if !seen.insert(name.to_string()) {
            let what = format!("templates inherit in a loop through {name}");
            return Err(Reason::new(
                Code::BadTemplate,
                entry.element.at_of("t-inherit"),
                what,
            ));
        }
        if self.settings.protections.contains_key(owner_of(name)) {
            return Ok((*self.template(name)?).clone());
        }
        let mut element = self.pristine(name, seen)?;
        for (owner, list) in self.changers(name) {
            match changed_by(&owner, name, &element, &list) {
                Ok((next, _)) => element = next,
                Err(reason) => self.set_aside(&owner, name, reason),
            }
        }
        Ok(named(element, name))
    }

    /// The template as its owner gives it, before any other changes it.
    pub fn pristine(&mut self, name: &str, seen: &mut BTreeSet<String>) -> Result<Element, Reason> {
        let entry = &self.store.entries[name];
        let Some(from) = &entry.from else {
            return Ok((*entry.element).clone());
        };
        let origin = self.build(from, seen).map_err(|mut reason| {
            // What is copied has no place of its own when it is not there.
            if reason.at == At::default() {
                reason.at = entry.element.at_of("t-inherit");
            }
            reason
        })?;
        let owner = owner_of(name);
        if self.is_aside(owner, name) {
            return Ok(origin);
        }
        match changed_by(owner, name, &origin, std::slice::from_ref(&entry.element)) {
            Ok((next, _)) => Ok(next),
            Err(reason) => {
                // A copy that does not fit its original any more shows the original.
                self.set_aside(owner, name, reason);
                Ok(origin)
            }
        }
    }

    /// The changes to apply to `name`, by owner, in the order the owners came to it.
    pub fn changers(&self, name: &str) -> Vec<(String, Vec<Rc<Element>>)> {
        let mut by: Vec<(String, Vec<Rc<Element>>)> = vec![];
        for change in self.store.changes.iter().filter(|c| c.template == name) {
            let owner = &change.owner;
            let left = self.only.as_ref().is_some_and(|o| !o.contains(owner))
                || self.is_aside(owner, name)
                || !self.settings.may_change(owner, owner_of(name));
            if left {
                continue;
            }
            match by.iter_mut().find(|(o, _)| o == owner) {
                Some((_, list)) => list.push(change.element.clone()),
                None => by.push((owner.clone(), vec![change.element.clone()])),
            }
        }
        by
    }

    // ---- Protected elements ----

    /// The elements to keep that `root` does not lead to, and the components met whose template
    /// is not known.
    pub fn lacks(
        &mut self,
        target: &str,
        root: &str,
    ) -> Result<(Vec<String>, Vec<String>), Reason> {
        let current = self.given_by(target)?;
        let walk = self.leads(target, root, &current);
        let keep = &self.settings.protections[target].keep;
        let lost = keep.iter().filter(|t| !walk.met.contains(t));
        Ok((lost.cloned().collect(), walk.unread))
    }

    /// The templates of an owner as it gives them.
    fn given_by(&mut self, target: &str) -> Result<BTreeMap<String, Element>, Reason> {
        let store = self.store;
        let own = store.names.iter().filter(|n| owner_of(n) == target);
        own.map(|n| Ok((n.clone(), self.pristine(n, &mut BTreeSet::new())?)))
            .collect()
    }

    /// Builds every template of a protected owner, one owner of changes after the other, setting
    /// aside what takes a protected element away.
    fn settle(&mut self, target: &str) -> Result<(), Reason> {
        let store = self.store;
        let mut current = self.given_by(target)?;
        let due = self.reached(target, &current);
        for owner in &store.arrivals {
            let mut changed: Vec<(String, Element)> = vec![];
            for name in store.names.iter().filter(|n| owner_of(n) == target) {
                let list = self.changers(name).into_iter().find(|(o, _)| o == owner);
                let Some((_, list)) = list else { continue };
                if store.is_protected(self.settings, name) {
                    let what = format!("{owner} changes {name}, which is protected");
                    let at = list[0].at_of("t-inherit");
                    self.set_aside(owner, name, Reason::new(Code::Protected, at, what));
                    continue;
                }
                match changed_by(owner, name, &current[name], &list) {
                    Ok((next, _)) => changed.push((name.clone(), next)),
                    Err(reason) => self.set_aside(owner, name, reason),
                }
            }
            let mut together = current.clone();
            together.extend(changed.iter().cloned());
            if self.missing(target, &due, &together).is_empty() {
                // Taken together they take nothing away.
                current = together;
                continue;
            }
            for (name, element) in changed {
                let mut with = current.clone();
                with.insert(name.clone(), element);
                let lost = self.missing(target, &due, &with);
                if lost.is_empty() {
                    current = with;
                    continue;
                }
                let lost = lost.join(", ");
                let what = format!(
                    "{owner} changes {name}: it removes or hides {lost}, which is protected"
                );
                let list = store.changes.iter();
                let first = list
                    .filter(|c| c.owner == *owner && c.template == name)
                    .map(|c| c.element.at_of("t-inherit"))
                    .next();
                let reason = Reason::new(Code::Protected, first.unwrap_or_default(), what);
                self.set_aside(owner, &name, reason);
            }
        }
        for (name, element) in current {
            let element = Rc::new(named(element, &name));
            self.built.insert(name, element);
        }
        Ok(())
    }

    fn reached(
        &mut self,
        target: &str,
        state: &BTreeMap<String, Element>,
    ) -> Vec<(String, String)> {
        let settings = self.settings;
        let mut out = vec![];
        for root in &settings.protections[target].roots {
            let walk = self.leads(target, root, state);
            out.extend(walk.met.into_iter().map(|tag| (root.clone(), tag)));
        }
        out
    }

    fn missing(
        &mut self,
        target: &str,
        due: &[(String, String)],
        state: &BTreeMap<String, Element>,
    ) -> Vec<String> {
        let now = self.reached(target, state);
        due.iter()
            .filter(|d| !now.contains(d))
            .map(|(_, tag)| format!("<{tag}>"))
            .collect()
    }

    fn leads(&mut self, target: &str, root: &str, current: &BTreeMap<String, Element>) -> Walk {
        let mut walk = Walk::default();
        self.walk(target, current, root, &mut walk);
        walk
    }

    /// Goes through the templates in `current`, then through those of the others.
    fn walk(
        &mut self,
        target: &str,
        current: &BTreeMap<String, Element>,
        name: &str,
        walk: &mut Walk,
    ) {
        let (store, settings) = (self.store, self.settings);
        if walk.seen.iter().any(|s| s == name) || !store.entries.contains_key(name) {
            return;
        }
        let (ways, given) = match current.get(name) {
            Some(own) => (
                self.ways(own, &[]),
                self.ways(&store.entries[name].element, &[]),
            ),
            // The conditions another owner puts in a template of its own excuse nothing.
            None => match self.template(name) {
                Ok(element) => (self.ways(&element, &[]), vec![]),
                Err(_) => return,
            },
        };
        walk.seen.push(name.to_string());
        for (to, under) in ways {
            // Drawn under nothing more than the template itself puts over it.
            let shown = under.is_empty()
                || given
                    .iter()
                    .any(|(t, before)| *t == to && under.iter().all(|u| before.contains(u)));
            if !shown {
                continue;
            }
            if settings.protections[target].keep.contains(&to) {
                if !walk.met.contains(&to) {
                    walk.met.push(to);
                }
                continue;
            }
            let next = match to.strip_prefix("call:") {
                Some(called) => Some(called),
                None => store.drawn_by(settings, &to),
            };
            match next {
                Some(next) => self.walk(target, current, next, walk),
                None if !walk.unread.contains(&to) => walk.unread.push(to),
                None => {}
            }
        }
        walk.seen.pop();
    }

    /// The components and called templates of a template, each with what it is drawn under.
    fn ways(&self, el: &Element, under: &[String]) -> Vec<(String, Vec<String>)> {
        let mut out = vec![];
        let component = el.tag.contains('-');
        let over = conditions(el, self.settings);
        let mut here = under.to_vec();
        here.extend(over.iter().cloned());
        let mut inside = here.clone();
        if component || HIDING_TAGS.contains(&&*el.tag) {
            inside.push(format!("in={}", el.tag));
            if !component {
                here.push(format!("in={}", el.tag));
            }
        }
        if let Some(call) = el.get("t-call").filter(|c| !c.is_empty()) {
            out.push((format!("call:{call}"), here.clone()));
            inside.push(format!("in={call}"));
        }
        if component {
            out.push((el.tag.clone(), here));
        }
        for child in el.elements() {
            out.extend(self.ways(child, &inside));
        }
        out
    }
}

/// What is met from a root.
#[derive(Default)]
struct Walk {
    seen: Vec<String>,
    /// The elements to keep.
    met: Vec<String>,
    /// The components whose template is not known.
    unread: Vec<String>,
}

fn named(mut element: Element, name: &str) -> Element {
    let at = element.at_of("t-name");
    element.set("t-name", name, at);
    element.remove("t-inherit");
    element.remove("t-inherit-mode");
    element
}

// What may keep an element, or what it holds, from being drawn: the lists of `store.ts`.
const CONDITIONS: [&str; 9] = [
    "t-if",
    "t-elif",
    "t-else",
    "t-foreach",
    "t-set",
    "t-set-slot",
    "t-slot",
    "t-esc",
    "t-out",
];
/// These hide whatever way they are given: written, computed, or as a property.
const HIDING: [&str; 4] = ["hidden", "inert", "ariahidden", "popover"];
const HIDING_STYLES: [&str; 16] = [
    "display",
    "visibility",
    "opacity",
    "clip",
    "mask",
    "filter",
    "transform",
    "scale",
    "zoom",
    "position",
    "inset",
    "overflow",
    "width",
    "height",
    "size",
    "content",
];
const HIDING_TAGS: [&str; 8] = [
    "template", "noscript", "select", "details", "dialog", "script", "style", "svg",
];

fn conditions(el: &Element, settings: &Settings) -> Vec<String> {
    let hides = |a: &&tree::Attribute| {
        let given = ["t-attf-", "t-att-", "t-prop-"]
            .iter()
            .find_map(|way| a.name.strip_prefix(way));
        let plain = given.unwrap_or(&a.name).replace('-', "").to_lowercase();
        match plain.as_str() {
            "style" => given.is_some() || HIDING_STYLES.iter().any(|s| a.value.contains(s)),
            "class" | "classname" => a
                .value
                .split(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '_' | '-')))
                .any(|word| settings.hides(word)),
            _ => CONDITIONS.contains(&&*a.name) || HIDING.contains(&plain.as_str()),
        }
    };
    let found = el.attributes.iter().filter(hides);
    found.map(|a| format!("{}={}", a.name, a.value)).collect()
}

// ---- Changes ----

/// `element` with every change of one owner; an error leaves nothing of them.
pub fn changed_by(
    owner: &str,
    name: &str,
    element: &Element,
    changes: &[impl AsRef<Element>],
) -> Result<(Element, Vec<Touch>), Reason> {
    let mut making = Making {
        root: element.clone(),
        owner,
        name,
        touches: vec![],
    };
    for change in changes {
        for operation in change.as_ref().elements() {
            if operation.tag != "xpath" {
                let what = format!(" with <{}>: use <xpath>", operation.tag);
                return Err(making.wrong(operation.at, &what));
            }
            making.operate(operation)?;
        }
    }
    Ok((making.root, making.touches))
}

struct Making<'a> {
    root: Element,
    owner: &'a str,
    name: &'a str,
    touches: Vec<Touch>,
}

/// What stands in a change: a node of its own, or an element moved from where it is.
enum Brought {
    Node(Node),
    Moved(usize),
}

impl Making<'_> {
    fn wrong(&self, at: At, what: &str) -> Reason {
        let what = format!("{} changes {}{what}", self.owner, self.name);
        Reason::new(Code::BadChange, at, what)
    }

    fn touch(&mut self, id: usize, expr: &str, what: Hold) {
        self.touches.push(Touch {
            id,
            expr: expr.to_string(),
            what,
        });
    }

    fn locate(&self, operation: &Element) -> Result<Option<usize>, Reason> {
        let expr = operation.get("expr").unwrap_or_default();
        locate(&self.root, expr).map_err(|why| {
            let what = format!("invalid xpath {expr}: {why}");
            Reason::new(Code::BadXpath, operation.at_of("expr"), what).expr(expr)
        })
    }

    fn nothing(&self, operation: &Element, what: &str) -> Reason {
        let expr = operation.get("expr").unwrap_or_default();
        let mut reason = self.wrong(operation.at_of("expr"), &format!(": {what} {expr}"));
        reason.code = Code::NoMatch;
        reason.near = nearest(&self.root, expr);
        reason.expr(expr)
    }

    fn operate(&mut self, operation: &Element) -> Result<(), Reason> {
        let expr = operation.get("expr").unwrap_or_default();
        let position = operation.get("position").unwrap_or("inside");
        let found = self
            .locate(operation)?
            .ok_or_else(|| self.nothing(operation, "nothing matches"))?;
        let at = operation.at_of("position");
        if position == "attributes" {
            return self.change_attributes(found, operation, expr);
        }
        if !["inside", "before", "after", "replace"].contains(&position) {
            let what = format!(": unknown position {position}");
            return Err(self.wrong(at, &what).expr(expr));
        }
        if found == self.root.id && position != "inside" {
            let what = format!(": nothing can be put {position} the root");
            return Err(self.wrong(at, &what).expr(expr));
        }
        // The place is marked before anything moves: what is brought may hold the element found.
        match position {
            "inside" => {
                let into = self.root.find_mut(found).expect("it was just found");
                into.children.push(Node::Place);
            }
            _ => {
                self.root.mark_beside(found, position == "after");
            }
        }
        if position == "replace" {
            self.touch(found, expr, Hold::Taken);
        }
        let mut content = vec![];
        for node in &operation.children {
            content.push(self.brought(node)?);
        }
        let held = |test: &dyn Fn(&Element) -> bool| {
            content.iter().any(|b| match b {
                Brought::Node(node) => node.element().is_some_and(test),
                Brought::Moved(id) => self.root.find(*id).is_some_and(test),
            })
        };
        let wraps = held(&|el| el.find(found).is_some());
        if held(&Element::has_place) || (wraps && position != "replace") {
            let what = format!(": {expr} is moved into itself");
            return Err(self.wrong(operation.at_of("expr"), &what).expr(expr));
        }
        if position == "replace" && !wraps {
            self.root.take(found);
        }
        let mut nodes: Vec<Node> = vec![];
        let mut moved = vec![];
        for brought in content {
            match brought {
                Brought::Node(node) => nodes.push(node),
                // Its place among the others is kept until every node is here.
                Brought::Moved(id) => {
                    moved.push((nodes.len(), id));
                    nodes.push(Node::Place);
                }
            }
        }
        for (i, id) in moved {
            let from_others = |nodes: &mut Vec<Node>| {
                nodes.iter_mut().find_map(|n| match n {
                    Node::Element(e) => e.take(id),
                    _ => None,
                })
            };
            // Moved twice, it stands where it was moved last.
            let again = nodes
                .iter()
                .position(|n| n.element().is_some_and(|e| e.id == id));
            let el = match again {
                Some(first) => match std::mem::replace(&mut nodes[first], Node::Place) {
                    Node::Element(e) => Some(e),
                    _ => None,
                },
                None => self.root.take(id).or_else(|| from_others(&mut nodes)),
            };
            if let Some(el) = el {
                nodes[i] = Node::Element(el);
            }
        }
        nodes.retain(|n| !matches!(n, Node::Place));
        self.root.fill(&mut nodes);
        Ok(())
    }

    /// A copy of a node of a change; `<xpath expr="…" position="move"/>` stands for the element it finds.
    fn brought(&mut self, node: &Node) -> Result<Brought, Reason> {
        let Node::Element(el) = node else {
            return Ok(Brought::Node(node.clone()));
        };
        if el.tag == "xpath" {
            let expr = el.get("expr").unwrap_or_default();
            if el.get("position") != Some("move") {
                let what = ": an <xpath> inside another moves an element (position=\"move\")";
                return Err(self.wrong(el.at, what).expr(expr));
            }
            let found = self
                .locate(el)?
                .filter(|id| *id != self.root.id)
                .ok_or_else(|| self.nothing(el, "nothing to move matches"))?;
            self.touch(found, expr, Hold::Taken);
            return Ok(Brought::Moved(found));
        }
        let mut copy = el.bare();
        for child in &el.children {
            match self.brought(child)? {
                Brought::Node(node) => copy.children.push(node),
                Brought::Moved(id) => {
                    // Taken from the template, or from what this same copy already holds.
                    let taken = self.root.take(id).or_else(|| copy.take(id));
                    copy.children.extend(taken.map(Node::Element));
                }
            }
        }
        copy.set(BY, self.owner, el.at);
        Ok(Brought::Node(Node::Element(copy)))
    }

    fn change_attributes(
        &mut self,
        found: usize,
        operation: &Element,
        expr: &str,
    ) -> Result<(), Reason> {
        for given in operation.elements() {
            let Some(name) = given.get("name").filter(|n| !n.is_empty()) else {
                continue;
            };
            if given.tag != "attribute" {
                continue;
            }
            let at = given.at_of("name");
            if !is_attribute_name(name) {
                let what = format!(": {name} is no name of an attribute");
                return Err(self.wrong(at, &what).expr(expr));
            }
            if name.eq_ignore_ascii_case("sandbox") {
                let what = ": a sandbox stays as it is written on its frame";
                return Err(self.wrong(at, what).expr(expr));
            }
            let (add, remove) = (given.get("add"), given.get("remove"));
            let whole = add.is_none() && remove.is_none();
            let el = self.root.find_mut(found).expect("it was just found");
            if whole {
                let text = given.text();
                match text.is_empty() {
                    true => el.remove(name),
                    false => el.set(name, &text, at),
                }
            } else {
                let separator = given.get("separator").unwrap_or(" ");
                let words = |list: Option<&str>| -> Vec<String> {
                    let list = list.unwrap_or_default().split(separator);
                    list.map(|p| p.trim().to_string())
                        .filter(|p| !p.is_empty())
                        .collect()
                };
                let gone = words(remove);
                let mut kept = words(el.get(name));
                kept.retain(|p| !gone.contains(p));
                kept.extend(words(add));
                el.set(name, &kept.join(separator), at);
            }
            el.set(&format!("{BY}-{name}"), self.owner, at);
            let key = name.to_string();
            self.touch(found, expr, Hold::Attribute { key, whole });
        }
        Ok(())
    }
}

/// What every browser takes as the name of an attribute.
pub fn is_attribute_name(name: &str) -> bool {
    let part = |p: &str| {
        p.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
            && p.chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-'))
    };
    match name.split_once(':') {
        Some((prefix, local)) => part(prefix) && part(local),
        None => part(name),
    }
}
