//! A document drawn as HTML.

use std::collections::HashMap;
use std::rc::Rc;

use serde_json::Value as Json;

use super::language::Language;
use super::page::Page;
use super::pictures::Pictures;
use super::values::{self, entry, text, Scope, Val};
use super::{Drawn, Failure, Halt, Library, Options, Work};
use crate::templates::expressions::{refused_name, runs_code, Expr};
use crate::templates::tree::{At, Element, Node};

/// The most a page may weigh, in bytes.
pub(super) const HEAVIEST: usize = 32 * 1024 * 1024;
/// How deep templates may call each other.
pub(super) const CALLS: usize = 32;
const REPEATS: usize = 10_000;
/// How deep elements may stand in each other, those of the parts called included.
const DEEPEST: usize = 200;

const VOID: [&str; 13] = [
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track",
    "wbr",
];

pub fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            c => out.push(c),
        }
    }
    out
}

/// A name as HTML writes it: it has no prefixes.
pub(super) fn plain(name: &str) -> &str {
    name.rsplit(':').next().unwrap_or(name)
}

/// What a document may not write: where, and what.
pub(super) fn refusal(el: &Element) -> Option<(At, String)> {
    const TAGS: [&str; 7] = [
        "script", "object", "embed", "applet", "base", "frame", "frameset",
    ];
    let tag = plain(&el.tag).to_ascii_lowercase();
    if tag == "script" {
        return Some((el.at, "a document runs no script".into()));
    }
    let refused = |what: &str| format!("a document cannot write {what}");
    if TAGS.contains(&&*tag) {
        return Some((el.at, refused(&format!("<{tag}>"))));
    }
    el.attributes.iter().find_map(|a| {
        let given = ["t-att-", "t-attf-"]
            .iter()
            .find_map(|way| a.name.strip_prefix(way));
        if given.is_none() && a.name.starts_with("t-") {
            return None;
        }
        let set = plain(given.unwrap_or(&a.name)).to_ascii_lowercase();
        let what = if refused_name(&set) || set == "srcdoc" {
            a.name.as_str()
        } else if tag == "meta" && set == "http-equiv" {
            "<meta http-equiv>"
        } else if given.is_none() && runs_code(&a.value) {
            "a javascript: address"
        } else {
            return None;
        };
        Some((a.at, refused(what)))
    })
}

/// What `t-attf-…` holds: texts, and the expressions between `{{` and `}}`.
pub(super) fn format_parts(format: &str) -> Result<Vec<Expr>, String> {
    let mut out = vec![];
    let mut rest = format;
    while let Some(start) = rest.find("{{") {
        if start > 0 {
            out.push(Expr::Text(rest[..start].to_string()));
        }
        let end = rest[start..].find("}}").map(|end| start + end);
        let end = end.ok_or_else(|| format!("{{{{ is not closed in {format:?}"))?;
        out.push(values::read(rest[start + 2..end].trim())?);
        rest = &rest[end + 2..];
    }
    if !rest.is_empty() {
        out.push(Expr::Text(rest.to_string()));
    }
    Ok(out)
}

/// Whether `root` wants every value it prints to be there: it does, unless it says `false`.
pub(super) fn is_strict(root: &Element) -> Result<bool, String> {
    match root.get("strict").map(str::trim) {
        None | Some("" | "true") => Ok(true),
        Some("false") => Ok(false),
        Some(other) => Err(format!("strict is true or false, not {other:?}")),
    }
}

struct Draw<'w, 'l, 'a> {
    work: &'w mut Work<'l>,
    scope: Scope<'a>,
    out: String,
    calls: usize,
    depth: usize,
    /// The template being drawn, for messages.
    name: String,
    /// What was read already: a line of a table reads the same as the one before.
    read: HashMap<String, Rc<Expr>>,
    formats: HashMap<String, Rc<Vec<Expr>>>,
}

impl Draw<'_, '_, '_> {
    fn push(&mut self, s: &str) -> Result<(), Halt> {
        if self.out.len() + s.len() > HEAVIEST {
            return Err(format!("the page would weigh more than {HEAVIEST} bytes").into());
        }
        self.out.push_str(s);
        Ok(())
    }

    fn eval(&mut self, source: &str, at: At) -> Result<Val, Halt> {
        let read = match self.read.get(source) {
            Some(read) => read.clone(),
            None => {
                let read = Rc::new(values::read(source).map_err(|e| Halt::from(e).at(at))?);
                self.read.insert(source.to_string(), read.clone());
                read
            }
        };
        self.scope.eval(&read).map_err(|e| e.at(at))
    }

    /// The value of an attribute that holds an expression.
    fn given(&mut self, el: &Element, name: &str) -> Result<Option<Val>, Halt> {
        match el.attribute(name) {
            Some(a) => self.eval(&a.value, a.at).map(Some),
            None => Ok(None),
        }
    }

    fn shown(&self, value: Val, raw: bool) -> Result<String, Halt> {
        Ok(match self.scope.present(value)? {
            Val::Markup(m) => m,
            Val::Image(src) if raw => src,
            Val::Image(src) => format!("<img src=\"{}\" alt=\"\">", escape(&src)),
            Val::Json(j) if raw => text(&j).replace("</", "<\\/"),
            Val::Json(j) => escape(&text(&j)),
            Val::Absent(_) => String::new(),
        })
    }

    fn children(&mut self, el: &Element, raw: bool) -> Result<(), Halt> {
        let list = &el.children;
        let mut i = 0;
        while i < list.len() {
            match &list[i] {
                Node::Text(t) if raw => self.push(&t.replace("</", "<\\/"))?,
                Node::Text(t) => self.push(&escape(t))?,
                Node::Element(e) if e.get("t-if").is_some() && e.get("t-foreach").is_none() => {
                    i = self.branches(list, i, e, raw)?;
                }
                Node::Element(e) => {
                    if let Some(lone) = ["t-elif", "t-else"].iter().find_map(|n| e.attribute(n)) {
                        let why = "t-elif or t-else without a t-if before it";
                        return Err(Halt::from(why.to_string()).at(lone.at));
                    }
                    self.element(e, raw)?;
                }
                Node::Comment(_) | Node::Place => {}
            }
            i += 1;
        }
        Ok(())
    }

    /// Draws the one branch that holds, and gives the place of the last of them.
    fn branches(
        &mut self,
        list: &[Node],
        first: usize,
        el: &Element,
        raw: bool,
    ) -> Result<usize, Halt> {
        let mut last = first;
        let mut drawn = self
            .given(el, "t-if")?
            .is_some_and(|test| test.holds())
            .then_some(el);
        for (i, node) in list.iter().enumerate().skip(first + 1) {
            if node.is_blank() {
                continue;
            }
            let Some(next) = node.element() else { break };
            let otherwise = next.get("t-elif").is_none();
            if otherwise && next.get("t-else").is_none() {
                break;
            }
            last = i;
            if drawn.is_none() {
                let holds = match self.given(next, "t-elif")? {
                    Some(test) => test.holds(),
                    None => true,
                };
                drawn = holds.then_some(next);
            }
            if otherwise {
                break;
            }
        }
        if let Some(el) = drawn {
            self.element(el, raw)?;
        }
        Ok(last)
    }

    fn element(&mut self, el: &Element, raw: bool) -> Result<(), Halt> {
        self.depth += 1;
        let drawn = if self.depth > DEEPEST {
            Err(format!("elements nest deeper than {DEEPEST}").into())
        } else {
            self.repeated(el, raw)
        };
        self.depth -= 1;
        drawn.map_err(|halt| {
            halt.at(el.at)
                .under(&self.name, &format!("<{}>: ", plain(&el.tag)))
        })
    }

    fn repeated(&mut self, el: &Element, raw: bool) -> Result<(), Halt> {
        let Some(value) = self.given(el, "t-foreach")? else {
            return self.one(el, raw);
        };
        let items: Vec<Json> = match value {
            Val::Json(Json::Array(items)) => items,
            Val::Json(Json::Object(map)) => map.iter().map(|(k, v)| entry(k, v)).collect(),
            Val::Json(Json::Number(n)) => {
                let count = n.as_u64().unwrap_or(0) as usize;
                if count > REPEATS {
                    return Err(format!("t-foreach repeats at most {REPEATS} times").into());
                }
                (0..count).map(Json::from).collect()
            }
            _ => vec![],
        };
        let name = el.get("t-as").unwrap_or("item");
        let last = items.len();
        for (index, item) in items.into_iter().enumerate() {
            let mark = self.scope.locals.len();
            self.scope.set(name, Val::Json(item));
            let of = |suffix: &str| format!("{name}{suffix}");
            for (suffix, value) in [
                ("_index", Json::from(index)),
                ("_first", Json::Bool(index == 0)),
                ("_last", Json::Bool(index + 1 == last)),
            ] {
                self.scope.set(&of(suffix), Val::Json(value));
            }
            let test = self.given(el, "t-if");
            let drawn = test.and_then(|test| match test.is_none_or(|test| test.holds()) {
                true => self.one(el, raw),
                false => Ok(()),
            });
            self.scope.locals.truncate(mark);
            drawn?;
        }
        Ok(())
    }

    fn one(&mut self, el: &Element, raw: bool) -> Result<(), Halt> {
        if let Some(name) = el.get("t-set") {
            let value = match self.given(el, "t-value")? {
                Some(value) => value,
                None => Val::Markup(self.captured(el, raw)?),
            };
            self.scope.set(name, value);
            return Ok(());
        }
        if let Some(called) = el.attribute("t-call") {
            return self.called(el, &called.value, called.at, raw);
        }
        let tag = plain(&el.tag);
        if tag == "t" {
            return self.content(el, raw);
        }
        if let Some((at, why)) = refusal(el) {
            return Err(Halt::from(why).at(at));
        }
        self.push(&format!("<{tag}"))?;
        for (name, value) in self.attributes(el)? {
            match value {
                Some(value) => self.push(&format!(" {name}=\"{}\"", escape(&value)))?,
                None => self.push(&format!(" {name}"))?,
            }
        }
        self.push(">")?;
        if VOID.contains(&tag) {
            return Ok(());
        }
        self.content(el, raw || tag == "style")?;
        self.push(&format!("</{tag}>"))
    }

    fn called(&mut self, el: &Element, name: &str, at: At, raw: bool) -> Result<(), Halt> {
        if self.calls >= CALLS {
            return Err(format!("t-call goes deeper than {CALLS}").into());
        }
        self.calls += 1;
        let mark = self.scope.locals.len();
        let body = self.captured(el, raw)?;
        self.scope.set("0", Val::Markup(body));
        let part = self.work.template(name).map_err(|why| {
            let mut halt = Halt::from(why.message);
            halt.at = Some(why.at).filter(|at| at.line > 0);
            halt.at(at)
        })?;
        let before = std::mem::replace(&mut self.name, name.to_string());
        let drawn = self.children(&part, raw);
        self.name = before;
        self.scope.locals.truncate(mark);
        self.calls -= 1;
        drawn
    }

    /// The attributes an element is written with, by name; `None` for one that has no value.
    fn attributes(&mut self, el: &Element) -> Result<Vec<(String, Option<String>)>, Halt> {
        let mut given: Vec<_> = el.attributes.iter().collect();
        given.sort_by(|a, b| plain(&a.name).cmp(plain(&b.name)));
        let mut out: Vec<(String, Option<String>)> = vec![];
        // The names whose value is computed: what is written comes after some of them.
        let mut computed: Vec<&str> = vec![];
        for a in given {
            let (name, value) = if let Some(name) = a.name.strip_prefix("t-att-") {
                let value = self.eval(&a.value, a.at)?;
                let value = match self.scope.present(value).map_err(|e| e.at(a.at))? {
                    Val::Json(Json::Null | Json::Bool(false)) | Val::Absent(_) => None,
                    Val::Json(Json::Bool(true)) => Some(None),
                    value => Some(Some(text(&value.into_json()))),
                };
                (name, value)
            } else if let Some(name) = a.name.strip_prefix("t-attf-") {
                (name, Some(Some(self.filled(&a.value, a.at)?)))
            } else if a.name.starts_with("t-") {
                continue;
            } else {
                if !computed.contains(&plain(&a.name)) {
                    out.push((plain(&a.name).to_string(), Some(a.value.clone())));
                }
                continue;
            };
            let name = plain(name);
            computed.push(name);
            // A browser would run it when the page is opened: it is left out, as on a page.
            let value = value.filter(|v| !v.as_deref().is_some_and(runs_code));
            let Some(at) = out.iter().position(|(n, _)| n == name) else {
                out.extend(value.map(|value| (name.to_string(), value)));
                continue;
            };
            // `class` and `style` add to what is written, the others take its place.
            let between = match name {
                "class" => " ",
                "style" => ";",
                _ => {
                    match value {
                        Some(value) => out[at].1 = value,
                        None => drop(out.remove(at)),
                    }
                    continue;
                }
            };
            if let (Some(own), Some(Some(more))) = (&mut out[at].1, value) {
                if !own.is_empty() && !more.is_empty() {
                    own.push_str(between);
                }
                own.push_str(&more);
            }
        }
        Ok(out)
    }

    fn filled(&mut self, format: &str, at: At) -> Result<String, Halt> {
        let parts = match self.formats.get(format) {
            Some(parts) => parts.clone(),
            None => {
                let parts = Rc::new(format_parts(format).map_err(|e| Halt::from(e).at(at))?);
                self.formats.insert(format.to_string(), parts.clone());
                parts
            }
        };
        let mut out = String::new();
        for part in parts.iter() {
            let value = self.scope.eval(part).and_then(|v| self.scope.present(v));
            out.push_str(&text(&value.map_err(|e| e.at(at))?.into_json()));
        }
        Ok(out)
    }

    /// What is inside: the value of `t-esc` or `t-out`, else the children.
    fn content(&mut self, el: &Element, raw: bool) -> Result<(), Halt> {
        let escaped = el.attribute("t-esc");
        let Some(a) = escaped.or_else(|| el.attribute("t-out")) else {
            return self.children(el, raw);
        };
        // `t-out="0"` is what the tag that calls this part holds.
        let value = match a.value.trim() == "0" && escaped.is_none() {
            true => {
                let body = self.scope.local("0").cloned();
                body.unwrap_or(Val::Markup(String::new()))
            }
            false => self.eval(&a.value, a.at)?,
        };
        let value = match value {
            Val::Markup(m) if escaped.is_some() => Val::Json(Json::String(m)),
            value => value,
        };
        let shown = self.shown(value, raw).map_err(|e| e.at(a.at))?;
        self.push(&shown)
    }

    fn captured(&mut self, el: &Element, raw: bool) -> Result<String, Halt> {
        let before = std::mem::take(&mut self.out);
        let drawn = self.children(el, raw);
        let inside = std::mem::replace(&mut self.out, before);
        drawn.map(|()| inside)
    }

    /// What an attribute of the root says once the page is drawn: `t-filename`, `t-foot`.
    fn said(&mut self, root: &Element, name: &str) -> Result<Option<String>, Halt> {
        let Some(value) = self.given(root, name)? else {
            return Ok(None);
        };
        let value = self.scope.present(value);
        let value = value.map_err(|e| e.at(root.at_of(name)))?.into_json();
        Ok(Some(text(&value).trim().to_string()).filter(|said| !said.is_empty()))
    }
}

pub(super) fn draw(
    lib: &Library,
    name: &str,
    data: &Json,
    options: &Options,
) -> Result<Drawn, Failure> {
    let mut work = Work::new(lib);
    let root = work
        .template(name)
        .map_err(|why| lib.failure(name, Halt::from(why.message).at(why.at)))?;
    drawn(&mut work, name, &root, data, options).map_err(|halt| lib.failure(name, halt))
}

fn drawn(
    work: &mut Work,
    name: &str,
    root: &Element,
    data: &Json,
    options: &Options,
) -> Result<Drawn, Halt> {
    let of_root =
        |attribute: &str, why: String| Halt::from(why).at(root.at_of(attribute)).under(name, "");
    let mut page = Page::of(root).map_err(|(attribute, why)| of_root(attribute, why))?;
    let strict = match options.strict {
        Some(strict) => strict,
        None => is_strict(root).map_err(|why| of_root("strict", why))?,
    };
    let lang = root.get("lang").filter(|l| !l.trim().is_empty());
    let lang = lang.unwrap_or_else(|| options.locale.split('-').next().unwrap_or_default());
    let mut draw = Draw {
        work,
        scope: Scope {
            data,
            // The language of the document, for the templates that write in more than one.
            locals: match data.get("lang") {
                Some(_) => vec![],
                None => vec![("lang".into(), Val::Json(lang.into()))],
            },
            strict,
            language: options
                .language
                .clone()
                .unwrap_or_else(|| Language::of(&options.locale)),
            currency: options.currency.clone(),
            now: options.now,
            pictures: Pictures::new(options.chance),
        },
        out: String::new(),
        calls: 0,
        depth: 0,
        name: name.to_string(),
        read: HashMap::new(),
        formats: HashMap::new(),
    };
    let under = |halt: Halt| halt.under(name, "");
    draw.children(root, false).map_err(under)?;
    let filename = draw.said(root, "t-filename").map_err(under)?;
    page.foot = draw.said(root, "t-foot").map_err(under)?;
    let body = std::mem::take(&mut draw.out);
    let pictures = draw.scope.pictures;
    Ok(Drawn {
        html: whole(body, &page, lang, filename.as_deref().unwrap_or(name)),
        page,
        filename,
        set_aside: std::mem::take(&mut work.aside),
        used: std::mem::take(&mut work.used),
        pictures,
    })
}

/// Where a page opens `tag`: `<head>` is no `<header>`.
fn opened(page: &str, tag: &str) -> Option<usize> {
    let (lower, open) = (page.to_ascii_lowercase(), format!("<{tag}"));
    let mut found = lower.match_indices(&open);
    let whole = |at: usize| {
        let next = lower[at + open.len()..].chars().next();
        next.is_some_and(|c| c.is_ascii_whitespace() || matches!(c, '>' | '/'))
    };
    found.find_map(|(at, _)| whole(at).then_some(at))
}

/// The whole page around what a template draws, the rule of the page in its head.
fn whole(body: String, page: &Page, lang: &str, title: &str) -> String {
    let rule = format!("<style>{}</style>", page.css());
    if opened(&body, "html").is_none() {
        let (lang, title) = (escape(lang), escape(title));
        return format!(
            "<!DOCTYPE html><html lang=\"{lang}\"><head><meta charset=\"utf-8\"><title>{title}</title>{rule}</head><body>{body}</body></html>"
        );
    }
    let body = body.trim();
    let after = |tag: &str| {
        let at = opened(body, tag)?;
        Some(body[at..].find('>').map_or(at, |end| at + end + 1))
    };
    match after("head") {
        // The rule comes first in the head: a @page of the template wins.
        Some(at) => format!("<!DOCTYPE html>{}{rule}{}", &body[..at], &body[at..]),
        None => {
            let at = after("html").unwrap_or(0);
            format!(
                "<!DOCTYPE html>{}<head><meta charset=\"utf-8\">{rule}</head>{}",
                &body[..at],
                &body[at..]
            )
        }
    }
}
