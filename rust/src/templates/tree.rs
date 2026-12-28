//! A template as it is searched, changed and read: a tree that knows where each part was written.

use std::cell::Cell;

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

pub fn fresh() -> usize {
    thread_local!(static LAST: Cell<usize> = const { Cell::new(0) });
    LAST.with(|last| {
        last.set(last.get() + 1);
        last.get()
    })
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
    let doc = roxmltree::Document::parse(xml).map_err(|e| {
        let pos = e.pos();
        let at = At {
            file,
            line: pos.row,
            column: pos.col,
        };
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
    let lines = Lines::of(xml, file);
    element(doc.root_element(), xml, &lines, 0)
}

struct Lines<'x> {
    xml: &'x str,
    starts: Vec<usize>,
    file: usize,
}

impl<'x> Lines<'x> {
    fn of(xml: &'x str, file: usize) -> Self {
        let starts = std::iter::once(0)
            .chain(xml.match_indices('\n').map(|(i, _)| i + 1))
            .collect();
        Self { xml, starts, file }
    }

    fn at(&self, offset: usize) -> At {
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
