//! A template as it is searched, changed and read: a tree that knows where each part was written.

use std::sync::atomic::{AtomicUsize, Ordering};

/// Deeper than any screen: a file made to exhaust the stack stops here.
const DEEPEST: usize = 200;

/// Where something is written.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default)]
pub struct At {
    pub file: usize,
    pub line: u32,
    pub column: u32,
}

#[derive(Debug, Clone)]
pub struct Attribute {
    /// As it is written, `xml:lang`.
    pub name: String,
    pub space: Option<String>,
    pub value: String,
    pub at: At,
}

#[derive(Debug, Clone)]
pub struct Element {
    /// Kept through every copy: what tells an element from the others of its tree.
    pub id: usize,
    pub tag: String,
    pub space: Option<String>,
    pub attributes: Vec<Attribute>,
    pub children: Vec<Node>,
    pub at: At,
}

#[derive(Debug, Clone)]
pub enum Node {
    Element(Element),
    Text(String),
    Comment(String),
    /// The place of what a change brings, while it is made.
    Place,
}

impl Node {
    pub fn element(&self) -> Option<&Element> {
        match self {
            Self::Element(el) => Some(el),
            _ => None,
        }
    }

    pub fn is_blank(&self) -> bool {
        match self {
            Self::Element(_) => false,
            Self::Text(text) => text.trim().is_empty(),
            Self::Comment(_) | Self::Place => true,
        }
    }
}

/// One count for every thread: what one of them read may be changed by another.
pub fn fresh() -> usize {
    static LAST: AtomicUsize = AtomicUsize::new(0);
    LAST.fetch_add(1, Ordering::Relaxed) + 1
}

impl Element {
    pub fn get(&self, name: &str) -> Option<&str> {
        self.attribute(name).map(|a| a.value.as_str())
    }

    pub fn attribute(&self, name: &str) -> Option<&Attribute> {
        self.attributes.iter().find(|a| a.name == name)
    }

    /// Where `name` is written, or the element when it is not.
    pub fn at_of(&self, name: &str) -> At {
        self.attribute(name).map_or(self.at, |a| a.at)
    }

    pub fn set(&mut self, name: &str, value: &str, at: At) {
        match self.attributes.iter_mut().find(|a| a.name == name) {
            Some(known) => {
                known.value = value.to_string();
                known.at = at;
            }
            None => self.attributes.push(Attribute {
                name: name.to_string(),
                space: None,
                value: value.to_string(),
                at,
            }),
        }
    }

    pub fn remove(&mut self, name: &str) {
        self.attributes.retain(|a| a.name != name);
    }

    pub fn without(&self, names: &[&str]) -> Self {
        let mut out = self.clone();
        out.attributes.retain(|a| !names.contains(&&*a.name));
        out
    }

    /// The element with its attributes, and nothing inside.
    pub fn bare(&self) -> Self {
        Self {
            id: fresh(),
            tag: self.tag.clone(),
            space: self.space.clone(),
            attributes: self.attributes.clone(),
            children: vec![],
            at: self.at,
        }
    }

    pub fn elements(&self) -> impl Iterator<Item = &Self> {
        self.children.iter().filter_map(Node::element)
    }

    /// The element and everything under it, in the order of the document.
    pub fn all(&self) -> Vec<&Self> {
        let mut out = vec![self];
        for child in self.elements() {
            out.extend(child.all());
        }
        out
    }

    pub fn text(&self) -> String {
        self.children
            .iter()
            .map(|c| match c {
                Node::Text(t) => t.clone(),
                Node::Element(e) => e.text(),
                _ => String::new(),
            })
            .collect()
    }

    pub fn find(&self, id: usize) -> Option<&Self> {
        if self.id == id {
            return Some(self);
        }
        self.elements().find_map(|e| e.find(id))
    }

    pub fn find_mut(&mut self, id: usize) -> Option<&mut Self> {
        if self.id == id {
            return Some(self);
        }
        self.children.iter_mut().find_map(|c| match c {
            Node::Element(e) => e.find_mut(id),
            _ => None,
        })
    }

    /// Elements are told by their name alone, as HTML tells them.
    #[cfg(feature = "documents")]
    fn forget_space(&mut self) {
        if !self.tag.contains(':') {
            self.space = None;
        }
        for child in &mut self.children {
            if let Node::Element(el) = child {
                el.forget_space();
            }
        }
    }

    /// Whether the place of a change lies inside.
    pub fn has_place(&self) -> bool {
        self.children.iter().any(|c| match c {
            Node::Place => true,
            Node::Element(e) => e.has_place(),
            _ => false,
        })
    }

    /// Takes out what is under this element and has this id.
    pub fn take(&mut self, id: usize) -> Option<Self> {
        let here = |c: &Node| c.element().is_some_and(|e| e.id == id);
        if let Some(i) = self.children.iter().position(here) {
            return match self.children.remove(i) {
                Node::Element(e) => Some(e),
                _ => None,
            };
        }
        self.children.iter_mut().find_map(|c| match c {
            Node::Element(e) => e.take(id),
            _ => None,
        })
    }

    /// Marks a place beside the element that has this id.
    pub fn mark_beside(&mut self, id: usize, after: bool) -> bool {
        let here = |c: &Node| c.element().is_some_and(|e| e.id == id);
        if let Some(i) = self.children.iter().position(here) {
            self.children.insert(i + usize::from(after), Node::Place);
            return true;
        }
        self.children.iter_mut().any(|c| match c {
            Node::Element(e) => e.mark_beside(id, after),
            _ => false,
        })
    }

    /// Puts `nodes` where the place is marked.
    pub fn fill(&mut self, nodes: &mut Vec<Node>) -> bool {
        if let Some(i) = self.children.iter().position(|c| matches!(c, Node::Place)) {
            self.children.splice(i..=i, nodes.drain(..));
            return true;
        }
        self.children.iter_mut().any(|c| match c {
            Node::Element(e) => e.fill(nodes),
            _ => false,
        })
    }

    /// Written as XML that reads the same: what the template holds, and nothing of how its changes
    /// came to it.
    #[cfg(feature = "documents")]
    pub fn written(&self) -> String {
        let mut out = String::new();
        self.write(&mut out, &self.prefixes());
        out
    }

    /// What each prefix used here stands for.
    #[cfg(feature = "documents")]
    fn prefixes(&self) -> std::collections::BTreeMap<String, String> {
        let mut out = std::collections::BTreeMap::new();
        for el in self.all() {
            let own = el.attributes.iter().map(|a| (&a.name, &a.space));
            for (name, space) in own.chain([(&el.tag, &el.space)]) {
                if let (Some((prefix, _)), Some(space)) = (name.split_once(':'), space) {
                    if prefix != "xml" {
                        out.insert(format!("xmlns:{prefix}"), space.clone());
                    }
                }
            }
        }
        out
    }

    #[cfg(feature = "documents")]
    fn write(&self, out: &mut String, spaces: &std::collections::BTreeMap<String, String>) {
        let text = |s: &str| {
            s.replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;")
                .replace('\r', "&#13;")
        };
        let value = |s: &str| {
            text(s)
                .replace('"', "&quot;")
                .replace('\n', "&#10;")
                .replace('\t', "&#9;")
        };
        let is_mark = |name: &str| {
            name.strip_prefix(super::reading::BY)
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('-'))
        };
        out.push('<');
        out.push_str(&self.tag);
        let own = self.attributes.iter().filter(|a| !is_mark(&a.name));
        let own = own.map(|a| (&a.name, &a.value));
        for (name, given) in spaces.iter().chain(own) {
            out.push_str(&format!(" {name}=\"{}\"", value(given)));
        }
        if self.children.is_empty() {
            out.push_str("/>");
            return;
        }
        out.push('>');
        for child in &self.children {
            match child {
                Node::Element(el) => el.write(out, &Default::default()),
                Node::Text(t) => out.push_str(&text(t)),
                Node::Comment(c) => out.push_str(&format!("<!--{c}-->")),
                Node::Place => {}
            }
        }
        out.push_str(&format!("</{}>", self.tag));
    }

    /// Written the one way every implementation writes it: attributes by name, no comment, no blank text.
    pub fn shown(&self) -> String {
        let escape = |s: &str| {
            s.replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('"', "&quot;")
        };
        let mut attributes: Vec<String> = self
            .attributes
            .iter()
            .map(|a| format!(" {}=\"{}\"", a.name, escape(&a.value)))
            .collect();
        attributes.sort();
        let inside: String = self
            .children
            .iter()
            .map(|c| match c {
                Node::Element(e) => e.shown(),
                Node::Text(t) => escape(t.trim()),
                _ => String::new(),
            })
            .collect();
        let tag = &self.tag;
        format!("<{tag}{}>{inside}</{tag}>", attributes.concat())
    }
}

/// Reads a file as a browser reads it, or says where it stops and why.
pub fn read(xml: &str, file: usize) -> Result<Element, (At, String)> {
    read_as(xml, &Lines::of(xml, file))
}

/// Reads `xml`, a file or what was made of it: `lines` tells where each part was written.
pub fn read_as(xml: &str, lines: &Lines) -> Result<Element, (At, String)> {
    let doc = roxmltree::Document::parse(xml).map_err(|e| {
        let pos = e.pos();
        let at = lines.at(offset(xml, pos.row, pos.col));
        let why = e.to_string();
        let why = match e {
            roxmltree::Error::DtdDetected => "a document type has no place in templates".into(),
            // The place is told on its own.
            _ => why
                .rfind(" at ")
                .map_or(why.clone(), |i| why[..i].to_string()),
        };
        (at, why)
    })?;
    element(doc.root_element(), xml, lines, 0)
}

/// Where a line and a column stand in a text.
fn offset(text: &str, line: u32, column: u32) -> usize {
    let before = text.split_inclusive('\n').take(line as usize - 1);
    let start: usize = before.map(str::len).sum();
    let mut letters = text[start..].char_indices().map(|(i, _)| i);
    start
        + letters
            .nth(column as usize - 1)
            .unwrap_or(text.len() - start)
}

pub struct Lines<'x> {
    /// The file as it is written.
    xml: &'x str,
    starts: Vec<usize>,
    file: usize,
    /// Where what is read stops standing where it was written: from there, and the place in the
    /// file, one after the other.
    shifts: Vec<(usize, usize)>,
}

impl<'x> Lines<'x> {
    pub fn of(xml: &'x str, file: usize) -> Self {
        let starts = std::iter::once(0)
            .chain(xml.match_indices('\n').map(|(i, _)| i + 1))
            .collect();
        Self {
            xml,
            starts,
            file,
            shifts: vec![],
        }
    }

    /// Where in the file stands what is read at `offset`.
    pub fn offset(&self, offset: usize) -> usize {
        let known = self.shifts.partition_point(|(read, _)| *read <= offset);
        match known.checked_sub(1).map(|i| self.shifts[i]) {
            Some((read, written)) => written + offset - read,
            None => offset,
        }
    }

    pub fn at(&self, offset: usize) -> At {
        let offset = self.offset(offset);
        let line = self.starts.partition_point(|s| *s <= offset);
        let before = &self.xml[self.starts[line - 1]..offset];
        At {
            file: self.file,
            line: line as u32,
            column: before.chars().count() as u32 + 1,
        }
    }
}

/// A name as it is written at `offset`, its prefix included.
fn written(xml: &str, offset: usize, lines: &Lines) -> Result<String, (At, String)> {
    let rest = &xml[offset..];
    let end = rest
        .find(|c: char| c.is_whitespace() || matches!(c, '=' | '/' | '>'))
        .unwrap_or(rest.len());
    let name = &rest[..end];
    // `roxmltree` lets these through; a browser does not.
    if name.split(':').any(str::is_empty) || name.matches(':').count() > 1 {
        return Err((lines.at(offset), format!("{name} is no name")));
    }
    Ok(name.to_string())
}

fn element(
    node: roxmltree::Node,
    xml: &str,
    lines: &Lines,
    depth: usize,
) -> Result<Element, (At, String)> {
    let start = node.range().start;
    let at = lines.at(start);
    if depth > DEEPEST {
        return Err((at, format!("elements nest deeper than {DEEPEST}")));
    }
    let tag = written(xml, start + 1, lines)?;
    // Nor is the name that closes it always compared letter for letter: `</:p>`.
    let whole = &xml[node.range()];
    if let Some(close) = whole.rfind("</").filter(|_| !whole.ends_with("/>")) {
        let closes = written(xml, start + close + 2, lines)?;
        if closes != tag {
            let why = format!("expected '{tag}' tag, not '{closes}'");
            return Err((lines.at(start + close), why));
        }
    }
    let mut out = Element {
        id: fresh(),
        tag,
        space: node.tag_name().namespace().map(str::to_string),
        attributes: node
            .attributes()
            .map(|a| {
                Ok(Attribute {
                    name: written(xml, a.range().start, lines)?,
                    space: a.namespace().map(str::to_string),
                    value: a.value().to_string(),
                    at: lines.at(a.range().start),
                })
            })
            .collect::<Result<_, _>>()?,
        children: vec![],
        at,
    };
    for child in node.children() {
        if child.is_element() {
            out.children
                .push(Node::Element(element(child, xml, lines, depth + 1)?));
        } else if let Some(text) = child.text() {
            out.children.push(if child.is_comment() {
                Node::Comment(text.to_string())
            } else {
                Node::Text(text.to_string())
            });
        }
    }
    Ok(out)
}

/// The names HTML gives characters, that XML knows only by number.
#[cfg(feature = "documents")]
const NAMED: [(&str, char); 114] = [
    ("nbsp", '\u{a0}'),
    ("ensp", '\u{2002}'),
    ("emsp", '\u{2003}'),
    ("thinsp", '\u{2009}'),
    ("narrownbsp", '\u{202f}'),
    ("trade", '\u{2122}'),
    ("euro", '\u{20ac}'),
    ("lsquo", '\u{2018}'),
    ("rsquo", '\u{2019}'),
    ("ldquo", '\u{201c}'),
    ("rdquo", '\u{201d}'),
    ("ndash", '\u{2013}'),
    ("mdash", '\u{2014}'),
    ("hellip", '\u{2026}'),
    ("bull", '\u{2022}'),
    ("oelig", '\u{153}'),
    ("OElig", '\u{152}'),
    ("lsaquo", '\u{2039}'),
    ("rsaquo", '\u{203a}'),
    ("iexcl", '\u{a1}'),
    ("cent", '\u{a2}'),
    ("pound", '\u{a3}'),
    ("curren", '\u{a4}'),
    ("yen", '\u{a5}'),
    ("brvbar", '\u{a6}'),
    ("sect", '\u{a7}'),
    ("uml", '\u{a8}'),
    ("copy", '\u{a9}'),
    ("ordf", '\u{aa}'),
    ("laquo", '\u{ab}'),
    ("not", '\u{ac}'),
    ("shy", '\u{ad}'),
    ("reg", '\u{ae}'),
    ("macr", '\u{af}'),
    ("deg", '\u{b0}'),
    ("plusmn", '\u{b1}'),
    ("sup2", '\u{b2}'),
    ("sup3", '\u{b3}'),
    ("acute", '\u{b4}'),
    ("micro", '\u{b5}'),
    ("para", '\u{b6}'),
    ("middot", '\u{b7}'),
    ("cedil", '\u{b8}'),
    ("sup1", '\u{b9}'),
    ("ordm", '\u{ba}'),
    ("raquo", '\u{bb}'),
    ("frac14", '\u{bc}'),
    ("frac12", '\u{bd}'),
    ("frac34", '\u{be}'),
    ("iquest", '\u{bf}'),
    ("Agrave", '\u{c0}'),
    ("Aacute", '\u{c1}'),
    ("Acirc", '\u{c2}'),
    ("Atilde", '\u{c3}'),
    ("Auml", '\u{c4}'),
    ("Aring", '\u{c5}'),
    ("AElig", '\u{c6}'),
    ("Ccedil", '\u{c7}'),
    ("Egrave", '\u{c8}'),
    ("Eacute", '\u{c9}'),
    ("Ecirc", '\u{ca}'),
    ("Euml", '\u{cb}'),
    ("Igrave", '\u{cc}'),
    ("Iacute", '\u{cd}'),
    ("Icirc", '\u{ce}'),
    ("Iuml", '\u{cf}'),
    ("ETH", '\u{d0}'),
    ("Ntilde", '\u{d1}'),
    ("Ograve", '\u{d2}'),
    ("Oacute", '\u{d3}'),
    ("Ocirc", '\u{d4}'),
    ("Otilde", '\u{d5}'),
    ("Ouml", '\u{d6}'),
    ("times", '\u{d7}'),
    ("Oslash", '\u{d8}'),
    ("Ugrave", '\u{d9}'),
    ("Uacute", '\u{da}'),
    ("Ucirc", '\u{db}'),
    ("Uuml", '\u{dc}'),
    ("Yacute", '\u{dd}'),
    ("THORN", '\u{de}'),
    ("szlig", '\u{df}'),
    ("agrave", '\u{e0}'),
    ("aacute", '\u{e1}'),
    ("acirc", '\u{e2}'),
    ("atilde", '\u{e3}'),
    ("auml", '\u{e4}'),
    ("aring", '\u{e5}'),
    ("aelig", '\u{e6}'),
    ("ccedil", '\u{e7}'),
    ("egrave", '\u{e8}'),
    ("eacute", '\u{e9}'),
    ("ecirc", '\u{ea}'),
    ("euml", '\u{eb}'),
    ("igrave", '\u{ec}'),
    ("iacute", '\u{ed}'),
    ("icirc", '\u{ee}'),
    ("iuml", '\u{ef}'),
    ("eth", '\u{f0}'),
    ("ntilde", '\u{f1}'),
    ("ograve", '\u{f2}'),
    ("oacute", '\u{f3}'),
    ("ocirc", '\u{f4}'),
    ("otilde", '\u{f5}'),
    ("ouml", '\u{f6}'),
    ("divide", '\u{f7}'),
    ("oslash", '\u{f8}'),
    ("ugrave", '\u{f9}'),
    ("uacute", '\u{fa}'),
    ("ucirc", '\u{fb}'),
    ("uuml", '\u{fc}'),
    ("yacute", '\u{fd}'),
    ("thorn", '\u{fe}'),
    ("yuml", '\u{ff}'),
];

/// What XML reads of `xml`, and where each part of it was written: the names HTML gives
/// characters are read, and a document type at the start is left out.
#[cfg(feature = "documents")]
pub fn prepared(xml: &str, file: usize) -> (String, Lines<'_>) {
    let mut lines = Lines::of(xml, file);
    let mut read = String::with_capacity(xml.len());
    let blank = ['\u{feff}', ' ', '\t', '\r', '\n'];
    let start = xml.len() - xml.trim_start_matches(blank).len();
    let mut from = start;
    let typed = xml[start..].get(..9);
    if typed.is_some_and(|t| t.eq_ignore_ascii_case("<!doctype")) {
        let end = xml[start..].find('>').map(|end| start + end + 1);
        let rest = &xml[end.unwrap_or(xml.len())..];
        from = xml.len() - rest.trim_start_matches(blank).len();
    }
    lines.shifts.push((0, from));
    for (at, _) in xml.match_indices('&') {
        let after = &xml[at + 1..];
        let end = after.find(|c: char| !c.is_ascii_alphanumeric());
        let end = end.filter(|end| at >= from && after[*end..].starts_with(';'));
        let named = end.and_then(|end| {
            let known = NAMED.iter().find(|(name, _)| *name == &after[..end]);
            known.map(|(_, c)| (*c, at + 1 + end + 1))
        });
        if let Some((c, next)) = named {
            read.push_str(&xml[from..at]);
            read.push(c);
            from = next;
            lines.shifts.push((read.len(), from));
        }
    }
    read.push_str(&xml[from..]);
    (read, lines)
}

/// Reads a document. People copy what they write from HTML: the names it gives characters are
/// read, a document type is left out, and what is drawn in SVG is found by its plain name.
#[cfg(feature = "documents")]
pub fn read_document(xml: &str, file: usize) -> Result<Element, (At, String)> {
    let (read, lines) = prepared(xml, file);
    let mut root = read_as(&read, &lines)?;
    root.forget_space();
    Ok(root)
}
