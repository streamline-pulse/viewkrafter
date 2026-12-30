//! What an expression gives on a document. The language is the one of the pages
//! ([`crate::templates`]); a document only reads: it assigns nothing, and calls nothing but the
//! functions of [`functions::NAMES`].

use serde_json::{Map, Number, Value as Json};

use super::functions;
use super::language::Language;
use super::pictures::Pictures;
use super::Halt;
use crate::templates::expressions::{self, Expr, Op};

/// The most an expression of a document may weigh, in bytes.
const HEAVIEST: usize = 4 * 1024;

/// Reads an expression a document may hold.
pub fn read(source: &str) -> Result<Expr, String> {
    let told = |why: String| format!("in {source:?}: {why}");
    if source.len() > HEAVIEST {
        return Err(format!("an expression is at most {HEAVIEST} bytes"));
    }
    if source.trim().is_empty() {
        return Err(told("it is empty".into()));
    }
    let read = expressions::read(source).map_err(told)?;
    let mut refused = None;
    walk(&read, &mut |e| {
        if refused.is_none() {
            refused = why_not(e);
        }
    });
    match refused {
        Some(why) => Err(told(why)),
        None => Ok(read),
    }
}

/// Why a document does not take what a page would.
fn why_not(expr: &Expr) -> Option<String> {
    Some(match expr {
        Expr::Assign(..) => "a document changes nothing: = is for pages".into(),
        Expr::Sequence(_) => "a document reads one value: ; and , are for pages".into(),
        Expr::Arrow(..) => "a document has no function of its own: => is for pages".into(),
        Expr::Call(callee, _, _) => match &**callee {
            Expr::Name(name) if functions::NAMES.contains(&&**name) => return None,
            Expr::Name(name) => format!(
                "{name} is not a function of documents: {}",
                functions::NAMES.join(", ")
            ),
            _ => "a document calls only the functions of the catalogue, by their name".into(),
        },
        _ => return None,
    })
}

/// Goes through an expression and all it holds; the name of a function is not one it reads.
pub fn walk<'e>(expr: &'e Expr, each: &mut dyn FnMut(&'e Expr)) {
    let mut left = vec![expr];
    while let Some(expr) = left.pop() {
        each(expr);
        match expr {
            Expr::Member(a, b, _) | Expr::Binary(_, a, b) | Expr::Assign(a, b) => {
                left.extend([&**b, &**a]);
            }
            Expr::Call(_, items, _)
            | Expr::List(items)
            | Expr::Filled(items)
            | Expr::Sequence(items) => left.extend(items.iter().rev()),
            Expr::Not(a) | Expr::Minus(a) | Expr::Plus(a) | Expr::TypeOf(a) | Expr::Arrow(_, a) => {
                left.push(a)
            }
            Expr::Cond(a, b, c) => left.extend([&**c, &**b, &**a]),
            Expr::Record(items) => left.extend(items.iter().rev().flat_map(|(k, v)| [v, k])),
            Expr::Text(_) | Expr::Number(_) | Expr::Bool(_) | Expr::Nothing | Expr::Name(_) => {}
        }
    }
}

/// The names an expression reads.
pub fn names(expr: &Expr) -> Vec<&str> {
    let mut out = vec![];
    walk(expr, &mut |e| {
        if let Expr::Name(name) = e {
            out.push(name.as_str());
        }
    });
    out
}

/// `buyer.address.city` as it is written, for messages.
fn path(expr: &Expr) -> String {
    let mut keys = vec![];
    let mut of = expr;
    while let Expr::Member(base, key, _) = of {
        keys.push(&**key);
        of = base;
    }
    let Expr::Name(name) = of else {
        return "a value".into();
    };
    let mut out = name.clone();
    for key in keys.into_iter().rev() {
        match key {
            Expr::Text(key) if expressions::is_name(key) => out.push_str(&format!(".{key}")),
            Expr::Text(key) => out.push_str(&format!("[{key:?}]")),
            Expr::Number(at) => out.push_str(&format!("[{at}]")),
            _ => out.push_str("[…]"),
        }
    }
    out
}

/// A value while a document is drawn.
#[derive(Debug, Clone, PartialEq)]
pub enum Val {
    Json(Json),
    /// HTML written as is: what `qr` and `html` give, and what a `t-set` holds.
    Markup(String),
    /// The address of a picture `image` gives.
    Image(String),
    /// What the data does not hold, as it is written.
    Absent(String),
}

impl Val {
    pub const NOTHING: Self = Self::Json(Json::Null);

    /// Nothing, `false`, `0`, an empty text, an empty list and an empty record do not hold.
    pub fn holds(&self) -> bool {
        match self {
            Self::Absent(_) => false,
            Self::Markup(m) | Self::Image(m) => !m.is_empty(),
            Self::Json(j) => holds(j),
        }
    }

    pub fn into_json(self) -> Json {
        match self {
            Self::Json(j) => j,
            Self::Markup(m) | Self::Image(m) => Json::String(m),
            Self::Absent(_) => Json::Null,
        }
    }

    fn is_nothing(&self) -> bool {
        matches!(self, Self::Absent(_) | Self::Json(Json::Null))
    }
}

pub fn holds(value: &Json) -> bool {
    match value {
        Json::Null => false,
        Json::Bool(b) => *b,
        Json::Number(n) => n.as_f64().is_some_and(|f| f != 0.0),
        Json::String(s) => !s.is_empty(),
        Json::Array(items) => !items.is_empty(),
        Json::Object(map) => !map.is_empty(),
    }
}

/// What a value reads as in a text.
pub fn text(value: &Json) -> String {
    match value {
        Json::String(s) => s.clone(),
        Json::Null => String::new(),
        other => other.to_string(),
    }
}

pub fn number(n: f64) -> Json {
    if n.fract() == 0.0 && n.abs() < 9.0e15 {
        Json::from(n as i64)
    } else {
        Number::from_f64(n).map_or(Json::Null, Json::Number)
    }
}

/// A number, or a text a person typed one in: `1 000,5`.
pub fn as_number(value: &Json) -> Option<f64> {
    match value {
        Json::Number(n) => n.as_f64(),
        Json::String(s) => {
            let typed = s.trim().replace(['\u{202f}', '\u{a0}', ' '], "");
            typed.replace(',', ".").parse().ok()
        }
        _ => None,
    }
}

/// Whether two values say the same; a number and a text that holds it do.
pub fn equal(a: &Json, b: &Json) -> bool {
    match (a, b) {
        (Json::Number(x), Json::Number(y)) => x.as_f64() == y.as_f64(),
        (Json::Number(_), Json::String(_)) | (Json::String(_), Json::Number(_)) => {
            as_number(a).is_some() && as_number(a) == as_number(b)
        }
        _ => a == b,
    }
}

/// Whether two values say the same and are of the same kind.
fn same(a: &Json, b: &Json) -> bool {
    std::mem::discriminant(a) == std::mem::discriminant(b) && equal(a, b)
}

/// The order of two numbers, or of two texts; texts that hold numbers compare as numbers.
fn order(a: &Json, b: &Json) -> Option<std::cmp::Ordering> {
    match (a, b) {
        (Json::String(x), Json::String(y)) => {
            let plain = |s: &str| s.trim().parse::<f64>().ok();
            match (plain(x), plain(y)) {
                (Some(p), Some(q)) => p.partial_cmp(&q),
                _ => Some(x.cmp(y)),
            }
        }
        (Json::Number(_), _) | (_, Json::Number(_)) => {
            as_number(a)?.partial_cmp(&as_number(b)?)
        }
        _ => None,
    }
}

/// `{ key, value }`: how `t-foreach` goes through a record.
pub fn entry(key: &str, value: &Json) -> Json {
    let mut map = Map::new();
    map.insert("key".into(), Json::String(key.to_string()));
    map.insert("value".into(), value.clone());
    Json::Object(map)
}

fn member<'v>(of: &'v Json, key: &Json) -> Option<&'v Json> {
    match (of, key) {
        (Json::Object(map), Json::String(k)) => map.get(k),
        (Json::Object(map), Json::Number(n)) => map.get(&n.to_string()),
        (Json::Array(items), Json::Number(n)) => items.get(n.as_u64()? as usize),
        (Json::Array(items), Json::String(k)) => items.get(k.parse::<usize>().ok()?),
        _ => None,
    }
}

/// What a text or a list says of itself: its `length`, and a letter of a text.
fn own_member(of: &Json, key: &Json) -> Option<Json> {
    match (of, key) {
        (Json::Array(items), Json::String(k)) if k == "length" => Some(items.len().into()),
        (Json::String(s), Json::String(k)) if k == "length" => {
            Some(s.encode_utf16().count().into())
        }
        (Json::String(s), Json::Number(n)) => {
            let unit = s.encode_utf16().nth(n.as_u64()? as usize)?;
            Some(String::from_utf16_lossy(&[unit]).into())
        }
        _ => None,
    }
}

enum Reached<'v> {
    Held(&'v Json),
    Made(Val),
}

/// The names in reach while a document is drawn: the data, then what the template sets.
pub struct Scope<'a> {
    pub data: &'a Json,
    pub locals: Vec<(String, Val)>,
    pub strict: bool,
    pub language: Language,
    /// The currency of an amount that names none.
    pub currency: String,
    pub now: time::OffsetDateTime,
    pub pictures: Pictures,
}

impl Scope<'_> {
    pub fn set(&mut self, name: &str, value: Val) {
        self.locals.push((name.to_string(), value));
    }

    pub fn local(&self, name: &str) -> Option<&Val> {
        let mut last = self.locals.iter().rev();
        last.find(|(n, _)| n == name).map(|(_, v)| v)
    }

    fn named(&self, name: &str) -> Reached<'_> {
        match self.local(name) {
            Some(Val::Json(j)) => Reached::Held(j),
            Some(other) => Reached::Made(other.clone()),
            None => match self.data.as_object().and_then(|map| map.get(name)) {
                Some(j) => Reached::Held(j),
                None => Reached::Made(Val::Absent(name.to_string())),
            },
        }
    }

    /// The value, or why the document stops: what is printed or counted must be there.
    pub fn present(&self, value: Val) -> Result<Val, Halt> {
        match value {
            Val::Absent(path) if self.strict => Err(Halt::missing(&path)),
            other => Ok(other),
        }
    }

    /// Follows names and members without copying what they pass.
    fn reach(&self, expr: &Expr) -> Result<Reached<'_>, Halt> {
        let mut steps = vec![];
        let mut of = expr;
        while let Expr::Member(base, key, _) = of {
            steps.push((of, &**key));
            of = base;
        }
        let mut here = match of {
            Expr::Name(name) => self.named(name),
            other => Reached::Made(self.eval(other)?),
        };
        for (whole, key) in steps.into_iter().rev() {
            let key = self.eval(key)?.into_json();
            let absent = || Reached::Made(Val::Absent(path(whole)));
            here = match here {
                Reached::Held(j) => match member(j, &key) {
                    Some(found) => Reached::Held(found),
                    None => own_member(j, &key)
                        .map_or_else(absent, |own| Reached::Made(Val::Json(own))),
                },
                Reached::Made(Val::Json(j)) => member(&j, &key)
                    .cloned()
                    .or_else(|| own_member(&j, &key))
                    .map_or_else(absent, |found| Reached::Made(Val::Json(found))),
                // What is told is the first thing that lacks.
                Reached::Made(Val::Absent(first)) => Reached::Made(Val::Absent(first)),
                Reached::Made(_) => absent(),
            };
        }
        Ok(here)
    }

    pub fn eval(&self, expr: &Expr) -> Result<Val, Halt> {
        let truth = |b: bool| Ok(Val::Json(Json::Bool(b)));
        match expr {
            Expr::Text(s) => Ok(Val::Json(Json::String(s.clone()))),
            Expr::Number(n) => Ok(Val::Json(number(*n))),
            Expr::Bool(b) => truth(*b),
            Expr::Nothing => Ok(Val::NOTHING),
            Expr::Name(_) | Expr::Member(..) => Ok(match self.reach(expr)? {
                Reached::Held(j) => Val::Json(j.clone()),
                Reached::Made(value) => value,
            }),
            Expr::Call(callee, args, _) => {
                let Expr::Name(name) = &**callee else {
                    return Err(why_not(expr).unwrap_or_default().into());
                };
                let args = args.iter().map(|a| self.eval(a));
                functions::call(name, args.collect::<Result<_, _>>()?, self)
            }
            Expr::Not(of) => truth(!self.eval(of)?.holds()),
            Expr::Minus(of) | Expr::Plus(of) => {
                let sign = if matches!(expr, Expr::Minus(_)) { -1.0 } else { 1.0 };
                let value = self.present(self.eval(of)?)?.into_json();
                Ok(as_number(&value).map_or(Val::NOTHING, |n| Val::Json(number(sign * n))))
            }
            Expr::TypeOf(of) => {
                let kind = match self.eval(of)? {
                    Val::Absent(_) => "undefined",
                    Val::Json(Json::Bool(_)) => "boolean",
                    Val::Json(Json::Number(_)) => "number",
                    Val::Json(Json::Null | Json::Array(_) | Json::Object(_)) => "object",
                    _ => "string",
                };
                Ok(Val::Json(kind.into()))
            }
            Expr::Cond(test, yes, no) => match self.eval(test)?.holds() {
                true => self.eval(yes),
                false => self.eval(no),
            },
            Expr::List(items) => {
                let items = items.iter().map(|i| self.eval(i).map(Val::into_json));
                Ok(Val::Json(Json::Array(items.collect::<Result<_, _>>()?)))
            }
            Expr::Record(items) => {
                let mut map = Map::new();
                for (key, value) in items {
                    let key = text(&self.eval(key)?.into_json());
                    map.insert(key, self.eval(value)?.into_json());
                }
                Ok(Val::Json(Json::Object(map)))
            }
            Expr::Filled(parts) => {
                let mut out = String::new();
                for part in parts {
                    out.push_str(&text(&self.present(self.eval(part)?)?.into_json()));
                }
                Ok(Val::Json(Json::String(out)))
            }
            Expr::Binary(..) => {
                // `a + b + c…` leans to the left as far as it is long.
                let mut steps = vec![];
                let mut first = expr;
                while let Expr::Binary(op, left, right) = first {
                    steps.push((*op, &**right));
                    first = left;
                }
                let mut value = self.eval(first)?;
                for (op, right) in steps.into_iter().rev() {
                    value = self.joined(op, value, right)?;
                }
                Ok(value)
            }
            Expr::Arrow(..) | Expr::Assign(..) | Expr::Sequence(_) => {
                Err(why_not(expr).unwrap_or_default().into())
            }
        }
    }

    fn joined(&self, op: Op, left: Val, right: &Expr) -> Result<Val, Halt> {
        match op {
            Op::Coalesce if !left.is_nothing() => return Ok(left),
            Op::Or if left.holds() => return Ok(left),
            Op::And if !left.holds() => return Ok(left),
            Op::Coalesce | Op::Or | Op::And => return self.eval(right),
            _ => {}
        }
        let right = self.eval(right)?;
        if !matches!(
            op,
            Op::Add | Op::Subtract | Op::Multiply | Op::Divide | Op::Remainder
        ) {
            // `age gt 18` is a question: what the data does not hold answers no, and stops nothing.
            let (a, b) = (left.into_json(), right.into_json());
            let holds = match op {
                Op::Equal => equal(&a, &b),
                Op::Different => !equal(&a, &b),
                Op::Same => same(&a, &b),
                Op::NotSame => !same(&a, &b),
                _ => order(&a, &b).is_some_and(|order| match op {
                    Op::Less => order.is_lt(),
                    Op::LessOrEqual => order.is_le(),
                    Op::More => order.is_gt(),
                    _ => order.is_ge(),
                }),
            };
            return Ok(Val::Json(Json::Bool(holds)));
        }
        let a = self.present(left)?.into_json();
        let b = self.present(right)?.into_json();
        if op == Op::Add && (a.is_string() || b.is_string()) {
            return Ok(Val::Json(Json::String(text(&a) + &text(&b))));
        }
        let (Some(a), Some(b)) = (as_number(&a), as_number(&b)) else {
            return Ok(Val::NOTHING);
        };
        Ok(match op {
            Op::Add => Val::Json(number(a + b)),
            Op::Subtract => Val::Json(number(a - b)),
            Op::Multiply => Val::Json(number(a * b)),
            _ if b == 0.0 => Val::NOTHING,
            Op::Divide => Val::Json(number(a / b)),
            _ => Val::Json(number(a % b)),
        })
    }
}
