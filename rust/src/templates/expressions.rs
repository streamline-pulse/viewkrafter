//! The one language of the expressions, of pages and of documents, read as
//! `packages/templates/lib/expressions.ts` reads it. A page runs them in the browser; a document
//! runs them in `documents::values`, which takes what only reads. `docs/…/reference/expressions`
//! is the reference, `parity/templates.json` and `parity/documents.json` its cases.

/// Deeper than anyone writes: what goes past it was made to exhaust who reads it.
const DEEPEST: usize = 100;
/// Longer than anyone writes, in characters: what follows itself (`1 + 1 + 1…`) nests too.
const LONGEST: usize = 8000;

/// Names no expression reads or sets: they lead to code made of text, out of the screen of the
/// component, or write HTML as is.
const FORBIDDEN: [&str; 25] = [
    "constructor",
    "__proto__",
    "prototype",
    "__defineGetter__",
    "__defineSetter__",
    "__lookupGetter__",
    "__lookupSetter__",
    "ownerDocument",
    "defaultView",
    "getRootNode",
    "composedPath",
    "contentWindow",
    "contentDocument",
    "innerHTML",
    "outerHTML",
    "insertAdjacentHTML",
    "setHTMLUnsafe",
    "parseHTMLUnsafe",
    "createContextualFragment",
    "srcdoc",
    "setAttribute",
    "setAttributeNS",
    "setAttributeNode",
    "setAttributeNodeNS",
    "execCommand",
];
/// How the renderer of the browser tells its own values.
const OF_THE_RENDERER: [&str; 2] = ["_$litType$", "_$litDirective$"];

const OPERATORS: [&str; 32] = [
    "===", "!==", "...", "?.", "??", "=>", "==", "!=", "<=", ">=", "&&", "||", "+", "-", "*", "/",
    "%", "<", ">", "!", "?", ":", ".", ",", "(", ")", "[", "]", "{", "}", "=", ";",
];

fn forbidden() -> impl Iterator<Item = &'static str> {
    FORBIDDEN.into_iter().chain(OF_THE_RENDERER)
}

/// Whether a template may not write the attribute or the property `name` of an element.
pub fn refused_name(name: &str) -> bool {
    let plain = name.replace('-', "").to_lowercase();
    let handler = name.len() > 2
        && name.is_char_boundary(2)
        && name[..2].eq_ignore_ascii_case("on")
        && name[2..].chars().all(|c| c.is_ascii_alphabetic());
    handler || (plain != "srcdoc" && forbidden().any(|f| f.to_lowercase() == plain))
}

/// Whether a browser would run the address, as it reads it: spaces and control characters aside.
pub fn runs_code(address: &str) -> bool {
    let start: String = address.chars().filter(|c| *c > ' ').take(11).collect();
    start.eq_ignore_ascii_case("javascript:")
}

/// What JavaScript takes for a blank.
pub fn is_blank(c: char) -> bool {
    (c.is_whitespace() && c != '\u{85}') || c == '\u{feff}'
}

/// An expression, once read.
#[derive(Debug, Clone, PartialEq)]
pub enum Expr {
    Text(String),
    Number(f64),
    Bool(bool),
    /// `null`, or `undefined`.
    Nothing,
    Name(String),
    /// `of.key`, `of[key]`; `true` when written `?.`.
    Member(Box<Expr>, Box<Expr>, bool),
    Call(Box<Expr>, Vec<Expr>, bool),
    Not(Box<Expr>),
    Minus(Box<Expr>),
    Plus(Box<Expr>),
    TypeOf(Box<Expr>),
    Binary(Op, Box<Expr>, Box<Expr>),
    Cond(Box<Expr>, Box<Expr>, Box<Expr>),
    List(Vec<Expr>),
    Record(Vec<(Expr, Expr)>),
    /// A text between backquotes: what is written, and what `${…}` gives.
    Filled(Vec<Expr>),
    Arrow(Vec<String>, Box<Expr>),
    Assign(Box<Expr>, Box<Expr>),
    Sequence(Vec<Expr>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Op {
    Coalesce,
    Or,
    And,
    Equal,
    Different,
    /// `===`: of the same kind too.
    Same,
    NotSame,
    Less,
    LessOrEqual,
    More,
    MoreOrEqual,
    Add,
    Subtract,
    Multiply,
    Divide,
    Remainder,
}

impl Op {
    /// The operator a sign or, between two values, a word stands for.
    fn of(token: &Token) -> Option<Self> {
        Some(match token {
            Token::Operator(sign) => match *sign {
                "??" => Self::Coalesce,
                "||" => Self::Or,
                "&&" => Self::And,
                "==" => Self::Equal,
                "!=" => Self::Different,
                "===" => Self::Same,
                "!==" => Self::NotSame,
                "<" => Self::Less,
                "<=" => Self::LessOrEqual,
                ">" => Self::More,
                ">=" => Self::MoreOrEqual,
                "+" => Self::Add,
                "-" => Self::Subtract,
                "*" => Self::Multiply,
                "/" => Self::Divide,
                "%" => Self::Remainder,
                _ => return None,
            },
            // XML takes these without escaping.
            Token::Name(word) => match word.as_str() {
                "or" => Self::Or,
                "and" => Self::And,
                "lt" => Self::Less,
                "lte" => Self::LessOrEqual,
                "gt" => Self::More,
                "gte" => Self::MoreOrEqual,
                _ => return None,
            },
            _ => return None,
        })
    }

    fn rank(self) -> u8 {
        match self {
            Self::Coalesce => 1,
            Self::Or => 2,
            Self::And => 3,
            Self::Equal | Self::Different | Self::Same | Self::NotSame => 4,
            Self::Less | Self::LessOrEqual | Self::More | Self::MoreOrEqual => 5,
            Self::Add | Self::Subtract => 6,
            Self::Multiply | Self::Divide | Self::Remainder => 7,
        }
    }
}

/// Reads an expression, or says why it does not read.
pub fn read(source: &str) -> Result<Expr, String> {
    parse(&Source::of(source))
}

/// Reads the name of a place (`state.name`), or says why nothing can be kept there.
pub fn read_place(source: &str) -> Result<Expr, String> {
    let read = read(source)?;
    match is_place(&read) {
        true => Ok(read),
        false => Err(format!("cannot assign in {source}")),
    }
}

/// A name or a member: something can be kept there.
fn is_place(expr: &Expr) -> bool {
    matches!(expr, Expr::Name(_) | Expr::Member(..))
}

fn starts_name(c: char) -> bool {
    c.is_alphabetic() || c == '_' || c == '$'
}

fn holds_name(c: char) -> bool {
    c.is_alphanumeric() || c == '_' || c == '$'
}

/// Whether an expression can read `text` as a name: `S1$amount`, `line`, `montant_payé`.
pub fn is_name(text: &str) -> bool {
    const TAKEN: [&str; 6] = ["true", "false", "null", "undefined", "not", "typeof"];
    let mut chars = text.chars();
    chars.next().is_some_and(starts_name)
        && chars.all(holds_name)
        && !TAKEN.contains(&text)
        && allowed(text).is_ok()
}

struct Source {
    chars: Vec<char>,
    text: String,
}

impl Source {
    fn of(text: &str) -> Self {
        Self {
            chars: text.chars().collect(),
            text: text.to_string(),
        }
    }

    fn unterminated(&self) -> String {
        format!("unterminated string in {}", self.text)
    }

    fn too_deep(&self) -> String {
        let start: String = self.chars.iter().take(80).collect();
        format!("it nests too deep: {start}")
    }

    fn sees(&self, at: usize, what: &str) -> bool {
        what.chars()
            .enumerate()
            .all(|(i, c)| self.chars.get(at + i) == Some(&c))
    }
}

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Number(String),
    Text(String),
    /// A text between backquotes that holds expressions, read already.
    Filled(Vec<Expr>),
    Name(String),
    Operator(&'static str),
}

impl Token {
    fn written(&self) -> &str {
        match self {
            Self::Number(v) | Self::Text(v) | Self::Name(v) => v,
            Self::Filled(_) => "`",
            Self::Operator(v) => v,
        }
    }
}

fn allowed(name: &str) -> Result<(), String> {
    match forbidden().any(|f| f == name) {
        true => Err(format!("{name} is not readable")),
        false => Ok(()),
    }
}

/// The name of a member: one that is written and refused is told as it is read.
fn named(name: Expr) -> Result<Expr, String> {
    if let Expr::Text(name) = &name {
        allowed(name)?;
    }
    Ok(name)
}

fn parse(source: &Source) -> Result<Expr, String> {
    if source.chars.len() > LONGEST {
        return Err(format!("an expression is at most {LONGEST} characters"));
    }
    let mut reader = Reader {
        tokens: tokens(source)?,
        i: 0,
        source,
        depth: 0,
    };
    let read = reader.sequence()?;
    match reader.tokens.get(reader.i) {
        Some(t) => Err(format!("unexpected {} in {}", t.written(), source.text)),
        None => Ok(read),
    }
}

/// The character written at `at`, after its backslash, and where the text goes on.
fn escaped(source: &Source, at: usize) -> (Option<char>, usize) {
    let hex = |from: usize, most: usize| -> String {
        source.chars[from.min(source.chars.len())..]
            .iter()
            .take(most)
            .take_while(|c| c.is_ascii_hexdigit())
            .collect()
    };
    let coded = |digits: &str| {
        let code = u32::from_str_radix(digits, 16).unwrap_or_default();
        Some(char::from_u32(code).unwrap_or('\u{fffd}'))
    };
    match source.chars.get(at) {
        Some('u' | 'U') => {
            let digits = hex(at + 1, 4);
            if digits.len() == 4 {
                return (coded(&digits), at + 5);
            }
            if source.chars.get(at + 1) == Some(&'{') {
                let digits = hex(at + 2, 5);
                let end = at + 2 + digits.len();
                if !digits.is_empty() && source.chars.get(end) == Some(&'}') {
                    return (coded(&digits), end + 1);
                }
            }
        }
        Some('x' | 'X') => {
            let digits = hex(at + 1, 2);
            if digits.len() == 2 {
                return (coded(&digits), at + 3);
            }
        }
        _ => {}
    }
    let c = source.chars.get(at).map(|c| match c {
        'n' => '\n',
        't' => '\t',
        'r' => '\r',
        'b' => '\u{8}',
        'f' => '\u{c}',
        'v' => '\u{b}',
        '0' => '\0',
        c => *c,
    });
    (c, at + 1)
}

/// Reads the text that opens at `at`, with what `${…}` holds in it, and gives where it ends.
fn text(source: &Source, at: usize) -> Result<(Token, usize), String> {
    let quote = source.chars[at];
    let mut said = String::new();
    let mut parts = vec![];
    let mut i = at + 1;
    while i < source.chars.len() && source.chars[i] != quote {
        if source.chars[i] == '\\' {
            let (c, next) = escaped(source, i + 1);
            said.extend(c);
            i = next;
        } else if quote == '`' && source.sees(i, "${") {
            let end = closing(source, i + 2, 0)?;
            let inside: String = source.chars[i + 2..end].iter().collect();
            parts.push(Expr::Text(std::mem::take(&mut said)));
            parts.push(parse(&Source::of(&inside))?);
            i = end + 1;
        } else {
            said.push(source.chars[i]);
            i += 1;
        }
    }
    if i >= source.chars.len() {
        return Err(source.unterminated());
    }
    if parts.is_empty() {
        return Ok((Token::Text(said), i + 1));
    }
    parts.push(Expr::Text(said));
    Ok((Token::Filled(parts), i + 1))
}

/// Where the brace opened before `at` closes; `depth` counts the texts it stands in.
fn closing(source: &Source, at: usize, depth: usize) -> Result<usize, String> {
    let mut open = 1;
    let mut i = at;
    while i < source.chars.len() {
        match source.chars[i] {
            '"' | '\'' | '`' if depth >= DEEPEST => return Err(source.too_deep()),
            '"' | '\'' | '`' => i = text_end(source, i, depth + 1)?,
            '{' => open += 1,
            '}' => {
                open -= 1;
                if open == 0 {
                    return Ok(i);
                }
            }
            _ => {}
        }
        i += 1;
    }
    Err(source.unterminated())
}

/// Where the text that opens at `at` closes, what it holds left unread.
fn text_end(source: &Source, at: usize, depth: usize) -> Result<usize, String> {
    let quote = source.chars[at];
    let mut i = at + 1;
    while i < source.chars.len() {
        if source.chars[i] == quote {
            return Ok(i);
        }
        if source.chars[i] == '\\' {
            i += 1;
        } else if quote == '`' && source.sees(i, "${") {
            i = closing(source, i + 2, depth)?;
        }
        i += 1;
    }
    Err(source.unterminated())
}

fn tokens(source: &Source) -> Result<Vec<Token>, String> {
    let chars = &source.chars;
    let mut out = vec![];
    let mut i = 0;
    let digits = |mut at: usize| {
        while chars.get(at).is_some_and(char::is_ascii_digit) {
            at += 1;
        }
        at
    };
    while i < chars.len() {
        let c = chars[i];
        if is_blank(c) {
            i += 1;
            continue;
        }
        let digit = |at: usize| chars.get(at).is_some_and(char::is_ascii_digit);
        if digit(i) || (c == '.' && digit(i + 1)) {
            let mut end = digits(i);
            if chars.get(end) == Some(&'.') {
                end = digits(end + 1);
            }
            if matches!(chars.get(end), Some('e' | 'E')) {
                let signed = usize::from(matches!(chars.get(end + 1), Some('+' | '-')));
                if digit(end + 1 + signed) {
                    end = digits(end + 1 + signed);
                }
            }
            out.push(Token::Number(chars[i..end].iter().collect()));
            i = end;
        } else if matches!(c, '"' | '\'' | '`') {
            let (token, end) = text(source, i)?;
            out.push(token);
            i = end;
        } else if starts_name(c) {
            let end = chars[i..].iter().position(|c| !holds_name(*c));
            let end = end.map_or(chars.len(), |end| i + end);
            out.push(Token::Name(chars[i..end].iter().collect()));
            i = end;
        } else {
            let op = OPERATORS
                .into_iter()
                .find(|o| source.sees(i, o))
                .ok_or_else(|| format!("unexpected {c} in {}", source.text))?;
            out.push(Token::Operator(op));
            i += op.len();
        }
    }
    Ok(out)
}

struct Reader<'s> {
    tokens: Vec<Token>,
    i: usize,
    source: &'s Source,
    depth: usize,
}

impl Reader<'_> {
    fn sees_at(&self, at: usize, op: &str) -> bool {
        matches!(self.tokens.get(at), Some(Token::Operator(o)) if *o == op)
    }

    fn eat(&mut self, op: &str) -> bool {
        let seen = self.sees_at(self.i, op);
        self.i += usize::from(seen);
        seen
    }

    fn expect(&mut self, op: &str) -> Result<(), String> {
        match self.eat(op) {
            true => Ok(()),
            false => Err(format!("expected {op} in {}", self.source.text)),
        }
    }

    fn next(&mut self) -> Result<Token, String> {
        let token = self.tokens.get(self.i).cloned();
        self.i += 1;
        token.ok_or_else(|| format!("unexpected end of {}", self.source.text))
    }

    fn deeper<T>(
        &mut self,
        read: impl FnOnce(&mut Self) -> Result<T, String>,
    ) -> Result<T, String> {
        if self.depth >= DEEPEST {
            return Err(self.source.too_deep());
        }
        self.depth += 1;
        let out = read(self);
        self.depth -= 1;
        out
    }

    fn sequence(&mut self) -> Result<Expr, String> {
        let mut items = vec![self.assignment()?];
        while self.eat(";") || self.eat(",") {
            if self.i >= self.tokens.len() {
                break;
            }
            items.push(self.assignment()?);
        }
        Ok(match items.len() {
            1 => items.remove(0),
            _ => Expr::Sequence(items),
        })
    }

    fn assignment(&mut self) -> Result<Expr, String> {
        self.deeper(|r| {
            if let Some(takes) = r.arrow()? {
                return Ok(Expr::Arrow(takes, Box::new(r.assignment()?)));
            }
            let left = r.conditional()?;
            if !r.eat("=") {
                return Ok(left);
            }
            if !is_place(&left) {
                return Err(format!("cannot assign in {}", r.source.text));
            }
            Ok(Expr::Assign(Box::new(left), Box::new(r.assignment()?)))
        })
    }

    /// Reads what an arrow takes and its `=>`; none, and nothing read, when no arrow starts here.
    fn arrow(&mut self) -> Result<Option<Vec<String>>, String> {
        let name = |at: usize| match self.tokens.get(at) {
            Some(Token::Name(name)) => Some(name.clone()),
            _ => None,
        };
        if let Some(first) = name(self.i) {
            if self.sees_at(self.i + 1, "=>") {
                allowed(&first)?;
                self.i += 2;
                return Ok(Some(vec![first]));
            }
        }
        if !self.sees_at(self.i, "(") {
            return Ok(None);
        }
        let mut at = self.i + 1;
        let mut takes = vec![];
        while let Some(found) = name(at) {
            allowed(&found)?;
            takes.push(found);
            at += 1;
            if !self.sees_at(at, ",") {
                break;
            }
            at += 1;
        }
        if !self.sees_at(at, ")") || !self.sees_at(at + 1, "=>") {
            return Ok(None);
        }
        self.i = at + 2;
        Ok(Some(takes))
    }

    fn conditional(&mut self) -> Result<Expr, String> {
        let test = self.binary(1)?;
        if !self.eat("?") {
            return Ok(test);
        }
        let yes = self.assignment()?;
        self.expect(":")?;
        let no = self.assignment()?;
        Ok(Expr::Cond(Box::new(test), Box::new(yes), Box::new(no)))
    }

    fn binary(&mut self, least: u8) -> Result<Expr, String> {
        let mut left = self.unary()?;
        loop {
            let found = self.tokens.get(self.i).and_then(Op::of);
            let Some(op) = found.filter(|op| op.rank() >= least) else {
                return Ok(left);
            };
            self.i += 1;
            let right = self.binary(op.rank() + 1)?;
            left = Expr::Binary(op, Box::new(left), Box::new(right));
        }
    }

    fn unary(&mut self) -> Result<Expr, String> {
        let made: fn(Box<Expr>) -> Expr = match self.tokens.get(self.i) {
            Some(Token::Operator("!")) => Expr::Not,
            Some(Token::Operator("-")) => Expr::Minus,
            Some(Token::Operator("+")) => Expr::Plus,
            Some(Token::Name(name)) if name == "not" => Expr::Not,
            Some(Token::Name(name)) if name == "typeof" => Expr::TypeOf,
            _ => {
                let first = self.primary()?;
                return self.postfix(first);
            }
        };
        self.i += 1;
        Ok(made(Box::new(self.deeper(Self::unary)?)))
    }

    fn postfix(&mut self, mut node: Expr) -> Result<Expr, String> {
        loop {
            let optional = self.eat("?.");
            if self.eat("(") {
                node = Expr::Call(Box::new(node), self.list(")")?, optional);
            } else if self.eat("[") {
                let key = named(self.assignment()?)?;
                self.expect("]")?;
                node = Expr::Member(Box::new(node), Box::new(key), optional);
            } else if optional || self.eat(".") {
                let Token::Name(name) = self.next()? else {
                    return Err(format!("expected a name in {}", self.source.text));
                };
                let key = named(Expr::Text(name))?;
                node = Expr::Member(Box::new(node), Box::new(key), optional);
            } else {
                return Ok(node);
            }
        }
    }

    /// What stands between commas, up to `end`.
    fn list(&mut self, end: &str) -> Result<Vec<Expr>, String> {
        let mut out = vec![];
        while !self.eat(end) {
            out.push(self.assignment()?);
            if self.eat(",") {
                continue;
            }
            self.expect(end)?;
            break;
        }
        Ok(out)
    }

    fn primary(&mut self) -> Result<Expr, String> {
        Ok(match self.next()? {
            Token::Number(n) => Expr::Number(n.parse().map_err(|_| format!("{n} is no number"))?),
            Token::Text(said) => Expr::Text(said),
            Token::Filled(parts) => Expr::Filled(parts),
            Token::Name(name) => match name.as_str() {
                "true" => Expr::Bool(true),
                "false" => Expr::Bool(false),
                "null" | "undefined" => Expr::Nothing,
                _ => {
                    allowed(&name)?;
                    Expr::Name(name)
                }
            },
            Token::Operator("(") => {
                let inner = self.sequence()?;
                self.expect(")")?;
                inner
            }
            Token::Operator("[") => Expr::List(self.list("]")?),
            Token::Operator("{") => Expr::Record(self.record()?),
            Token::Operator(op) => return Err(format!("unexpected {op} in {}", self.source.text)),
        })
    }

    fn record(&mut self) -> Result<Vec<(Expr, Expr)>, String> {
        let mut out = vec![];
        while !self.eat("}") {
            if self.eat("[") {
                let key = named(self.assignment()?)?;
                self.expect("]")?;
                self.expect(":")?;
                out.push((key, self.assignment()?));
            } else {
                let word = self.next()?;
                if matches!(word, Token::Operator(_) | Token::Filled(_)) {
                    return Err(format!("bad key in {}", self.source.text));
                }
                let key = named(Expr::Text(word.written().to_string()))?;
                if self.eat(":") {
                    out.push((key, self.assignment()?));
                } else if let Token::Name(name) = word {
                    out.push((key, Expr::Name(name)));
                } else {
                    return Err(format!("expected : in {}", self.source.text));
                }
            }
            if self.eat(",") {
                continue;
            }
            self.expect("}")?;
            break;
        }
        Ok(out)
    }
}
