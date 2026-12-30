//! A template as an editor holds it: read as a tree, changed in one place, and written back
//! with every other character as it was.

use std::ops::Range;

use serde::Serialize;

use super::store::is_attribute_name;
use super::tree::Lines;

/// A page or a document, as it is written.
///
/// ```
/// use viewkrafter::templates::Source;
///
/// let mut source = Source::page("<t t-name='shop.X'>\n  <p  class = 'a'>x</p> <!-- kept -->\n</t>").unwrap();
/// source.set_attribute(&[1], "class", Some("a b")).unwrap();
/// source.set_text(&[1, 0], "1 < 2").unwrap();
/// assert_eq!(source.xml(), "<t t-name='shop.X'>\n  <p  class = 'a b'>1 &lt; 2</p> <!-- kept -->\n</t>");
/// ```
#[derive(Debug, Clone)]
pub struct Source {
    xml: String,
    root: Spot,
    /// Whether it is read as a document is: the names HTML gives characters are known.
    document: bool,
}

/// What stands in a template, for an editor to show. The place of a piece is the list of the
/// indexes that lead to it from the root: `[]` is the root, `[1, 0]` the first child of its
/// second child.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Piece {
    Element {
        tag: String,
        attributes: Vec<Written>,
        children: Vec<Piece>,
        line: u32,
        column: u32,
    },
    Text {
        text: String,
    },
    Comment {
        text: String,
    },
    /// `<?…?>`, kept as it is.
    Instruction {
        text: String,
    },
}

/// An attribute, as it is written.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Written {
    pub name: String,
    pub value: String,
}

/// Why a source does not read, or a change of it is not made.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Unreadable {
    pub line: u32,
    pub column: u32,
    pub message: String,
}

impl std::fmt::Display for Unreadable {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}:{}: {}", self.line, self.column, self.message)
    }
}

impl std::error::Error for Unreadable {}

/// Where a piece is written.
#[derive(Debug, Clone)]
struct Spot {
    whole: Range<usize>,
    piece: Piece,
    /// Between its two tags; none in `<p/>`.
    inside: Option<Range<usize>>,
    /// Where another attribute goes.
    more: usize,
    attributes: Vec<Range<usize>>,
    children: Vec<Spot>,
}

fn escaped(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('\r', "&#13;")
}

fn wrong(message: impl Into<String>) -> Unreadable {
    Unreadable {
        line: 0,
        column: 0,
        message: message.into(),
    }
}

impl Source {
    /// Reads a template of pages.
    pub fn page(xml: &str) -> Result<Self, Unreadable> {
        Self::read(xml.to_string(), false)
    }

    /// Reads a document: `viewkrafter::documents`.
    #[cfg(feature = "documents")]
    pub fn document(xml: &str) -> Result<Self, Unreadable> {
        Self::read(xml.to_string(), true)
    }

    fn read(xml: String, document: bool) -> Result<Self, Unreadable> {
        let root = {
            #[cfg(feature = "documents")]
            let (read, lines) = match document {
                true => super::tree::prepared(&xml, 0),
                false => (xml.clone(), Lines::of(&xml, 0)),
            };
            #[cfg(not(feature = "documents"))]
            let (read, lines) = (xml.clone(), Lines::of(&xml, 0));
            // Whatever a template refuses, an editor refuses.
            super::tree::read_as(&read, &lines).map_err(|(at, message)| Unreadable {
                line: at.line,
                column: at.column,
                message,
            })?;
            let doc = roxmltree::Document::parse(&read).map_err(|e| wrong(e.to_string()))?;
            spot(doc.root_element(), &read, &lines)
        };
        Ok(Self {
            xml,
            root,
            document,
        })
    }

    /// The template, every character as it was written but where it was changed.
    pub fn xml(&self) -> &str {
        &self.xml
    }

    pub fn tree(&self) -> Piece {
        fn full(spot: &Spot) -> Piece {
            let mut piece = spot.piece.clone();
            if let Piece::Element { children, .. } = &mut piece {
                *children = spot.children.iter().map(full).collect();
            }
            piece
        }
        full(&self.root)
    }

    /// The piece at `place`, as it is written.
    pub fn written(&self, place: &[usize]) -> Result<&str, Unreadable> {
        Ok(&self.xml[self.at(place)?.whole.clone()])
    }

    /// Writes an attribute of the element at `place`; `None` takes it away.
    pub fn set_attribute(
        &mut self,
        place: &[usize],
        name: &str,
        value: Option<&str>,
    ) -> Result<(), Unreadable> {
        if !is_attribute_name(name) {
            return Err(wrong(format!("{name} is no name of an attribute")));
        }
        let spot = self.at(place)?;
        let Piece::Element { attributes, .. } = &spot.piece else {
            return Err(wrong("only an element has attributes"));
        };
        let known = attributes.iter().position(|a| a.name == name);
        let (range, with) = match (known, value) {
            (Some(i), Some(value)) if attributes[i].value == value => return Ok(()),
            (Some(i), Some(value)) => {
                let range = spot.attributes[i].clone();
                let written = &self.xml[range.clone()];
                let open = written.find(['"', '\'']).unwrap_or_default();
                let quote = &written[open..=open];
                let named = if quote == "\"" { "&quot;" } else { "&apos;" };
                let value = in_attribute(value).replace(quote, named);
                (range.start + open + 1..range.end - 1, value)
            }
            (Some(i), None) => {
                let range = spot.attributes[i].clone();
                let before = self.xml[..range.start].trim_end().len();
                (before..range.end, String::new())
            }
            (None, Some(value)) => {
                let value = in_attribute(value).replace('"', "&quot;");
                (spot.more..spot.more, format!(" {name}=\"{value}\""))
            }
            (None, None) => return Ok(()),
        };
        self.change(vec![(range, with)], &place[..place.len().saturating_sub(1)])
    }

    /// Writes the text at `place`.
    pub fn set_text(&mut self, place: &[usize], text: &str) -> Result<(), Unreadable> {
        let spot = self.at(place)?;
        match &spot.piece {
            Piece::Text { text: before } if before == text => return Ok(()),
            Piece::Text { .. } => {}
            _ => return Err(wrong("there is no text there")),
        }
        let change = (spot.whole.clone(), escaped(text));
        self.change(vec![change], parent(place)?)
    }

    /// Puts `xml`, written as it is, in the element at `into`, before its child `before` or, when
    /// it has no such child, at its end.
    pub fn insert(&mut self, into: &[usize], before: usize, xml: &str) -> Result<(), Unreadable> {
        let change = self.gap(into, before, xml)?;
        self.change(vec![change], into)
    }

    /// Puts `xml` in the place of the piece at `place`.
    pub fn replace(&mut self, place: &[usize], xml: &str) -> Result<(), Unreadable> {
        let change = (self.at(place)?.whole.clone(), xml.to_string());
        self.change(vec![change], parent(place)?)
    }

    pub fn remove(&mut self, place: &[usize]) -> Result<(), Unreadable> {
        self.replace(place, "")
    }

    /// Takes the piece at `from` to the element at `into`, before its child `before`. Both places
    /// are told as they are before the move.
    pub fn move_to(
        &mut self,
        from: &[usize],
        into: &[usize],
        before: usize,
    ) -> Result<(), Unreadable> {
        let above = parent(from)?;
        if into.starts_with(from) {
            return Err(wrong("a piece cannot be moved into itself"));
        }
        let taken = self.at(from)?.whole.clone();
        let put = self.gap(into, before, &self.xml[taken.clone()])?;
        let common = above.iter().zip(into).take_while(|(a, b)| a == b).count();
        self.change(vec![(taken, String::new()), put], &above[..common])
    }

    // ---- Within ----

    fn at(&self, place: &[usize]) -> Result<&Spot, Unreadable> {
        let mut here = &self.root;
        for i in place {
            here = here
                .children
                .get(*i)
                .ok_or_else(|| wrong(format!("there is nothing at {place:?}")))?;
        }
        Ok(here)
    }

    /// What to write so that `xml` stands in an element, before one of its children.
    fn gap(&self, into: &[usize], before: usize, xml: &str) -> Result<Edit, Unreadable> {
        let spot = self.at(into)?;
        let Piece::Element { tag, .. } = &spot.piece else {
            return Err(wrong("only an element holds others"));
        };
        Ok(match (&spot.inside, spot.children.get(before)) {
            (_, Some(next)) => (next.whole.start..next.whole.start, xml.to_string()),
            (Some(inside), None) => (inside.end..inside.end, xml.to_string()),
            (None, None) => {
                let start = &self.xml[..spot.whole.end - 2];
                let end = start.trim_end().len();
                (end..spot.whole.end, format!(">{xml}</{tag}>"))
            }
        })
    }

    /// Makes changes that touch nothing outside the element at `within`, or none of them.
    fn change(&mut self, mut edits: Vec<Edit>, within: &[usize]) -> Result<(), Unreadable> {
        edits.sort_by_key(|(range, _)| std::cmp::Reverse((range.start, range.end)));
        let mut xml = self.xml.clone();
        for (range, with) in &edits {
            xml.replace_range(range.clone(), with);
        }
        let before = self.at(within)?.whole.clone();
        let grown = xml.len() as isize - self.xml.len() as isize;
        let next = Self::read(xml, self.document)?;
        let after = &next.at(within)?.whole;
        // `</p><p>` reads, but closes what it stands in.
        if after.start != before.start || after.end as isize != before.end as isize + grown {
            return Err(wrong("what is written opens or closes more than it holds"));
        }
        *self = next;
        Ok(())
    }
}

type Edit = (Range<usize>, String);

fn parent(place: &[usize]) -> Result<&[usize], Unreadable> {
    match place.split_last() {
        Some((_, above)) => Ok(above),
        None => Err(wrong("the root stays where it is")),
    }
}

/// A value between quotes, whichever they are.
fn in_attribute(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('\n', "&#10;")
        .replace('\r', "&#13;")
        .replace('\t', "&#9;")
}

fn spot(node: roxmltree::Node, read: &str, lines: &Lines) -> Spot {
    let place = |range: Range<usize>| lines.offset(range.start)..lines.offset(range.end);
    let range = node.range();
    let name = |start: usize| {
        let rest = &read[start..];
        let end = rest.find(|c: char| c.is_whitespace() || matches!(c, '=' | '/' | '>'));
        rest[..end.unwrap_or(rest.len())].to_string()
    };
    let tag = name(range.start + 1);
    let last = node.attributes().map(|a| a.range().end).max();
    // The declarations of prefixes are no attributes for who reads XML: they are looked for.
    let open = range.start + 1 + tag.len();
    let more = tag_end(read, last.unwrap_or(open));
    let empty = read[more..].starts_with("/>");
    let mut attributes: Vec<(Range<usize>, Written)> = node
        .attributes()
        .map(|a| {
            let written = Written {
                name: name(a.range().start),
                value: a.value().to_string(),
            };
            (place(a.range()), written)
        })
        .collect();
    attributes.sort_by_key(|(range, _)| range.start);
    let inside = (!empty).then(|| {
        let close = read[range.clone()].rfind("</").unwrap_or_default();
        more + 1..range.start + close
    });
    let mut children = vec![];
    if let Some(inside) = &inside {
        let mut from = inside.start;
        let nodes: Vec<_> = node.children().filter(|n| !n.is_text()).collect();
        let texts: Vec<_> = node.children().filter(|n| n.is_text()).collect();
        // What stands between two pieces that are no text is one text, however it is written.
        let text = |from: usize, to: usize, children: &mut Vec<Spot>| {
            if from == to {
                return;
            }
            let held = texts
                .iter()
                .filter(|t| (from..to).contains(&t.range().start));
            let text = held.filter_map(|t| t.text()).collect();
            children.push(Spot::leaf(place(from..to), Piece::Text { text }));
        };
        for child in nodes {
            let range = child.range();
            text(from, range.start, &mut children);
            from = range.end;
            children.push(match child.node_type() {
                roxmltree::NodeType::Element => spot(child, read, lines),
                roxmltree::NodeType::Comment => {
                    let text = child.text().unwrap_or_default().to_string();
                    Spot::leaf(place(range), Piece::Comment { text })
                }
                _ => {
                    let text = read[range.clone()].to_string();
                    Spot::leaf(place(range), Piece::Instruction { text })
                }
            });
        }
        text(from, inside.end, &mut children);
    }
    let at = lines.at(range.start);
    let (attributes, written) = attributes.into_iter().unzip();
    Spot {
        whole: place(range),
        piece: Piece::Element {
            tag,
            attributes: written,
            children: vec![],
            line: at.line,
            column: at.column,
        },
        inside: inside.map(place),
        more: lines.offset(read[..more].trim_end().len()),
        attributes,
        children,
    }
}

impl Spot {
    fn leaf(whole: Range<usize>, piece: Piece) -> Self {
        Self {
            more: whole.end,
            whole,
            piece,
            inside: None,
            attributes: vec![],
            children: vec![],
        }
    }
}

/// Where the tag that is open at `at` ends: at its `>`, or at its `/>`.
fn tag_end(read: &str, at: usize) -> usize {
    let mut quote = None;
    for (i, c) in read[at..].char_indices() {
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => {}
            None if matches!(c, '"' | '\'') => quote = Some(c),
            None if c == '>' || read[at + i..].starts_with("/>") => return at + i,
            None => {}
        }
    }
    read.len()
}
