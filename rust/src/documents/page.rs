//! The printed page: what `<document page="…" orientation="…" margin="…">` asks for.

use serde::Serialize;

use crate::templates::tree::Element;

/// The sizes a document names, in millimetres.
const SIZES: [(&str, f64, f64); 6] = [
    ("A3", 297.0, 420.0),
    ("A4", 210.0, 297.0),
    ("A5", 148.0, 210.0),
    ("Letter", 215.9, 279.4),
    ("Legal", 215.9, 355.6),
    ("Tabloid", 279.4, 431.8),
];

/// The printed page: its size and its margins, as a style sheet reads them.
#[derive(Debug, Clone, PartialEq, Default, Serialize)]
pub struct Page {
    /// `A4`, `A4 landscape`, `210mm 99mm`.
    pub size: String,
    pub margin: Option<String>,
    /// What stands at the foot of every page, before its number (`t-foot`).
    pub foot: Option<String>,
}

/// `text` between quotes, as a style sheet inside a page reads it: nothing in it ends the quotes,
/// nor the `<style>` around them.
fn quoted(text: &str) -> String {
    let mut out = String::from("\"");
    for c in text.chars() {
        match c {
            '"' | '\\' | '<' | '>' | '&' => out.push_str(&format!("\\{:x} ", c as u32)),
            c if c.is_whitespace() => out.push(' '),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn millimetres(length: &str) -> Option<f64> {
    const UNITS: [(&str, f64); 5] = [
        ("mm", 1.0),
        ("cm", 10.0),
        ("in", 25.4),
        ("pt", 25.4 / 72.0),
        ("px", 25.4 / 96.0),
    ];
    let of = |(unit, mm): &(&str, f64)| {
        let n: f64 = length.trim().strip_suffix(unit)?.parse().ok()?;
        (0.0..=2000.0).contains(&n).then_some(n * mm)
    };
    UNITS.iter().find_map(of)
}

fn lengths(text: &str) -> Option<Vec<&str>> {
    let parts: Vec<&str> = text.split_whitespace().collect();
    parts
        .iter()
        .all(|p| millimetres(p).is_some())
        .then_some(parts)
}

impl Page {
    /// The page `root` asks for, or the attribute that does not read and why.
    pub(super) fn of(root: &Element) -> Result<Self, (&'static str, String)> {
        let said = |name: &str| root.get(name).map(str::trim).filter(|v| !v.is_empty());
        let page = root.get("page").unwrap_or("A4").trim();
        let known = SIZES.iter().find(|(n, ..)| n.eq_ignore_ascii_case(page));
        let wide = match said("orientation") {
            None | Some("portrait") => false,
            Some("landscape") => true,
            Some(other) => {
                let what = format!("orientation is portrait or landscape, not {other:?}");
                return Err(("orientation", what));
            }
        };
        let size = match (known, lengths(page).as_deref()) {
            (Some((name, ..)), _) if wide => format!("{name} landscape"),
            (Some((name, ..)), _) => name.to_string(),
            (None, Some([width, height])) if wide => format!("{height} {width}"),
            (None, Some([width, height])) => format!("{width} {height}"),
            _ => {
                let names = SIZES.map(|(n, ..)| n).join(", ");
                let what = format!(
                    "page is {names} or a width and a height (\"210mm 297mm\"), not {page:?}"
                );
                return Err(("page", what));
            }
        };
        let margin = match said("margin") {
            None => None,
            Some(margin) => match lengths(margin) {
                Some(parts) if parts.len() <= 4 => Some(parts.join(" ")),
                _ => {
                    let what = format!("margin is one to four lengths (\"15mm\"), not {margin:?}");
                    return Err(("margin", what));
                }
            },
        };
        Ok(Self {
            size,
            margin,
            foot: None,
        })
    }

    /// The rule of the page, for a style sheet.
    pub fn css(&self) -> String {
        let margin = self.margin.as_ref();
        let margin = margin.map_or(String::new(), |m| format!(" margin: {m};"));
        let foot = self.foot.as_ref().map_or(String::new(), |foot| {
            let look = "font: 8pt Helvetica, Arial, sans-serif; color: #5b6472;";
            format!(
                " @bottom-left {{ content: {}; width: 85%; {look} }} \
                 @bottom-right {{ content: counter(page) \" / \" counter(pages); {look} }}",
                quoted(foot)
            )
        });
        format!("@page {{ size: {};{margin}{foot} }}", self.size)
    }

    /// Its width and its height, for what makes a PDF of it, or shows it.
    pub fn millimetres(&self) -> (f64, f64) {
        let mut words = self.size.split(' ');
        let first = words.next().unwrap_or_default();
        let second = words.next();
        match SIZES.iter().find(|(n, ..)| *n == first) {
            Some((_, width, height)) if second.is_some() => (*height, *width),
            Some((_, width, height)) => (*width, *height),
            None => {
                let of = |length: Option<&str>| length.and_then(millimetres).unwrap_or_default();
                (of(Some(first)), of(second))
            }
        }
    }
}
