//! Documents written as templates: certificates, letters, receipts, invoices. The same language
//! as the pages ([`crate::templates`]), drawn on the server as one page of HTML.
//!
//! ```
//! use serde_json::json;
//! use viewkrafter::documents::{Library, Options};
//!
//! let mut library = Library::new();
//! library.add("shop", "shop/receipt.xml", r#"<document page="A5" t-filename="'Receipt ' + number">
//!   <h1>Receipt <t t-out="number"/></h1>
//!   <p t-if="paid" class="paid">Paid on <t t-out="date(paid, 'long')"/></p>
//! </document>"#);
//! library.add("gifts", "gifts/receipt.xml", r#"<t t-inherit="shop.receipt">
//!   <xpath expr="//p[@class='paid']" position="after"><p>Thank you.</p></xpath>
//! </t>"#);
//! assert!(library.check().findings.is_empty());
//!
//! let options = Options::default();
//! let receipt = library.draw("shop.receipt", &json!({ "number": "R-7", "paid": "2026-03-01" }), &options);
//! assert!(receipt.unwrap().html.contains("Paid on 1 March 2026</p><p>Thank you.</p>"));
//!
//! // What a document prints must be there: it is not made without it.
//! let failure = library.draw("shop.receipt", &json!({}), &options).unwrap_err();
//! assert_eq!(failure.missing.as_deref(), Some("number"));
//! ```
//!
//! What is left to the application: the PDF made from the page, stamps and signatures, what is
//! kept and for how long, who may do what, and the pictures ([`Drawn::pictures`]).

mod check;
mod draw;
mod functions;
mod language;
mod money;
mod page;
mod pictures;
mod values;

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::Arc;

use serde::Serialize;
use serde_json::Value as Json;

use crate::names::closest;
use crate::templates::store::{changed_by, owner_of, Reason};
use crate::templates::tree::{self, At, Element, Node};
use crate::templates::{Code, Finding, Level, Report};

pub use functions::{qr_svg, NAMES as FUNCTIONS};
pub use language::Language;
pub use page::Page;
pub use pictures::Pictures;

/// The most a template may weigh, in bytes.
pub const HEAVIEST_TEMPLATE: usize = 256 * 1024;

/// Whether `text` can be the name of a value: `S1$amount`, `line`, `montant_payé`.
pub fn is_name(text: &str) -> bool {
    crate::templates::expressions::is_name(text)
}

/// By owner, the owners whose templates it may change.
pub type Rights = BTreeMap<String, BTreeSet<String>>;

#[derive(Debug, Clone)]
struct Entry {
    /// The template, or the one that is changed.
    name: String,
    by: String,
    rank: u8,
    element: Arc<Element>,
    /// The template it is a copy of (`t-inherit-mode="primary"`).
    from: Option<String>,
}

/// What a file is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Kind {
    /// Templates, by the names they give themselves, if any.
    Templates(Vec<Option<String>>),
    /// Changes, by the templates they change.
    Changes(Vec<String>),
}

impl Kind {
    /// Reads `xml`, without drawing anything.
    pub fn of(xml: &str) -> Result<Self, Box<Finding>> {
        let mut alone = Library::new();
        let file = alone.file("", "");
        let given = alone.read(file, xml);
        let given = given.map_err(|why| alone.finding(Level::Error, &why, None))?;
        let changes: Vec<String> = given.iter().filter_map(changed).collect();
        match changes.len() {
            0 => {
                let names = given.iter().map(|el| said(el, "t-name"));
                Ok(Self::Templates(names.collect()))
            }
            n if n == given.len() => Ok(Self::Changes(changes)),
            _ => {
                let why = "a file holds templates, or changes of templates";
                let why = Reason::new(Code::BadFile, given[0].at, why.into());
                Err(alone.finding(Level::Error, &why, None).into())
            }
        }
    }
}

fn said(el: &Element, name: &str) -> Option<String> {
    el.get(name).filter(|v| !v.is_empty()).map(str::to_string)
}

/// The template `el` changes; none when it is a template.
fn changed(el: &Element) -> Option<String> {
    said(el, "t-inherit").filter(|_| el.get("t-inherit-mode") != Some("primary"))
}

/// The templates documents are drawn from, and the changes made to them.
#[derive(Debug, Clone, Default)]
pub struct Library {
    /// Whose file it is, and its name.
    files: Vec<(String, String)>,
    templates: Vec<Entry>,
    changes: Vec<Entry>,
    refused: Vec<Finding>,
    owners: BTreeSet<String>,
    rights: Option<Rights>,
}

impl Library {
    /// Where every owner may change the templates of the others.
    pub fn new() -> Self {
        Self::default()
    }

    /// Where an owner changes the templates of those it has a right over, and no other.
    pub fn with_rights(rights: Rights) -> Self {
        Self {
            rights: Some(rights),
            ..Self::default()
        }
    }

    /// Adds a file of `owner`: a template, a change (`t-inherit`), or several under `<templates>`.
    /// A template that gives no `t-name` is named after its file: `invoice.xml` of `shop` is
    /// `shop.invoice`. What does not hold is left out and told by [`Library::check`].
    pub fn add(&mut self, owner: &str, file: &str, xml: &str) {
        self.owner(owner);
        let index = self.file(owner, file);
        let given = match self.read(index, xml) {
            Ok(given) => given,
            Err(why) => return self.refuse(&why, None),
        };
        let alone = given.len() == 1;
        for element in given {
            let at = element.at;
            if let Some(target) = changed(&element) {
                let of = owner_of(&target);
                if self.may_change(owner, of) {
                    self.changes
                        .push(Entry::new(target, owner, 0, element, None));
                } else {
                    let why = format!("{owner} may not change {target}: it has no right over {of}");
                    let why = Reason::new(Code::NoRight, element.at_of("t-inherit"), why);
                    self.refuse(&why, Some(&target));
                }
                continue;
            }
            let stem = file.rsplit('/').next().unwrap_or(file);
            let stem = stem.strip_suffix(".xml").unwrap_or(stem);
            let after_file = alone.then(|| format!("{owner}.{stem}"));
            let Some(name) = said(&element, "t-name").or(after_file) else {
                let why = format!("{owner}: a template among others needs a t-name");
                self.refuse(&Reason::new(Code::BadName, at, why), None);
                continue;
            };
            if owner_of(&name) != owner {
                let why = format!("{owner} cannot name a template {name}: it is not its own");
                self.refuse(
                    &Reason::new(Code::BadName, element.at_of("t-name"), why),
                    None,
                );
                continue;
            }
            let from = said(&element, "t-inherit");
            self.templates
                .push(Entry::new(name, owner, 0, element, from));
        }
    }

    /// Adds the version of the template `name` that `by` keeps over what its owner gives: a whole
    /// template, or `<t t-inherit="name">` and its changes. Of two whole versions the higher
    /// `rank` is drawn; changes apply from the lowest rank to the highest. What an owner gives has
    /// the rank 0.
    pub fn add_version(
        &mut self,
        by: &str,
        rank: u8,
        name: &str,
        xml: &str,
    ) -> Result<(), Box<Finding>> {
        let file = self.file(by, name);
        let given = self.read(file, xml).and_then(|mut given| {
            let element = given.remove(0);
            match (given.is_empty(), changed(&element)) {
                (true, None) => Ok(element),
                (true, Some(target)) if target == name => Ok(element),
                _ => {
                    let why =
                        format!("a version of {name} changes {name} only (t-inherit=\"{name}\")");
                    let at = element.at_of("t-inherit");
                    Err(Reason::new(Code::BadChange, at, why))
                }
            }
        });
        let element = given.map_err(|why| self.finding(Level::Error, &why, Some(name)))?;
        let from = said(&element, "t-inherit").filter(|_| changed(&element).is_none());
        let list = match changed(&element) {
            Some(_) => &mut self.changes,
            None => &mut self.templates,
        };
        list.push(Entry::new(name.to_string(), by, rank, element, from));
        Ok(())
    }

    /// Says that `owner` is here, even when it gives no template: what is called or changed of it
    /// must then exist. Of an owner that is not here, [`Library::check`] only notes it.
    pub fn owner(&mut self, owner: &str) {
        self.owners.insert(owner.to_string());
    }

    /// The templates a document may be drawn from.
    pub fn names(&self) -> BTreeSet<&str> {
        self.templates.iter().map(|t| t.name.as_str()).collect()
    }

    pub fn has(&self, name: &str) -> bool {
        self.templates.iter().any(|t| t.name == name)
    }

    /// Who changes the template `name`, in the order the changes apply.
    pub fn changed_by(&self, name: &str) -> Vec<&str> {
        let mut out: Vec<&str> = vec![];
        for change in self.ordered(name) {
            if !out.contains(&&*change.by) {
                out.push(&change.by);
            }
        }
        out
    }

    /// Draws the template `name` with `data`.
    pub fn draw(&self, name: &str, data: &Json, options: &Options) -> Result<Drawn, Failure> {
        draw::draw(self, name, data, options)
    }

    /// The template `name` once every change is made, written as XML, and the changes left out.
    pub fn composed(&self, name: &str) -> Result<(String, Vec<Finding>), Failure> {
        let mut work = Work::new(self);
        let root = work.template(name).map_err(|why| self.failed(name, why))?;
        Ok((root.written(), work.aside))
    }

    /// The names the template `name` reads from its data, with those of the parts it calls. What
    /// it sets itself is left out, and the parts of owners that are not here.
    pub fn variables(&self, name: &str) -> Result<BTreeSet<String>, Failure> {
        self.reads(name).map(|reads| {
            let own = |n: &String| !reads.set.contains(n);
            reads.names.into_iter().filter(own).collect()
        })
    }

    /// The names the template `name` prints as pictures: those it gives to `image`.
    pub fn pictures(&self, name: &str) -> Result<BTreeSet<String>, Failure> {
        self.reads(name).map(|reads| reads.pictures)
    }

    fn reads(&self, name: &str) -> Result<check::Reads, Failure> {
        let mut out = check::Reads::default();
        check::reads(&mut Work::new(self), name, &mut out).map_err(|why| self.failed(name, why))?;
        Ok(out)
    }

    /// Reads every template before any data is given, and tells what does not hold with its file
    /// and its line: files that do not read, changes that no longer apply, expressions, parts
    /// called that do not exist. Without an error, every document can be drawn from the data it
    /// asks for. Each change applies on its own: there are no conflicts to tell.
    pub fn check(&self) -> Report {
        check::check(self)
    }

    // ---- Within ----

    fn may_change(&self, owner: &str, target: &str) -> bool {
        let rights = self.rights.as_ref();
        owner == target
            || rights.is_none_or(|r| r.get(owner).is_some_and(|over| over.contains(target)))
    }

    fn file(&mut self, by: &str, file: &str) -> usize {
        self.files.push((by.to_string(), file.to_string()));
        self.files.len() - 1
    }

    /// The templates and the changes a file holds.
    fn read(&self, file: usize, xml: &str) -> Result<Vec<Element>, Reason> {
        let start = At {
            file,
            line: 1,
            column: 1,
        };
        let bad = |at: At, why: String| Reason::new(Code::BadFile, at, why);
        if xml.len() > HEAVIEST_TEMPLATE {
            let why = format!("a template is at most {HEAVIEST_TEMPLATE} bytes");
            return Err(bad(start, why));
        }
        let root = tree::read_document(xml, file).map_err(|(at, why)| bad(at, why))?;
        let given: Vec<Element> = match root.tag == "templates" {
            false => vec![root],
            true => {
                let children = root.children.into_iter();
                let elements = children.filter_map(|n| match n {
                    Node::Element(el) => Some(el),
                    _ => None,
                });
                elements.collect()
            }
        };
        if given.is_empty() {
            return Err(bad(start, "the file holds no template".into()));
        }
        match given
            .iter()
            .find(|el| !["document", "t"].contains(&&*el.tag))
        {
            Some(el) => {
                let why = format!(
                    "a template is a <document> (or a <t> part), not <{}>",
                    el.tag
                );
                Err(bad(el.at, why))
            }
            None => Ok(given),
        }
    }

    fn refuse(&mut self, why: &Reason, template: Option<&str>) {
        let told = self.finding(Level::Error, why, template);
        self.refused.push(told);
    }

    fn finding(&self, level: Level, why: &Reason, template: Option<&str>) -> Finding {
        let nowhere = Default::default();
        let (owner, file) = self.files.get(why.at.file).unwrap_or(&nowhere).clone();
        Finding {
            level,
            code: why.code,
            file,
            line: why.at.line,
            column: why.at.column,
            owner,
            template: template.map(str::to_string),
            message: why.message.clone(),
            expr: why.expr.clone(),
            near: why.near.clone(),
        }
    }

    fn failure(&self, template: &str, halt: Halt) -> Failure {
        let at = halt.at.unwrap_or_default();
        let known = self.files.get(at.file).filter(|_| at.line > 0);
        Failure {
            template: template.to_string(),
            file: known.map(|(_, file)| file.clone()).unwrap_or_default(),
            line: at.line,
            column: at.column,
            missing: halt.missing,
            message: halt.message,
        }
    }

    fn failed(&self, template: &str, why: Reason) -> Failure {
        self.failure(template, Halt::from(why.message).at(why.at))
    }

    /// The whole version of `name` that is drawn: the last of the highest rank.
    fn base(&self, name: &str) -> Option<&Entry> {
        let versions = self.templates.iter().filter(|t| t.name == name);
        versions.max_by_key(|t| t.rank)
    }

    fn ordered(&self, name: &str) -> Vec<&Entry> {
        let mut out: Vec<&Entry> = self.changes.iter().filter(|c| c.name == name).collect();
        out.sort_by_key(|c| c.rank);
        out
    }

    fn no_template(&self, name: &str, at: At) -> Reason {
        let mut why = Reason::new(Code::NoTemplate, at, format!("no template {name}"));
        let of = owner_of(name);
        let own = self.names().into_iter().filter(|n| owner_of(n) == of);
        why.near = closest(name, own);
        why
    }
}

impl Entry {
    fn new(name: String, by: &str, rank: u8, element: Element, from: Option<String>) -> Self {
        Self {
            name,
            by: by.to_string(),
            rank,
            element: Arc::new(element),
            from,
        }
    }
}

/// How a document is written.
#[derive(Debug, Clone)]
pub struct Options {
    /// `en`, `fr`, `en-US`…: the language of the page, and how numbers and days are written.
    pub locale: String,
    /// How numbers and days are written in a language [`Language::of`] does not know.
    pub language: Option<Language>,
    /// `None`: as the template says, and it is strict unless it says `strict="false"`.
    pub strict: Option<bool>,
    /// The currency of an amount that names none; empty: each must name its own.
    pub currency: String,
    /// The moment the document is made, with the offset of the clocks it is read by.
    pub now: time::OffsetDateTime,
    /// A number nobody can guess, for the marks of the pictures; `None`: one is drawn by lot,
    /// which not every platform can do (WebAssembly has no source of it).
    pub chance: Option<u64>,
}

impl Options {
    /// A document made at `now`, in English.
    pub fn at(now: time::OffsetDateTime) -> Self {
        Self {
            locale: "en".into(),
            language: None,
            strict: None,
            currency: String::new(),
            now,
            chance: None,
        }
    }
}

impl Default for Options {
    fn default() -> Self {
        Self::at(time::OffsetDateTime::now_utc())
    }
}

/// A template, or a change, a document was drawn from: what to keep to draw it again.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Used {
    pub template: String,
    pub by: String,
    pub file: String,
    /// Whether it changes the template, or is the template.
    pub change: bool,
}

/// A document, once drawn.
#[derive(Debug, Clone, PartialEq)]
pub struct Drawn {
    /// The whole page, `<!DOCTYPE html>` first, the rule of the printed page in its head.
    pub html: String,
    pub page: Page,
    /// The name the template gives the document (`t-filename`), when it gives one.
    pub filename: Option<String>,
    /// The changes left out because they no longer apply.
    pub set_aside: Vec<Finding>,
    /// The templates and the changes it was drawn from, in the order they were met.
    pub used: Vec<Used>,
    /// The pictures the page waits for.
    pub pictures: Pictures,
}

impl Drawn {
    /// Puts in the page the pictures it waits for, in the order of [`Pictures::asked`], each as
    /// the address the page reads it at: `data:image/png;base64,…`.
    pub fn fill(&mut self, pictures: &[String]) -> Result<(), String> {
        self.html = self.pictures.put(&self.html, pictures, draw::HEAVIEST)?;
        self.pictures = Pictures::default();
        Ok(())
    }

    /// Writes `html` as it is at the start of the page: what the application must say on it.
    pub fn put_first(&mut self, html: &str) {
        let (start, _) = body(&self.html);
        self.html.insert_str(start, html);
    }

    /// Writes `html` as it is at the end of the page: a stamp, a mark across every page.
    pub fn put_last(&mut self, html: &str) {
        let (_, end) = body(&self.html);
        self.html.insert_str(end, html);
    }

    /// Adds rules to the page, after its own: `@page { size: 80mm 200mm; }`.
    pub fn add_style(&mut self, css: &str) {
        let at = self.html.find("</head>").unwrap_or(0);
        let css = css.replace("</", "<\\/");
        self.html.insert_str(at, &format!("<style>{css}</style>"));
    }
}

/// Where the body of a page starts and ends.
fn body(page: &str) -> (usize, usize) {
    let start = page
        .find("<body")
        .and_then(|at| page[at..].find('>').map(|end| at + end + 1))
        .unwrap_or(0);
    let end = page.rfind("</body>").filter(|end| *end >= start);
    (start, end.unwrap_or(page.len()))
}

/// One page that holds the bodies of `pages` one after the other, in the head of the first.
pub fn join(pages: &[impl AsRef<str>]) -> String {
    let Some((first, rest)) = pages.split_first() else {
        return String::new();
    };
    let first = first.as_ref();
    let (_, end) = body(first);
    let mut out = first[..end].to_string();
    for page in rest {
        let page = page.as_ref();
        let (start, end) = body(page);
        out.push_str(&page[start..end]);
    }
    out.push_str(&first[end..]);
    out
}

/// Why a document was not drawn.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Failure {
    pub template: String,
    /// Where the template says it, when that is known.
    pub file: String,
    pub line: u32,
    pub column: u32,
    /// What the data should have held, as the template writes it: `buyer.address`.
    pub missing: Option<String>,
    pub message: String,
}

impl std::fmt::Display for Failure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for Failure {}

/// What stops a drawing.
#[derive(Debug)]
struct Halt {
    message: String,
    missing: Option<String>,
    at: Option<At>,
}

impl From<String> for Halt {
    fn from(message: String) -> Self {
        Self {
            message,
            missing: None,
            at: None,
        }
    }
}

impl From<&str> for Halt {
    fn from(message: &str) -> Self {
        message.to_string().into()
    }
}

impl Halt {
    fn missing(path: &str) -> Self {
        let message =
            format!("{path} is not in the data (strict mode: a value printed must be there)");
        Self {
            missing: Some(path.to_string()),
            ..message.into()
        }
    }

    /// Where it happened, unless something closer is known.
    fn at(mut self, at: At) -> Self {
        self.at.get_or_insert(at);
        self
    }

    /// Names the template once, and what in it failed.
    fn under(mut self, template: &str, what: &str) -> Self {
        if !self.message.starts_with(&format!("{template}:")) {
            self.message = format!("{template}: {what}{}", self.message);
        }
        self
    }
}

/// The templates as their changes leave them, each made once.
struct Work<'l> {
    lib: &'l Library,
    made: HashMap<String, Arc<Element>>,
    making: Vec<String>,
    aside: Vec<Finding>,
    /// The changes left out: what they change, and where they are.
    left_out: BTreeSet<(String, At)>,
    used: Vec<Used>,
}

impl<'l> Work<'l> {
    fn new(lib: &'l Library) -> Self {
        Self {
            lib,
            made: HashMap::new(),
            making: vec![],
            aside: vec![],
            left_out: BTreeSet::new(),
            used: vec![],
        }
    }

    fn uses(&mut self, entry: &Entry, change: bool) {
        let file = &self.lib.files[entry.element.at.file].1;
        self.used.push(Used {
            template: entry.name.clone(),
            by: entry.by.clone(),
            file: file.clone(),
            change,
        });
    }

    /// The template `name` with the changes that apply to it. Each applies whole or is left out,
    /// and the others stay.
    fn template(&mut self, name: &str) -> Result<Arc<Element>, Reason> {
        if let Some(made) = self.made.get(name) {
            return Ok(made.clone());
        }
        let lib = self.lib;
        let base = lib
            .base(name)
            .ok_or_else(|| lib.no_template(name, At::default()))?;
        let mut element = base.element.clone();
        if let Some(from) = &base.from {
            let at = base.element.at_of("t-inherit");
            if self.making.iter().any(|n| n == name) {
                let why = format!("templates inherit in a loop through {name}");
                return Err(Reason::new(Code::BadTemplate, at, why));
            }
            self.making.push(name.to_string());
            let origin = self.template(from);
            self.making.pop();
            let origin = origin.map_err(|mut why| {
                if why.at == At::default() {
                    why.at = at;
                }
                why
            })?;
            element = self.apply(origin, name, base);
        }
        self.uses(base, false);
        for change in lib.ordered(name) {
            let before = self.aside.len();
            element = self.apply(element, name, change);
            if self.aside.len() == before {
                self.uses(change, true);
            }
        }
        self.made.insert(name.to_string(), element.clone());
        Ok(element)
    }

    fn apply(&mut self, to: Arc<Element>, name: &str, change: &Entry) -> Arc<Element> {
        let by = &change.by;
        let read = attributes_hold(by, name, &change.element);
        let made =
            read.and_then(|()| changed_by(by, name, &to, std::slice::from_ref(&change.element)));
        match made {
            Ok((element, _)) => Arc::new(element),
            Err(why) => {
                self.left_out.insert((name.to_string(), change.element.at));
                self.aside
                    .push(self.lib.finding(Level::Error, &why, Some(name)));
                to
            }
        }
    }
}

/// A change of attributes that says nothing is a mistake: on a page it does nothing.
fn attributes_hold(by: &str, name: &str, change: &Element) -> Result<(), Reason> {
    let operations = change.elements();
    let of_attributes = operations.filter(|op| op.get("position") == Some("attributes"));
    for given in of_attributes.flat_map(Element::elements) {
        let why = if given.tag != "attribute" {
            format!(
                "position=\"attributes\" holds <attribute>, not <{}>",
                given.tag
            )
        } else if said(given, "name").is_none() {
            "an <attribute> needs a name".into()
        } else {
            continue;
        };
        let why = format!("{by} changes {name}: {why}");
        return Err(Reason::new(Code::BadChange, given.at, why));
    }
    Ok(())
}
