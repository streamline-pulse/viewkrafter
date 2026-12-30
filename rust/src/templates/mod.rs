//! The check of screens written as templates (`@streamline-pulse/viewkrafter-templates`), without
//! a browser: what a page would refuse, leave out or draw otherwise than who wrote it expects,
//! each with its file and its line.
//!
//! ```
//! use viewkrafter::templates::{Settings, Templates};
//!
//! let mut screens = Templates::with_kit(Settings::default());
//! screens.add("shop", "shop/basket.xml", r#"<t t-name="shop.Basket">
//!   <vk-button txt="'Order'"/>
//! </t>"#);
//! screens.add("gifts", "gifts/basket.xml", r#"<t t-inherit="shop.Basket">
//!   <xpath expr="//vk-buton" position="after"><p>A gift?</p></xpath>
//! </t>"#);
//! let report = screens.check();
//! let said: Vec<String> = report.findings.iter().map(ToString::to_string).collect();
//! assert_eq!(said, [
//!     "shop/basket.xml:2:14: warning[unknown_property]: shop.Basket: <vk-button> has no property txt; the closest is text",
//!     "gifts/basket.xml:2:10: error[no_match]: gifts changes shop.Basket: nothing matches //vk-buton; the closest is //vk-button",
//! ]);
//! ```
//!
//! An error is what a browser refuses or leaves out; a warning, what it draws without what was
//! meant; a note, what this check could not judge. A browser and this crate answer the same cases:
//! `parity/templates.json` and `parity/kit.json`.
//!
//! Pages written in JSON are read with them, and what other parts of the application change of them:
//! see [`Templates::add_page`] and [`Templates::add_page_changes`].

mod conflicts;
pub(crate) mod expressions;
mod library;
mod near;
mod pages;
pub(crate) mod reading;
mod source;
pub(crate) mod store;
pub(crate) mod tree;
mod xpath;

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;

pub use conflicts::{Conflict, Kind};
pub use library::{components, Component, Components};
pub use source::{Piece, Source, Unreadable, Written};

use pages::Pages;
use reading::{is_foreign, Around, Fault, Read};
use store::{owner_of, Reason, Run, Store, Unit};
use tree::At;

/// What is wrong in an expression, as a browser says it: `None` when it is one.
pub fn check_expression(source: &str) -> Option<String> {
    expressions::read(source).err()
}

/// What the check knows of the project besides its templates.
#[derive(Debug, Clone)]
pub struct Settings {
    /// What the names of the kit start with: `configure({ prefix })`.
    pub prefix: String,
    /// The classes of the project that hide an element: `configure({ hidingClasses })`.
    pub hiding_classes: Vec<String>,
    /// By owner, the owners whose templates it may change: `configure({ rights })`. `None`: not judged.
    pub rights: Option<BTreeMap<String, BTreeSet<String>>>,
    /// By owner, what its templates may not lose: `protect(owner, …)`.
    pub protections: BTreeMap<String, Protection>,
    /// The components of the project.
    pub components: Components,
    /// The kinds of blocks the application draws itself in pages: `addBlockKinds`.
    pub kinds: Vec<String>,
    /// The names of the documents a block `document` may show. `None`: not judged.
    pub documents: Option<BTreeSet<String>>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            prefix: "vk".into(),
            hiding_classes: vec![],
            rights: None,
            protections: BTreeMap::new(),
            components: Components::new(),
            kinds: vec![],
            documents: None,
        }
    }
}

impl Settings {
    fn may_change(&self, owner: &str, target: &str) -> bool {
        owner == target
            || self
                .rights
                .as_ref()
                .is_none_or(|r| r.get(owner).is_some_and(|of| of.contains(target)))
    }

    fn hides(&self, class: &str) -> bool {
        ["hidden", "visually-hidden"].contains(&class)
            || class.strip_suffix("-sr") == Some(&self.prefix)
            || self.hiding_classes.iter().any(|c| c == class)
    }
}

/// The elements `keep`, by tag, stay reachable from the templates `roots`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Protection {
    pub roots: Vec<String>,
    pub keep: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Level {
    /// A browser refuses it, or leaves it out.
    Error,
    /// A browser draws it, without what was meant.
    Warning,
    /// This check could not judge it, or it is good to know.
    Note,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Code {
    /// The file does not read.
    BadFile,
    /// A template without a name, or with the name of another owner.
    BadName,
    /// The structure of the template does not hold: `t-else` alone, a loop of copies.
    BadTemplate,
    /// The expression does not read, or uses a name no expression may.
    BadExpression,
    /// A template may not write this.
    CannotWrite,
    /// No template has that name.
    NoTemplate,
    /// The `<xpath>` finds nothing.
    NoMatch,
    /// The `<xpath>` does not read.
    BadXpath,
    /// The change is badly written.
    BadChange,
    /// The owner has no right to change that template.
    NoRight,
    /// The change takes away, or hides, what is protected.
    Protected,
    /// A root does not lead to what is protected.
    Lacks,
    /// The component has no such property.
    UnknownProperty,
    /// The component tells no such event, and tells one close to it.
    UnknownEvent,
    /// The component draws no such slot.
    UnknownSlot,
    /// No component has that tag.
    UnknownComponent,
    /// A `t-` word nothing reads.
    IdleWord,
    /// Two templates have the same name: the last one is drawn.
    GivenTwice,
    /// Two owners change the same thing.
    Conflict,
    /// The templates of that owner, or that page, were not given.
    NotGiven,
    /// The page does not hold: a property is missing, or is not what the format says.
    BadPage,
    /// No page has that name.
    NoPage,
}

impl std::fmt::Display for Code {
    /// As in JSON: `no_match`.
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        self.serialize(f)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Finding {
    pub level: Level,
    pub code: Code,
    pub file: String,
    pub line: u32,
    pub column: u32,
    /// Whose file it is.
    pub owner: String,
    /// The template it is about, when it is known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub template: Option<String>,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expr: Option<String>,
    /// What looks most like what was looked for.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub near: Option<String>,
}

impl std::fmt::Display for Finding {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let level = match self.level {
            Level::Error => "error",
            Level::Warning => "warning",
            Level::Note => "note",
        };
        let (file, line, column) = (&self.file, self.line, self.column);
        let code = self.code;
        write!(
            f,
            "{file}:{line}:{column}: {level}[{code}]: {}",
            self.message
        )?;
        match &self.near {
            Some(near) => write!(f, "; the closest is {near}"),
            None => Ok(()),
        }
    }
}

/// All that an owner changes of one template: it applies whole or not at all.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Change {
    pub owner: String,
    pub template: String,
    pub files: Vec<String>,
    /// How many `<xpath>` it has; for a page, how many changes.
    pub count: usize,
    pub status: Status,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Applies,
    /// It does not apply: a page leaves it out.
    SetAside,
    /// The owner of the template was not given: it changes nothing here.
    Waiting,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Report {
    /// How many templates were read, those of the kit left out.
    pub templates: usize,
    /// How many pages written in JSON were read.
    pub pages: usize,
    /// In the order of the files and of their lines.
    pub findings: Vec<Finding>,
    /// What each owner changes of the templates of the others, and of pages.
    pub changes: Vec<Change>,
    pub conflicts: Vec<Conflict>,
}

impl Report {
    /// Whether a browser would refuse or leave out something.
    pub fn has_errors(&self) -> bool {
        self.findings.iter().any(|f| f.level == Level::Error)
    }
}

/// The templates of an application, file by file, in the order a page adds them.
pub struct Templates {
    store: Store,
    settings: Settings,
    /// The files of the kit and of the pages come first.
    kit: usize,
    pages: Pages,
}

impl Templates {
    pub fn new(settings: Settings) -> Self {
        Self {
            store: Store::default(),
            settings,
            kit: 0,
            pages: Pages::default(),
        }
    }

    /// With the components of `@streamline-pulse/viewkrafter-kit` and their templates. A component
    /// of the settings that has the tag of one of the kit takes its place.
    pub fn with_kit(settings: Settings) -> Self {
        let kit = library::kit(&settings.prefix);
        Self::with(settings, [("kit", "viewkrafter-kit", kit)])
    }

    /// With the kit, the components of `@streamline-pulse/viewkrafter-pages`, and the views of
    /// `viewkrafter-wc` that its templates may write.
    pub fn with_pages(settings: Settings) -> Self {
        let kit = library::kit(&settings.prefix);
        let pages = library::pages(&settings.prefix);
        let libraries = [
            ("kit", "viewkrafter-kit", kit),
            ("pages", "viewkrafter-pages", pages),
        ];
        Self::with(settings, libraries)
    }

    fn with<const N: usize>(
        mut settings: Settings,
        libraries: [(&str, &str, library::Shipped); N],
    ) -> Self {
        let mut all = Components::new();
        let mut sources = vec![];
        for (owner, file, (known, templates)) in libraries {
            all.extend(known);
            sources.extend(templates.into_iter().map(|xml| (owner, file, xml)));
        }
        all.append(&mut settings.components);
        settings.components = all;
        let mut out = Self::new(settings);
        for (owner, file, xml) in &sources {
            out.store.add(owner, file, xml);
        }
        out.kit = sources.len();
        out
    }

    /// Adds a file of `owner`: `addTemplates(owner, xml)`. `file` is only told in the findings.
    pub fn add(&mut self, owner: &str, file: &str, xml: &str) {
        self.store.add(owner, file, xml);
    }

    /// Adds a page written in JSON; its `name` is that of `addPage`. `owner` is whose file it is.
    pub fn add_page(&mut self, owner: &str, file: &str, json: &str) {
        let index = self.store.add_other(owner, file);
        self.pages.add(owner, index, json, false);
    }

    /// Adds what `owner` changes of a page: `{ "page": "shop.orders", "changes": [...] }`, given to
    /// `changePage(owner, page, changes)`. It applies whole or not at all.
    pub fn add_page_changes(&mut self, owner: &str, file: &str, json: &str) {
        let index = self.store.add_other(owner, file);
        self.pages.add(owner, index, json, true);
    }

    /// The template `name` once every change is made, written one way: attributes by name, no
    /// comment, no blank text. Or why there is none.
    pub fn shown(&self, name: &str) -> Result<String, String> {
        let mut run = Run::new(&self.store, &self.settings, None, BTreeSet::new());
        run.template(name)
            .map(|el| el.shown())
            .map_err(|r| r.message)
    }

    /// The protected elements of `target` the template `root` does not lead to, and the components
    /// met whose template is not known.
    pub fn lacks(&self, target: &str, root: &str) -> Result<(Vec<String>, Vec<String>), String> {
        if !self.settings.protections.contains_key(target) {
            return Ok((vec![], vec![]));
        }
        let mut run = Run::new(&self.store, &self.settings, None, BTreeSet::new());
        run.lacks(target, root).map_err(|r| r.message)
    }

    /// Reads every template as a page would, and tells what is wrong.
    pub fn check(&self) -> Report {
        Check {
            store: &self.store,
            settings: &self.settings,
            kit: self.kit,
            pages: &self.pages,
            findings: vec![],
            out: BTreeSet::new(),
            aside: BTreeMap::new(),
        }
        .report()
    }
}

struct Check<'s> {
    store: &'s Store,
    settings: &'s Settings,
    kit: usize,
    pages: &'s Pages,
    findings: Vec<(At, Finding)>,
    /// What is left out because what it draws does not hold.
    out: BTreeSet<Unit>,
    aside: BTreeMap<Unit, Reason>,
}

impl Around for Check<'_> {
    fn has(&self, template: &str) -> Result<(), Option<String>> {
        if self.store.entries.contains_key(template) || !self.store.knows(owner_of(template)) {
            return Ok(());
        }
        Err(self.store.closest(template))
    }

    fn components(&self) -> &Components {
        &self.settings.components
    }

    fn prefix(&self) -> &str {
        &self.settings.prefix
    }
}

impl<'s> Check<'s> {
    fn report(mut self) -> Report {
        let store = self.store;
        for reason in &store.refused {
            self.tell(Level::Error, reason, None);
        }
        for (name, first, second) in &store.again {
            let (_, file) = &store.files[first.file];
            let what = format!(
                "{name} is given twice, here and at {file}:{}: the last one is drawn",
                first.line
            );
            self.say(Level::Warning, Code::GivenTwice, *second, Some(name), what);
        }
        for name in &store.names {
            if !self.of_the_kit(name) {
                self.template(name);
            }
        }
        let mut changes = self.changes();
        let conflicts = self.conflicts();
        self.protected();
        let on_pages = self.pages();
        self.findings.sort_by_key(|(at, f)| (*at, f.level));
        let mut seen = BTreeSet::new();
        // What a template has wrong, its copies have too.
        self.findings.retain(|(at, f)| {
            // Two properties may be missing at the same place of a page.
            let words = (f.code == Code::BadPage).then(|| f.message.clone());
            seen.insert((*at, f.code, words))
        });
        changes.retain(|c| owner_of(&c.template) != c.owner);
        changes.extend(on_pages);
        Report {
            templates: store.names.iter().filter(|n| !self.of_the_kit(n)).count(),
            pages: self.pages.count(),
            findings: self.findings.into_iter().map(|(_, f)| f).collect(),
            changes,
            conflicts,
        }
    }

    /// A template of the kit that nobody changes: it is held to a browser elsewhere.
    fn of_the_kit(&self, name: &str) -> bool {
        self.store.entries[name].element.at.file < self.kit
            && !self.store.changes.iter().any(|c| c.template == name)
    }

    fn say(&mut self, level: Level, code: Code, at: At, template: Option<&str>, message: String) {
        let (owner, file) = self.store.files[at.file].clone();
        let finding = Finding {
            level,
            code,
            file,
            line: at.line,
            column: at.column,
            owner,
            template: template.map(str::to_string),
            message,
            expr: None,
            near: None,
        };
        self.findings.push((at, finding));
    }

    fn tell(&mut self, level: Level, reason: &Reason, template: Option<&str>) {
        let message = reason.message.clone();
        self.say(level, reason.code, reason.at, template, message);
        let (_, told) = self.findings.last_mut().expect("just said");
        told.expr = reason.expr.clone();
        told.near = reason.near.clone();
    }

    fn told(&mut self, level: Level, fault: &Fault, template: &str) {
        let mut message = fault.message.clone();
        if !message.starts_with(template) {
            message = format!("{template}: {message}");
        }
        self.say(level, fault.code, fault.at, Some(template), message);
        self.findings.last_mut().expect("just said").1.near = fault.near.clone();
    }

    fn run(&self) -> Run<'s> {
        Run::new(self.store, self.settings, None, self.out.clone())
    }

    /// The template built and read, or why it is not built.
    fn read(&self, run: &mut Run<'s>, name: &str) -> Result<Read, Reason> {
        let built = run.template(name)?;
        Ok(reading::read(&built, name, self))
    }

    /// What other owners change of `name` and of what it is a copy of.
    fn others(&self, run: &Run<'s>, name: &str) -> Vec<Unit> {
        let mut out = vec![];
        let mut seen = BTreeSet::new();
        let mut at = Some(name.to_string());
        while let Some(name) = at.take().filter(|n| seen.insert(n.clone())) {
            let foreign = run.changers(&name).into_iter();
            out.extend(
                foreign
                    .filter(|(o, _)| is_foreign(o, &name))
                    .map(|(o, _)| (o, name.clone())),
            );
            at = self.store.entries.get(&name).and_then(|e| e.from.clone());
        }
        out
    }

    /// Reads `name`; the changes that keep it from being drawn are left out, as a page does.
    fn template(&mut self, name: &str) {
        let mut run = self.run();
        let read = self.read(&mut run, name);
        self.keep(&mut run);
        let read = match read {
            Ok(read) => read,
            Err(reason) => {
                // A copy of what was not given is judged where that stands.
                let from = self.store.entries[name].from.as_deref();
                let elsewhere = reason.code == Code::NoTemplate
                    && from.is_some_and(|f| !self.store.knows(owner_of(f)));
                if elsewhere {
                    self.not_given(from.unwrap_or_default(), reason.at, name);
                } else {
                    self.tell(Level::Error, &reason, Some(name));
                }
                return;
            }
        };
        for fault in &read.faults {
            self.told(Level::Error, fault, name);
        }
        let mut last = read;
        if !last.faults.is_empty() {
            let guilty = self.guilty(&run, name, &last.faults);
            if !guilty.is_empty() {
                for unit in guilty {
                    let reason = why(&last.faults, &unit);
                    self.aside.entry(unit.clone()).or_insert(reason);
                    self.out.insert(unit);
                }
                let mut run = self.run();
                if let Ok(read) = self.read(&mut run, name) {
                    last = read;
                }
                self.keep(&mut run);
            }
        }
        for doubt in &last.doubts {
            self.told(Level::Warning, doubt, name);
        }
    }

    /// What was set aside while the templates were built.
    fn keep(&mut self, run: &mut Run<'s>) {
        for (unit, reason) in std::mem::take(&mut run.aside) {
            self.aside.entry(unit).or_insert(reason);
        }
    }

    /// The changes without which `name` is drawn, as `recover` finds them on a page; none when it
    /// is not drawn without any.
    fn guilty(&self, run: &Run<'s>, name: &str, faults: &[Fault]) -> Vec<Unit> {
        let changes = self.others(run, name);
        let works = |out: &[&Unit]| {
            let mut left = self.out.clone();
            left.extend(out.iter().map(|u| (*u).clone()));
            let mut run = Run::new(self.store, self.settings, None, left);
            self.read(&mut run, name).is_ok_and(|r| r.faults.is_empty())
        };
        // First the one whose change brings what fails, when it is known.
        let by = faults.first().and_then(|f| f.by.as_ref());
        let suspects: Vec<&Unit> = changes.iter().filter(|(o, _)| Some(o) == by).collect();
        if !suspects.is_empty() && works(&suspects) {
            return suspects.into_iter().cloned().collect();
        }
        let mut out: Vec<&Unit> = changes.iter().collect();
        if !works(&out) {
            return vec![];
        }
        // Without any it draws: each is put back in turn, and stays out when it fails with it.
        for unit in &changes {
            out.retain(|u| *u != unit);
            if !works(&out) {
                out.push(unit);
            }
        }
        out.into_iter().cloned().collect()
    }

    fn not_given(&mut self, target: &str, at: At, about: &str) {
        let of = owner_of(target);
        let what = match of.is_empty() {
            true => format!("no template {target}: a name is <owner>.<name>"),
            false => format!("{about}: not checked: the templates of {of} are not here"),
        };
        let (level, code) = match of.is_empty() {
            true => (Level::Error, Code::NoTemplate),
            false => (Level::Note, Code::NotGiven),
        };
        self.say(level, code, at, Some(about), what);
    }

    /// The verdict on what each owner changes.
    fn changes(&mut self) -> Vec<Change> {
        let store = self.store;
        let mut out: Vec<Change> = vec![];
        for change in &store.changes {
            let (owner, template) = (&change.owner, &change.template);
            let at = change.element.at_of("t-inherit");
            let file = &store.files[at.file].1;
            let count = change.element.elements().count();
            let same = |c: &&mut Change| c.owner == *owner && c.template == *template;
            if let Some(known) = out.iter_mut().find(same) {
                known.count += count;
                if !known.files.contains(file) {
                    known.files.push(file.clone());
                }
                continue;
            }
            let of = owner_of(template);
            let status = if !store.entries.contains_key(template) {
                if store.knows(of) {
                    let mut reason = store.no_template(template, at);
                    reason.message = format!("{owner} changes {template}: no such template");
                    self.tell(Level::Error, &reason, Some(template));
                    Status::SetAside
                } else {
                    self.not_given(template, at, template);
                    Status::Waiting
                }
            } else if !self.settings.may_change(owner, of) {
                let what = format!("{owner} may not change {template}: it has no right over {of}");
                self.say(Level::Error, Code::NoRight, at, Some(template), what);
                Status::SetAside
            } else if self.aside.contains_key(&(owner.clone(), template.clone())) {
                Status::SetAside
            } else {
                Status::Applies
            };
            out.push(Change {
                owner: owner.clone(),
                template: template.clone(),
                files: vec![file.clone()],
                count,
                status,
            });
        }
        out
    }

    fn conflicts(&mut self) -> Vec<Conflict> {
        let (store, settings) = (self.store, self.settings);
        let mut out = vec![];
        let aside = std::mem::take(&mut self.aside);
        for (unit, reason) in &aside {
            let conflict = conflicts::blame(store, settings, unit, reason);
            let mut reason = reason.clone();
            if let Some(conflict) = conflict {
                reason.message += &format!(", once {} has made its own changes", conflict.winner);
                reason.near = None;
                out.push(conflict);
            }
            // What is wrong in what it draws is told already.
            if !self.out.contains(unit) {
                self.tell(Level::Error, &reason, Some(&unit.1));
            }
        }
        let run = Run::new(store, settings, None, aside.into_keys().collect());
        for name in &store.names {
            let owners: Vec<String> = run
                .changers(name)
                .into_iter()
                .map(|(o, _)| o)
                .filter(|o| is_foreign(o, name))
                .collect();
            for (i, second) in owners.iter().enumerate() {
                for first in &owners[..i] {
                    let found = conflicts::between(store, settings, first, second, name);
                    if let Some(conflict) = found {
                        self.conflict(&conflict);
                        out.push(conflict);
                    }
                }
            }
        }
        out.sort_by_key(|c| c.kind);
        out
    }

    fn conflict(&mut self, conflict: &Conflict) {
        let Conflict {
            kind,
            template,
            winner,
            loser,
            expr,
        } = conflict;
        let on = expr.as_ref().map_or(String::new(), |e| format!(" ({e})"));
        let (level, by, what) = match kind {
            Kind::Undone => (
                Level::Warning,
                winner,
                format!("{winner} takes away what {loser} brings{on}"),
            ),
            Kind::SameTarget => (
                Level::Warning,
                winner,
                format!(
                    "{winner} and {loser} change the same thing{on}: {winner} has the last word"
                ),
            ),
            Kind::Needs => (
                Level::Note,
                loser,
                format!(
                    "{loser} changes what {winner} brings{on}: without {winner}, it is left out"
                ),
            ),
            Kind::Removed | Kind::Protected => return,
        };
        let changes = self.store.changes.iter();
        let mine = changes.filter(|c| c.owner == *by && c.template == *template);
        // The operation itself, when it is found again.
        let at = mine
            .clone()
            .flat_map(|c| c.element.all())
            .find(|op| op.tag == "xpath" && op.get("expr") == expr.as_deref())
            .map(|op| op.at_of("expr"))
            .or_else(|| mine.clone().next().map(|c| c.element.at_of("t-inherit")));
        if let Some(at) = at {
            let what = format!("{template}: {what}");
            self.say(level, Code::Conflict, at, Some(template), what);
        }
    }

    /// The roots that do not lead to what is protected.
    fn protected(&mut self) {
        let settings = self.settings;
        for (target, protection) in &settings.protections {
            for root in &protection.roots {
                let Some(entry) = self.store.entries.get(root) else {
                    continue;
                };
                let Ok((lost, unread)) = self.run().lacks(target, root) else {
                    continue;
                };
                if lost.is_empty() {
                    continue;
                }
                let tags = |list: &[String]| {
                    let list: Vec<String> = list.iter().map(|t| format!("<{t}>")).collect();
                    list.join(", ")
                };
                let mut what = format!("{root} does not always show {}", tags(&lost));
                let mut level = Level::Error;
                if !unread.is_empty() {
                    level = Level::Note;
                    what += &format!(", or the template of {} is not known", tags(&unread));
                }
                let at = entry.element.at_of("t-name");
                self.say(level, Code::Lacks, at, Some(root), what);
            }
        }
    }
}

/// Why `unit` is left out, among what does not hold.
fn why(faults: &[Fault], (owner, _): &Unit) -> Reason {
    let own = faults.iter().find(|f| f.by.as_ref() == Some(owner));
    let fault = own.unwrap_or(&faults[0]);
    Reason {
        code: fault.code,
        message: fault.message.clone(),
        at: fault.at,
        expr: None,
        near: fault.near.clone(),
    }
}
