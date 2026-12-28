//! What an XPath 1.0 expression finds in a template, as a browser answers it: the whole language,
//! but variables, prefixes and the namespace axis, which templates do not have.

use std::cell::Cell;
use std::collections::BTreeSet;

use super::tree::{Element, Node};

/// Limits no real change meets; a browser has none.
const LONGEST: usize = 2000;
const DEEPEST: usize = 16;
/// How many nodes an expression may go through.
const PATIENCE: usize = 5_000_000;

/// The id of the first element of `root` that `expr` finds; an error when it does not read.
pub fn locate(root: &Element, expr: &str) -> Result<Option<usize>, String> {
    // The template stands alone under an element: an absolute path starts above its root.
    let path = match expr.starts_with('/') {
        true => format!(".{expr}"),
        false => expr.to_string(),
    };
    let expr = read(&path)?;
    let page = Page::of(root);
    let here = Here {
        node: ABOVE,
        position: 1,
        size: 1,
    };
    match page.value(&expr, here)? {
        Value::Nodes(found) => Ok(found.first().and_then(|n| match page.nodes[*n].kind {
            Kind::Element(el) => el.map(|e| e.id),
            _ => None,
        })),
        _ => Err("it finds no element by its nature".into()),
    }
}

// ---- Reading ----

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Number(f64),
    Text(String),
    Name(String),
    /// A name with `(` after it.
    Call(String),
    /// A name with `::` after it.
    Axis(String),
    /// Everything else, `and` and `div` too when they stand between two values.
    Sign(&'static str),
}

const SIGNS: [&str; 21] = [
    "::", "//", "..", "!=", "<=", ">=", "(", ")", "[", "]", "@", ",", "/", "|", "+", "-", "=", "<",
    ">", "*", ".",
];
const WORDS: [&str; 4] = ["and", "or", "mod", "div"];

fn is_space(c: char) -> bool {
    matches!(c, ' ' | '\t' | '\n' | '\r')
}

fn tokens(expr: &str) -> Result<Vec<Token>, String> {
    let mut out: Vec<Token> = vec![];
    let mut rest = expr;
    loop {
        rest = rest.trim_start_matches(is_space);
        let Some(c) = rest.chars().next() else {
            return Ok(out);
        };
        // After a value, `*` multiplies and a name is an operator.
        let between = match out.last() {
            None | Some(Token::Axis(_)) => false,
            Some(Token::Sign(s)) => matches!(*s, ")" | "]" | ".." | "." | "*name"),
            Some(_) => true,
        };
        let next = rest[c.len_utf8()..].chars().next();
        if matches!(c, '\'' | '"') {
            let inside = &rest[1..];
            let end = inside.find(c).ok_or("a text does not end")?;
            out.push(Token::Text(inside[..end].to_string()));
            rest = &inside[end + 1..];
        } else if c.is_ascii_digit() || (c == '.' && next.is_some_and(|n| n.is_ascii_digit())) {
            let mut dots = 0;
            let end = rest
                .find(|c: char| {
                    dots += usize::from(c == '.');
                    !(c.is_ascii_digit() || (c == '.' && dots == 1))
                })
                .unwrap_or(rest.len());
            let number = rest[..end].parse().map_err(|_| "a number does not read")?;
            out.push(Token::Number(number));
            rest = &rest[end..];
        } else if c.is_alphabetic() || c == '_' {
            let named = |c: char| {
                c.is_alphanumeric()
                    || matches!(c, '_' | '-' | '.' | '\u{b7}' | '\u{300}'..='\u{36f}')
            };
            let end = rest.find(|c| !named(c)).unwrap_or(rest.len());
            let name = &rest[..end];
            rest = &rest[end..];
            if between {
                let word = WORDS.iter().find(|w| **w == name);
                let word = word.ok_or_else(|| format!("unexpected {name}"))?;
                out.push(Token::Sign(word));
                continue;
            }
            let after = rest.trim_start_matches(is_space);
            out.push(if after.starts_with('(') {
                Token::Call(name.to_string())
            } else if after.starts_with("::") {
                Token::Axis(name.to_string())
            } else if after.starts_with(':') || c == ':' {
                return Err("templates have no prefix".into());
            } else {
                Token::Name(name.to_string())
            });
        } else {
            let sign = SIGNS.iter().find(|s| rest.starts_with(**s));
            let sign = sign.ok_or_else(|| match c {
                '$' => "templates have no variable".to_string(),
                _ => format!("unexpected {c}"),
            })?;
            rest = &rest[sign.len()..];
            // `*` is a name, or multiplies.
            out.push(Token::Sign(match *sign {
                "*" if !between => "*name",
                sign => sign,
            }));
        }
    }
}

#[derive(Debug, Clone)]
enum Expr {
    Number(f64),
    Text(String),
    Call(String, Vec<Expr>),
    Minus(Box<Expr>),
    Two(&'static str, Box<Expr>, Box<Expr>),
    /// `(…)[…]`
    Filter(Box<Expr>, Vec<Expr>),
    Path(Start, Vec<Step>),
}

#[derive(Debug, Clone)]
enum Start {
    Document,
    Here,
    From(Box<Expr>),
}

#[derive(Debug, Clone)]
struct Step {
    axis: Axis,
    test: Test,
    keep: Vec<Expr>,
}

#[derive(Debug, Clone)]
enum Test {
    Any,
    Name(String),
    Node,
    Text,
    Comment,
    Instruction,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Axis {
    Ancestor,
    AncestorOrSelf,
    Attribute,
    Child,
    Descendant,
    DescendantOrSelf,
    Following,
    FollowingSibling,
    Namespace,
    Parent,
    Preceding,
    PrecedingSibling,
    Itself,
}

fn axis(name: &str) -> Result<Axis, String> {
    Ok(match name {
        "ancestor" => Axis::Ancestor,
        "ancestor-or-self" => Axis::AncestorOrSelf,
        "attribute" => Axis::Attribute,
        "child" => Axis::Child,
        "descendant" => Axis::Descendant,
        "descendant-or-self" => Axis::DescendantOrSelf,
        "following" => Axis::Following,
        "following-sibling" => Axis::FollowingSibling,
        "namespace" => Axis::Namespace,
        "parent" => Axis::Parent,
        "preceding" => Axis::Preceding,
        "preceding-sibling" => Axis::PrecedingSibling,
        "self" => Axis::Itself,
        _ => return Err(format!("no axis {name}")),
    })
}

/// How many arguments a function takes.
fn takes(name: &str) -> Option<std::ops::RangeInclusive<usize>> {
    Some(match name {
        "last" | "position" | "true" | "false" => 0..=0,
        "local-name" | "namespace-uri" | "name" | "string" | "string-length"
        | "normalize-space" | "number" => 0..=1,
        "count" | "id" | "boolean" | "not" | "lang" | "sum" | "floor" | "ceiling" | "round" => {
            1..=1
        }
        "starts-with" | "contains" | "substring-before" | "substring-after" => 2..=2,
        "substring" => 2..=3,
        "translate" => 3..=3,
        "concat" => 2..=usize::MAX,
        _ => return None,
    })
}

fn read(expr: &str) -> Result<Expr, String> {
    if expr.len() > LONGEST {
        return Err("it is too long".into());
    }
    let mut reader = Reader {
        tokens: tokens(expr)?,
        at: 0,
        depth: 0,
    };
    if reader.tokens.is_empty() {
        return Err("it is empty".into());
    }
    let out = reader.two(0)?;
    match reader.tokens.get(reader.at) {
        None => Ok(out),
        Some(token) => Err(format!("unexpected {}", shown(token))),
    }
}

fn shown(token: &Token) -> String {
    match token {
        Token::Number(n) => n.to_string(),
        Token::Text(t) => format!("'{t}'"),
        Token::Name(n) => n.clone(),
        Token::Call(n) => format!("{n}("),
        Token::Axis(n) => format!("{n}::"),
        Token::Sign(s) => s.trim_end_matches("name").to_string(),
    }
}

struct Reader {
    tokens: Vec<Token>,
    at: usize,
    depth: usize,
}

/// From what binds least to what binds most.
const LEVELS: [&[&str]; 6] = [
    &["or"],
    &["and"],
    &["=", "!="],
    &["<=", ">=", "<", ">"],
    &["+", "-"],
    &["*", "div", "mod"],
];

impl Reader {
    fn sign(&self) -> &'static str {
        match self.tokens.get(self.at) {
            Some(Token::Sign(s)) => s,
            _ => "",
        }
    }

    fn eat(&mut self, sign: &str) -> bool {
        let found = self.sign() == sign;
        self.at += usize::from(found);
        found
    }

    fn need(&mut self, sign: &str) -> Result<(), String> {
        match self.eat(sign) {
            true => Ok(()),
            false => Err(self.unexpected(&format!(", {sign} is missing"))),
        }
    }

    fn unexpected(&self, and: &str) -> String {
        match self.tokens.get(self.at) {
            Some(token) => format!("unexpected {}{and}", shown(token)),
            None => format!("unexpected end{and}"),
        }
    }

    fn deeper<T>(
        &mut self,
        read: impl FnOnce(&mut Self) -> Result<T, String>,
    ) -> Result<T, String> {
        if self.depth == DEEPEST {
            return Err("it nests too deep".into());
        }
        self.depth += 1;
        let out = read(self);
        self.depth -= 1;
        out
    }

    fn two(&mut self, level: usize) -> Result<Expr, String> {
        let Some(signs) = LEVELS.get(level) else {
            return self.unary();
        };
        let mut left = self.two(level + 1)?;
        while signs.contains(&self.sign()) {
            let sign = self.sign();
            self.at += 1;
            left = Expr::Two(sign, Box::new(left), Box::new(self.two(level + 1)?));
        }
        Ok(left)
    }

    fn unary(&mut self) -> Result<Expr, String> {
        let mut minus = 0;
        while self.eat("-") {
            minus += 1;
        }
        let mut out = self.path()?;
        while self.eat("|") {
            out = Expr::Two("|", Box::new(out), Box::new(self.path()?));
        }
        // Twice is a number too.
        for _ in 0..if minus > 0 { 2 - minus % 2 } else { 0 } {
            out = Expr::Minus(Box::new(out));
        }
        Ok(out)
    }

    fn path(&mut self) -> Result<Expr, String> {
        const KINDS: [&str; 4] = ["node", "text", "comment", "processing-instruction"];
        let value = match self.tokens.get(self.at) {
            Some(Token::Number(n)) => Some(Expr::Number(*n)),
            Some(Token::Text(t)) => Some(Expr::Text(t.clone())),
            Some(Token::Call(name)) if !KINDS.contains(&&**name) => {
                let name = name.clone();
                self.at += 1;
                Some(self.call(name)?)
            }
            Some(Token::Sign("(")) => {
                self.at += 1;
                let inside = self.deeper(|r| r.two(0))?;
                if self.sign() != ")" {
                    return Err(self.unexpected(", ) is missing"));
                }
                Some(inside)
            }
            _ => None,
        };
        let Some(value) = value else {
            return self.steps();
        };
        // The number, the text or what closes the rest.
        self.at += 1;
        let keep = self.predicates()?;
        let value = match keep.is_empty() {
            true => value,
            false => Expr::Filter(Box::new(value), keep),
        };
        if !["/", "//"].contains(&self.sign()) {
            return Ok(value);
        }
        let mut steps = vec![];
        self.following(&mut steps)?;
        Ok(Expr::Path(Start::From(Box::new(value)), steps))
    }

    /// Reads a call but its last `)`.
    fn call(&mut self, name: String) -> Result<Expr, String> {
        self.need("(")?;
        let mut args = vec![];
        if self.sign() != ")" {
            loop {
                args.push(self.deeper(|r| r.two(0))?);
                if !self.eat(",") {
                    break;
                }
            }
        }
        if self.sign() != ")" {
            return Err(self.unexpected(", ) is missing"));
        }
        let takes = takes(&name).ok_or_else(|| format!("no function {name}"))?;
        if !takes.contains(&args.len()) {
            return Err(format!("{name} does not take {} arguments", args.len()));
        }
        Ok(Expr::Call(name, args))
    }

    fn predicates(&mut self) -> Result<Vec<Expr>, String> {
        let mut out = vec![];
        while self.eat("[") {
            out.push(self.deeper(|r| r.two(0))?);
            self.need("]")?;
        }
        Ok(out)
    }

    fn steps(&mut self) -> Result<Expr, String> {
        let mut steps = vec![];
        let start = match self.sign() {
            "/" => {
                self.at += 1;
                if !self.is_step() {
                    return Ok(Expr::Path(Start::Document, steps));
                }
                Start::Document
            }
            "//" => {
                self.at += 1;
                steps.push(EVERY);
                Start::Document
            }
            _ => Start::Here,
        };
        steps.push(self.step()?);
        self.following(&mut steps)?;
        Ok(Expr::Path(start, steps))
    }

    fn following(&mut self, steps: &mut Vec<Step>) -> Result<(), String> {
        loop {
            if self.eat("//") {
                steps.push(EVERY);
            } else if !self.eat("/") {
                return Ok(());
            }
            steps.push(self.step()?);
        }
    }

    fn is_step(&self) -> bool {
        match self.tokens.get(self.at) {
            Some(Token::Sign(s)) => ["@", ".", "..", "*name"].contains(s),
            Some(Token::Name(_) | Token::Axis(_) | Token::Call(_)) => true,
            _ => false,
        }
    }

    fn step(&mut self) -> Result<Step, String> {
        for (sign, axis) in [(".", Axis::Itself), ("..", Axis::Parent)] {
            if self.eat(sign) {
                let (test, keep) = (Test::Node, vec![]);
                return Ok(Step { axis, test, keep });
            }
        }
        let axis = match self.tokens.get(self.at) {
            Some(Token::Sign("@")) => {
                self.at += 1;
                Axis::Attribute
            }
            Some(Token::Axis(name)) => {
                let axis = axis(name)?;
                // The name and its `::`.
                self.at += 2;
                axis
            }
            _ => Axis::Child,
        };
        let test = match self.tokens.get(self.at).cloned() {
            Some(Token::Sign("*name")) => Test::Any,
            Some(Token::Name(name)) => Test::Name(name),
            Some(Token::Call(name)) => {
                self.at += 1;
                self.need("(")?;
                let test = match name.as_str() {
                    "node" => Test::Node,
                    "text" => Test::Text,
                    "comment" => Test::Comment,
                    "processing-instruction" => {
                        let named = matches!(self.tokens.get(self.at), Some(Token::Text(_)));
                        self.at += usize::from(named);
                        Test::Instruction
                    }
                    _ => return Err(format!("{name}() is no step")),
                };
                if self.sign() != ")" {
                    return Err(self.unexpected(", ) is missing"));
                }
                test
            }
            _ => return Err(self.unexpected(": a step is missing")),
        };
        self.at += 1;
        let keep = self.predicates()?;
        Ok(Step { axis, test, keep })
    }
}

/// `//` between two steps.
const EVERY: Step = Step {
    axis: Axis::DescendantOrSelf,
    test: Test::Node,
    keep: vec![],
};

// ---- Searching ----

/// Every node, in the order of the document: an element, its attributes, then what it holds.
struct Page<'e> {
    nodes: Vec<Item<'e>>,
    /// How many nodes may still be gone through.
    patience: Cell<usize>,
}

struct Item<'e> {
    kind: Kind<'e>,
    parent: Option<usize>,
    /// Just after the last node it holds.
    end: usize,
}

enum Kind<'e> {
    Document,
    /// `None` for the element the template stands under.
    Element(Option<&'e Element>),
    Attribute(&'e super::tree::Attribute),
    Text(&'e str),
    Comment(&'e str),
}

const DOCUMENT: usize = 0;
const ABOVE: usize = 1;

#[derive(Debug, Clone)]
enum Value {
    /// In the order of the document.
    Nodes(Vec<usize>),
    Number(f64),
    Text(String),
    Bool(bool),
}

#[derive(Clone, Copy)]
struct Here {
    node: usize,
    position: usize,
    size: usize,
}

/// The name without its prefix, when it has a namespace: without one it has no prefix either.
fn local<'n>(name: &'n str, space: &Option<String>) -> &'n str {
    match (space, name.split_once(':')) {
        (Some(_), Some((_, local))) => local,
        _ => name,
    }
}

impl<'e> Page<'e> {
    fn of(root: &'e Element) -> Self {
        let mut page = Self {
            nodes: vec![],
            patience: Cell::new(PATIENCE),
        };
        page.push(Kind::Document, None);
        page.push(Kind::Element(None), Some(DOCUMENT));
        page.element(root, ABOVE);
        let end = page.nodes.len();
        page.nodes[DOCUMENT].end = end;
        page.nodes[ABOVE].end = end;
        page
    }

    fn push(&mut self, kind: Kind<'e>, parent: Option<usize>) -> usize {
        let at = self.nodes.len();
        let end = at + 1;
        self.nodes.push(Item { kind, parent, end });
        at
    }

    fn element(&mut self, el: &'e Element, parent: usize) {
        let at = self.push(Kind::Element(Some(el)), Some(parent));
        for a in &el.attributes {
            self.push(Kind::Attribute(a), Some(at));
        }
        for child in &el.children {
            match child {
                Node::Element(e) => self.element(e, at),
                Node::Text(t) => {
                    self.push(Kind::Text(t), Some(at));
                }
                Node::Comment(c) => {
                    self.push(Kind::Comment(c), Some(at));
                }
                Node::Place => {}
            }
        }
        self.nodes[at].end = self.nodes.len();
    }

    fn is_attribute(&self, node: usize) -> bool {
        matches!(self.nodes[node].kind, Kind::Attribute(_))
    }

    /// The nodes from `from` to `to`, attributes left out.
    fn between(&self, from: usize, to: usize) -> impl DoubleEndedIterator<Item = usize> + '_ {
        (from..to).filter(|n| !self.is_attribute(*n))
    }

    fn ancestors(&self, node: usize) -> Vec<usize> {
        std::iter::successors(self.nodes[node].parent, |n| self.nodes[*n].parent).collect()
    }

    /// What an axis leads to, the closest first.
    fn along(&self, axis: Axis, node: usize) -> Vec<usize> {
        let item = &self.nodes[node];
        let inside = || self.between(node + 1, item.end);
        let siblings = || {
            let parent = item.parent.filter(|_| !self.is_attribute(node));
            parent.map_or(vec![], |p| self.along(Axis::Child, p))
        };
        match axis {
            Axis::Itself => vec![node],
            Axis::Parent => item.parent.into_iter().collect(),
            Axis::Ancestor => self.ancestors(node),
            Axis::AncestorOrSelf => [vec![node], self.ancestors(node)].concat(),
            Axis::Attribute => (node + 1..item.end)
                .take_while(|n| self.is_attribute(*n))
                .collect(),
            Axis::Child => inside()
                .filter(|n| self.nodes[*n].parent == Some(node))
                .collect(),
            Axis::Descendant => inside().collect(),
            Axis::DescendantOrSelf => std::iter::once(node).chain(inside()).collect(),
            Axis::Following => self.between(item.end, self.nodes.len()).collect(),
            Axis::Preceding => {
                let from = match self.is_attribute(node) {
                    true => item.parent.unwrap_or(node),
                    false => node,
                };
                let above = self.ancestors(from);
                let before = self.between(0, from).rev();
                before.filter(|n| !above.contains(n)).collect()
            }
            Axis::FollowingSibling => siblings().into_iter().filter(|n| *n > node).collect(),
            Axis::PrecedingSibling => {
                let before = siblings().into_iter().rev();
                before.filter(|n| *n < node).collect()
            }
            Axis::Namespace => vec![],
        }
    }

    fn passes(&self, node: usize, test: &Test) -> bool {
        match (test, &self.nodes[node].kind) {
            (Test::Node, _) => true,
            (Test::Any, Kind::Element(_) | Kind::Attribute(_)) => true,
            (Test::Name(name), Kind::Element(None)) => name == "vk-root",
            (Test::Name(name), Kind::Element(Some(e))) => e.space.is_none() && e.tag == *name,
            (Test::Name(name), Kind::Attribute(a)) => a.space.is_none() && a.name == *name,
            (Test::Text, Kind::Text(_)) | (Test::Comment, Kind::Comment(_)) => true,
            _ => false,
        }
    }

    fn step(&self, from: &[usize], step: &Step) -> Result<Vec<usize>, String> {
        let mut out = BTreeSet::new();
        for node in from {
            let mut found = self.along(step.axis, *node);
            self.went(found.len())?;
            found.retain(|n| self.passes(*n, &step.test));
            for keep in &step.keep {
                found = self.kept(found, keep)?;
            }
            out.extend(found);
        }
        Ok(out.into_iter().collect())
    }

    fn went(&self, through: usize) -> Result<(), String> {
        let left = self.patience.get().checked_sub(through + 1);
        self.patience.set(left.ok_or("it goes through too much")?);
        Ok(())
    }

    fn kept(&self, found: Vec<usize>, keep: &Expr) -> Result<Vec<usize>, String> {
        let size = found.len();
        let mut out = vec![];
        for (i, node) in found.into_iter().enumerate() {
            let position = i + 1;
            let here = Here {
                node,
                position,
                size,
            };
            self.went(1)?;
            let kept = match self.value(keep, here)? {
                Value::Number(n) => n == position as f64,
                other => is_true(&other),
            };
            if kept {
                out.push(node);
            }
        }
        Ok(out)
    }

    fn value(&self, expr: &Expr, here: Here) -> Result<Value, String> {
        Ok(match expr {
            Expr::Number(n) => Value::Number(*n),
            Expr::Text(t) => Value::Text(t.clone()),
            Expr::Minus(e) => Value::Number(-self.number(&self.value(e, here)?)),
            Expr::Two(sign, a, b) => self.two(sign, a, b, here)?,
            Expr::Call(name, args) => self.call(name, args, here)?,
            Expr::Filter(e, keep) => {
                let mut found = nodes(self.value(e, here)?)?;
                for keep in keep {
                    found = self.kept(found, keep)?;
                }
                Value::Nodes(found)
            }
            Expr::Path(start, steps) => {
                let mut found = match start {
                    Start::Document => vec![DOCUMENT],
                    Start::Here => vec![here.node],
                    Start::From(e) => nodes(self.value(e, here)?)?,
                };
                for step in steps {
                    found = self.step(&found, step)?;
                }
                Value::Nodes(found)
            }
        })
    }

    fn two(&self, sign: &str, a: &Expr, b: &Expr, here: Here) -> Result<Value, String> {
        let a = self.value(a, here)?;
        // The other side is not looked at when the first one is enough.
        match sign {
            "or" if is_true(&a) => return Ok(Value::Bool(true)),
            "and" if !is_true(&a) => return Ok(Value::Bool(false)),
            _ => {}
        }
        let b = self.value(b, here)?;
        let count = |of: fn(f64, f64) -> f64| Value::Number(of(self.number(&a), self.number(&b)));
        Ok(match sign {
            "or" | "and" => Value::Bool(is_true(&b)),
            "|" => {
                let mut all = nodes(a)?;
                all.extend(nodes(b)?);
                all.sort_unstable();
                all.dedup();
                Value::Nodes(all)
            }
            "+" => count(|a, b| a + b),
            "-" => count(|a, b| a - b),
            "*" => count(|a, b| a * b),
            "div" => count(|a, b| a / b),
            "mod" => count(|a, b| a % b),
            _ => Value::Bool(self.compare(sign, &a, &b)?),
        })
    }

    /// A set of nodes compares when one of them does.
    fn compare(&self, sign: &str, a: &Value, b: &Value) -> Result<bool, String> {
        let each = |set: &[usize]| -> Vec<Value> {
            set.iter().map(|n| Value::Text(self.text_of(*n))).collect()
        };
        Ok(match (a, b) {
            (Value::Nodes(_), Value::Bool(b)) => {
                holds(sign, &Value::Bool(is_true(a)), &Value::Bool(*b))
            }
            (Value::Bool(a), Value::Nodes(_)) => {
                holds(sign, &Value::Bool(*a), &Value::Bool(is_true(b)))
            }
            (Value::Nodes(x), Value::Nodes(y)) => {
                self.went(x.len() * y.len())?;
                let y = each(y);
                each(x).iter().any(|a| y.iter().any(|b| holds(sign, a, b)))
            }
            (Value::Nodes(x), _) => each(x).iter().any(|a| holds(sign, a, b)),
            (_, Value::Nodes(y)) => each(y).iter().any(|b| holds(sign, a, b)),
            _ => holds(sign, a, b),
        })
    }

    fn text_of(&self, node: usize) -> String {
        let item = &self.nodes[node];
        match item.kind {
            Kind::Attribute(a) => a.value.clone(),
            Kind::Text(t) | Kind::Comment(t) => t.to_string(),
            Kind::Document | Kind::Element(_) => {
                let inside = self.nodes[node..item.end].iter();
                inside
                    .filter_map(|n| match n.kind {
                        Kind::Text(t) => Some(t),
                        _ => None,
                    })
                    .collect()
            }
        }
    }

    fn text(&self, value: &Value) -> String {
        match value {
            Value::Nodes(found) => found.first().map_or(String::new(), |n| self.text_of(*n)),
            other => text(other),
        }
    }

    fn number(&self, value: &Value) -> f64 {
        match value {
            Value::Nodes(_) => number(&Value::Text(self.text(value))),
            other => number(other),
        }
    }

    fn call(&self, name: &str, args: &[Expr], here: Here) -> Result<Value, String> {
        let args: Vec<Value> = args
            .iter()
            .map(|a| self.value(a, here))
            .collect::<Result<_, _>>()?;
        // Without an argument, these read the node they are at.
        let itself = Value::Nodes(vec![here.node]);
        let first = args.first().unwrap_or(&itself);
        let word = |i: usize| self.text(&args[i]);
        Ok(match name {
            "last" => Value::Number(here.size as f64),
            "position" => Value::Number(here.position as f64),
            "true" => Value::Bool(true),
            "false" => Value::Bool(false),
            "boolean" => Value::Bool(is_true(first)),
            "not" => Value::Bool(!is_true(first)),
            "count" => Value::Number(nodes(first.clone())?.len() as f64),
            "sum" => {
                let each = nodes(first.clone())?.into_iter();
                Value::Number(each.map(|n| self.number(&Value::Nodes(vec![n]))).sum())
            }
            "id" => Value::Nodes(self.by_id(first)),
            "local-name" | "namespace-uri" | "name" => {
                let node = nodes(first.clone())?.first().copied();
                Value::Text(node.map_or(String::new(), |n| self.named(name, n)))
            }
            "string" => Value::Text(self.text(first)),
            "string-length" => Value::Number(self.text(first).encode_utf16().count() as f64),
            "normalize-space" => {
                let text = self.text(first);
                let words: Vec<&str> = text.split(is_space).filter(|w| !w.is_empty()).collect();
                Value::Text(words.join(" "))
            }
            "number" => Value::Number(self.number(first)),
            "floor" => Value::Number(self.number(first).floor()),
            "ceiling" => Value::Number(self.number(first).ceil()),
            "round" => Value::Number(round(self.number(first))),
            "concat" => Value::Text(args.iter().map(|a| self.text(a)).collect()),
            "starts-with" => Value::Bool(word(0).starts_with(&word(1))),
            "contains" => Value::Bool(word(0).contains(&word(1))),
            "substring-before" => {
                let (text, end) = (word(0), word(1));
                Value::Text(
                    text.split_once(&end)
                        .map_or("", |(before, _)| before)
                        .into(),
                )
            }
            "substring-after" => {
                let (text, end) = (word(0), word(1));
                Value::Text(text.split_once(&end).map_or("", |(_, after)| after).into())
            }
            "substring" => {
                let from = round(self.number(&args[1]));
                let to = args.get(2).map(|n| from + round(self.number(n)));
                let within = |at: f64| at >= from && to.is_none_or(|to| at < to);
                let units = word(0).encode_utf16().collect::<Vec<_>>().into_iter();
                let kept: Vec<u16> = units
                    .enumerate()
                    .filter(|(i, _)| within((i + 1) as f64))
                    .map(|(_, unit)| unit)
                    .collect();
                Value::Text(String::from_utf16_lossy(&kept))
            }
            "translate" => {
                let (from, to) = (word(1), word(2));
                let to: Vec<char> = to.chars().collect();
                let change = |c: char| match from.chars().position(|f| f == c) {
                    Some(i) => to.get(i).copied(),
                    None => Some(c),
                };
                Value::Text(word(0).chars().filter_map(change).collect())
            }
            "lang" => Value::Bool(self.speaks(here.node, &word(0).to_lowercase())),
            _ => return Err(format!("no function {name}")),
        })
    }

    /// The first element of each `id`.
    fn by_id(&self, wanted: &Value) -> Vec<usize> {
        let wanted = match wanted {
            Value::Nodes(found) => {
                let each: Vec<String> = found.iter().map(|n| self.text_of(*n)).collect();
                each.join(" ")
            }
            other => text(other),
        };
        let has = |n: &usize, id: &str| match self.nodes[*n].kind {
            Kind::Element(Some(el)) => el.get("id") == Some(id),
            _ => false,
        };
        let ids = wanted.split(is_space).filter(|id| !id.is_empty());
        let found: BTreeSet<usize> = ids
            .filter_map(|id| (0..self.nodes.len()).find(|n| has(n, id)))
            .collect();
        found.into_iter().collect()
    }

    fn named(&self, what: &str, node: usize) -> String {
        let (name, space) = match self.nodes[node].kind {
            Kind::Element(None) => ("vk-root", &None),
            Kind::Element(Some(e)) => (e.tag.as_str(), &e.space),
            Kind::Attribute(a) => (a.name.as_str(), &a.space),
            _ => return String::new(),
        };
        match what {
            "name" => name.to_string(),
            "local-name" => local(name, space).to_string(),
            _ => space.clone().unwrap_or_default(),
        }
    }

    /// Whether the `xml:lang` of the node, or of what holds it, is that language.
    fn speaks(&self, node: usize, wanted: &str) -> bool {
        let of = |n: &usize| match self.nodes[*n].kind {
            Kind::Element(Some(el)) => {
                let lang = |a: &&super::tree::Attribute| a.space.is_some() && a.name == "xml:lang";
                el.attributes
                    .iter()
                    .find(lang)
                    .map(|a| a.value.to_lowercase())
            }
            _ => None,
        };
        let found = self.along(Axis::AncestorOrSelf, node).iter().find_map(of);
        found.is_some_and(|lang| {
            let rest = lang.strip_prefix(wanted);
            rest.is_some_and(|r| r.is_empty() || r.starts_with('-'))
        })
    }
}

fn nodes(value: Value) -> Result<Vec<usize>, String> {
    match value {
        Value::Nodes(found) => Ok(found),
        _ => Err("nodes are needed where it gives something else".into()),
    }
}

fn is_true(value: &Value) -> bool {
    match value {
        Value::Nodes(found) => !found.is_empty(),
        Value::Number(n) => *n != 0.0 && !n.is_nan(),
        Value::Text(t) => !t.is_empty(),
        Value::Bool(b) => *b,
    }
}

fn text(value: &Value) -> String {
    match value {
        Value::Number(n) if n.is_infinite() => {
            let sign = if *n < 0.0 { "-" } else { "" };
            format!("{sign}Infinity")
        }
        // Never `-0`.
        Value::Number(n) => (n + 0.0).to_string(),
        Value::Text(t) => t.clone(),
        Value::Bool(b) => b.to_string(),
        Value::Nodes(_) => String::new(),
    }
}

fn number(value: &Value) -> f64 {
    match value {
        Value::Number(n) => *n,
        Value::Bool(b) => f64::from(u8::from(*b)),
        Value::Text(t) => {
            let text = t.trim_matches(is_space);
            let plain = |c: char| c.is_ascii_digit() || c == '.';
            match text.strip_prefix('-').unwrap_or(text).chars().all(plain) {
                true => text.parse().unwrap_or(f64::NAN),
                false => f64::NAN,
            }
        }
        Value::Nodes(_) => f64::NAN,
    }
}

/// To the closest whole number, the higher one when there are two.
fn round(n: f64) -> f64 {
    match n.is_finite() {
        true => (n + 0.5).floor(),
        false => n,
    }
}

/// Compares two values that are no set of nodes.
fn holds(sign: &str, a: &Value, b: &Value) -> bool {
    let same = || match (a, b) {
        (Value::Bool(_), _) | (_, Value::Bool(_)) => is_true(a) == is_true(b),
        (Value::Number(_), _) | (_, Value::Number(_)) => number(a) == number(b),
        _ => text(a) == text(b),
    };
    match sign {
        "=" => same(),
        "!=" => !same(),
        "<" => number(a) < number(b),
        "<=" => number(a) <= number(b),
        ">" => number(a) > number(b),
        _ => number(a) >= number(b),
    }
}
